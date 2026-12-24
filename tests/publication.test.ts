import { link, mkdir, readdir, readFile, realpath, rename, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import tailwind from '@tailwindcss/vite'
import { build, createBuilder, createServer, type Rolldown, resolveConfig, type ViteDevServer } from 'vite'
import { expect, onTestFinished, test, vi } from 'vitest'
import { createBlogHandler, type Schedule } from '../src/cloudflare/index.js'
import type { Article } from '../src/core/types.js'
import { createPostCache } from '../src/vite/dev-server.js'
import { type BlogOptions, blog } from '../src/vite/index.js'
import { createTempDir } from './temp-dir.js'

const LIVE_SLUG = '2026-01-01-live'
const SCHEDULED_SLUG = '2026-02-01-timed'
const PUBLISH_TIME = Date.parse('2099-02-01T03:00:00Z')

// 混入元を区別できるよう、下書きと予約記事には別の目印を入れる。
const DRAFT = /draft-secret|2026-03-0/
const SCHEDULED = new RegExp(
  `timed-(id|title|body|tag|category|description|heading)|2026-02-01|2099-02-01|01 Feb 2099|${PUBLISH_TIME}`,
)

const LIVE_POST = {
  id: LIVE_SLUG,
  slug: LIVE_SLUG,
  title: 'A & B',
  date: '2026-01-01',
  publishedAt: Date.parse('2026-01-01T00:00:00+09:00'),
  status: 'published',
  description: '公開',
  tags: [],
}
const LIVE_ENTRY = { slug: LIVE_SLUG, text: 'A & B  \n公開' }

/** 公開・下書き・予約の記事を1つ以上持つサイトを作る。 */
async function createSite() {
  const { root, write } = await createTempDir()
  await write('index.html', '<html><head><title>Host</title></head><body></body></html>')
  await write(`posts/${LIVE_SLUG}.md`, '# A & B\n\n公開')
  // サブフォルダの原稿は読み込まれないので、公開設定がなくても配信されない。
  await write('posts/drafts/2026-03-01-hidden.md', '# draft-secret\n\ndraft-secret')
  await write(
    'posts/2026-03-02-draft.md',
    '---\npublished: false\ntags: [draft-secret]\n---\n# draft-secret\n\ndraft-secret',
  )
  await write(
    `posts/${SCHEDULED_SLUG}.md`,
    `---
publishedAt: 2099-02-01 12:00
id: timed-id
tags: [timed-tag]
category: timed-category
description: timed-description
---
# timed-title

## timed-heading

timed-body`,
  )
  return root
}

async function buildSite({ cloudflare, files = {} }: { cloudflare: boolean; files?: Record<string, string> }) {
  const root = await createSite()
  for (const [name, content] of Object.entries(files)) await writeFile(join(root, name), content)
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [blog({ cloudflare, ogImage: cloudflare, siteUrl: 'https://blog.test' })],
  })
  return {
    root,
    readDist: (file: string) => readFile(join(root, 'dist', file), 'utf8'),
  }
}

test.each([{ cloudflare: false }, { cloudflare: true }])(
  '未公開の記事を配信ファイルに含めない（cloudflare: $cloudflare）',
  async (options) => {
    const { root, readDist } = await buildSite(options)

    const entries = await readdir(join(root, 'dist'), { recursive: true, withFileTypes: true })
    for (const file of entries.filter((entry) => entry.isFile())) {
      const path = join(file.parentPath, file.name)
      const nameAndContent = path + (await readFile(path, 'utf8'))
      expect(nameAndContent).not.toMatch(DRAFT)
      expect(nameAndContent).not.toMatch(SCHEDULED)
    }

    expect(await readDist('index.html')).toContain('Host')
    expect(await readDist(`blog/${LIVE_SLUG}/index.html`)).toContain('og:title')
    expect(await readDist('blog/feed.xml')).toContain('A &amp; B')
    // 状態のように目印を入れられない項目が混ざっても気づけるよう、全ての項目を照合する。
    expect(JSON.parse(await readDist('blog/posts.json'))).toEqual([LIVE_POST])
    expect(JSON.parse(await readDist('blog/search.json'))).toEqual([LIVE_ENTRY])
    expect(JSON.parse(await readDist(`blog/data/${LIVE_SLUG}.json`))).toEqual({
      ...LIVE_POST,
      body: '\n公開',
      headings: [],
      players: {},
    })
  },
)

