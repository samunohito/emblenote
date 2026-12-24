// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Activity, useEffect, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import {
  type Article,
  ArticleBody,
  Blog,
  type BlogComponents,
  BlogProvider,
  type EmbedProps,
  type MarkdownOptions,
  useBlog,
  useBlogList,
  useBlogPost,
} from '../src/react/index.js'

const article: Article = {
  slug: 'post',
  id: 'fixed',
  title: 'Title',
  date: '2026-02-01',
  publishedAt: 0,
  status: 'published',
  tags: [],
  description: '',
  body: '## Title 2\n\nParagraph\n\n<script>alert(1)</script>',
  headings: [{ level: 2, text: 'Title 2', id: 'abc', line: 1 }],
  players: {},
}
const summary = { date: '2026-01-01', status: 'published', tags: [], category: 'Development' }
const posts = [
  { ...summary, slug: 'a', id: 'a', title: 'Post a', category: 'Music' },
  { ...summary, slug: 'b', id: 'b', title: 'Post b' },
  { ...summary, slug: 'c', id: 'c', title: 'Post c', tags: ['React'] },
]

function stubFetch(index: unknown[]) {
  const fetcher = vi.fn(async (url: string) => Response.json(url.endsWith('posts.json') ? index : article))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

function routerAt(pathname: string) {
  return { pathname, navigate: vi.fn() }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

test('クラス名・見出しID・独自コンポーネントを本文とタイトルに反映し、生HTMLは描画しない', async () => {
  stubFetch([article])
  const markdown: MarkdownOptions = {
    classNames: { h2: 'accent' },
    components: { h2: ({ node, ...props }) => <h3 {...props} /> },
  }
  const { container } = render(
    <Blog router={routerAt('/blog/post')} headingLevel={2} classNames={{ articleTitle: 'big' }} markdown={markdown} />,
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
  const blog = (pathname: string, active = true) => (
    <Blog router={routerAt(pathname)} active={active} onPostView={onPostView} />
  )

  const { rerender } = render(blog('/blog/post'))
  await screen.findByText('Paragraph')
  rerender(blog('/blog/post'))
  expect(onPostView).toHaveBeenCalledTimes(1)

  rerender(blog('/blog'))
  rerender(blog('/blog/post'))
  await waitFor(() => expect(onPostView).toHaveBeenCalledTimes(2))

  rerender(blog('/blog/missing'))
  await screen.findByText('記事を読み込めませんでした')
  rerender(blog('/blog/post'))
  await waitFor(() => expect(onPostView).toHaveBeenCalledTimes(3))

  rerender(blog('/blog/post', false))
  rerender(blog('/blog/post'))
  await waitFor(() => expect(onPostView).toHaveBeenCalledTimes(4))
})

test('再び表示したときは、取得し直した記事だけを通知する', async () => {
  stubFetch([article])
  const viewedIds: string[] = []
  const blog = (active: boolean) => (
    <Blog router={routerAt('/blog/post')} active={active} onPostView={({ id }) => viewedIds.push(id)} />
  )
  const { rerender } = render(blog(true))
  await waitFor(() => expect(viewedIds).toEqual(['fixed']))

  rerender(blog(false))
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(url.endsWith('posts.json') ? [{ ...article, id: 'new' }] : { ...article, id: 'new' }),
  )
  rerender(blog(true))
  await waitFor(() => expect(viewedIds.at(-1)).toBe('new'))
  expect(viewedIds).toEqual(['fixed', 'new'])

  // 削除された記事は、前回の内容が手元に残っていても通知しない。
  rerender(blog(false))
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('posts.json') ? Response.json([]) : new Response(null, { status: 404 }),
  )
  rerender(blog(true))
  await screen.findByText('記事を読み込めませんでした')
  expect(viewedIds).toEqual(['fixed', 'new'])
})

// Activity は、active を変えずに effect だけを止めて再開する。
test.each(['posts.json', 'post.json'])(
  'Activity で再び表示し、%s が先に届いても、新しい記事を通知する',
  async (first) => {
    stubFetch([article])
    const viewedIds: string[] = []
    const router = routerAt('/blog/post')
    const blog = <Blog router={router} onPostView={({ id }) => viewedIds.push(id)} />
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{blog}</Activity>
    const { rerender } = render(view('visible'))
    await waitFor(() => expect(viewedIds).toEqual(['fixed']))

    rerender(view('hidden'))
    const responses = new Map<string, () => void>()
    vi.stubGlobal('fetch', (url: string) => {
      const changed = { ...article, id: 'new' }
      const body = url.endsWith('posts.json') ? [changed] : changed
      return new Promise((done) => responses.set(url.split('/').at(-1)!, () => done(Response.json(body))))
    })
    rerender(view('visible'))
    const second = first === 'posts.json' ? 'post.json' : 'posts.json'
    for (const file of [first, second]) await act(async () => responses.get(file)!())
    await waitFor(() => expect(viewedIds).toEqual(['fixed', 'new']))
  },
)

test('Activity で再び表示すると、取得し直すまで stale になり、前回のエラーは返さない', async () => {
  stubFetch([article])
  const states: string[] = []
  function Probe() {
    const { post, error, stale } = useBlogPost()
    const missing = useBlogPost('missing')
    useEffect(() => {
      states.push(`${post?.id} ${stale} ${error} ${missing.error}`)
    })
    return null
  }
  const provider = (
    <BlogProvider router={routerAt('/blog/post')}>
      <Probe />
    </BlogProvider>
  )
  const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{provider}</Activity>
  const { rerender } = render(view('visible'))
  await waitFor(() => expect(states.at(-1)).toBe('fixed false undefined Error: 404'))

  rerender(view('hidden'))
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  states.length = 0
  rerender(view('visible'))
  expect(new Set(states)).toEqual(new Set(['fixed true undefined undefined']))
})

test('取得に失敗した記事を開き直すと、前回のエラーではなく読み込み中と表示する', async () => {
  const index = async () => Response.json([article])
  vi.stubGlobal('fetch', (url: string) =>
    url.endsWith('posts.json') ? index() : Promise.resolve(new Response(null, { status: 500 })),
  )
  const blog = (pathname: string) => <Blog router={routerAt(pathname)} />
  const { rerender } = render(blog('/blog/post'))
  await screen.findByText('記事を読み込めませんでした')
  rerender(blog('/blog'))
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  rerender(blog('/blog/post'))
  expect(screen.getByText('読み込み中…')).toBeTruthy()
})

test('前回の取得に失敗していれば、取得し直す間も stale にしない', async () => {
  let current: ReturnType<typeof useBlogPost>
  function Probe() {
    current = useBlogPost()
    return null
  }
  const view = (pathname: string) => (
    <BlogProvider router={routerAt(pathname)}>
      <Probe />
    </BlogProvider>
  )
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('posts.json') ? Response.json([article]) : new Response(null, { status: 500 }),
  )
  const { rerender } = render(view('/blog/post'))
  await waitFor(() => expect(current.error).toBeTruthy())
  rerender(view('/blog'))
  rerender(view('/blog/post'))
  expect(current!).toMatchObject({ post: undefined, error: undefined, loading: true, stale: false })
})

