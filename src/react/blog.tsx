import { useLayoutEffect, useRef } from 'react'
import type { Article, Post } from '../core/types.js'
import { ArticlePage } from './article-page.js'
import { BlogProvider, type BlogProviderProps, useBlog, useBlogPost } from './blog-provider.js'
import { cx } from './class-names.js'
import { type Labels, type Locale, resolveLabels } from './labels.js'
import type { MarkdownOptions } from './markdown-body.js'
import { PostListPage } from './post-list-page.js'
import { type BlogClassNames, type BlogComponents, type HeadingLevel, ViewProvider } from './view.js'

type BlogViewProps = {
  headingLevel?: HeadingLevel
  locale?: Locale
  labels?: Partial<Labels>
  formatDate?: (post: Post) => string
  /** 公開済みの記事が表示されたときに、1回の訪問につき1度呼ばれる。 */
  onPostView?: (post: Article) => void
  /** 画面部品の差し替え */
  components?: BlogComponents
  classNames?: BlogClassNames
  /** 本文のタグの差し替えとクラス名。描画のたびに作り直すと本文も作り直されるので、外で定義する。 */
  markdown?: MarkdownOptions
}

export type BlogProps = Omit<BlogProviderProps, 'children'> & BlogViewProps

export function Blog({ basePath, router, active, pageSize, ...viewProps }: BlogProps) {
  return (
    <BlogProvider basePath={basePath} router={router} active={active} pageSize={pageSize}>
      <BlogView {...viewProps} manageFocus={!router} />
    </BlogProvider>
  )
}

function BlogView({
  manageFocus,
  headingLevel = 1,
  locale,
  labels,
  formatDate,
  onPostView,
  components = {},
  classNames = {},
  markdown,
}: BlogViewProps & { manageFocus: boolean }) {
  const { basePath, slug } = useBlog()
  const { root, ...focusHandlers } = usePageFocus(manageFocus)
  const view = {
    headingLevel,
    labels: resolveLabels(locale, labels),
    formatDate,
    components,
    classNames,
    markdown,
  }
  return (
    <ViewProvider value={view}>
      <div ref={root} {...focusHandlers} className={cx('en-root', classNames.root)}>
        {/* 閲覧の通知は訪問ごとに行うので、記事が変わったらページごと作り直す。 */}
        {slug ? <ArticlePage key={`${basePath}/${slug}`} root={root} onPostView={onPostView} /> : <PostListPage />}
      </div>
    </ViewProvider>
  )
}

/** 内蔵ルーターで操作中だったブログだけ、移動後のフォーカスを引き継ぐ。 */
function usePageFocus(enabled: boolean) {
  const { slug, active } = useBlog()
  const { loading } = useBlogPost()
  const root = useRef<HTMLDivElement>(null)
  const previous = useRef(slug)
  const focused = useRef<HTMLElement | null>(null)
  const pending = useRef(false)
  const returnTo = useRef<string | undefined>(undefined)

  useLayoutEffect(() => {
    if (previous.current !== slug) {
      const element = focused.current
      if (!previous.current) returnTo.current = element?.closest('a')?.getAttribute('href') ?? undefined
      previous.current = slug
      // 取得が終わる前に「戻る」を押した場合にも、移動元を覚えておく。
      if (element) pending.current = !element.isConnected
      focused.current = null
    }
    if (!pending.current) return
    if (enabled && active && loading) return
    pending.current = false
    // 読み込み中にホストへフォーカスが移った場合は横取りしない。
    if (!enabled || !active || !root.current || document.activeElement !== document.body) return

    const container = root.current
    const link =
      !slug && Array.from(container.querySelectorAll('a')).find((a) => a.getAttribute('href') === returnTo.current)
    const target =
      link ||
      container.querySelector<HTMLElement>('.en-articleTitle, h1, h2, h3, h4, h5, h6') ||
      container.querySelector('a')
    if (!target) return
    if (!target.hasAttribute('tabindex') && target.tabIndex < 0) target.tabIndex = -1
    target.focus()
  }, [enabled, active, slug, loading])

  return {
    root,
    onFocusCapture(event: React.FocusEvent<HTMLDivElement>) {
      focused.current = event.target
    },
    onBlurCapture(event: React.FocusEvent<HTMLDivElement>) {
      // フォーカス先がある場合は、画面の切り替えでリンクが消えた場合と区別する。
      if (event.relatedTarget) focused.current = null
    },
  }
}