test('予約記事のデータは、cloudflare を指定したときだけ書き出す', async () => {
  const { root } = await buildSite({ cloudflare: false })
  expect(await readdir(root)).not.toContain('.emblenote')
})

async function startDevServer(options?: BlogOptions) {
  const root = await createSite()
  await writeFile(join(root, 'about.html'), '<html><head><title>About</title></head><body></body></html>')
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [blog(options)],
  })
  onTestFinished(() => server.close())
  await server.listen()
  return async (path: string) => {
    const response = await fetch(new URL(path, server.resolvedUrls!.local[0]), { headers: { Accept: 'text/html' } })
    return response.text()
  }
}

test('開発サーバーは未公開の記事も返すが、RSSには含めない', async () => {
  const get = await startDevServer()
  for (const key of ['posts.json', 'search.json']) {
    const list = await get(`/blog/${key}`)
    expect(list).toContain('A & B')
    expect(list).toMatch(DRAFT)
    expect(list).toMatch(SCHEDULED)
  }
  const feed = await get('/blog/feed.xml')
  expect(feed).toContain('A &amp; B')
  expect(feed).not.toMatch(DRAFT)
  expect(feed).not.toMatch(SCHEDULED)
})

// 静的配信と同じURLに応じないと、開発時に確かめたメタデータが本番と食い違う。
test('開発サーバーは、静的配信が応じるどのURLにも同じページのメタデータを返す', async () => {
  const get = await startDevServer()
  for (const suffix of ['', '/', '.html', '/index', '/index/', '/index.html', '?a=1']) {
    expect(await get(`/blog/${LIVE_SLUG}${suffix}`)).toContain('<title>A &amp; B | Blog</title>')
    expect(await get(`/blog${suffix}`)).toContain('<title>Blog</title>')
  }
  expect(await get('/')).toContain('<title>Host</title>')
})

test('開発サーバーは、公開時刻を過ぎた予約記事を、原稿が変わらなくても公開済みとして返す', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: PUBLISH_TIME - 1 })
  onTestFinished(() => void vi.useRealTimers())
  const get = await startDevServer()
  expect(JSON.parse(await get(`/blog/data/${SCHEDULED_SLUG}.json`)).status).toBe('scheduled')
  expect(await get('/blog/feed.xml')).not.toMatch(SCHEDULED)

  vi.setSystemTime(PUBLISH_TIME)
  expect(JSON.parse(await get(`/blog/data/${SCHEDULED_SLUG}.json`)).status).toBe('published')
  expect(await get('/blog/feed.xml')).toContain('timed-title')
})

test('開発サーバーは、読み込み中に公開時刻を過ぎても、同時のリクエストで読み込みを重複させない', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: PUBLISH_TIME - 1 })
  onTestFinished(() => void vi.useRealTimers())
  const load = vi.fn(async () => {
    const status = Date.now() < PUBLISH_TIME ? 'scheduled' : 'published'
    return [{ status, publishedAt: PUBLISH_TIME } as Article]
  })
  const server = { watcher: { add() {}, on() {} } } as unknown as ViteDevServer
  const getArticles = createPostCache(server, '/posts', load)
  const requests = [getArticles(), getArticles(), getArticles()]
  vi.setSystemTime(PUBLISH_TIME)
  for (const [article] of await Promise.all(requests)) expect(article.status).toBe('published')
  expect(load).toHaveBeenCalledTimes(2)
})

test('開発サーバーは、ブログと同じURLにホストのHTMLがあれば書き換えない', async () => {
  const get = await startDevServer({ basePath: '/about' })
  expect(await get('/about.html')).toContain('<title>About</title>')
  expect(await get('/about/')).toContain('<title>Blog</title>')
})

