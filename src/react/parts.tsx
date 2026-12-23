import type { Post } from '../core/types.js'
import { Slot, useView } from './view.js'

// 一覧と記事の両方で使う小さな部品。

export function PostDate({ post }: { post: Post }) {
  const { formatDate, labels } = useView()
  return (
    <Slot name="PostDate" as="span" post={post}>
      <time dateTime={post.date}>{formatDate?.(post) ?? post.date}</time>{' '}
      {post.status === 'published' ? null : labels[post.status]}
    </Slot>
  )
}

export function LoadingMessage() {
  return <Slot name="Loading">{useView().labels.loading}</Slot>
}

export function ErrorMessage({ error }: { error: Error }) {
  return (
    <Slot name="Error" error={error}>
      {useView().labels.error}
    </Slot>
  )
}
