import { createContext, type ReactNode, useContext } from 'react'
import { articleDataPath } from '../core/asset-paths.js'
import type { Article } from '../core/types.js'
import type { BlogProps } from './types.js'
import { type BlogModel, useBlogModel } from './use-blog-model.js'
import { useJson } from './use-json.js'

const BlogContext = createContext<BlogModel | null>(null)

export function BlogProvider({ children, ...props }: BlogProps & { children: ReactNode }) {
  return <BlogContext.Provider value={useBlogModel(props)}>{children}</BlogContext.Provider>
}

export function useBlog() {
  const model = useContext(BlogContext)
  if (!model) throw Error('Missing BlogProvider')
  return model
}

export function useBlogSearch() {
  const { query, search, results, loading, error } = useBlog()
  return { query, search, results, loading, error }
}

/** 記事を取得する。id を省略すると表示中の記事を返す。 */
export function useBlogPost(id?: string) {
  const { base, posts, post, loading, error, active } = useBlog()
  const isCurrentPost = post?.id === id
  const item = posts.find((post) => post.id === id) ?? posts.find((post) => post.slug === id)
  const article = useJson<Article>(
    active && item && !isCurrentPost ? `${base}/${articleDataPath(item.slug)}` : undefined,
  )
  if (!id || isCurrentPost) return { post, loading, error }

  const notFound = !loading && !item
  const failure = article.error ?? error ?? (notFound ? new Error('404') : undefined)
  return { post: article.data, error: failure, loading: !failure && !article.data }
}