test('ミドルウェアとして使う場合も、記事のURLを渡せばメタデータを差し替える', async () => {
  const root = await createSite()
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, ws: false },
    plugins: [blog()],
  })
  onTestFinished(() => server.close())
  const html = await server.transformIndexHtml(`/blog/${LIVE_SLUG}`, '<html><head><title>Host</title></head></html>')
  expect(html).toContain('<title>A &amp; B | Blog</title>')
})

// 通常のビルドと監視ビルドでは、出力ごとに繰り返されるフックが異なる。
test.each([
  ['通常のビルド', null],
  ['監視ビルド', {}],
])(
  '出力の途中で公開時刻を過ぎても、同じビルドの出力どうしは食い違わない（%s）',
  async (_, watch) => {
    vi.useFakeTimers({ toFake: ['Date'], now: PUBLISH_TIME - 1 })
    onTestFinished(() => void vi.useRealTimers())
    const root = await createSite()
    const result = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { watch, rolldownOptions: { output: [{ dir: join(root, 'dist/a') }, { dir: join(root, 'dist/b') }] } },
      plugins: [blog({ cloudflare: true }), { name: 'clock', writeBundle: () => void vi.setSystemTime(PUBLISH_TIME) }],
    })
    if (watch) {
      const watcher = result as Rolldown.RolldownWatcher
      onTestFinished(() => watcher.close())
      await new Promise<void>((done) => watcher.on('event', ({ code }) => void (code === 'END' && done())))
    }
    for (const dir of ['a', 'b']) {
      expect(JSON.parse(await readFile(join(root, 'dist', dir, 'blog/posts.json'), 'utf8'))).toEqual([LIVE_POST])
    }
    expect(JSON.parse(await readFile(join(root, '.emblenote/schedule.json'), 'utf8')).entries).toHaveLength(1)
  },
  15_000,
)

test('同じビルダーで再びビルドすると、公開時刻を過ぎた記事を出力する', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: PUBLISH_TIME - 1 })
  onTestFinished(() => void vi.useRealTimers())
  const root = await createSite()
  const builder = await createBuilder({ root, configFile: false, logLevel: 'silent', plugins: [blog()] })
  for (const [now, count] of [
    [PUBLISH_TIME - 1, 1],
    [PUBLISH_TIME, 2],
  ]) {
    vi.setSystemTime(now)
    await builder.build(builder.environments.client)
    expect(JSON.parse(await readFile(join(root, 'dist/blog/posts.json'), 'utf8'))).toHaveLength(count)
  }
})

test('監視を終えた後に同じプラグインでビルドすると、原稿を読み込み直す', async () => {
  const root = await createSite()
  const config = { root, configFile: false, logLevel: 'silent', plugins: [blog({ cloudflare: true })] } as const
  const run = (watch: object | null) => build({ ...config, plugins: [...config.plugins], build: { watch } })
  const watcher = (await run({})) as Rolldown.RolldownWatcher
  await new Promise<void>((done) => watcher.on('event', ({ code }) => void (code === 'END' && done())))
  await watcher.close()

  for (const slug of [LIVE_SLUG, SCHEDULED_SLUG]) {
    await writeFile(join(root, `posts/${slug}.md`), '---\npublished: false\n---\n# title')
  }
  await run(null)
  expect(JSON.parse(await readFile(join(root, 'dist/blog/posts.json'), 'utf8'))).toEqual([])
  expect(JSON.parse(await readFile(join(root, '.emblenote/schedule.json'), 'utf8')).entries).toEqual([])
}, 15_000)

