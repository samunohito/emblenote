import { useMemo, useState } from 'react'
import type { Post, SearchEntry } from '../core/types.js'
import { matches } from './matches.js'
import { type JsonState, useJson } from './use-json.js'

type PostListOptions = {
  basePath: string
  active: boolean
  pageSize?: number
  /** posts.json の取得状況 */
  index: JsonState<Post[]>
}

/** 読み込み中も同じ参照を返すための空の一覧 */
export const NO_POSTS: Post[] = []

const INITIAL_CONDITIONS = { query: '', category: '', tag: '', page: 1 }

/** 一覧の検索・絞り込み・ページ送り。条件を変えると1ページ目に戻る。 */
export function usePostList({ basePath, active, pageSize = 10, index }: PostListOptions) {
  // basePath が変われば別のブログなので、前の条件を引き継がない。
  // 元の basePath に戻ったときも前回と区別できるよう、文字列ではなくオブジェクトで見分ける。
  const blog = useMemo(() => ({ basePath }), [basePath])
  const [state, setState] = useState({ blog, ...INITIAL_CONDITIONS })
  if (state.blog !== blog) setState({ blog, ...INITIAL_CONDITIONS })
  const { query, category, tag } = state

  // 利用者が effect で外部の状態と同期できるよう、同じブログの間は設定関数の参照を保ち、同じ値なら更新しない。
  const setters = useMemo(() => {
    const update = (changes: Partial<typeof INITIAL_CONDITIONS>) =>
      setState((current) => {
        const isSame = Object.entries(changes).every(([key, value]) => current[key as keyof typeof changes] === value)
        // 前のブログの設定関数が遅れて呼ばれても、今のブログの条件は変えない。
        return isSame || current.blog !== blog ? current : { ...current, page: 1, ...changes }
      })
    return {
      setQuery: (query: string) => update({ query }),
      setCategory: (category: string) => update({ category }),
      setTag: (tag: string) => update({ tag }),
      setPage: (page: number) => update({ page: toInteger(page) }),
    }
  }, [blog])

  // 一覧の内容も effect の依存に含められるよう、入力が変わるまで同じ配列を返す。
  const posts = index.data ?? NO_POSTS
  const isSearching = query.trim() !== ''
  // 検索用データは本文を含み大きいので、検索を始めてから取得する。
  const searchIndex = useJson<SearchEntry[]>(active && isSearching ? `${basePath}/search.json` : undefined)
  // 全記事の本文を調べるため、ページ送りなどの再描画ではやり直さない。
  const foundSlugs = useMemo(
    () => new Set(searchIndex.data?.filter(({ text }) => matches(text, query)).map(({ slug }) => slug)),
    [searchIndex.data, query],
  )
  const results = useMemo(
    () =>
      posts.filter(
        (post) =>
          (!category || post.category === category) &&
          (!tag || post.tags.includes(tag)) &&
          (!isSearching || foundSlugs.has(post.slug)),
      ),
    [posts, category, tag, isSearching, foundSlugs],
  )
  // 選択中のものは、記事がなくなっても解除できるように残す。
  const categories = useMemo(() => unique([...posts.map((post) => post.category), category]), [posts, category])
  const tags = useMemo(() => unique([...posts.flatMap((post) => post.tags), tag]), [posts, tag])

  // 無限大を渡すと全件を1ページに収められるよう、件数を上限にする。
  const size = Math.min(Math.max(1, toInteger(pageSize)), results.length || 1)
  const pages = Math.ceil(results.length / size)
  // 総ページ数が減ったときや範囲外を指定されたときも、表示できるページに収める。
  const page = Math.max(1, Math.min(state.page, pages))
  const visiblePosts = useMemo(() => results.slice((page - 1) * size, page * size), [results, page, size])

  const error = index.error ?? searchIndex.error
  const isReady = index.data && (!isSearching || searchIndex.data)
  return {
    ...setters,
    query,
    /** 空白だけの query では検索しない。 */
    isSearching,
    category,
    categories,
    tag,
    tags,
    /** 条件に合う全ての記事 */
    results,
    /** results のうち、現在のページに表示する記事 */
    visiblePosts,
    page,
    pages,
    loading: !error && !isReady,
    error,
  }
}

/** 小数は切り捨て、NaN は1とみなす。 */
function toInteger(value: number) {
  return Math.trunc(value) || 1
}

/** 重複と空の値を除く。 */
function unique(values: (string | undefined)[]) {
  return [...new Set(values)].filter((value) => !!value) as string[]
}
