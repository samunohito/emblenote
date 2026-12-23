import { useState } from 'react'
import type { Post } from '../core/types.js'

export type PaginationState = ReturnType<typeof usePagination>

export function usePagination(posts: Post[], pageSize = 10) {
  const [requestedPage, setPage] = useState(1)
  const size = Math.max(1, pageSize)
  const pages = Math.ceil(posts.length / size)
  // 絞り込みで総ページ数が減っても、範囲外のページを表示しない。
  const page = Math.min(requestedPage, pages || 1)
  return { page, pages, setPage, visiblePosts: posts.slice((page - 1) * size, page * size) }
}
