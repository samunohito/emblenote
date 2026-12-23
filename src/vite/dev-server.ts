import { sep } from 'node:path'
import type { Connect, ViteDevServer } from 'vite'
import { listOutputs } from '../core/list-outputs.js'
import { articleDataPath, ogImagePath } from '../core/paths.js'
import type { Article, Site } from '../core/types.js'
import type { SocialImages } from './social-images.js'

/**
 * 記事の読み込み結果を、公開状態が変わるまで保持する。
 * 原稿が変わったときは、ブラウザも再読み込みさせる。
 */
export function createPostCache(server: ViteDevServer, postsDir: string, load: () => Promise<Article[]>) {
  let cache: Promise<Article[]> | undefined

  server.watcher.add(postsDir)
  server.watcher.on('all', (_, file) => {
    if (!file.startsWith(postsDir + sep) || !file.endsWith('.md')) return
    cache = undefined
    server.ws.send({ type: 'full-reload' })
  })

  function loadCached() {
    cache ??= load().catch((error) => {
      cache = undefined
      throw error
    })
    return cache
  }

  return async () => {
    const loaded = loadCached()
    const articles = await loaded
    const isOutdated = articles.some(({ status, publishedAt }) => status === 'scheduled' && publishedAt <= Date.now())
    if (!isOutdated) return articles
    // 同時に待っていたほかのリクエストが、先に読み込み直しているかもしれない。
    if (cache === loaded) cache = undefined
    return loadCached()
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
  const list = listOutputs.get(key)
  if (list) return { type: list.contentType, body: list.render(site, articles) }

  for (const article of articles) {
    if (key === articleDataPath(article.slug)) return { type: 'application/json', body: JSON.stringify(article) }
    if (key === ogImagePath(article.slug)) {
      const png = await images.render(article)
      return png && { type: 'image/png', body: png }
    }
  }
}
