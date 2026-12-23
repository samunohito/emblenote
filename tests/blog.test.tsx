// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Article } from '../src/core/index.js'
import { Blog } from '../src/react/index.js'

const article: Article = {
  slug: 'post',
  id: 'fixed',
  title: 'Title',
  date: '2026-02-01',
  time: 0,
  tags: [],
  description: '',
  scheduled: false,
  draft: false,
  body: '## Title 2\n\nParagraph\n\n<script>alert(1)</script>',
  headings: [{ level: 2, text: 'Title 2', id: 'abc', line: 1 }],
  players: {},
}

function stubFetch(posts: unknown[]) {
  const fetcher = vi.fn(async (url: string) => Response.json(url.endsWith('posts.json') ? posts : article))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('クラス名・見出しID・独自コンポーネントを本文とタイトルに反映し、生HTMLは描画しない', async () => {
  stubFetch([article])
  const { container } = render(
    <Blog
      postId="post"
      headingLevel={2}
      classNames={{ h2: 'accent', articleTitle: 'big' }}
      components={{ h2: ({ node, ...props }) => <h3 {...props} /> }}
    />,
  )
  const heading = await screen.findByRole('heading', { level: 3 })
  expect(heading.className).toBe('accent')
  expect(heading.id).toBe('abc')
  expect(container.querySelector('h2')?.classList.contains('big')).toBe(true)
  expect(container.querySelector('script')).toBeNull()
})

test('閲覧の通知は1回の訪問につき1度だけ行う', async () => {
  stubFetch([article])
  const onPostView = vi.fn()
  const blog = (postId: string) => <Blog postId={postId} onPostView={onPostView} />

  const { rerender } = render(blog('post'))
  await screen.findByText('Paragraph')
  rerender(blog('post'))
  expect(onPostView).toHaveBeenCalledTimes(1)

  rerender(blog(''))
  rerender(blog('post'))
  await waitFor(() => expect(onPostView).toHaveBeenCalledTimes(2))
})

test('一覧はページ送りと絞り込みができ、本文は取得しない', async () => {
  const summary = { date: '2026-01-01', tags: [], category: 'Development' }
  const fetcher = stubFetch([
    { ...summary, slug: 'a', id: 'a', title: 'Post a', category: 'Music' },
    { ...summary, slug: 'b', id: 'b', title: 'Post b' },
    { ...summary, slug: 'c', id: 'c', title: 'Post c', tags: ['React'] },
  ])
  render(<Blog locale="en" pageSize={1} />)

  expect(await screen.findByText('Post a')).toBeTruthy()
  fireEvent.click(screen.getByText('Next'))
  expect(screen.getByText('Post b')).toBeTruthy()

  fireEvent.click(screen.getByText('React'))
  expect(screen.getByText('Post c')).toBeTruthy()
  fireEvent.click(screen.getByText('Music'))
  expect(screen.getByText('No posts')).toBeTruthy()

  expect(fetcher).toHaveBeenCalledTimes(1)
})