test('404のエラーは、描画し直しても同じオブジェクトを返す', async () => {
  stubFetch([article])
  const errors = new Set<Error>()
  function Probe() {
    const { error } = useBlogPost('missing')
    const { setPage } = useBlogList()
    if (error) errors.add(error)
    return (
      <button type="button" onClick={() => setPage(errors.size + 1)}>
        {error?.message}
      </button>
    )
  }
  render(
    <BlogProvider router={routerAt('/blog')}>
      <Probe />
    </BlogProvider>,
  )
  fireEvent.click(await screen.findByText('404'))
  expect(errors.size).toBe(1)
})

test('一覧の読み込み状況と、記事がないことを読み上げで伝える', async () => {
  stubFetch(posts)
  render(<Blog router={routerAt('/blog')} locale="en" />)
  const status = screen.getByRole('status')
  expect(status.textContent).toBe('Loading…')
  fireEvent.click(await screen.findByText('Music'))
  expect(status.textContent).toBe('Results: 1')
  fireEvent.click(screen.getByText('React'))
  // 途中で作り直された要素の変化は読み上げられないため、同じ要素に表示されることを確かめる。
  expect(status.textContent).toBe('No posts')
  expect(screen.getByRole('status')).toBe(status)
})

test('別のタブで開くリンクやダウンロードのリンクは、ブラウザに任せる', async () => {
  stubFetch([article])
  const router = routerAt('/blog')
  const PostCard: BlogComponents['PostCard'] = ({ href, onClick }) => (
    <>
      <a target="_blank" {...{ href, onClick }}>
        blank
      </a>
      <a download {...{ href, onClick }}>
        download
      </a>
      <a target="_self" {...{ href, onClick }}>
        self
      </a>
    </>
  )
  render(<Blog router={router} components={{ PostCard }} />)
  // jsdom は画面を移動できず警告を出すので、判定が済んだ後に止める。
  const stop = (event: Event) => event.preventDefault()
  window.addEventListener('click', stop)
  onTestFinished(() => window.removeEventListener('click', stop))
  fireEvent.click(await screen.findByText('blank'))
  fireEvent.click(screen.getByText('download'))
  expect(router.navigate).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('self'))
  expect(router.navigate).toHaveBeenCalledWith('/blog/post')
})

