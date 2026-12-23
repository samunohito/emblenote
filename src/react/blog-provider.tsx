import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { articleDataPath } from '../core/paths.js'
import type { Article, Post } from '../core/types.js'
import { type JsonState, useJson } from './use-json.js'
import { NO_POSTS, usePostList } from './use-post-list.js'
import { type BlogRouter, useRoute } from './use-route.js'

// Viteプラグインがビルド時に basePath へ置き換える。プラグインを通さない環境では未定義。
declare const __EMBLENOTE_BASE__: string
const defaultBasePath = typeof __EMBLENOTE_BASE__ === 'string' ? __EMBLENOTE_BASE__ : '/blog'

/** 子コンポーネントで共有する記事データ、ルーティング、ページ送りの設定。 */
export type BlogDataProps = {
  /** 記事データとページの基点パス。既定はViteプラグインの `basePath`。プラグインを使わない場合は `/blog`。 */
  basePath?: string
  /** ホストのルーターを使う場合に指定する。省略するとブラウザの履歴を使い、`Blog` では移動後のフォーカスも管理する。 */
  router?: BlogRouter
  /** データを取得するか。既定は `true`。非表示のタブなどでは `false` にして取得を止められる。 */
  active?: boolean
  /** 一覧の1ページあたりの件数。既定は10件。`Infinity` で全件を1ページに表示する。 */
  pageSize?: number
}

/** 独自のUIをブログのデータと接続するための設定。 */
export type BlogProviderProps = BlogDataProps & {
  /** ブログのフックを利用できる範囲。 */
  children: ReactNode
}

type BlogState = ReturnType<typeof useRoute> & {
  basePath: string
  active: boolean
  index: JsonState<Post[]>
  list: ReturnType<typeof usePostList>
  /** 表示中の記事。複数の部品で使っても取得が1回で済み、再訪時にすぐ表示できるよう、ここで持つ。 */
  currentPost: ReturnType<typeof useArticle>
}

const BlogContext = createContext<BlogState | null>(null)

/** 独自のUIで `useBlog`、`useBlogList`、`useBlogPost` を使えるようにする。標準UIは描画しない。 */
export function BlogProvider(props: BlogProviderProps) {
  const { basePath = defaultBasePath, router, active = true, pageSize, children } = props
  const route = useRoute(basePath, router)
  const index = useJson<Post[]>(active ? `${basePath}/posts.json` : undefined)
  const list = usePostList({ basePath, active, pageSize, index })
  const currentPost = useArticle(basePath, index, route.slug)
  const state = { ...route, basePath, active, index, list, currentPost }
  return <BlogContext.Provider value={state}>{children}</BlogContext.Provider>
}

function useArticle(basePath: string, index: JsonState<Post[]>, slug?: string) {
  const isListed = index.data?.some((post) => post.slug === slug)
  const article = useJson<Article>(slug && isListed ? `${basePath}/${articleDataPath(slug)}` : undefined)

  // 前回の一覧にないだけなら、その後に公開された記事かもしれない。
  const isNotFound = !!slug && !!index.data && !index.stale && !isListed
  // 利用者が effect の依存に含められるよう、描画のたびに作り直さない。
  const notFoundError = useMemo(() => (isNotFound ? new Error('404') : undefined), [isNotFound])
  const error = index.error ?? article.error ?? notFoundError
  return { post: article.data, error, loading: !!slug && !error && !article.data, stale: !!article.stale }
}

function useBlogState() {
  const state = useContext(BlogContext)
  if (!state) throw Error('Missing BlogProvider')
  return state
}

/**
 * `BlogProvider` 内で現在のページと全記事の一覧を取得する。
 * 一覧ページでは `slug` は `undefined`。`posts` は絞り込み前の全記事で、取得前は空配列になる。
 * `link(post)` は記事、`link()` は一覧へのリンクに使う `href` と `onClick` を返す。
 *
 * @example
 * ```tsx
 * function BackToList() {
 *   const { link } = useBlog()
 *   return <a {...link()}>記事一覧へ</a>
 * }
 * ```
 */
export function useBlog() {
  const { basePath, slug, link, active, index } = useBlogState()
  return { basePath, slug, link, active, posts: index.data ?? NO_POSTS }
}

/**
 * `BlogProvider` 内で記事の検索・絞り込み・ページ送りを操作する。
 * `results` は条件に合う全記事、`visiblePosts` はそのうち現在のページに表示する記事。
 * 検索語・カテゴリ・タグを変更すると1ページ目に戻る。各条件は空文字で解除できる。
 */
export function useBlogList() {
  return useBlogState().list
}

/**
 * `BlogProvider` 内で本文を含む記事を取得する。
 * 再取得中に前回の `post` を返している間は `stale` が `true` になる。
 *
 * @param slug - 記事URLに使う `post.slug` を指定する。省略すると表示中の記事が対象になり、一覧では `post` は `undefined`。
 */
export function useBlogPost(slug?: string) {
  const { basePath, index, currentPost } = useBlogState()
  // 指定された記事が表示中でも、別に取得する。取得元を切り替えると、その間だけ記事が消えてしまう。
  const pinnedPost = useArticle(basePath, index, slug)
  return slug ? pinnedPost : currentPost
}