test('監視ビルドは、原稿だけを変えても公開状態を反映する', async () => {
  const root = await createSite()
  const watcher = (await build({
    ...{ root, configFile: false, logLevel: 'silent', plugins: [blog()] },
    build: { watch: {} },
  })) as Rolldown.RolldownWatcher
  onTestFinished(() => watcher.close())
  const readSlugs = async () => {
    const posts = JSON.parse(await readFile(join(root, 'dist/blog/posts.json'), 'utf8'))
    return posts.map(({ slug }: { slug: string }) => slug)
  }
  await vi.waitFor(async () => expect(await readSlugs()).toEqual([LIVE_SLUG]), 5000)

  await writeFile(join(root, 'posts/2026-01-02-added.md'), '# added')
  await vi.waitFor(async () => expect(await readSlugs()).toEqual(['2026-01-02-added', LIVE_SLUG]), 5000)
  await writeFile(join(root, `posts/${LIVE_SLUG}.md`), '---\npublished: false\n---\n# A & B')
  await vi.waitFor(async () => expect(await readSlugs()).toEqual(['2026-01-02-added']), 5000)
  expect(await readdir(join(root, 'dist/blog'))).not.toContain(LIVE_SLUG)
}, 20_000)

test.each([
  ['シンボリックリンク', symlink],
  ['ハードリンク', link],
])(
  '監視ビルドは、%sで置いた原稿がリンク元で変わっても反映する',
  async (_, createLink) => {
    const root = await createSite()
    const post = join(root, `posts/${LIVE_SLUG}.md`)
    const original = join(root, 'shared/live.md')
    await mkdir(join(root, 'shared'))
    await rename(post, original)
    await createLink(original, post)
    const watcher = (await build({
      ...{ root, configFile: false, logLevel: 'silent', plugins: [blog()] },
      build: { watch: {} },
    })) as Rolldown.RolldownWatcher
    onTestFinished(() => watcher.close())
    const readPosts = async () => JSON.parse(await readFile(join(root, 'dist/blog/posts.json'), 'utf8'))
    await vi.waitFor(async () => expect(await readPosts()).toHaveLength(1), 5000)
    await writeFile(original, '---\npublished: false\n---\n# A & B')
    await vi.waitFor(async () => expect(await readPosts()).toEqual([]), 5000)
  },
  15_000,
)

test('監視ビルドは、リンクで置いた原稿のフォルダに追加された記事も反映する', async () => {
  const root = await createSite()
  await rename(join(root, 'posts'), join(root, 'content'))
  await symlink(join(root, 'content'), join(root, 'posts'))
  const plugin = blog()
  await resolveConfig({ root, configFile: false, logLevel: 'silent', plugins: [plugin] }, 'build')
  // 実際に監視すると、登録が漏れていても反映されることがあるので、登録先を調べる。
  const watched: string[] = []
  const { buildStart } = plugin as unknown as { buildStart: (this: object) => void }
  buildStart.call({ addWatchFile: (path: string) => void watched.push(path) })
  expect(watched).toEqual(expect.arrayContaining([join(root, 'posts'), await realpath(join(root, 'content'))]))
})

test('予約記事のHTMLが出力ごとに異なるなら、1つの出力でしか表示できないので中断する', async () => {
  const root = await createSite()
  await writeFile(join(root, 'main.js'), 'console.log(1)')
  await writeFile(join(root, 'index.html'), '<html><head><script type="module" src="/main.js"></script></head></html>')
  const output = ['a', 'b'].map((name) => ({ dir: join(root, 'dist', name), entryFileNames: `${name}.js` }))
  const run = (cloudflare: boolean) =>
    build({
      ...{ root, configFile: false, logLevel: 'silent', plugins: [blog({ cloudflare })] },
      build: { rolldownOptions: { output } },
    })
  await expect(run(true)).rejects.toThrow(/same HTML in every output/)
  await run(false)
})

test('同じビルドの出力どうしは、曲情報の取得結果も共有する', async () => {
  const root = await createSite()
  await writeFile(
    join(root, `posts/${SCHEDULED_SLUG}.md`),
    '---\npublishedAt: 2099-02-01 12:00\n---\n# timed\n\nhttps://soundcloud.com/artist/track',
  )
  // 2回目以降の取得だけが失敗する、不安定な外部サービスを再現する。
  const fetcher = vi.fn(async () => new Response(null, { status: 504 }))
  const player = 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F123'
  fetcher.mockResolvedValueOnce(Response.json({ html: `<iframe src="${player}"></iframe>` }) as Response)
  vi.stubGlobal('fetch', fetcher)
  onTestFinished(() => void vi.unstubAllGlobals())
  await build({
    ...{ root, configFile: false, logLevel: 'silent', plugins: [blog({ cloudflare: true, music: true })] },
    build: { rolldownOptions: { output: [{ dir: join(root, 'dist/a') }, { dir: join(root, 'dist/b') }] } },
  })
  expect(fetcher).toHaveBeenCalledTimes(1)
})