test('目次と前後の記事を、読み上げで区別できる', async () => {
  stubFetch([article])
  render(<Blog router={routerAt('/blog/post')} />)
  expect(await screen.findByRole('navigation', { name: '目次' })).toBeTruthy()
  expect(screen.getByRole('navigation', { name: '前後の記事' })).toBeTruthy()
})

test('目次を差し替えても、設定した名前を使える', async () => {
  stubFetch([article])
  const components: BlogComponents = { TableOfContents: ({ post, ...props }) => <nav {...props} /> }
  render(<Blog router={routerAt('/blog/post')} labels={{ toc: 'もくじ' }} components={components} />)
  expect(await screen.findByRole('navigation', { name: 'もくじ' })).toBeTruthy()
})

test('非表示の間に公開された記事は、一覧を取得し直すまで404とみなさない', async () => {
  stubFetch(posts)
  const blog = (pathname: string, active: boolean) => <Blog router={routerAt(pathname)} active={active} />
  const { rerender } = render(blog('/blog', true))
  await screen.findByText('Post a')
  rerender(blog('/blog', false))
  stubFetch([...posts, article])
  rerender(blog('/blog/post', true))
  expect(screen.queryByText('記事を読み込めませんでした')).toBeNull()
  expect(await screen.findByText('Paragraph')).toBeTruthy()
})

test('選択中のタグや分類の記事がなくなっても、絞り込みを解除できる', async () => {
  stubFetch(posts)
  const blog = (active: boolean) => <Blog router={routerAt('/blog')} active={active} locale="en" />
  const { rerender } = render(blog(true))
  fireEvent.click(await screen.findByText('React'))
  fireEvent.click(screen.getByText('Development'))
  rerender(blog(false))
  stubFetch([{ ...posts[1], category: undefined }])
  rerender(blog(true))
  await waitFor(() => expect(screen.getByText('No posts')).toBeTruthy())
  fireEvent.click(screen.getByText('React'))
  fireEvent.click(screen.getByText('Development'))
  expect(screen.getByText('Post b')).toBeTruthy()
})

test('取得し直した記事の本文が同じなら、本文の部品を作り直さない', async () => {
  const markdown: MarkdownOptions = { components: { p: () => <input aria-label="メモ" /> } }
  const blog = (pathname: string) => <Blog router={routerAt(pathname)} markdown={markdown} />
  const fetcher = stubFetch([article])
  const { rerender } = render(blog('/blog/post'))
  await screen.findByLabelText('メモ')
  rerender(blog('/blog'))

  let respond = () => {}
  fetcher.mockImplementation(() => new Promise((done) => (respond = () => done(Response.json(article)))))
  rerender(blog('/blog/post'))
  fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'keep' } })
  await act(async () => respond())
  expect(screen.getByLabelText<HTMLInputElement>('メモ').value).toBe('keep')
})

test.each<[string, Partial<Article>, string]>([
  ['本文', { body: '## Title 2\n\nChanged' }, 'Changed'],
  ['見出しのID', { headings: [{ ...article.headings[0], id: 'changed-id' }] }, 'Title 2'],
])('取得し直した記事の%sが変わっていれば、表示に反映する', async (_, changes, text) => {
  stubFetch([article])
  const blog = (pathname: string) => <Blog router={routerAt(pathname)} />
  const { rerender } = render(blog('/blog/post'))
  await screen.findByText('Paragraph')
  rerender(blog('/blog'))
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(url.endsWith('posts.json') ? [article] : { ...article, ...changes }),
  )
  rerender(blog('/blog/post'))
  await waitFor(() => {
    const heading = screen.getByRole('heading', { level: 2 })
    expect(heading.id).toBe(changes.headings?.[0].id ?? 'abc')
    expect(screen.getAllByText(text).length).toBeGreaterThan(0)
  })
})

test('予約中と下書きの記事は状態を表示し、閲覧を通知しない', async () => {
  const onPostView = vi.fn()
  for (const [status, label] of [
    ['scheduled', '予約中'],
    ['draft', '下書き'],
  ]) {
    const unpublished = { ...article, status }
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(url.endsWith('posts.json') ? [unpublished] : unpublished),
    )
    render(<Blog router={routerAt('/blog/post')} onPostView={onPostView} />)
    await screen.findByText('Paragraph')
    expect(screen.getByText(label, { exact: false })).toBeTruthy()
    cleanup()
  }
  expect(onPostView).not.toHaveBeenCalled()
})

test('router を渡すと、画面の移動をホストに任せる', async () => {
  stubFetch([article])
  const router = routerAt('/blog')
  render(<Blog router={router} />)
  fireEvent.click(await screen.findByText('Title'))
  expect(router.navigate).toHaveBeenCalledWith('/blog/post')
  expect(location.pathname).toBe('/')
})

