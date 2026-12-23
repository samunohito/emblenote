import type { ComponentType, JSX, MouseEvent, ReactNode } from 'react'
import type { Components } from 'react-markdown'
import type { Article, Post } from '../core/types.js'
import type { Labels, Locale } from './labels.js'

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6
export type HeadingTag = `h${HeadingLevel}`

export type LinkProps = { href: string; onClick: (event: MouseEvent<HTMLAnchorElement>) => void }

export type SlotBaseProps = { className?: string; children?: ReactNode }
type ArticleSlotProps = SlotBaseProps & { post: Article }
type FilterSlotProps = SlotBaseProps & { value: string; onClick: () => void }

/** 利用者が components で差し替えられる部品と、その props */
export type Slots = {
  Article: ArticleSlotProps
  ArticleHeader: ArticleSlotProps
  ArticleTitle: ArticleSlotProps
  ArticleFooter: ArticleSlotProps
  TableOfContents: ArticleSlotProps
  PostList: SlotBaseProps & { posts: Post[] }
  PostCard: SlotBaseProps & LinkProps & { post: Post }
  PostDate: SlotBaseProps & { post: Post }
  Category: FilterSlotProps
  Tag: FilterSlotProps
  TagList: SlotBaseProps
  SearchInput: SlotBaseProps & { value: string; search: (value: string) => void }
  SearchResults: SlotBaseProps & { posts: Post[] }
  Pagination: SlotBaseProps & { page: number; pages: number; setPage: (page: number) => void }
  Loading: SlotBaseProps
  Empty: SlotBaseProps
  Error: SlotBaseProps & { error: Error }
}

/** Markdownのタグと Slots の部品をまとめて差し替える。 */
export type BlogComponents = Components & { [K in keyof Slots]?: ComponentType<Slots[K]> }

/** キーはHTMLのタグ名、先頭を小文字にした Slots の名前、または全体を指す root。 */
export type BlogClassNames = Partial<Record<keyof JSX.IntrinsicElements | Uncapitalize<keyof Slots> | 'root', string>>

export type BlogProps = {
  basePath?: string
  /** 表示する記事のスラッグ。空文字なら一覧。省略時はURLから判断する。 */
  postId?: string
  onNavigate?: (path: string) => void
  /** 非表示のタブなどで false にすると、一覧の取得と閲覧の通知を止める。 */
  active?: boolean
  pageSize?: number
  headingLevel?: HeadingLevel
  locale?: Locale
  labels?: Partial<Labels>
  formatDate?: (post: Post) => string
  onPostView?: (post: Article) => void
  components?: BlogComponents
  classNames?: BlogClassNames
}