test('監視ビルドは、予約データを書き出しても再ビルドを繰り返さない', async () => {
  const { root, write } = await createTempDir()
  await write('site/index.html', '<html><head></head><body></body></html>')
  await write('site/2026-01-01-live.md', '# A')
  let count = 0
  const watcher = (await build({
    ...{ root: join(root, 'site'), configFile: false, logLevel: 'silent' },
    plugins: [blog({ directory: '.', cloudflare: true }), { name: 'counter', writeBundle: () => void count++ }],
    build: { outDir: '../dist', emptyOutDir: true, watch: {} },
  })) as Rolldown.RolldownWatcher
  onTestFinished(() => watcher.close())
  await vi.waitFor(() => expect(count).toBeGreaterThan(0), 5000)
  await new Promise((done) => setTimeout(done, 1000))
  // 最初に書き出したときと、監視を始めた直後の再ビルドまでは許す。
  expect(count).toBeLessThanOrEqual(3)
}, 10_000)

// 静的配信は /index をフォルダそのものとみなすため、ホストのページと区別できない。
test.each(['/index', '/docs/index'])('basePath に %s を指定できない', (basePath) => {
  expect(() => blog({ basePath })).toThrow('Invalid blog basePath')
})

// Tailwindは原稿も走査するため、プラグイン単独のビルドでは混入を検出できない。
test('Tailwindを使うサンプルのCSSで、未公開の記事のクラス名を出力しない', async () => {
  const { root, write } = await createTempDir()
  await symlink(resolve('node_modules'), join(root, 'node_modules'))
  await write('app.css', await readFile('examples/custom-ui/app.css', 'utf8'))
  await write('main.js', "import './app.css'\ndocument.body.className = 'bg-[url(/host.png)]'")
  await write('index.html', '<html><head></head><body><script type="module" src="/main.js"></script></body></html>')
  await write('posts/2026-02-02-draft.md', '---\npublished: false\n---\n# 下書き\n\n`bg-[url(/draft-secret.png)]`')
  await write(
    'posts/2026-02-01-timed.md',
    '---\npublishedAt: 2099-02-01 12:00\n---\n# 予約\n\n`bg-[url(/scheduled-secret.png)]`',
  )
  await build({ root, configFile: false, logLevel: 'silent', plugins: [tailwind(), blog()] })

  const assets = await readdir(join(root, 'dist/assets'))
  const styles = await Promise.all(
    assets.filter((name) => name.endsWith('.css')).map((name) => readFile(join(root, 'dist/assets', name), 'utf8')),
  )
  expect(styles.join('')).toContain('host.png')
  expect(styles.join('')).not.toMatch(/draft-secret|scheduled-secret/)
})