test('router がなければブラウザの履歴を使い、記事から戻ると同じページを表示する', async () => {
  stubFetch([...posts, { ...article, title: 'Last' }])
  history.replaceState(null, '', '/blog')
  render(<Blog locale="en" pageSize={3} />)
  await screen.findByText('Post a')
  fireEvent.click(screen.getByText('Next'))
  fireEvent.click(screen.getByText('Last'))
  expect(location.pathname).toBe('/blog/post')
  await screen.findByText('Paragraph')

  fireEvent.click(screen.getByText('Posts'))
  expect(location.pathname).toBe('/blog')
  expect(screen.getByText('Last')).toBeTruthy()
})

// 静的配信はこれらのURLにも記事のHTMLを返す。
test.each(['/blog/post/', '/blog/post.html', '/blog/post/index', '/blog/post/index.html'])(
  '%s でも記事を表示する',
  async (pathname) => {
    stubFetch([article])
    render(<Blog router={routerAt(pathname)} />)
    expect(await screen.findByText('Paragraph')).toBeTruthy()
  },
)

test.each(['/blog/', '/blog/index', '/blog/index/', '/blog/index.html'])('%s では一覧を表示する', async (pathname) => {
  stubFetch([article])
  render(<Blog router={routerAt(pathname)} locale="en" />)
  expect(await screen.findByRole('heading', { name: 'Posts' })).toBeTruthy()
})

test('一覧にないスラッグはエラーを表示する', async () => {
  stubFetch([article])
  render(<Blog router={routerAt('/blog/missing')} locale="en" />)
  expect(await screen.findByText('Could not load post')).toBeTruthy()
})

test('一覧はページ送りと絞り込みができ、本文は取得しない', async () => {
  const fetcher = stubFetch(posts)
  render(<Blog router={routerAt('/blog')} locale="en" pageSize={1} />)

  expect(await screen.findByText('Post a')).toBeTruthy()
  fireEvent.click(screen.getByText('Next'))
  expect(screen.getByText('Post b')).toBeTruthy()

  // 2ページ目のままなら Post c が表示される。
  fireEvent.click(screen.getByText('Development'))
  expect(screen.getByText('Post b')).toBeTruthy()

  fireEvent.click(screen.getByText('React'))
  expect(screen.getByText('Post c')).toBeTruthy()
  fireEvent.click(screen.getByText('Music'))
  expect(screen.getByText('No posts')).toBeTruthy()

  expect(fetcher).toHaveBeenCalledTimes(1)
})

test('BlogProvider とフックだけで画面を自作できる', async () => {
  stubFetch([...posts, article])
  function CustomView() {
    const list = useBlogList()
    const { post } = useBlogPost('post')
    return (
      <>
        <button type="button" onClick={() => list.setCategory('Music')}>
          filter
        </button>
        <output>{list.visiblePosts.map(({ slug }) => slug).join()}</output>
        <p>{post?.title}</p>
      </>
    )
  }
  render(
    <BlogProvider router={routerAt('/blog')} pageSize={2}>
      <CustomView />
    </BlogProvider>,
  )
  expect(await screen.findByText('a,b')).toBeTruthy()
  expect(await screen.findByText('Title')).toBeTruthy()
  fireEvent.click(screen.getByText('filter'))
  expect(screen.getByText('a')).toBeTruthy()
})

test('表示中の記事は、複数の部品で使っても1回だけ取得する', async () => {
  const fetcher = stubFetch([article])
  function Title() {
    return <p>{useBlogPost().post?.title}</p>
  }
  function Body() {
    return <p>{useBlogPost().post?.body}</p>
  }
  render(
    <BlogProvider router={routerAt('/blog/post')}>
      <Title />
      <Body />
    </BlogProvider>,
  )
  expect(await screen.findByText('Title')).toBeTruthy()
  expect(screen.getByText(/Paragraph/)).toBeTruthy()
  expect(fetcher.mock.calls.filter(([url]) => url.includes('/data/'))).toHaveLength(1)
})

test('スラッグを指定した記事は、その記事のページに出入りしても表示し続ける', async () => {
  stubFetch([article])
  function Pinned() {
    return useBlogPost('post').post ? <input aria-label="メモ" /> : null
  }
  const view = (pathname: string) => (
    <BlogProvider router={routerAt(pathname)}>
      <Pinned />
    </BlogProvider>
  )
  const { rerender } = render(view('/blog'))
  fireEvent.change(await screen.findByLabelText('メモ'), { target: { value: 'keep' } })
  for (const pathname of ['/blog/post', '/blog']) {
    rerender(view(pathname))
    expect(screen.getByLabelText<HTMLInputElement>('メモ').value).toBe('keep')
  }
})

