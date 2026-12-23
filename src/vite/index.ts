import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import type { Article, Site } from '../core/types.js'
import { DRAFTS, loadPosts } from '../markdown/load-posts.js'
import { createBlogFiles } from './blog-files.js'
import { createDevMiddleware, createPostCache } from './dev-server.js'
import { injectMetadata } from './page-metadata.js'
import { createSocialImages } from './social-images.js'

export type BlogOptions = Partial<Site> & {
  directory?: string
  timeZone?: string
  music?: boolean
  ogImage?: boolean
  cloudflare?: boolean
}

/** 予約記事を書き出すディレクトリ。未公開の本文を含むため、配信対象に入れてはならない。 */
const PRIVATE_DIR = '.vite-blog'

export function blog(options: BlogOptions = {}): Plugin {
  const site = resolveSite(options)
  const { basePath } = site
  const images = createSocialImages(site, !!options.ogImage)

  // 以下はViteのフックで設定する。
  let postsDir: string
  let privateDir: string
  let getPreviewArticles: () => Promise<Article[]>

  const load = (preview: boolean) =>
    loadPosts(postsDir, {
      preview,
      now: Date.now(),
      timeZone: options.timeZone ?? 'Asia/Tokyo',
      music: options.music,
      includeScheduled: options.cloudflare,
    })

  return {
    name: 'vite-blog',

    config: () => ({ define: { __VITE_BLOG_BASE__: JSON.stringify(basePath) } }),

    configResolved(config) {
      postsDir = resolve(config.root, options.directory ?? 'posts')
      privateDir = resolve(config.root, PRIVATE_DIR)
      assertSafeDirs(getOutputDirs(config), config.publicDir, postsDir, privateDir)
    },

    configureServer(server) {
      getPreviewArticles = createPostCache(server, postsDir, () => load(true))
      server.middlewares.use(createDevMiddleware(site, images, getPreviewArticles))
    },

    // 開発サーバー用。ビルド時のHTMLは generateBundle で生成する。
    async transformIndexHtml(html, context) {
      if (!context.server) return html
      const path = (context.originalUrl ?? context.path).split('?')[0].replace(/\/$/, '')
      if (path === basePath) return injectMetadata(html, site)
      if (!path.startsWith(basePath + '/')) return html

      const articles = await getPreviewArticles()
      const article = articles.find(({ slug }) => `${basePath}/${slug}` === path)
      return article ? injectMetadata(html, site, article, images.urlFor(article)) : html
    },

    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const entry = bundle['index.html']
        if (entry?.type !== 'asset' || typeof entry.source !== 'string') throw Error('vite-blog requires index.html')

        const { files, schedule } = await createBlogFiles(entry.source, site, images, await load(false))
        for (const { name, source } of files) {
          this.emitFile({ type: 'asset', fileName: `${basePath.slice(1)}/${name}`, source })
        }
        if (options.cloudflare) {
          await mkdir(privateDir, { recursive: true })
          await writeFile(resolve(privateDir, 'schedule.json'), JSON.stringify(schedule))
        }
      },
    },
  }
}

function resolveSite(options: BlogOptions): Site {
  const basePath = options.basePath ?? '/blog'
  if (!/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(basePath)) throw Error('Invalid blog basePath')
  return {
    basePath,
    title: options.title ?? 'Blog',
    siteUrl: new URL(options.siteUrl ?? 'http://localhost:5173').origin,
  }
}

/** 全環境の出力先を絶対パスで返す。 */
function getOutputDirs({ root, environments }: ResolvedConfig) {
  return Object.values(environments).flatMap(({ build }) => {
    const dirs = [build.rolldownOptions.output ?? []].flat().flatMap(({ dir }) => dir ?? [])
    // output.dir の相対パスは、空にする場所はルート、書き込む場所は実行したフォルダが基準になる。
    return [resolve(root, build.outDir), ...dirs.flatMap((dir) => [resolve(root, dir), resolve(dir)])]
  })
}

function assertSafeDirs(outputDirs: string[], publicDir: string, postsDir: string, privateDir: string) {
  for (const dir of publicDir ? [...outputDirs, publicDir] : outputDirs) {
    if (contains(dir, postsDir) || contains(dir, privateDir)) {
      throw Error('Blog sources must be outside public assets')
    }
  }
  // publicDir はそのままコピーされるため、下書きの原稿も公開される。
  if (publicDir && contains(resolve(postsDir, DRAFTS), publicDir)) {
    throw Error('Blog drafts must be outside public assets')
  }
  // Viteはビルドの前に出力先を空にするため、配下に出力すると原稿が消える。
  for (const dir of outputDirs) {
    if (contains(postsDir, dir)) throw Error(`Build output must be outside blog sources: ${dir}`)
  }
}

function contains(parent: string, child: string) {
  return child === parent || child.startsWith(parent + sep)
}
