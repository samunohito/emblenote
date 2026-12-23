import { type RefObject, useEffect } from 'react'
import type { Article, Post } from '../core/types.js'
import { useBlog, useBlogPost } from './blog-provider.js'
import { MarkdownBody } from './markdown-body.js'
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
  useScrollToHash(root, post)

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
      <ArticleView post={post} />
    </>
  )
}

/** 本文は後から描画されるため、URLのハッシュが指す見出しへ自前で移動する。 */
function useScrollToHash(root: RefObject<HTMLElement | null>, post?: Article) {
  useEffect(() => {
    if (!post || !location.hash) return
    const anchor = document.getElementById(location.hash.slice(1))
    if (anchor && root.current?.contains(anchor)) anchor.scrollIntoView?.()
  }, [post, root])
}

function BackToList() {
  const { link } = useBlog()
  return <a {...link()}>{useView().labels.list}</a>
}

function ArticleView({ post }: { post: Article }) {
  const { headingLevel, markdown } = useView()
  return (
    <Slot name="Article" as="article" post={post}>
      <Slot name="ArticleHeader" as="header" post={post}>
        <PostDate post={post} />
        <Slot name="ArticleTitle" as={`h${headingLevel}`} post={post}>
          {post.title}
        </Slot>
      </Slot>
      {post.headings.length > 0 && <TableOfContents post={post} />}
      <MarkdownBody article={post} headingLevel={headingLevel} options={markdown} />
      <ArticleFooter post={post} />
    </Slot>
  )
}

function TableOfContents({ post }: { post: Article }) {
  const { labels } = useView()
  return (
    <Slot name="TableOfContents" as="nav" aria-label={labels.toc} post={post}>
      <details>
        <summary>{labels.toc}</summary>
        {post.headings.map((heading) => (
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
