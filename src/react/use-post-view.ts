import { useEffect, useRef } from 'react'
import type { Article } from '../core/types.js'

/**
 * 公開済みの記事が表示されたら、1度だけ通知する。
 * 再び表示されると記事を取得し直して別のオブジェクトになるので、同じ記事でも改めて通知する。
 */
export function usePostView(post: Article | undefined, onPostView?: (post: Article) => void) {
  const notifiedPost = useRef<Article>(undefined)

  useEffect(() => {
    if (!onPostView || post?.status !== 'published' || notifiedPost.current === post) return
    notifiedPost.current = post
    onPostView(post)
  }, [post, onPostView])
}