test('検索結果のページを送っても、全文検索をやり直さない', async () => {
  const entries = posts.map(({ slug, title }) => ({ slug, text: title }))
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith('posts.json') ? posts : entries))
  const { list } = renderList(1)
  act(() => list().setQuery('post'))
  await screen.findByText('a')
  const normalize = vi.spyOn(String.prototype, 'normalize')
  onTestFinished(() => normalize.mockRestore())
  act(() => list().setPage(2))
  expect(screen.getByText('b')).toBeTruthy()
  expect(normalize).not.toHaveBeenCalled()
})

test('router のメソッドを、オブジェクトのメソッドとして呼び出す', async () => {
  stubFetch([article])
  class HostRouter {
    pathname = '/blog'
    visited: string[] = []
    navigate(path: string) {
      this.visited.push(path)
    }
  }
  const router = new HostRouter()
  render(<Blog router={router} />)
  fireEvent.click(await screen.findByText('Title'))
  expect(router.visited).toEqual(['/blog/post'])
})

test('router を外すと、ブラウザのURLの記事を表示し続ける', async () => {
  stubFetch([article])
  history.replaceState(null, '', '/blog/post')
  const { rerender } = render(<Blog router={routerAt('/blog/post')} />)
  await screen.findByText('Paragraph')
  rerender(<Blog />)
  expect(screen.getByText('Paragraph')).toBeTruthy()
})

test('router がなくてもサーバーで描画できる', () => {
  vi.stubGlobal('location', undefined)
  expect(renderToString(<Blog locale="en" />)).toContain('Posts')
})

test('basePath が異なる同名の記事に移ると、改めて閲覧を通知する', async () => {
  stubFetch([article])
  const onPostView = vi.fn()
  const blog = (basePath: string) => (
    <Blog basePath={basePath} router={routerAt(`${basePath}/post`)} onPostView={onPostView} />
  )
  const { rerender } = render(blog('/a'))
  await waitFor(() => expect(onPostView).toHaveBeenCalledTimes(1))
  rerender(blog('/b'))
  await waitFor(() => expect(onPostView).toHaveBeenCalledTimes(2))
})

test('basePath を変えると、前のブログの絞り込みを引き継がない', async () => {
  stubFetch(posts)
  const blog = (basePath: string) => <Blog basePath={basePath} router={routerAt(basePath)} />
  const { rerender } = render(blog('/a'))
  fireEvent.click(await screen.findByText('Music'))
  expect(screen.queryByText('Post b')).toBeNull()
  rerender(blog('/b'))
  expect(await screen.findByText('Post b')).toBeTruthy()
})

test('basePath を変えても、外部の状態と同期した絞り込みを保つ', async () => {
  stubFetch(posts)
  const setters: ((value: string) => void)[] = []
  function Synced() {
    const { setCategory, visiblePosts } = useBlogList()
    useEffect(() => {
      setters.push(setCategory)
      setCategory('Music')
    }, [setCategory])
    return <output>{visiblePosts.map(({ slug }) => slug).join()}</output>
  }
  const view = (basePath: string) => (
    <BlogProvider basePath={basePath} router={routerAt(basePath)}>
      <Synced />
    </BlogProvider>
  )
  const { rerender } = render(view('/a'))
  await screen.findByText('a')
  rerender(view('/b'))
  expect(await screen.findByText('a')).toBeTruthy()

  // 前のブログで予約した更新が遅れて届いても、今のブログには影響しない。
  act(() => setters[0]('Development'))
  expect(screen.getByText('a')).toBeTruthy()

  // 元のブログに戻っても、離れる前に予約した更新は届かない。
  rerender(view('/a'))
  await screen.findByText('a')
  act(() => setters[0]('Development'))
  expect(screen.getByText('a')).toBeTruthy()
})

test('検索結果がなければ、SearchResults を差し替えていても Empty だけを表示する', async () => {
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith('posts.json') ? posts : []))
  const components: BlogComponents = { SearchResults: ({ posts }) => <p>{posts.length} results</p> }
  render(<Blog router={routerAt('/blog')} locale="en" components={components} />)
  await screen.findByText('Post a')
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'none' } })
  expect(await screen.findByText('No posts')).toBeTruthy()
  expect(screen.queryByText('0 results')).toBeNull()
})

test('basePath を変えても、利用者側の部品の状態は残す', async () => {
  stubFetch(posts)
  const view = (basePath: string) => (
    <BlogProvider basePath={basePath} router={routerAt(basePath)}>
      <input aria-label="メモ" />
    </BlogProvider>
  )
  const { rerender } = render(view('/a'))
  fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'keep' } })
  rerender(view('/b'))
  expect(screen.getByLabelText<HTMLInputElement>('メモ').value).toBe('keep')
})

