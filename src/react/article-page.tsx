import type { Article, Post } from '../core/types.js'
import { useBlog } from './blog-provider.js'
import { MarkdownBody } from './markdown-body.js'
import { ErrorMessage, LoadingMessage, PostDate, useLabels } from './parts.js'
import { Slot } from './slot.js'
import type { BlogClassNames, BlogComponents } from './types.js'

// MarkdownBody は props が変わらない限り再描画しない。未指定のときも毎回同じ値を渡す。
const NO_COMPONENTS: BlogComponents = {}
const NO_CLASS_NAMES: BlogClassNames = {}

export function ArticlePage() {
  const { post, error } = useBlog()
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

function BackToList() {
  const { link } = useBlog()
  return <a {...link()}>{useLabels().list}</a>
}

function ArticleView({ post }: { post: Article }) {
  const { components = NO_COMPONENTS, classNames = NO_CLASS_NAMES, headingLevel = 1 } = useBlog().options
  return (
    <Slot name="Article" as="article" post={post}>
      <Slot name="ArticleHeader" as="header" post={post}>
        <PostDate post={post} />
        <Slot name="ArticleTitle" as={`h${headingLevel}`} post={post}>
          {post.title}
        </Slot>
      </Slot>
      {post.headings.length > 0 && <TableOfContents post={post} />}
      <MarkdownBody article={post} components={components} classNames={classNames} headingLevel={headingLevel} />
      <ArticleFooter post={post} />
    </Slot>
  )
}

function TableOfContents({ post }: { post: Article }) {
  return (
    <Slot name="TableOfContents" as="nav" post={post}>
      <details>
        <summary>{useLabels().toc}</summary>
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
  // posts は新しい順に並んでいる。
  const index = posts.findIndex(({ slug }) => slug === post.slug)
  return (
    <Slot name="ArticleFooter" as="footer" post={post}>
      <nav>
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
