import type { Post } from '../core/types.js'
import { useBlog } from './blog-provider.js'
import { type Labels, resolveLabels } from './labels.js'
import { Slot } from './slot.js'

// 一覧と記事の両方で使う小さな部品。

export function useLabels(): Labels {
  const { locale, labels } = useBlog().options
  return resolveLabels(locale, labels)
}

export function PostDate({ post }: { post: Post }) {
  const { formatDate } = useBlog().options
  const labels = useLabels()
  return (
    <Slot name="PostDate" as="span" post={post}>
      <time dateTime={post.date}>{formatDate?.(post) ?? post.date}</time>{' '}
      {post.draft ? labels.draft : post.scheduled ? labels.scheduled : null}
    </Slot>
  )
}

export function LoadingMessage() {
  return <Slot name="Loading">{useLabels().loading}</Slot>
}

export function ErrorMessage({ error }: { error: Error }) {
  return (
    <Slot name="Error" error={error}>
      {useLabels().error}
    </Slot>
  )
}