/** useBlogList() の値を書き出し、最新の値を返す関数を渡す。 */
function renderList(pageSize: number, useSync?: (list: ReturnType<typeof useBlogList>) => void) {
  let current: ReturnType<typeof useBlogList>
  let renders = 0
  function Probe() {
    current = useBlogList()
    // 無限に更新される不具合でテストが止まらないよう、途中で打ち切る。
    if (++renders > 50) throw Error('Too many renders')
    useSync?.(current)
    return <output>{current.visiblePosts.map(({ slug }) => slug).join()}</output>
  }
  const view = (size: number) => (
    <BlogProvider router={routerAt('/blog')} pageSize={size}>
      <Probe />
    </BlogProvider>
  )
  const { rerender } = render(view(pageSize))
  return { list: () => current, setPageSize: (size: number) => rerender(view(size)) }
}

test('絞り込み条件を外部の状態と同期できる', async () => {
  stubFetch(posts)
  renderList(10, ({ setQuery, setCategory, setTag }) => {
    useEffect(() => {
      setQuery('')
      setCategory('Development')
      setTag('')
    }, [setQuery, setCategory, setTag])
  })
  expect(await screen.findByText('b,c')).toBeTruthy()
})

test('一覧の内容を親の状態に渡しても、更新が止まる', async () => {
  stubFetch(posts)
  function Child({ onChange }: { onChange: (value: unknown) => void }) {
    const { results, visiblePosts, categories, tags } = useBlogList()
    const { posts } = useBlog()
    useEffect(
      () => onChange([results, visiblePosts, categories, tags, posts]),
      [results, visiblePosts, categories, tags, posts, onChange],
    )
    return <output>{visiblePosts.length}</output>
  }
  let renders = 0
  function Parent() {
    const [, setValue] = useState<unknown>()
    if (++renders > 50) throw Error('Too many renders')
    return (
      <BlogProvider router={routerAt('/blog')}>
        <Child onChange={setValue} />
      </BlogProvider>
    )
  }
  render(<Parent />)
  expect(await screen.findByText('3')).toBeTruthy()
})

test('ブラウザの「戻る」で一覧に戻ると、検索条件を保つ', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('posts.json')) return Response.json([...posts, article])
    return Response.json(url.endsWith('search.json') ? [{ slug: 'post', text: 'Title' }] : article)
  })
  history.replaceState(null, '', '/blog')
  render(<Blog locale="en" />)
  await screen.findByText('Post a')
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'title' } })
  await waitFor(() => expect(screen.queryByText('Post a')).toBeNull())
  fireEvent.click(await screen.findByText('Title'))
  await screen.findByText('Paragraph')

  history.back()
  expect((await screen.findByRole<HTMLInputElement>('searchbox')).value).toBe('title')
  expect(await screen.findByText('Title')).toBeTruthy()
  expect(screen.queryByText('Post a')).toBeNull()
})

test('空白だけの入力は、検索とみなさない', async () => {
  stubFetch(posts)
  const components: BlogComponents = { SearchResults: () => <p>results</p> }
  render(<Blog router={routerAt('/blog')} components={components} />)
  await screen.findByText('Post a')
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '\u3000' } })
  expect(screen.getByText('Post a')).toBeTruthy()
  expect(screen.queryByText('results')).toBeNull()
})

test('同じ条件を設定し直しても、ページは変わらない', async () => {
  stubFetch(posts)
  const { list } = renderList(1)
  await screen.findByText('a')
  act(() => list().setPage(2))
  act(() => list().setCategory(''))
  expect(list().page).toBe(2)
})

test('ページ番号は常に表示できる範囲に収まる', async () => {
  stubFetch(posts)
  const { list, setPageSize } = renderList(1)
  await screen.findByText('a')
  act(() => list().setPage(3))
  setPageSize(2)
  expect(list().page).toBe(2)
  act(() => list().setPage(list().page - 1))
  expect(screen.getByText('a,b')).toBeTruthy()

  act(() => list().setPage(0))
  expect(list().page).toBe(1)
  act(() => list().setPage(99))
  expect(list().page).toBe(2)
  act(() => list().setPage(1.5))
  expect(list().page).toBe(1)
  setPageSize(Number.NaN)
  expect(list().visiblePosts).toHaveLength(1)
  setPageSize(Number.POSITIVE_INFINITY)
  expect(list()).toMatchObject({ page: 1, pages: 1 })
  expect(list().visiblePosts).toHaveLength(3)
})

test('URLから読み取れなかったページ番号と同期しても、1ページ目を表示し続ける', async () => {
  stubFetch(posts)
  renderList(1, ({ setPage }) => {
    // 描画のたびに実行し、同じ値なら更新が止まることを確かめる。
    useEffect(() => setPage(Number.NaN))
  })
  expect(await screen.findByText('a')).toBeTruthy()
})

