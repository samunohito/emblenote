import { type ComponentProps, type ComponentType, createContext, type ReactNode, useContext } from 'react'
import type { Article, Post } from '../core/types.js'
import { cx } from './class-names.js'
import type { Labels } from './labels.js'
import type { MarkdownOptions } from './markdown-body.js'
import type { LinkProps } from './use-route.js'

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6

type BaseProps = {
  /** 標準の `en-*` クラスと `classNames` で追加したクラス。描画する要素に渡す。 */
  className?: string
  /** 目次などの領域名。差し替えた要素にも引き継ぐ。 */
  'aria-label'?: string
  /** 標準UIの内容。外側の要素だけを変える場合はそのまま描画する。 */
  children?: ReactNode
}
type ArticleProps = BaseProps & { post: Article }
type FilterProps = BaseProps & { value: string; selected: boolean; onClick: () => void }

/**
 * `Blog` の標準UIを部品ごとに差し替える。`children` には標準の内容が渡る。
 * 再描画のたびに部品の状態が失われないよう、差し替えるコンポーネントは描画関数の外で定義する。
 */
export type BlogComponents = {
  /** ヘッダー、目次、本文、フッターをまとめる記事全体。 */
  Article?: ComponentType<ArticleProps>
  /** 記事ページの日付とタイトルをまとめるヘッダー。 */
  ArticleHeader?: ComponentType<ArticleProps>
  /** 記事タイトル。差し替える場合はページの階層に合う見出しタグを選ぶ。 */
  ArticleTitle?: ComponentType<ArticleProps>
  /** 前後の記事へのリンクを含むフッター。 */
  ArticleFooter?: ComponentType<ArticleProps>
  /** 見出しがある記事の目次。IDの重複を避けるため、リンク先にはこの部品に渡された `post.headings` の `id` を使う。 */
  TableOfContents?: ComponentType<ArticleProps>
  /** 現在のページの記事一覧。`posts` にはこのページの分だけが渡る。 */
  PostList?: ComponentType<BaseProps & { posts: Post[] }>
  /**
   * 一覧の各記事。`children` には記事へのリンクが含まれるため、`a` 要素で囲まない。
   * リンクを自作する場合は、`href` と `onClick` を `a` 要素に渡し、`post.title` などを中に表示する。
   */
  PostCard?: ComponentType<BaseProps & LinkProps & { post: Post }>
  /** 一覧と記事ページの日付。`children` には整形済みの日付と、下書き・予約中の場合はその表示も含む。 */
  PostDate?: ComponentType<BaseProps & { post: Post }>
  /** カテゴリの絞り込み。選択中の項目で `onClick` を呼ぶと選択を解除する。 */
  Category?: ComponentType<FilterProps>
  /** タグの絞り込み。選択中の項目で `onClick` を呼ぶと選択を解除する。 */
  Tag?: ComponentType<FilterProps>
  /** 一覧のタグ絞り込みボタンをまとめる部分。 */
  TagList?: ComponentType<BaseProps>
  /** 一覧の検索欄。`onChange` には入力した文字列を渡す。 */
  SearchInput?: ComponentType<BaseProps & { value: string; onChange: (value: string) => void }>
  /** キーワード検索時に一覧を囲む部品。`posts` は全ページ分の検索結果。0件のときは `Empty` が表示される。 */
  SearchResults?: ComponentType<BaseProps & { posts: Post[] }>
  /** 2ページ以上あるときのページ送り。`page` と `onPageChange` のページ番号は1から始まる。 */
  Pagination?: ComponentType<BaseProps & { page: number; pages: number; onPageChange: (page: number) => void }>
  /** 一覧・検索結果や記事を読み込んでいる間の表示。 */
  Loading?: ComponentType<BaseProps>
  /** 記事がないときや検索・絞り込みの結果が0件のときの表示。 */
  Empty?: ComponentType<BaseProps>
  /** 一覧・検索結果や記事の取得に失敗したときの表示。 */
  Error?: ComponentType<BaseProps & { error: Error }>
}

// 部品ごとの説明が補完に出るよう、公開する側にキーを列挙し、内部用のpropsをそこから求める。
type Slots = { [K in keyof BlogComponents]-?: ComponentProps<NonNullable<BlogComponents[K]>> }

/** 標準UIに追加するクラス名。`PostCard` なら `postCard` のように部品名の先頭を小文字にする。ブログ全体は `root` で指定する。 */
export type BlogClassNames = Partial<Record<Uncapitalize<keyof BlogComponents> | 'root', string>>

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
