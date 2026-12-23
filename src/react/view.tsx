import { type ComponentType, createContext, type ReactNode, useContext } from 'react'
import type { Article, Post } from '../core/types.js'
import { cx } from './class-names.js'
import type { Labels } from './labels.js'
import type { MarkdownOptions } from './markdown-body.js'
import type { LinkProps } from './use-route.js'

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6

type BaseProps = { className?: string; 'aria-label'?: string; children?: ReactNode }
type ArticleProps = BaseProps & { post: Article }
type FilterProps = BaseProps & { value: string; selected: boolean; onClick: () => void }

/** 利用者が差し替えられる画面部品と、その props */
type Slots = {
  Article: ArticleProps
  ArticleHeader: ArticleProps
  ArticleTitle: ArticleProps
  ArticleFooter: ArticleProps
  TableOfContents: ArticleProps
  PostList: BaseProps & { posts: Post[] }
  PostCard: BaseProps & LinkProps & { post: Post }
  PostDate: BaseProps & { post: Post }
  Category: FilterProps
  Tag: FilterProps
  TagList: BaseProps
  SearchInput: BaseProps & { value: string; onChange: (value: string) => void }
  SearchResults: BaseProps & { posts: Post[] }
  Pagination: BaseProps & { page: number; pages: number; onPageChange: (page: number) => void }
  Loading: BaseProps
  Empty: BaseProps
  Error: BaseProps & { error: Error }
}

export type BlogComponents = { [K in keyof Slots]?: ComponentType<Slots[K]> }

/** キーは先頭を小文字にした部品名。root はブログ全体を指す。 */
export type BlogClassNames = Partial<Record<Uncapitalize<keyof Slots> | 'root', string>>

type ViewOptions = {
  headingLevel: HeadingLevel
  labels: Labels
  formatDate?: (post: Post) => string
  components: BlogComponents
  classNames: BlogClassNames
  markdown?: MarkdownOptions
}

const ViewContext = createContext<ViewOptions | null>(null)

export const ViewProvider = ViewContext.Provider

export function useView() {
  const view = useContext(ViewContext)
  if (!view) throw Error('Missing ViewProvider')
  return view
}

type SlotProps<K extends keyof Slots> = Omit<Slots[K], 'className'> & {
  name: K
  /** 差し替えがないときに使うタグ */
  as?: 'div' | 'span' | 'article' | 'header' | 'footer' | 'nav' | `h${HeadingLevel}`
}

/**
 * 利用者が差し替えられる部品。
 * components に同名の部品があれば全ての props を渡し、なければ children をタグで包む。
 */
export function Slot<K extends keyof Slots>({ name, as: Tag = 'div', children, ...props }: SlotProps<K>) {
  const { components, classNames } = useView()
  const classKey = uncapitalize(name)
  const className = cx(`en-${classKey}`, classNames[classKey])

  const Custom = components[name] as ComponentType<BaseProps> | undefined
  if (Custom) {
    return (
      <Custom {...props} className={className}>
        {children}
      </Custom>
    )
  }
  return (
    <Tag className={className} aria-label={(props as BaseProps)['aria-label']}>
      {children}
    </Tag>
  )
}

function uncapitalize<T extends string>(text: T) {
  return (text[0].toLowerCase() + text.slice(1)) as Uncapitalize<T>
}
