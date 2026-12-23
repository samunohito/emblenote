import { type RefObject, useEffect, useRef } from 'react'
import { ArticlePage } from './article-page.js'
import { BlogProvider, useBlog } from './blog-provider.js'
import { cx } from './class-names.js'
import { PostListPage } from './post-list-page.js'
import type { BlogProps } from './types.js'
import { usePagination } from './use-pagination.js'

export function Blog(props: BlogProps) {
  return (
    <BlogProvider {...props}>
      <BlogView />
    </BlogProvider>
  )
}

function BlogView() {
  const { options, current, results } = useBlog()
  const root = useRef<HTMLDivElement>(null)
  // 記事から一覧に戻ったときに同じページを開けるよう、一覧ではなくここで保持する。
  const pagination = usePagination(results, options.pageSize)
  useScrollToHash(root)

  return (
    <div ref={root} className={cx('vb-root', options.classNames?.root)}>
      {current ? <ArticlePage /> : <PostListPage pagination={pagination} />}
    </div>
  )
}

/** 本文は後から描画されるため、URLのハッシュが指す見出しへ自前で移動する。 */
function useScrollToHash(root: RefObject<HTMLElement | null>) {
  const { post, active } = useBlog()
  useEffect(() => {
    if (!post || !active || !location.hash) return
    const anchor = document.getElementById(location.hash.slice(1))
    if (anchor && root.current?.contains(anchor)) anchor.scrollIntoView?.()
  }, [post, active, root])
}
