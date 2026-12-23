import { articleDataPath, ogImagePath } from '../core/asset-paths.js'
import { feed } from '../core/feed.js'
import { toPost } from '../core/posts.js'
import { toSearchEntry } from '../core/search.js'
import type { Article, Schedule, Site } from '../core/types.js'
import { injectMetadata } from './page-metadata.js'
import type { SocialImages } from './social-images.js'

/** name は basePath からの相対パス */
type BlogFile = { name: string; source: string | Uint8Array }

/**
 * ビルドで出力する内容を作る。
 * files は誰でも取得できるため、予約記事の情報は schedule にだけ入れる。
 */
export async function createBlogFiles(html: string, site: Site, images: SocialImages, articles: Article[]) {
  const published = articles.filter((article) => !article.scheduled)
  const files: BlogFile[] = [
    { name: 'index.html', source: injectMetadata(html, site) },
    { name: 'posts.json', source: JSON.stringify(published.map(toPost)) },
    { name: 'search.json', source: JSON.stringify(published.map(toSearchEntry)) },
    { name: 'feed.xml', source: feed(site, published) },
  ]
  const schedule: Schedule = { site, entries: [] }

  for (const article of articles) {
    const page = injectMetadata(html, site, article, images.urlFor(article))
    const png = await images.render(article)
    if (article.scheduled) {
      schedule.entries.push({ article, html: page, png: png?.toString('base64'), search: toSearchEntry(article) })
      continue
    }
    files.push(
      { name: `${article.slug}/index.html`, source: page },
      { name: articleDataPath(article.slug), source: JSON.stringify(article) },
    )
    if (png) files.push({ name: ogImagePath(article.slug), source: png })
  }
  return { files, schedule }
}
