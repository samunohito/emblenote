import { escapeHtml } from './escape-html.js'
import type { Post, Site } from './types.js'

/** RSSを生成する。下書きと予約中の記事は含めない。 */
export function feed(site: Site, posts: Post[]) {
  const title = escapeHtml(site.title)
  const blogUrl = escapeHtml(site.siteUrl + site.basePath)
  const items = posts.filter((post) => post.status === 'published').map((post) => feedItem(blogUrl, post))

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0"><channel>',
    `<title>${title}</title>`,
    `<link>${blogUrl}</link>`,
    `<description>${title}</description>`,
    ...items,
    '</channel></rss>',
  ].join('')
}

function feedItem(blogUrl: string, post: Post) {
  return [
    '<item>',
    `<title>${escapeHtml(post.title)}</title>`,
    `<link>${blogUrl}/${post.slug}</link>`,
    `<guid isPermaLink="false">${escapeHtml(post.id)}</guid>`,
    `<description>${escapeHtml(post.description)}</description>`,
    `<pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>`,
    '</item>',
  ].join('')
}
