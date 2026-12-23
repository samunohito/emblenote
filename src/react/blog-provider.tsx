import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { articleDataPath } from '../core/paths.js'
import type { Article, Post } from '../core/types.js'
import { type JsonState, useJson } from './use-json.js'
import { NO_POSTS, usePostList } from './use-post-list.js'
import { type BlogRouter, useRoute } from './use-route.js'

// Viteプラグインがビルド時に basePath へ置き換える。プラグインを通さない環境では未定義。
declare const __EMBLE_NOTE_BASE__: string
const defaultBasePath = typeof __EMBLE_NOTE_BASE__ === 'string' ? __EMBLE_NOTE_BASE__ : '/blog'

export type BlogProviderProps = {
  basePath?: string
  /** ホスト側でルーティングしている場合に渡す。省略時はブラウザの履歴を直接使う。 */
  router?: BlogRouter
  /** 非表示のタブなどで false にすると、データの取得を止める。 */
  active?: boolean
  pageSize?: number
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

/** ブログのデータと状態を配る。見た目には関わらない。 */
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

/** 表示中の記事のスラッグ（一覧なら undefined）、リンクの作成、全ての記事など。 */
export function useBlog() {
  const { basePath, slug, link, active, index } = useBlogState()
  return { basePath, slug, link, active, posts: index.data ?? NO_POSTS }
}

/** 一覧の検索・絞り込み・ページ送り。 */
export function useBlogList() {
  return useBlogState().list
}

/** 記事を本文も含めて取得する。slug を省略すると表示中の記事を返す。 */
export function useBlogPost(slug?: string) {
  const { basePath, index, currentPost } = useBlogState()
  // 指定された記事が表示中でも、別に取得する。取得元を切り替えると、その間だけ記事が消えてしまう。
  const pinnedPost = useArticle(basePath, index, slug)
  return slug ? pinnedPost : currentPost
}
