import { expect, onTestFinished, test, vi } from 'vitest'
import { type LoadOptions, loadPosts } from '../src/markdown/load-posts.js'
import { createTempDir } from './temp-dir.js'

const options: LoadOptions = { statuses: ['published'], now: 0, timeZone: 'UTC' }

test('公開状態を front matter から決め、指定した状態の記事だけを読み込む', async () => {
  const { root, write } = await createTempDir()
  await write('2026-01-01-live.md', '# Live')
  await write('2026-02-01-draft.md', '---\npublished: false\n---\n# Draft')
  await write('2026-03-01-timed.md', '---\npublishedAt: 2099-01-01 00:00\n---\n# Timed')
  // 下書きの公開日時は、予約として扱わない。
  await write('2026-04-01-both.md', '---\npublished: false\npublishedAt: 2099-01-01 00:00\n---\n# Both')

  const load = async (...statuses: LoadOptions['statuses']) =>
    (await loadPosts(root, { ...options, statuses })).map(({ slug, status }) => [slug, status]).sort()

  const published = ['2026-01-01-live', 'published']
  const scheduled = ['2026-03-01-timed', 'scheduled']
  const drafts = ['2026-02-01-draft', '2026-04-01-both'].map((slug) => [slug, 'draft'])
  expect(await load('published')).toEqual([published])
  expect(await load('published', 'scheduled')).toEqual([published, scheduled])
  expect(await load('published', 'scheduled', 'draft')).toEqual([published, scheduled, ...drafts].sort())
})

// 以前は drafts/ の原稿を下書きとして扱っていた。残っていても、公開も表示もしない。
test('サブフォルダの原稿は読み込まない', async () => {
  const { root, write } = await createTempDir()
  await write('2026-01-01-live.md', '# Live')
  await write('drafts/2026-02-01-hidden.md', '# Hidden')
  const posts = await loadPosts(root, { ...options, statuses: ['published', 'scheduled', 'draft'] })
  expect(posts.map(({ slug }) => slug)).toEqual(['2026-01-01-live'])
})

test('曲のURLを解決できなくても、記事を読み込んで通常のリンクとして残す', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 500 }))
  onTestFinished(() => void vi.unstubAllGlobals())
  const { root, write } = await createTempDir()
  await write('2026-01-01-song.md', '# Song\n\nhttps://soundcloud.com/a/b\n\nhttps://suno.com/song/abcd')

  const [article] = await loadPosts(root, { ...options, music: true })
  expect(article.players).toEqual({ 4: { service: 'Suno', url: 'https://suno.com/song/abcd' } })
})

test('値が空欄の項目は、省略したものとして扱う', async () => {
  const { root, write } = await createTempDir()
  await write('2026-01-01-blank.md', '---\ncategory:\nimage:\ntags:\ndescription:\npublishedAt:\nid:\n---\n# Blank')
  const [article] = await loadPosts(root, options)
  expect(JSON.parse(JSON.stringify(article))).toEqual({
    ...{ id: '2026-01-01-blank', slug: '2026-01-01-blank', title: 'Blank', date: '2026-01-01' },
    ...{ publishedAt: Date.parse('2026-01-01T00:00:00Z'), status: 'published', description: '', tags: [] },
    ...{ body: '', headings: [], players: {} },
  })
})

test('存在しない日付はエラーにする', async () => {
  const { root, write } = await createTempDir()
  await write('2026-02-01-timed.md', '---\npublishedAt: 2026-02-29 00:00\n---\n# Invalid')
  await expect(loadPosts(root, options)).rejects.toThrow(/Invalid date/)
})

test('夏時間で飛ばされる時刻はエラーにする', async () => {
  const { root, write } = await createTempDir()
  await write('2026-03-08-skipped.md', '---\npublishedAt: 2026-03-08 02:30\n---\n# Skipped')
  await expect(loadPosts(root, { ...options, timeZone: 'America/New_York' })).rejects.toThrow('Invalid local time')
})

test('オフセット付きとタイムゾーン指定の日時を同じ時刻に解釈し、同時刻はスラッグ順に並べる', async () => {
  const { root, write } = await createTempDir()
  await write('2026-06-01-b.md', '---\npublishedAt: 2026-06-01 12:00\n---\n# Article')
  await write('2026-06-01-a.md', '---\npublishedAt: 2026-06-01T18:00:00+02:00\n---\n# Article')

  const posts = await loadPosts(root, {
    ...options,
    now: Date.parse('2026-06-01T16:00:00Z'),
    timeZone: 'America/New_York',
  })
  expect(posts.map((post) => post.slug)).toEqual(['2026-06-01-a', '2026-06-01-b'])
  expect(posts[0].publishedAt).toBe(posts[1].publishedAt)
})

test.each([
  ['published が真偽値でない', 'published: "false"', 'Invalid metadata'],
  ['ID が重複している', 'id: 2026-06-01-a', 'duplicate id'],
  ['tags が配列でない', 'tags: React', 'Invalid article fields'],
  ['image がHTTPSでもサイト内の絶対パスでもない', 'image: //example.com/a.png', 'Invalid image'],
])('不正なメタデータはエラーにする: %s', async (_, frontMatter, message) => {
  const { root, write } = await createTempDir()
  await write('2026-06-01-a.md', '# Article')
  await write('2026-06-01-b.md', `---\n${frontMatter}\n---\n# Article`)
  await expect(loadPosts(root, options)).rejects.toThrow(message)
})

test('題名から装飾と末尾の # を除き、本文の行番号は保つ', async () => {
  const { root, write } = await createTempDir()
  await write('2026-01-01-title.md', '# **重要** [変更](https://example.com) と `#` #\n\n## 本文')
  const [post] = await loadPosts(root, options)
  expect(post.title).toBe('重要 変更 と #')
  expect(post.headings[0].line).toBe(2)
})

test('午前0時がない日でも明示された公開日時を使い、ファイル名の日付は検証する', async () => {
  const { root, write } = await createTempDir()
  const source = '---\npublishedAt: 2018-11-04T12:00:00-02:00\n---\n# Title'
  await write('2018-11-04-valid.md', source)
  const settings = { ...options, now: Date.now(), timeZone: 'America/Sao_Paulo' }
  const [post] = await loadPosts(root, settings)
  expect(post.publishedAt).toBe(Date.parse('2018-11-04T14:00:00Z'))
  await write('2018-02-30-invalid.md', source)
  await expect(loadPosts(root, settings)).rejects.toThrow('Invalid date')
})