test('Workerは予約記事を公開時刻から配信する', async () => {
  const { root, readDist } = await buildSite({ cloudflare: true })
  const json = await readFile(join(root, '.emblenote/schedule.json'), 'utf8')
  expect(json).not.toMatch(DRAFT)
  const schedule: Schedule = JSON.parse(json)
  expect(schedule.entries).toHaveLength(1)
  expect(schedule.entries[0].article.publishedAt).toBe(PUBLISH_TIME)

  const handle = createBlogHandler(schedule)
  const assets = { fetch: async (url: string) => Response.json(JSON.parse(await readDist(new URL(url).pathname))) }
  const get = (key: string, now: number) => handle({ url: `https://blog.test/blog/${key}` }, assets, now)

  const listKeys = ['posts.json', 'search.json', 'feed.xml']
  const pageKeys = ['', '/', '.html', '/index', '/index/', '/index.html'].map((suffix) => SCHEDULED_SLUG + suffix)
  const dataKey = `data/${SCHEDULED_SLUG}.json`
  const imageKey = `og/${SCHEDULED_SLUG}.png`

  for (const key of [...listKeys, ...pageKeys, dataKey, imageKey]) {
    const before = await get(key, PUBLISH_TIME - 1)
    expect(before?.status).toBe(listKeys.includes(key) ? 200 : 404)
    expect(before?.headers.get('Cache-Control')).toBe('no-store')
    const body = await before!.text()
    expect(body).not.toMatch(SCHEDULED)
    expect(body).not.toMatch(DRAFT)
  }

  expect(await (await get('posts.json', PUBLISH_TIME - 1))!.json()).toEqual([LIVE_POST])
  expect(await (await get('search.json', PUBLISH_TIME - 1))!.json()).toEqual([LIVE_ENTRY])

  for (const now of [PUBLISH_TIME, PUBLISH_TIME + 1]) {
    const releasedPost = {
      id: 'timed-id',
      slug: SCHEDULED_SLUG,
      title: 'timed-title',
      date: '2026-02-01',
      publishedAt: PUBLISH_TIME,
      status: 'published',
      description: 'timed-description',
      tags: ['timed-tag'],
      category: 'timed-category',
    }
    expect(await (await get('posts.json', now))!.json()).toEqual([releasedPost, LIVE_POST])
    expect(await (await get('search.json', now))!.json()).toEqual([
      LIVE_ENTRY,
      { slug: SCHEDULED_SLUG, text: 'timed-title timed-category timed-tag \n## timed-heading\n\ntimed-body' },
    ])
    for (const key of [...listKeys, ...pageKeys]) {
      const after = await get(key, now)
      expect(after?.status).toBe(200)
      expect(after?.headers.get('Cache-Control')).toBe('no-store')
      const body = await after!.text()
      expect(body).toContain('timed-title')
      expect(body).not.toContain('"scheduled"')
      expect(body).not.toMatch(DRAFT)
      // 一覧では、公開済みの記事も失われていないことを確かめる。
      if (listKeys.includes(key)) expect(body).toContain(LIVE_SLUG)
    }
    const data = await get(dataKey, now)
    expect(data?.status).toBe(200)
    expect(data?.headers.get('Cache-Control')).toBe('no-store')
    expect(await data!.json()).toEqual({
      ...releasedPost,
      body: '\n## timed-heading\n\ntimed-body',
      headings: [{ id: 'section-1', level: 2, line: 2, text: 'timed-heading' }],
      players: {},
    })
    const image = await get(imageKey, now)
    expect(image?.status).toBe(200)
    expect(pngSize(await image!.arrayBuffer())).toEqual([1200, 630])
  }

  expect(await get('other', PUBLISH_TIME)).toBeUndefined()
})

test('Workerは、公開時刻を過ぎた予約記事だけを、それぞれの内容で配信する', async () => {
  const laterSlug = '2026-02-02-later'
  const { root, readDist } = await buildSite({
    cloudflare: true,
    files: { [`posts/${laterSlug}.md`]: '---\npublishedAt: 2099-02-01 12:01\n---\n# later-title\n\nlater-body' },
  })
  const schedule: Schedule = JSON.parse(await readFile(join(root, '.emblenote/schedule.json'), 'utf8'))
  const handle = createBlogHandler(schedule)
  const assets = { fetch: async (url: string) => Response.json(JSON.parse(await readDist(new URL(url).pathname))) }
  const get = async (key: string, now: number) =>
    (await handle({ url: `https://blog.test/blog/${key}` }, assets, now)) as Response

  const LATER_TIME = PUBLISH_TIME + 60_000
  for (const key of ['posts.json', 'search.json', 'feed.xml']) {
    const body = await (await get(key, LATER_TIME - 1)).text()
    expect(body).toContain('timed-title')
    expect(body).not.toMatch(/later/)
    expect(await (await get(key, LATER_TIME)).text()).toContain('later-title')
  }
  for (const key of [laterSlug, `data/${laterSlug}.json`, `og/${laterSlug}.png`]) {
    expect((await get(key, LATER_TIME - 1)).status).toBe(404)
  }

  const images = new Set<string>()
  for (const [slug, title, other] of [
    [SCHEDULED_SLUG, 'timed-title', 'later'],
    [laterSlug, 'later-title', 'timed'],
  ]) {
    const entry = schedule.entries.find(({ article }) => article.slug === slug)!
    for (const [key, type] of [
      [slug, 'text/html; charset=utf-8'],
      [`data/${slug}.json`, 'application/json'],
    ]) {
      const response = await get(key, LATER_TIME)
      expect(response.headers.get('Content-Type')).toBe(type)
      const body = await response.text()
      expect(body).toContain(title)
      expect(body).not.toContain(other)
      if (key === slug) expect(body).toBe(entry.html)
    }
    const image = Buffer.from(await (await get(`og/${slug}.png`, LATER_TIME)).arrayBuffer()).toString('base64')
    expect(image).toBe(entry.png)
    images.add(image)
  }
  expect(images.size).toBe(2)
})

