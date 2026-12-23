import type { Article, Post, SearchEntry } from './types.js'

/** 公開時刻の降順。同時刻ならスラッグの昇順。 */
export const sortPosts = (a: Post, b: Post) => b.publishedAt - a.publishedAt || a.slug.localeCompare(b.slug)

/** 記事から本文関連の情報を除き、一覧用のデータにする。 */
export function toPost({ body, headings, players, ...post }: Article): Post {
  return post
}

export function toSearchEntry({ slug, title, category, tags, body }: Article): SearchEntry {
  return { slug, text: [title, category, ...tags, body].join(' ') }
}
