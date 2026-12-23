import { type RefObject, useEffect, useLayoutEffect, useState } from 'react'
import type { Article, Post } from '../core/types.js'
import { useBlog, useBlogPost } from './blog-provider.js'
import { ArticleContent } from './markdown-body.js'
import { ErrorMessage, LoadingMessage, PostDate } from './parts.js'
import { usePostView } from './use-post-view.js'
import { Slot, useView } from './view.js'

type ArticlePageProps = {
  root: RefObject<HTMLElement | null>
  onPostView?: (post: Article) => void
}

export function ArticlePage({ root, onPostView }: ArticlePageProps) {
  const { post, error, stale } = useBlogPost()
  // 前回取得した記事は、変更されたり削除されたりしているかもしれないので、取得し直すまで通知しない。
  usePostView(stale ? undefined : post, onPostView)

  if (error) {
    return (
      <>
        <BackToList />
        <ErrorMessage error={error} />
      </>
    )
  }
  if (!post) return <LoadingMessage />
  return (
    <>
      <BackToList />
      <ArticleView post={post} root={root} />
    </>
  )
}

function BackToList() {
  const { link } = useBlog()
  return <a {...link()}>{useView().labels.list}</a>
}

function useHeadingIds(root: RefObject<HTMLElement | null>, post: Article) {
  const [ids, setIds] = useState<ReadonlyMap<string, string>>(() => new Map())
  useLayoutEffect(() => {
    const container = root.current
    if (!post.headings.length || !container) return
    // 既存のハッシュURLを保つため、ホストや別のブログと重複した見出しだけを変更する。
    const taken = new Set(
      Array.from(document.querySelectorAll('[id]'))
        .filter((node) => !container.contains(node))
        .map((node) => node.id),
    )
    const conflicts = post.headings.filter(({ id }) => taken.has(ids.get(id) ?? id))
    if (!conflicts.length) return
    // 同じ記事が同時に描画されても、各ブログが別々の候補を選ぶようにする。
    const position = Array.from(document.querySelectorAll('.en-root')).indexOf(container)
    const next = new Map(ids)
    for (const { id } of conflicts) {
      const base = `emblenote-${position + 1}-${id}`
      let candidate = base
      for (let i = 2; taken.has(candidate); i++) candidate = base + '-' + i
      next.set(id, candidate)
    }
    setIds(next)
  }, [post, root, ids])
  return ids
}

function ArticleView({ post, root }: { post: Article; root: RefObject<HTMLElement | null> }) {
  const ids = useHeadingIds(root, post)
  // 本文の取得とIDの確定が済むまで、ブラウザはハッシュの指す見出しへ移動できない。
  useEffect(() => {
    if (!location.hash) return
    const anchor = document.getElementById(location.hash.slice(1))
    if (anchor && root.current?.contains(anchor)) anchor.scrollIntoView?.()
  }, [post, root, ids])

  const { headingLevel, markdown } = useView()
  return (
    <Slot name="Article" as="article" post={post}>
      <Slot name="ArticleHeader" as="header" post={post}>
        <PostDate post={post} />
        <Slot name="ArticleTitle" as={`h${headingLevel}`} post={post}>
          {post.title}
        </Slot>
      </Slot>
      {post.headings.length > 0 && <TableOfContents post={post} ids={ids} />}
      <ArticleContent article={post} headingLevel={headingLevel} options={markdown} ids={ids} />
      <ArticleFooter post={post} />
    </Slot>
  )
}

function TableOfContents({ post, ids }: { post: Article; ids: ReadonlyMap<string, string> }) {
  // 差し替え部品でも post.headings から本文と一致するリンクを作れるようにする。
  const headings = ids.size
    ? post.headings.map((heading) => ({ ...heading, id: ids.get(heading.id) ?? heading.id }))
    : post.headings
  const { labels } = useView()
  return (
    <Slot name="TableOfContents" as="nav" aria-label={labels.toc} post={ids.size ? { ...post, headings } : post}>
      <details>
        <summary>{labels.toc}</summary>
        {headings.map((heading) => (
          <div key={heading.id}>
            <a href={`#${heading.id}`}>{heading.text}</a>
          </div>
        ))}
      </details>
    </Slot>
  )
}

function ArticleFooter({ post }: { post: Article }) {
  const { posts } = useBlog()
  const { labels } = useView()
  // posts は新しい順に並んでいる。
  const index = posts.findIndex(({ slug }) => slug === post.slug)
  return (
    <Slot name="ArticleFooter" as="footer" post={post}>
      <nav aria-label={labels.adjacent}>
        <AdjacentPostLink post={posts[index + 1]} />
        <AdjacentPostLink post={posts[index - 1]} />
      </nav>
    </Slot>
  )
}

function AdjacentPostLink({ post }: { post?: Post }) {
  const { link } = useBlog()
  return post && <a {...link(post)}>{post.title}</a>
}