test('記事を開いた後で閲覧通知を有効にしても、その訪問は1回だけ通知する', async () => {
  stubFetch([article])
  const router = routerAt('/blog/post')
  const { rerender } = render(<Blog router={router} />)
  await screen.findByText('Paragraph')
  const notify = vi.fn()
  rerender(<Blog router={router} onPostView={notify} />)
  rerender(<Blog router={router} onPostView={() => notify()} />)
  expect(notify).toHaveBeenCalledExactlyOnceWith(article)
})

test('内蔵ルーターの遷移を別のReactルートでも反映し、目次が同じIDを取り合わない', async () => {
  stubFetch([article])
  history.replaceState(null, '', '/blog')
  const first = render(<Blog />)
  const second = render(<Blog />)
  await screen.findAllByText('Title')
  await waitFor(() => expect(screen.getAllByText('Title')).toHaveLength(2))
  fireEvent.click(first.container.querySelector('a')!)
  await waitFor(() => expect(screen.getAllByText('Paragraph')).toHaveLength(2))
  for (const { container } of [first, second]) {
    const id = container.querySelector('details a')!.getAttribute('href')!.slice(1)
    expect(document.getElementById(id)).toBe(container.querySelector('article h2'))
  }
})

test('ホストと同名の見出しでも、その記事の目次と本文のIDが一致する', async () => {
  stubFetch([article])
  const { container } = render(
    <>
      <h2 id="abc">ホスト</h2>
      <Blog router={routerAt('/blog/post')} />
    </>,
  )
  await screen.findByText('Paragraph')
  const href = container.querySelector('details a')!.getAttribute('href')!
  expect(document.getElementById(href.slice(1))).toBe(container.querySelector('article h2'))
  expect(document.getElementById('abc')?.textContent).toBe('ホスト')
})

test('同じサービスの曲をフレーム名とリンク名で区別できる', async () => {
  const song = (id: string) => ({ service: 'Suno', url: 'https://suno.com/song/' + id })
  const post = {
    ...article,
    body: song('one').url + '\n\n' + song('two').url,
    players: { 1: song('one'), 3: song('two') },
  }
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith('posts.json') ? [post] : post))
  const { container } = render(<Blog router={routerAt('/blog/post')} />)
  await screen.findByText('Title')
  expect(new Set(Array.from(container.querySelectorAll('iframe'), (frame) => frame.title)).size).toBe(2)
  const links = screen.getAllByRole('link', { name: /Suno/ })
  expect(links).toHaveLength(2)
  expect(links[0].getAttribute('aria-label') ?? links[0].textContent).not.toBe(
    links[1].getAttribute('aria-label') ?? links[1].textContent,
  )
})

test('独自の画面でもProviderなしで本文の見出しとプレイヤーを描画できる', () => {
  const post: Article = {
    ...article,
    body: '## Title 2\n\nhttps://a.test/demo',
  }
  const markdown: MarkdownOptions = {
    classNames: { h2: 'section' },
    embeds: [
      {
        pattern: /^https:\/\/a\.test\/(.+)$/,
        component: ({ match }) => <iframe title="player" src={`https://a.test/embed/${match[1]}`} />,
      },
    ],
  }
  const body = (post: Article) => (
    <ArticleBody post={post} headingLevel={2} markdown={markdown} headingIdPrefix="custom-" />
  )
  const { container, rerender } = render(body(post))
  const heading = screen.getByRole('heading', { level: 3 })
  expect(heading.id).toBe('custom-abc')
  expect(heading.className).toBe('section')
  const player = container.querySelector('iframe')
  expect(player?.src).toBe('https://a.test/embed/demo')
  rerender(body({ ...post }))
  expect(container.querySelector('iframe')).toBe(player)
})

const Embedded = ({ url, match }: EmbedProps) => (
  <div data-testid="embed" data-url={url}>
    {match[1]}
  </div>
)
const embeds: MarkdownOptions['embeds'] = [{ pattern: /^https:\/\/a\.test\/(.+)$/, component: Embedded }]

function renderBody(body: string, markdown: MarkdownOptions = { embeds }) {
  return render(<ArticleBody post={{ ...article, headings: [], body }} markdown={markdown} />)
}

test('パターンに一致するURLだけの段落を、段落ごと部品に置き換える', () => {
  const { container } = renderBody('https://a.test/x\n\n  https://a.test/y  \n\nhttps://b.test/z')
  expect(screen.getAllByTestId('embed').map((node) => node.textContent)).toEqual(['x', 'y'])
  expect(container.querySelector('p [data-testid=embed]')).toBeNull()
  expect(screen.getByRole('link').getAttribute('href')).toBe('https://b.test/z')
})

