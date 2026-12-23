import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { IndexHtmlTransformContext, Plugin, ResolvedConfig } from 'vite'
import { readSlug } from '../core/paths.js'
import type { Article, PostStatus, Site } from '../core/types.js'
import { loadPosts } from '../markdown/load-posts.js'
import { createBlogFiles } from './blog-files.js'
import { createDevMiddleware, createPostCache } from './dev-server.js'
import { createPageRenderer } from './page-metadata.js'
import { assertSafeOutput, assertSafePublic, getWatchPaths } from './safe-dirs.js'
import { createSocialImages } from './social-images.js'

/** Viteプラグインの原稿読み込みと配信の設定。`basePath` はReact側の既定値にもなる。 */
export type BlogOptions = {
  /**
   * ブログの基点パス。既定は `/blog`。先頭に `/` を付け、各区間には半角英数字、`_`、`-` だけを使う。
   * 空の区間や、末尾の `/` と `/index` は指定できない。
   */
  basePath?: Site['basePath']
  /** ページのタイトル、RSS、生成するOGP画像に使うブログ名。既定は `Blog`。 */
  title?: Site['title']
  /** canonicalやRSSに使うサイトのオリジン。既定は `http://localhost:5173`。パスは `basePath` で指定する。 */
  siteUrl?: Site['siteUrl']
  /** 原稿フォルダ。相対パスはViteの `root` を基準に解決する。既定は `posts`。 */
  directory?: string
  /** オフセットのない公開日時を解釈するタイムゾーン。既定は `Asia/Tokyo`。 */
  timeZone?: string
  /** 単独行のSoundCloud・SunoのHTTPS URLをプレイヤーに変換する。既定は `false`。開発・ビルド時に外部通信する場合がある。 */
  music?: boolean
  /**
   * `image` 未指定の記事にOGP画像を生成する。既定は `false`。
   * 有効にするには `@napi-rs/canvas` と `@expo-google-fonts/noto-sans-jp` が必要。
   */
  ogImage?: boolean
  /** 予約記事を `.emblenote/schedule.json` に書き出す。既定は `false`。未公開の本文を含むためWorkerだけに渡す。 */
  cloudflare?: boolean
}

/** 予約記事の書き出し先。未公開の本文を含むため、配信対象に入れてはならない。 */
const SCHEDULE_FILE = '.emblenote/schedule.json'

/**
 * Markdownから記事ページ、一覧、検索用データ、RSSを生成するViteプラグイン。
 * 静的配信には公開済みの記事だけを出力する。開発サーバーでは下書きと予約記事も閲覧できる。
 */
