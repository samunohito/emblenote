import { articleDataPath, ogImagePath } from '../core/asset-paths.js'
import { feed } from '../core/feed.js'
import { sortPosts, toPost } from '../core/posts.js'
import type { Article, Post, Schedule, ScheduleEntry, SearchEntry } from '../core/types.js'

type Assets = { fetch: (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }> }

// 公開時刻を過ぎた直後から反映されるよう、応答はキャッシュさせない。
const headers = { 'Cache-Control': 'no-store' }

/**
 * 公開時刻を過ぎた予約記事を、静的アセットに足して配信する。
 * 予約記事に関係しないリクエストは undefined を返し、呼び出し側に任せる。
 */
export function createBlogHandler({ site, entries }: Schedule) {
  const prefix = site.basePath + '/'

  return async (request: { url: string }, assets: Assets, now = Date.now()): Promise<Response | undefined> => {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith(prefix) || !entries.length) return
    const key = pathname.slice(prefix.length).replace(/\/$/, '')
    const released = entries.filter(({ article }) => article.time <= now)

    /** 静的なJSONを読み込み、公開済みになった予約記事の分を足す。 */
    async function mergeAsset<T>(name: string, additions: T[], respond: (merged: T[]) => Response) {
      const asset = await assets.fetch(new URL(prefix + name, request.url).href)
      if (!asset.ok) return emptyResponse(502)
      return respond([...((await asset.json()) as T[]), ...additions])
    }

    const releasedPosts = () => released.map(({ article }) => toPost(asPublished(article)))
    switch (key) {
      case 'search.json': {
        const additions = released.map(({ search }) => search)
        return mergeAsset<SearchEntry>('search.json', additions, jsonResponse)
      }
      case 'posts.json':
        return mergeAsset<Post>('posts.json', releasedPosts(), (posts) => jsonResponse(posts.sort(sortPosts)))
      case 'feed.xml':
        return mergeAsset<Post>('posts.json', releasedPosts(), (posts) =>
          contentResponse(feed(site, posts.sort(sortPosts)), 'application/rss+xml; charset=utf-8'),
        )
    }

    const entry = entries.find(({ article }) => articleKeys(article.slug).includes(key))
    if (!entry) return
    return entry.article.time <= now ? articleResponse(entry, key) : emptyResponse(404)
  }
}

function articleKeys(slug: string) {
  return [slug, `${slug}.html`, articleDataPath(slug), ogImagePath(slug)]
}

function articleResponse({ article, html, png }: ScheduleEntry, key: string) {
  if (key === articleDataPath(article.slug)) return jsonResponse(asPublished(article))
  if (key === ogImagePath(article.slug)) {
    return png ? contentResponse(decodeBase64(png), 'image/png') : emptyResponse(404)
  }
  return contentResponse(html, 'text/html; charset=utf-8')
}

/** scheduled はビルド時点の値なので、公開後の応答では false に直す。 */
function asPublished(article: Article): Article {
  return { ...article, scheduled: false }
}

function decodeBase64(data: string) {
  return Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
}

function contentResponse(body: BodyInit, type: string) {
  return new Response(body, { headers: { ...headers, 'Content-Type': type } })
}

function jsonResponse(data: unknown) {
  return Response.json(data, { headers })
}

function emptyResponse(status: number) {
  return new Response(null, { status, headers })
}
