import { escapeHtml } from '../core/escape-html.js'
import type { Article, Site } from '../core/types.js'

/** ホストのHTMLに元からある、置き換え対象のタグ */
const REPLACED_TAGS =
  /<title\b[^>]*>[\s\S]*?<\/title>|<(?:meta|link)\b[^>]*(?:property=["']og:[^"']+["']|name=["'](?:description|twitter:card)["']|rel=["']canonical["'])[^>]*>/gi

/** HTMLのメタデータをブログ用に差し替える。article を省略すると一覧ページとして扱う。 */
export function injectMetadata(html: string, site: Site, article?: Article, image?: string) {
  const tags = metadataTags(site, article, image).join('\n')
  // 文字列で置換するとタイトルなどに含まれる $ が特殊文字として解釈されるため、関数を渡す。
  return html.replace(REPLACED_TAGS, '').replace(/<\/head>/i, () => tags + '</head>')
}

function metadataTags(site: Site, article?: Article, image?: string) {
  const url = escapeHtml(site.siteUrl + site.basePath + (article ? '/' + article.slug : ''))
  const title = escapeHtml(article ? `${article.title} | ${site.title}` : site.title)
  const description = escapeHtml(article?.description || site.title)
  const tags = [
    `<title>${title}</title>`,
    `<link rel="canonical" href="${url}">`,
    `<link rel="alternate" type="application/rss+xml" href="${escapeHtml(site.basePath)}/feed.xml">`,
    `<meta name="description" content="${description}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:type" content="${article ? 'article' : 'website'}">`,
    `<meta property="og:url" content="${url}">`,
  ]
  if (image) {
    const imageUrl = escapeHtml(new URL(image, site.siteUrl).href)
    tags.push(
      `<meta property="og:image" content="${imageUrl}">`,
      '<meta name="twitter:card" content="summary_large_image">',
    )
  }
  return tags
}
