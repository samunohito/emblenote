import { expect, test } from 'vitest'
import { loadPosts } from '../src/markdown/load-posts.js'
import { createTempDir } from './temp-dir.js'

test('下書きはプレビューでのみ読み込む', async () => {
  const { root, write } = await createTempDir()
  await write('2026-01-01-live.md', '# Live')
  await write('drafts/2026-02-01-hidden.md', '# Hidden')
  await write('2026-02-01-draft.md', '---\npublished: false\n---\n# Draft')

  const preview = await loadPosts(root, { preview: true, now: 0, timeZone: 'Asia/Tokyo' })
  expect(preview.filter((post) => post.draft)).toHaveLength(2)

  const published = await loadPosts(root, { now: 0, timeZone: 'Asia/Tokyo' })
  expect(published.map((post) => post.slug)).toEqual(['2026-01-01-live'])
})

test('存在しない日付はエラーにする', async () => {
  const { root, write } = await createTempDir()
  await write('2026-02-01-timed.md', '---\npublishedAt: 2026-02-29 00:00\n---\n# Invalid')
  await expect(loadPosts(root, { now: 0, timeZone: 'UTC' })).rejects.toThrow(/Invalid date/)
})

test('夏時間で飛ばされる時刻はエラーにする', async () => {
  const { root, write } = await createTempDir()
  await write('2026-03-08-skipped.md', '---\npublishedAt: 2026-03-08 02:30\n---\n# Skipped')
  await expect(loadPosts(root, { now: 0, timeZone: 'America/New_York' })).rejects.toThrow('Invalid local time')
})

test('オフセット付きとタイムゾーン指定の日時を同じ時刻に解釈し、同時刻はスラッグ順に並べる', async () => {
  const { root, write } = await createTempDir()
  await write('2026-06-01-b.md', '---\npublishedAt: 2026-06-01 12:00\n---\n# Article')
  await write('2026-06-01-a.md', '---\npublishedAt: 2026-06-01T18:00:00+02:00\n---\n# Article')

  const posts = await loadPosts(root, { now: Date.parse('2026-06-01T16:00:00Z'), timeZone: 'America/New_York' })
  expect(posts.map((post) => post.slug)).toEqual(['2026-06-01-a', '2026-06-01-b'])
  expect(posts[0].time).toBe(posts[1].time)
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
  await expect(loadPosts(root, { now: Date.now(), timeZone: 'UTC' })).rejects.toThrow(message)
})
