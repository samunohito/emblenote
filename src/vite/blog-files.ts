import { listOutputs } from '../core/list-outputs.js'
import { articleDataPath, ogImagePath } from '../core/paths.js'
import type { Article, Schedule, ScheduledArticle, Site } from '../core/types.js'
import { injectMetadata } from './page-metadata.js'
import type { SocialImages } from './social-images.js'

/** name は basePath からの相対パス */
type BlogFile = { name: string; source: string | Uint8Array }

/**
 * ビルドで出力する内容を作る。
 * files は誰でも取得できるため、予約記事の情報は schedule にだけ入れる。下書きはどちらにも入れない。
 */
export async function createBlogFiles(html: string, site: Site, images: SocialImages, articles: Article[]) {
  const published = articles.filter((article) => article.status === 'published')
  const scheduled = articles.filter((article): article is ScheduledArticle => article.status === 'scheduled')
  const renderPage = (article: Article) => injectMetadata(html, site, article, images.urlFor(article))

  const files: BlogFile[] = [{ name: 'index.html', source: injectMetadata(html, site) }]
  for (const [name, output] of listOutputs) files.push({ name, source: output.render(site, published) })
  for (const article of published) {
    files.push(
      { name: `${article.slug}/index.html`, source: renderPage(article) },
      { name: articleDataPath(article.slug), source: JSON.stringify(article) },
    )
    const png = await images.render(article)
    if (png) files.push({ name: ogImagePath(article.slug), source: png })
  }

  const schedule: Schedule = { site, entries: [] }
  for (const article of scheduled) {
    const png = await images.render(article)
    schedule.entries.push({ article, html: renderPage(article), png: png?.toString('base64') })
  }
  return { files, schedule }
}