export function blog(options: BlogOptions = {}): Plugin {
  const site = resolveSite(options)
  const { basePath } = site
  const images = createSocialImages(site, !!options.ogImage)

  // 以下はViteのフックで設定する。
  let isPreview = false
  let config: ResolvedConfig
  let postsDir: string
  let scheduleFile: string
  let currentBuild: { articles?: Promise<Article[]>; schedule?: string } | undefined
  let getPreviewArticles: () => Promise<Article[]>

  const load = (statuses: PostStatus[], now: number) =>
    loadPosts(postsDir, {
      statuses,
      now,
      timeZone: options.timeZone ?? 'Asia/Tokyo',
      music: options.music,
    })

  return {
    name: 'emblenote',

    config(_, env) {
      isPreview = !!env.isPreview
      return { define: { __EMBLENOTE_BASE__: JSON.stringify(basePath) } }
    },

    configResolved(resolvedConfig) {
      config = resolvedConfig
      // 監視を終えても closeBundle や watchChange では破棄されないので、次のビルドに持ち越さない。
      currentBuild = undefined
      postsDir = resolve(config.root, options.directory ?? 'posts')
      scheduleFile = resolve(config.root, SCHEDULE_FILE)
      assertSafeOutput(config, postsDir, scheduleFile)
      // ビルドで何を公開するかは環境ごとに異なるため、renderStart で調べる。
      if (config.command === 'build') return
      const servedDir = isPreview ? resolve(config.root, config.environments.client.build.outDir) : config.publicDir
      if (servedDir) assertSafePublic(servedDir, postsDir, scheduleFile)
    },

    buildStart() {
      // 原稿は import されないため、登録しないと監視ビルドで変更に気づけない。
      for (const path of getWatchPaths(postsDir)) this.addWatchFile(path)
    },

    // 監視ビルドでは closeBundle も出力ごとに呼ばれるので、再ビルドの前に呼ばれる watchChange で破棄する。
    closeBundle() {
      if (!this.meta.watchMode) currentBuild = undefined
    },
    watchChange() {
      currentBuild = undefined
    },

    // Viteが出力先を空にして public をコピーする直前に、ビルドの開始後に置かれたリンクも調べる。
    renderStart: {
      order: 'pre',
      handler() {
        assertSafeOutput(config, postsDir, scheduleFile)
        const { write, copyPublicDir } = this.environment.config.build
        if (write && copyPublicDir && config.publicDir) assertSafePublic(config.publicDir, postsDir, scheduleFile)
      },
    },

    configureServer(server) {
      getPreviewArticles = createPostCache(server, postsDir, () =>
        load(['published', 'scheduled', 'draft'], Date.now()),
      )
      server.middlewares.use(createDevMiddleware(site, images, getPreviewArticles))
    },

    // 開発サーバー用。ビルド時のHTMLは generateBundle で生成する。
    async transformIndexHtml(html, context) {
      if (!context.server || isHostPage(context)) return html
      const slug = readSlug(basePath, (context.originalUrl ?? context.path).split('?')[0])
      if (slug === undefined) return html
      const renderPage = createPageRenderer(html, site)
      if (slug === '') return renderPage()

      const articles = await getPreviewArticles()
      const article = articles.find((article) => article.slug === slug)
      return article ? renderPage(article, images.urlFor(article)) : html
    },

    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        // 原稿と出力先の重なりはSSRでも検査し、ページの生成だけをクライアントに限定する。
        if (this.environment.config.consumer !== 'client') return
        const entry = bundle['index.html']
        if (entry?.type !== 'asset' || typeof entry.source !== 'string') throw Error('emblenote requires index.html')

        // 出力が複数あると、出力ごとに呼ばれる。途中で公開時刻を過ぎたり、曲情報の取得に失敗したりしても、
        // 出力どうしの内容が食い違わないよう、ビルドが終わるまで同じ読み込み結果を使う。
        currentBuild ??= {}
        const build = currentBuild
        // 予約記事は schedule.json に書き出すときだけ読み込み、それ以外のビルドには存在ごと渡さない。
        build.articles ??= load(options.cloudflare ? ['published', 'scheduled'] : ['published'], Date.now())
        const { files, schedule } = await createBlogFiles(entry.source, site, images, await build.articles)
        for (const { name, source } of files) {
          this.emitFile({ type: 'asset', fileName: `${basePath.slice(1)}/${name}`, source })
        }
        if (options.cloudflare) {
          const json = JSON.stringify(schedule)
          // 予約記事のHTMLは1種類しか保存できないため、スクリプトのファイル名などが違うと、ほかの出力では表示できない。
          if ((build.schedule ??= json) !== json) throw Error('Scheduled posts require the same HTML in every output')
          await mkdir(dirname(scheduleFile), { recursive: true })
          // ほかのプラグインが、ここまでの間に保存先をリンクに変えていないか調べ直す。
          assertSafeOutput(config, postsDir, scheduleFile)
          await writeIfChanged(scheduleFile, json)
        }
      },
    },
  }
}

/** 保存先が監視範囲に入る設定では、同じ内容でも書き込むたびに再ビルドが始まり、終わらなくなる。 */
async function writeIfChanged(file: string, content: string) {
  const current = await readFile(file, 'utf8').catch(() => undefined)
  if (content !== current) await writeFile(file, content)
}

/** ブログのページはホストの index.html を使い回す。URLが同じでも、ほかのHTMLファイルがあればホストのページとみなす。 */
function isHostPage({ path, filename }: IndexHtmlTransformContext) {
  return path !== '/index.html' && path.endsWith('.html') && existsSync(filename)
}

function resolveSite(options: BlogOptions): Site {
  const basePath = options.basePath ?? '/blog'
  // 静的配信は /index をフォルダそのもののページとみなすため、ブログのページと区別できない。
  if (!/^(?:\/[a-zA-Z0-9_-]+)+(?<!\/index)$/.test(basePath)) throw Error('Invalid blog basePath')
  return {
    basePath,
    title: options.title ?? 'Blog',
    siteUrl: new URL(options.siteUrl ?? 'http://localhost:5173').origin,
  }
}
