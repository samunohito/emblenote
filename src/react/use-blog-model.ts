import { useState } from 'react'
import { articleDataPath } from '../core/asset-paths.js'
import { matches } from '../core/search.js'
import type { Article, Post, SearchEntry } from '../core/types.js'
import type { BlogProps } from './types.js'
import { useJson } from './use-json.js'
import { usePostView } from './use-post-view.js'
import { useRoute } from './use-route.js'

// Viteプラグインがビルド時に basePath へ置き換える。プラグインを通さない環境では未定義。
declare const __VITE_BLOG_BASE__: string
const defaultBase = typeof __VITE_BLOG_BASE__ === 'string' ? __VITE_BLOG_BASE__ : '/blog'

export type BlogModel = ReturnType<typeof useBlogModel>

/** ブログ全体の状態。useBlog() の戻り値として利用者にも公開される。 */
export function useBlogModel(options: BlogProps) {
  const { active = true, basePath: base = defaultBase, postId, onNavigate, onPostView } = options
  const { current, link } = useRoute({ base, postId, onNavigate })
  const [query, search] = useState('')
  const [category, setCategory] = useState('')
  const [tag, setTag] = useState('')
  const isSearching = query.trim() !== ''

  const list = useJson<Post[]>(active ? `${base}/posts.json` : undefined)
  const posts = list.data ?? []
  const selected = posts.find((post) => post.slug === current) ?? posts.find((post) => post.id === current)
  const article = useJson<Article>(selected && `${base}/${articleDataPath(selected.slug)}`)
  // 検索用データは本文を含み大きいので、検索を始めてから取得する。
  const searchIndex = useJson<SearchEntry[]>(active && isSearching ? `${base}/search.json` : undefined)

  const foundSlugs = new Set(searchIndex.data?.filter((entry) => matches(entry.text, query)).map((entry) => entry.slug))
  const results = posts.filter(
    (post) =>
      (!category || post.category === category) &&
      (!tag || post.tags.includes(tag)) &&
      (!isSearching || foundSlugs.has(post.slug)),
  )

  const notFound = current && list.data && !selected
  const error =
    list.error ??
    article.error ??
    (current ? undefined : searchIndex.error) ??
    (notFound ? new Error('404') : undefined)

  const isPageReady = current ? article.data : !isSearching || searchIndex.data
  const loading = !error && !(list.data && isPageReady)

  const post = article.data
  usePostView({ post, current, active, onPostView })

  return {
    options,
    active,
    base,
    current,
    link,
    posts,
    post,
    results,
    query,
    search,
    category,
    setCategory,
    categories: unique(posts.flatMap((post) => post.category || [])),
    tag,
    setTag,
    tags: unique(posts.flatMap((post) => post.tags)),
    loading,
    error,
  }
}

function unique(values: string[]) {
  return [...new Set(values)]
}
