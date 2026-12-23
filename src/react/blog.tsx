import { useLayoutEffect, useRef } from 'react'
import type { Article, Post } from '../core/types.js'
import { ArticlePage } from './article-page.js'
import { type BlogDataProps, BlogProvider, useBlog, useBlogPost } from './blog-provider.js'
import { cx } from './class-names.js'
import { type Labels, type Locale, resolveLabels } from './labels.js'
import type { MarkdownOptions } from './markdown-body.js'
import { PostListPage } from './post-list-page.js'
import { type BlogClassNames, type BlogComponents, type HeadingLevel, ViewProvider } from './view.js'

type BlogViewProps = {
  /** 一覧と記事のタイトルの見出しレベル。既定は1。本文の見出しも同じ分だけ下げ、h6を上限とする。 */
  headingLevel?: HeadingLevel
  /** 標準UIの表示言語。既定は `ja`。日付の書式は `formatDate` で指定する。 */
  locale?: Locale
  /** `locale` の文言を項目ごとに上書きする。`resultCount` には絞り込み後の総件数が渡る。 */
  labels?: Partial<Labels>
  /** 一覧と記事ページに表示する日付を返す。省略すると `post.date`（YYYY-MM-DD）をそのまま表示する。 */
  formatDate?: (post: Post) => string
  /** 公開済みの記事を表示すると、訪問ごとに1度呼ばれる。再取得中に前回の内容を表示している間は通知しない。 */
  onPostView?: (post: Article) => void
  /** 標準UIの部品を名前ごとに差し替える。本文内のタグは `markdown.components` で指定する。 */
  components?: BlogComponents
  /** 標準の `en-*` クラスに追加するクラス名。`root` でブログ全体を指定する。 */
  classNames?: BlogClassNames
  /**
   * 本文のタグとクラス名の設定。設定が変わらない間は同じオブジェクトを再利用する。
   * 再描画のたびに作り直すと本文の部品が再マウントされ、独自部品の状態が失われたりプレイヤーが停止したりする。
   */
  markdown?: MarkdownOptions
}

/** `BlogProvider` と共通のデータ取得・ルーティング設定に、標準UIの表示設定を加えたもの。 */
export type BlogProps = BlogDataProps & BlogViewProps

/** URLに応じて記事一覧と記事ページを切り替える。画面全体を自作する場合は `BlogProvider` とフックを使う。 */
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
