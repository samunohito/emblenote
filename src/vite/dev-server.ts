import { sep } from 'node:path'
import type { Connect, ViteDevServer } from 'vite'
import { articleDataPath, ogImagePath } from '../core/asset-paths.js'
import { feed } from '../core/feed.js'
import { toPost } from '../core/posts.js'
import { toSearchEntry } from '../core/search.js'
import type { Article, Site } from '../core/types.js'
import type { SocialImages } from './social-images.js'

/** 記事の読み込み結果を保持し、原稿が変わったら破棄してブラウザを再読み込みさせる。 */
export function createPostCache(server: ViteDevServer, postsDir: string, load: () => Promise<Article[]>) {
  let cache: Promise<Article[]> | undefined

  server.watcher.add(postsDir)
  server.watcher.on('all', (_, file) => {
    if (!file.startsWith(postsDir + sep) || !file.endsWith('.md')) return
    cache = undefined
    server.ws.send({ type: 'full-reload' })
  })

  return () => {
    cache ??= load().catch((error) => {
      cache = undefined
      throw error
    })
    return cache
  }
}

/** ビルド時に出力するJSON・RSS・画像を、開発サーバーではその場で生成して返す。 */
export function createDevMiddleware(
  site: Site,
  images: SocialImages,
  getArticles: () => Promise<Article[]>,
): Connect.NextHandleFunction {
  return async (request, response, next) => {
    const path = request.url?.split('?')[0] ?? ''
    const prefix = site.basePath + '/'
    if (!path.startsWith(prefix) || !/\.(json|png|xml)$/.test(path)) return next()

    try {
      const asset = await createAsset(path.slice(prefix.length), site, images, await getArticles())
      if (!asset) return next()
      response.setHeader('Content-Type', asset.type)
      response.end(asset.body)
    } catch (error) {
      next(error)
    }
  }
}

async function createAsset(key: string, site: Site, images: SocialImages, articles: Article[]) {
  if (key === 'posts.json') return json(articles.map(toPost))
  if (key === 'search.json') return json(articles.map(toSearchEntry))
  if (key === 'feed.xml') return { type: 'application/rss+xml', body: feed(site, articles) }

  for (const article of articles) {
    if (key === articleDataPath(article.slug)) return json(article)
    if (key === ogImagePath(article.slug)) {
      const png = await images.render(article)
      return png && { type: 'image/png', body: png }
    }
  }
}

function json(data: unknown) {
  return { type: 'application/json', body: JSON.stringify(data) }
}
