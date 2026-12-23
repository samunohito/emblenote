import { expect, test } from '@playwright/test'
import { servers } from './servers.js'

test('標準UI: 下書きの表示、検索、記事への移動と履歴', async ({ page }) => {
  const externalRequests: string[] = []
  page.on('request', (request) => {
    if (!request.url().includes('127.0.0.1')) externalRequests.push(request.url())
  })

  await page.goto(`${servers.minimal.url}/blog`)
  await expect(page.getByText('下書き', { exact: false })).toBeVisible()
  await page.getByRole('searchbox').fill('日本語')
  // 読み込み中は一覧ごと消えるので、消えた記事ではなく残った記事を照合する。
  await expect(page.locator('.en-root').getByRole('link')).toHaveText([/最初の記事/])

  await page.getByRole('link', { name: /最初の記事/ }).click()
  await expect(page.locator('article h1')).toHaveText('最初の記事')
  await page.reload()
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /最初の記事/)
  await page.goBack()
  await expect(page.getByRole('searchbox')).toBeVisible()

  expect(externalRequests).toEqual([])
})

test('独自UI: ホストのルーターとの共存、スタイル、目次', async ({ page }) => {
  await page.goto(`${servers.customUi.url}/notes`)
  await page.getByLabel('メモ').fill('keep')
  await page.getByRole('button', { name: '開発' }).click()
  await expect(page.getByText('夏の記録')).toHaveCount(0)

  await page.getByText('最初の記事').click()
  await expect(page.locator('article h2')).toHaveText('最初の記事')
  await expect(page.locator('article h3')).toHaveClass(/underline/)
  await page.locator('summary').click()
  await page.getByRole('link', { name: 'こんにちは' }).click()
  await expect(page.locator('article h3:target')).toHaveText('こんにちは')

  // ホスト側の入力が残っていれば、ページ全体は再読み込みされていない。
  await page.getByText('記事一覧').click()
  await expect(page.getByLabel('メモ')).toHaveValue('keep')
})

test.describe('Cloudflare Worker', () => {
  test.use({ baseURL: servers.cloudflare.url })

  test.describe('JavaScript無効', () => {
    test.use({ javaScriptEnabled: false })

    test('記事のHTMLにメタデータを含む', async ({ page }) => {
      await page.goto('/blog/2026-01-01-start')
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /最初の記事/)
    })
  })

  test('OGP画像を配信する', async ({ request }) => {
    const image = await request.get('/blog/og/2026-01-01-start.png')
    expect(image.headers()['content-type']).toContain('image/png')
  })

  for (const key of ['posts.json', 'feed.xml', 'search.json']) {
    test(`${key} に未公開の記事を含めない`, async ({ request }) => {
      const response = await request.get(`/blog/${key}`)
      expect(response.status()).toBe(200)
      const body = await response.text()
      expect(body).toContain('最初の記事')
      expect(body).not.toContain('secret')
    })
  }

  for (const key of ['2026-02-03-future', 'data/2026-02-03-future.json', 'og/2026-02-03-future.png']) {
    test(`公開前の ${key} は404を返す`, async ({ request }) => {
      const response = await request.get(`/blog/${key}`)
      expect(response.status()).toBe(404)
    })
  }
})

test('標準UIでキーボード操作すると記事タイトルへ移り、戻ると元のリンクに復帰する', async ({ page }) => {
  await page.goto(`${servers.minimal.url}/blog`)
  const link = page.getByRole('link', { name: /最初の記事/ })
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('article h1')).toBeFocused()
  await page.goBack()
  await expect(link).toBeFocused()
})
