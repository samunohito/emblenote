import { type MouseEvent, useEffect, useState } from 'react'
import type { Post } from '../core/types.js'
import type { BlogProps, LinkProps } from './types.js'

type RouteOptions = Pick<BlogProps, 'postId' | 'onNavigate'> & { base: string }

/** 表示中の記事（一覧なら空文字）を管理する。postId が渡されていればそれを優先する。 */
export function useRoute({ base, postId, onNavigate }: RouteOptions) {
  const [path, setPath] = useState(() => postId ?? readSlug(base))

  useEffect(() => {
    if (postId !== undefined) return
    const syncWithUrl = () => setPath(readSlug(base))
    window.addEventListener('popstate', syncWithUrl)
    return () => window.removeEventListener('popstate', syncWithUrl)
  }, [postId, base])

  /** 記事へのリンクの props を作る。post を省略すると一覧へのリンクになる。 */
  function link(post?: Post): LinkProps {
    const href = post ? `${base}/${post.slug}` : base
    return {
      href,
      onClick(event) {
        if (!isPlainClick(event)) return
        event.preventDefault()
        if (onNavigate) onNavigate(href)
        else history.pushState(null, '', href)
        setPath(post?.slug ?? '')
      },
    }
  }

  return { current: postId ?? path, link }
}

function readSlug(base: string) {
  const { pathname } = location
  return pathname.startsWith(base + '/') ? pathname.slice(base.length + 1).replace(/\/$/, '') : ''
}

/** 新しいタブで開く操作などはブラウザに任せる。 */
function isPlainClick(event: MouseEvent) {
  const hasModifier = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
  return !event.defaultPrevented && event.button === 0 && !hasModifier
}