test.each([
  ['文字を付けたリンク', '[song](https://a.test/x)'],
  ['URLを文字にしたリンク', '[https://a.test/x](https://a.test/x)'],
  ['文中のURL', '詳細は https://a.test/x'],
  ['続けて書いた2つのURL', 'https://a.test/x\nhttps://a.test/y'],
  ['引用', '> https://a.test/x'],
  ['リスト', '- https://a.test/x\n\n- b'],
  ['コード', '    https://a.test/x'],
])('%sは部品に置き換えない', (_, body) => {
  const { container } = renderBody(body)
  expect(screen.queryByTestId('embed')).toBeNull()
  expect(container.textContent).toMatch(/song|a\.test/)
})

test.each(['https://a.test/x?b=1&c=2#d', 'https://a.test/日本'])('%s を原稿のまま部品に渡す', (url) => {
  renderBody(url)
  expect(screen.getByTestId('embed').dataset.url).toBe(url)
})

test('複数のパターンに一致するURLには、先に書いた部品を使う', () => {
  renderBody('https://a.test/x', { embeds: [...embeds, { pattern: /./, component: () => <hr /> }] })
  expect(screen.getByTestId('embed')).toBeTruthy()
  expect(screen.queryByRole('separator')).toBeNull()
})

test('gフラグ付きのパターンでも、一致するURLをすべて置き換える', () => {
  renderBody('https://a.test/x\n\nhttps://a.test/y', {
    embeds: [{ pattern: /^https:\/\/a\.test\/(.+)$/g, component: Embedded }],
  })
  expect(screen.getAllByTestId('embed').map((node) => node.textContent)).toEqual(['x', 'y'])
})

test('段落とリンクの差し替えは、一致しないURLにだけ適用する', () => {
  const { container } = renderBody('https://a.test/x\n\nhttps://b.test/z', {
    embeds,
    classNames: { p: 'text' },
    components: { a: ({ href }) => <button type="button">{href}</button> },
  })
  expect(container.querySelectorAll('p.text')).toHaveLength(1)
  expect(screen.getAllByRole('button').map((node) => node.textContent)).toEqual(['https://b.test/z'])
})

test('同じ記事を同時に複数描画しても各目次が自身の見出しを指す', async () => {
  stubFetch([article])
  const router = routerAt('/blog/post')
  const { container } = render(
    <>
      <Blog router={router} />
      <Blog router={router} />
    </>,
  )
  await waitFor(() => expect(screen.getAllByText('Paragraph')).toHaveLength(2))
  for (const node of container.querySelectorAll('article')) {
    const href = node.querySelector('details a')!.getAttribute('href')!
    expect(document.getElementById(href.slice(1))).toBe(node.querySelector('h2'))
  }
})

test('記事を読み込み中に戻っても一覧で開いたリンクにフォーカスを戻す', async () => {
  const fetcher = stubFetch([article])
  history.replaceState(null, '', '/blog')
  render(<Blog />)
  const link = await screen.findByRole('link')
  fetcher.mockImplementation(() => new Promise(() => {}))
  link.focus()
  fireEvent.click(link)
  await screen.findByText('読み込み中…')
  history.replaceState(null, '', '/blog')
  fireEvent.popState(window)
  expect(document.activeElement).toBe(await screen.findByRole('link'))
})

test('別のブログからリンクへフォーカスを移して記事を開いたときは、操作したブログだけにフォーカスを移す', async () => {
  stubFetch([article])
  history.replaceState(null, '', '/blog')
  const first = render(<Blog />)
  const second = render(<Blog />)
  await waitFor(() => expect(screen.getAllByText('Title')).toHaveLength(2))
  first.container.querySelector('a')!.focus()
  const link = second.container.querySelector('a')!
  link.focus()
  fireEvent.click(link)
  await waitFor(() => expect(screen.getAllByText('Paragraph')).toHaveLength(2))
  expect(document.activeElement).toBe(second.container.querySelector('article h1'))
})

test('目次と同じく本文中の見出しリンクも接頭辞を反映し、ホストへのリンクは維持する', () => {
  const post = { ...article, body: '## Title 2\n\n[本文へ](#abc) [外へ](#other)' }
  render(<ArticleBody post={post} headingIdPrefix="blog-" />)
  expect(screen.getByRole('link', { name: '本文へ' }).getAttribute('href')).toBe('#blog-abc')
  expect(screen.getByRole('link', { name: '外へ' }).getAttribute('href')).toBe('#other')
})

test('一部の見出しだけホストと重なっても、他の見出しのIDは変えない', async () => {
  const post = {
    ...article,
    body: '## Title 2\n\n## Other',
    headings: [...article.headings, { text: 'Other', level: 2, line: 3, id: 'other' }],
  }
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith('posts.json') ? [post] : post))
  history.replaceState(null, '', '/blog/post#abc')
  render(
    <>
      <div id="other" />
      <Blog />
    </>,
  )
  const title = await screen.findByRole('heading', { name: 'Title 2' })
  expect(title.id).toBe('abc')
  expect(screen.getByRole('heading', { name: 'Other' }).id).not.toBe('other')
})
