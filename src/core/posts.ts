import type { Article, Post } from './types.js'

/** 公開時刻の降順。同時刻ならスラッグの昇順。 */
export const sortPosts = (a: Post, b: Post) => b.time - a.time || a.slug.localeCompare(b.slug)

/** 記事から本文関連の情報を除き、一覧用のデータにする。 */
export function toPost({ body, headings, players, ...post }: Article): Post {
  return post
}
