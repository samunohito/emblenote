import { listOutputs } from '../core/list-outputs.js'
import { articleDataPath, ogImagePath, readSlug } from '../core/paths.js'
import type { Article, Schedule, ScheduleEntry } from '../core/types.js'

export type { Schedule } from '../core/types.js'

/** 一覧・検索・RSSの更新に使う静的JSONを取得するアセットバインディング。 */
type Assets = { fetch: (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }> }

/**
 * `.emblenote/schedule.json` から、公開時刻を迎えた予約記事を配信するWorker用ハンドラーを作る。
 *
 * @returns リクエストと静的アセット（`env.ASSETS`）を受け取る関数。第3引数で判定時刻をエポックミリ秒で指定できる。
 * 省略時はリクエスト処理時の現在時刻を使う。公開前の予約記事には404を返す。
 * 戻り値を `await` して `undefined` なら、呼び出し側で通常の静的配信などに引き継ぐ。
 */
export function createBlogHandler({ site, entries }: Schedule) {
  const prefix = site.basePath + '/'

  return async (request: { url: string }, assets: Assets, now = Date.now()): Promise<Response | undefined> => {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith(prefix) || !entries.length) return
    const key = pathname.slice(prefix.length).replace(/\/$/, '')

    const list = listOutputs.get(key)
    if (list) {
      const asset = await assets.fetch(new URL(prefix + list.source, request.url).href)
      if (!asset.ok) return respond(null, { status: 502 })
      const released = entries.filter((entry) => isReleased(entry, now)).map(({ article }) => asPublished(article))
      const body = list.render(site, released, (await asset.json()) as unknown[])
      return respond(body, { type: list.contentType })
    }

    const slug = readSlug(site.basePath, pathname)
    const entry = entries.find(({ article }) => article.slug === slug || assetKeys(article.slug).includes(key))
    if (!entry) return
    return isReleased(entry, now) ? respondWithArticle(entry, key) : respond(null, { status: 404 })
  }
}

/** 予約データはJSONから型の検査なしに読み込まれるため、下書きが混ざっていても公開しないよう状態も確かめる。 */
function isReleased({ article }: ScheduleEntry, now: number) {
  return article.status === 'scheduled' && article.publishedAt <= now
}

function assetKeys(slug: string) {
  return [articleDataPath(slug), ogImagePath(slug)]
}

function respondWithArticle({ article, html, png }: ScheduleEntry, key: string) {
  if (key === articleDataPath(article.slug)) {
    return respond(JSON.stringify(asPublished(article)), { type: 'application/json' })
  }
  if (key === ogImagePath(article.slug)) {
    return png ? respond(decodeBase64(png), { type: 'image/png' }) : respond(null, { status: 404 })
  }
  return respond(html, { type: 'text/html; charset=utf-8' })
}

/** status はビルド時点の値なので、公開後の応答では直す。 */
function asPublished(article: Article): Article {
  return { ...article, status: 'published' }
}

function decodeBase64(data: string) {
  return Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
}

/** 公開時刻を過ぎた直後から反映されるよう、404も含めてキャッシュさせない。 */
function respond(body: BodyInit | null, { type, status }: { type?: string; status?: number }) {
  return new Response(body, { status, headers: { 'Cache-Control': 'no-store', ...(type && { 'Content-Type': type }) } })
}
