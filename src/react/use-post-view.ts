import { useEffect, useRef } from 'react'
import type { Article } from '../core/types.js'
import type { BlogProps } from './types.js'

type PostViewOptions = Pick<BlogProps, 'onPostView'> & { post?: Article; current: string; active: boolean }

/** 公開済みの記事が表示されたら、1回の訪問につき1度だけ通知する。 */
export function usePostView({ post, current, active, onPostView }: PostViewOptions) {
  const notifiedId = useRef<string | undefined>(undefined)

  useEffect(() => {
    // 一覧に戻るか非表示になったら訪問が終わったとみなし、次に開いたときは改めて通知する。
    if (!active || !current) notifiedId.current = undefined
    if (!active || !post || post.draft || post.scheduled) return
    if (notifiedId.current === post.id) return
    notifiedId.current = post.id
    onPostView?.(post)
  }, [post, active, current, onPostView])
}
