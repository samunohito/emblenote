import { useRef } from 'react'
import type { Article, Post } from '../core/types.js'
import { ArticlePage } from './article-page.js'
import { BlogProvider, type BlogProviderProps, useBlog } from './blog-provider.js'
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
      <BlogView {...viewProps} />
    </BlogProvider>
  )
}

function BlogView({
  headingLevel = 1,
  locale,
  labels,
  formatDate,
  onPostView,
  components = {},
  classNames = {},
  markdown,
}: BlogViewProps) {
  const { basePath, slug } = useBlog()
  const root = useRef<HTMLDivElement>(null)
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
      <div ref={root} className={cx('vb-root', classNames.root)}>
        {/* 閲覧の通知は訪問ごとに行うので、記事が変わったらページごと作り直す。 */}
        {slug ? <ArticlePage key={`${basePath}/${slug}`} root={root} onPostView={onPostView} /> : <PostListPage />}
      </div>
    </ViewProvider>
  )
}