test('Workerは、予約データに下書きが混ざっていても公開しない', async () => {
  const article = {
    ...{ id: 'x', slug: '2026-03-01-x', title: 'draft-secret', date: '2026-03-01', publishedAt: 0, status: 'draft' },
    ...{ description: '', tags: [], body: 'draft-secret', headings: [], players: {} },
  }
  const site = { basePath: '/blog', title: 'Blog', siteUrl: 'https://blog.test' }
  // JSONは型を検査せずに読み込まれるので、型に合わない値も渡されうる。
  const schedule = { site, entries: [{ article, html: 'draft-secret' }] } as unknown as Schedule
  const handle = createBlogHandler(schedule)
  for (const key of ['posts.json', 'search.json', 'feed.xml', article.slug, `data/${article.slug}.json`]) {
    const response = await handle({ url: `https://blog.test/blog/${key}` }, { fetch: async () => Response.json([]) })
    expect(await response!.text()).not.toMatch(DRAFT)
  }
})

function pngSize(data: ArrayBuffer) {
  const png = Buffer.from(data)
  return [png.readUInt32BE(16), png.readUInt32BE(20)]
}

test('ブログ用HTMLでは head の共有情報だけを置換し、スクリプトとSVGを保つ', async () => {
  const script = '<script>const text = "<title>keep</title>"</script>'
  const svg = '<svg><title>Icon</title></svg>'
  const html = `<html><head><title>Host</title>${script}
    <meta name="twitter:title" content="Host title">
    <meta name="twitter:description" content="Host description">
    <meta name="twitter:image" content="host.png">
    <meta name="twitter:site" content="@example">
    </head><body>${svg}</body></html>`
  const { readDist } = await buildSite({ cloudflare: false, files: { 'index.html': html } })
  const page = await readDist(`blog/${LIVE_SLUG}/index.html`)
  expect(page).toContain('<title>A &amp; B | Blog</title>')
  expect(page).not.toMatch(/Host|host\.png/)
  expect(page).toContain('@example')
  expect(page).toContain(script)
  expect(page).toContain(svg)
})

test('SSRビルドにはブログのHTMLや予約データを出力しない', async () => {
  const root = await createSite()
  await writeFile(join(root, 'server.js'), 'export const render = () => "app"')
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [blog({ cloudflare: true })],
    build: { ssr: 'server.js' },
  })
  expect(await readdir(join(root, 'dist'))).toEqual(['server.mjs'])
  expect(await readdir(root)).not.toContain('.emblenote')
})

test('headの閉じタグ直後にメタデータがあってもHTMLを重複させない', async () => {
  const html = '<html><head><title>Host</title></head><meta property="og:title" content="Host"><body>Body</body></html>'
  const { readDist } = await buildSite({ cloudflare: false, files: { 'index.html': html } })
  const page = await readDist('blog/index.html')
  expect(page.match(/<\/head>/g)).toHaveLength(1)
  expect(page).not.toContain('Host')
})
