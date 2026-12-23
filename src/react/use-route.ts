import { type MouseEvent, useSyncExternalStore } from 'react'
import { readSlug } from '../core/paths.js'
import type { Post } from '../core/types.js'

/** ホスト側のルーターとの接続 */
export type BlogRouter = {
  /** 現在のURLのパス。basePath を含む。 */
  pathname: string
  navigate: (path: string) => void
}

export type LinkProps = { href: string; onClick: (event: MouseEvent<HTMLAnchorElement>) => void }

/** 表示中の記事のスラッグ（一覧なら undefined）を管理する。router がなければ自分でURLを読み書きする。 */
export function useRoute(basePath: string, router?: BlogRouter) {
  const browserRouter = useBrowserRouter()
  const activeRouter = router ?? browserRouter

  /** 記事へのリンクの props を作る。post を省略すると一覧へのリンクになる。 */
  function link(post?: Post): LinkProps {
    const href = post ? `${basePath}/${post.slug}` : basePath
    return {
      href,
      onClick(event) {
        if (!isPlainClick(event)) return
        event.preventDefault()
        activeRouter.navigate(href)
      },
    }
  }

  return { slug: readSlug(basePath, activeRouter.pathname) || undefined, link }
}

function useBrowserRouter(): BlogRouter {
  // サーバーではURLが分からないため、一覧として描画する。
  const pathname = useSyncExternalStore(
    subscribeToHistory,
    () => location.pathname,
    () => '',
  )
  return {
    pathname,
    navigate(path) {
      history.pushState(null, '', path)
      // pushState は popstate を発火しない。ホストのルーターには通知せず、内蔵ルーターだけを同期する。
      for (const notify of subscribers) notify()
    },
  }
}

const subscribers = new Set<() => void>()

function subscribeToHistory(onChange: () => void) {
  subscribers.add(onChange)
  window.addEventListener('popstate', onChange)
  return () => {
    subscribers.delete(onChange)
    window.removeEventListener('popstate', onChange)
  }
}

/** 新しいタブで開く操作やリンク、ダウンロードなどはブラウザに任せる。 */
function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  const { target } = event.currentTarget
  if ((target && target !== '_self') || event.currentTarget.hasAttribute('download')) return false
  const hasModifier = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
  return !event.defaultPrevented && event.button === 0 && !hasModifier
}
