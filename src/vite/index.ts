import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { IndexHtmlTransformContext, Plugin, ResolvedConfig } from 'vite'
import { readSlug } from '../core/paths.js'
import type { Article, PostStatus, Site } from '../core/types.js'
import { loadPosts } from '../markdown/load-posts.js'
import { createBlogFiles } from './blog-files.js'
import { createDevMiddleware, createPostCache } from './dev-server.js'
import { injectMetadata } from './page-metadata.js'
import { assertSafeOutput, assertSafePublic, getWatchPaths } from './safe-dirs.js'
import { createSocialImages } from './social-images.js'

export type BlogOptions = Partial<Site> & {
  directory?: string
  timeZone?: string
  music?: boolean
  ogImage?: boolean
  cloudflare?: boolean
}

/** 予約記事の書き出し先。未公開の本文を含むため、配信対象に入れてはならない。 */
const SCHEDULE_FILE = '.emble-note/schedule.json'
/** 以前の書き出し先。Workerがここから読み込んでいるアプリのために、このフォルダだけがあれば使い続ける。 */
const LEGACY_SCHEDULE_FILE = '.emblenote/schedule.json'

export function blog(options: BlogOptions = {}): Plugin {
  const site = resolveSite(options)
  const { basePath } = site
  const images = createSocialImages(site, !!options.ogImage)

  // 以下はViteのフックで設定する。
  let isPreview = false
  let config: ResolvedConfig
  let postsDir: string
  let scheduleFile: string
  let legacyScheduleFile: string
  let scheduleFiles: string[]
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
    name: 'emble-note',

    config(_, env) {
      isPreview = !!env.isPreview
      return { define: { __EMBLE_NOTE_BASE__: JSON.stringify(basePath) } }
    },

    configResolved(resolvedConfig) {
      config = resolvedConfig
      // 監視を終えても closeBundle や watchChange では破棄されないので、次のビルドに持ち越さない。
      currentBuild = undefined
      postsDir = resolve(config.root, options.directory ?? 'posts')
      const currentFile = resolve(config.root, SCHEDULE_FILE)
      legacyScheduleFile = resolve(config.root, LEGACY_SCHEDULE_FILE)
      const usesLegacy = !existsSync(dirname(currentFile)) && existsSync(dirname(legacyScheduleFile))
      scheduleFile = usesLegacy ? legacyScheduleFile : currentFile
      // 使わないほうにも前回の予約記事が残っていることがあるので、常に両方を保護する。
      scheduleFiles = [currentFile, legacyScheduleFile]
      assertSafeOutput(config, postsDir, scheduleFiles)
      // ビルドで何を公開するかは環境ごとに異なるため、renderStart で調べる。
      if (config.command === 'build') return
      const servedDir = isPreview ? resolve(config.root, config.environments.client.build.outDir) : config.publicDir
      if (servedDir) assertSafePublic(servedDir, postsDir, scheduleFiles)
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
        assertSafeOutput(config, postsDir, scheduleFiles)
        const { write, copyPublicDir } = this.environment.config.build
        if (write && copyPublicDir && config.publicDir) assertSafePublic(config.publicDir, postsDir, scheduleFiles)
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
      if (slug === '') return injectMetadata(html, site)

      const articles = await getPreviewArticles()
      const article = articles.find((article) => article.slug === slug)
      return article ? injectMetadata(html, site, article, images.urlFor(article)) : html
    },

    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const entry = bundle['index.html']
        if (entry?.type !== 'asset' || typeof entry.source !== 'string') throw Error('emble-note requires index.html')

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
          assertSafeOutput(config, postsDir, scheduleFiles)
          await writeIfChanged(scheduleFile, json)
          // Workerが古いデータを読み込んだままだと、取り消した予約記事が元の時刻に公開される。
          if (scheduleFile !== legacyScheduleFile && existsSync(legacyScheduleFile)) {
            config.logger.warnOnce(
              `${LEGACY_SCHEDULE_FILE} is no longer updated. Import ${SCHEDULE_FILE} in your Worker and delete the old file.`,
            )
          }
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
