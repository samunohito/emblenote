import { readdir, readFile, symlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import tailwind from '@tailwindcss/vite'
import { build } from 'vite'
import { expect, test } from 'vitest'
import { createBlogHandler } from '../src/cloudflare/index.js'
import type { Schedule } from '../src/core/index.js'
import { blog } from '../src/vite/index.js'
import { createTempDir } from './temp-dir.js'

const SCHEDULED_SLUG = '2026-02-01-timed'
const PUBLISH_TIME = Date.parse('2099-02-01T03:00:00Z')
const UNPUBLISHED = /private|timed-secret|予約本文|2026-02-01/

/** 公開・下書き・予約の記事を1つ以上持つサイトをビルドする。 */
async function buildSite(options: { cloudflare: boolean }) {
  const { root, write } = await createTempDir()
  await write('index.html', '<html><head><title>Host</title></head><body></body></html>')
  await write('posts/2026-01-01-live.md', '# A & B\n\n公開')
  await write('posts/drafts/2026-02-01-hidden.md', '# private')
  await write('posts/2026-02-01-draft.md', '---\npublished: false\n---\n# private')
  await write(
    `posts/${SCHEDULED_SLUG}.md`,
    '---\npublishedAt: 2099-02-01 12:00\nid: fixed\n---\n# timed-secret\n\n予約本文',
  )
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [blog({ cloudflare: options.cloudflare, ogImage: options.cloudflare, siteUrl: 'https://blog.test' })],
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
      expect(await readFile(join(file.parentPath, file.name), 'utf8')).not.toMatch(UNPUBLISHED)
    }
    expect(await readDist('index.html')).toContain('Host')
    expect(await readDist('blog/feed.xml')).toContain('A &amp; B')
    expect(await readDist('blog/2026-01-01-live/index.html')).toContain('og:title')
  },
)

// Tailwindは原稿も走査するため、プラグイン単独のビルドでは混入を検出できない。
test('Tailwindを使うサンプルのCSSで、未公開の記事のクラス名を出力しない', async () => {
  const { root, write } = await createTempDir()
  await symlink(resolve('node_modules'), join(root, 'node_modules'))
  await write('app.css', await readFile('examples/custom-ui/app.css', 'utf8'))
  await write('main.js', "import './app.css'\ndocument.body.className = 'bg-[url(/host.png)]'")
  await write('index.html', '<html><head></head><body><script type="module" src="/main.js"></script></body></html>')
  await write('posts/drafts/2026-02-01-hidden.md', '# 下書き\n\n`bg-[url(/draft-secret.png)]`')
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
  const schedule: Schedule = JSON.parse(await readFile(join(root, '.vite-blog/schedule.json'), 'utf8'))
  expect(schedule.entries).toHaveLength(1)
  expect(schedule.entries[0].article.time).toBe(PUBLISH_TIME)

  const handle = createBlogHandler(schedule)
  const assets = { fetch: async (url: string) => Response.json(JSON.parse(await readDist(new URL(url).pathname))) }
  const get = (key: string, now: number) => handle({ url: `https://blog.test/blog/${key}` }, assets, now)

  const listKeys = ['posts.json', 'search.json', 'feed.xml']
  const pageKeys = [SCHEDULED_SLUG, `data/${SCHEDULED_SLUG}.json`]
  const imageKey = `og/${SCHEDULED_SLUG}.png`

  for (const key of [...listKeys, ...pageKeys, imageKey]) {
    const before = await get(key, PUBLISH_TIME - 1)
    expect(before?.status).toBe(listKeys.includes(key) ? 200 : 404)
    expect(await before!.text()).not.toContain('timed-secret')
  }

  for (const now of [PUBLISH_TIME, PUBLISH_TIME + 1]) {
    for (const key of [...listKeys, ...pageKeys]) {
      const after = await get(key, now)
      expect(after?.status).toBe(200)
      expect(await after!.text()).toContain('timed-secret')
    }
    const image = await get(imageKey, now)
    expect(image?.status).toBe(200)
    expect(pngSize(await image!.arrayBuffer())).toEqual([1200, 630])
  }

  expect(await get('other', PUBLISH_TIME)).toBeUndefined()
})

function pngSize(data: ArrayBuffer) {
  const png = Buffer.from(data)
  return [png.readUInt32BE(16), png.readUInt32BE(20)]
}
