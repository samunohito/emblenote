import { type DefaultTreeAdapterTypes, parse } from 'parse5'
import { escapeHtml } from '../core/escape-html.js'
import type { Article, Site } from '../core/types.js'

type Element = DefaultTreeAdapterTypes.Element

function replacesMetadata({ tagName, attrs }: Element) {
  if (tagName === 'title') return true
  if (tagName === 'link')
    return attrs.some(({ name, value }) => name === 'rel' && value.toLowerCase().split(/\s+/).includes('canonical'))
  if (tagName !== 'meta') return false
  return attrs.some(
    ({ name, value }) =>
      (name === 'property' || name === 'name') &&
      /^(?:og:|description$|twitter:(?:card|title|description|image(?::.*)?)$)/i.test(value),
  )
}

/** 全記事で同じテンプレートを使うので、HTMLの解析は出力ごとに1度だけ行う。 */
export function createPageRenderer(html: string, site: Site) {
  const document = parse(html, { sourceCodeLocationInfo: true })
  const root = document.childNodes.find((node): node is Element => node.nodeName === 'html')!
  const head = root.childNodes.find((node): node is Element => node.nodeName === 'head')!
  // 再シリアライズするとホストのHTMLまで変わるため、直接の子に限って元の文字列から取り除く。
  const location = head.sourceCodeLocation
  let insertion =
    location?.endTag?.startOffset ??
    location?.endOffset ??
    head.childNodes.at(-1)?.sourceCodeLocation?.endOffset ??
    root.sourceCodeLocation?.startTag?.endOffset ??
    document.childNodes.find((node) => node.nodeName === '#documentType')?.sourceCodeLocation?.endOffset ??
    0
  // HTMLパーサーは </head> の直後の meta も head に移す。元の位置を使い、後ろから削る。
  for (const node of head.childNodes.toReversed()) {
    if (!('tagName' in node) || !node.sourceCodeLocation || !replacesMetadata(node)) continue
    const { startOffset, endOffset } = node.sourceCodeLocation
    html = html.slice(0, startOffset) + html.slice(endOffset)
    if (endOffset <= insertion) insertion -= endOffset - startOffset
  }
  const before = html.slice(0, insertion)
  const after = html.slice(insertion)
  return (article?: Article, image?: string) => before + metadataTags(site, article, image).join('\n') + after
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
