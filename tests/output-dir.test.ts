import { readdir } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { type BuildEnvironmentOptions, build, type InlineConfig, resolveConfig } from 'vite'
import { expect, test } from 'vitest'
import { type BlogOptions, blog } from '../src/vite/index.js'
import { createTempDir } from './temp-dir.js'

const SOURCES = ['2026-01-01-live.md', 'drafts/2026-02-01-hidden.md']

/** 原稿のあるサイトを指定の設定でビルドする。原稿が消えていないか調べる関数も返す。 */
async function setup() {
  const { root, write } = await createTempDir()
  await write('index.html', '<html><head></head><body></body></html>')
  for (const name of SOURCES) await write(join('posts', name), '# title')
  return {
    root,
    run: (config: InlineConfig) =>
      build({ ...config, root, configFile: false, logLevel: 'silent', plugins: [blog({ cloudflare: true })] }),
    sources: async () =>
      (await readdir(join(root, 'posts'), { recursive: true })).filter((name) => name.endsWith('.md')).sort(),
  }
}

// Viteは出力先を空にしてから書き込むため、エラーになるだけでなく原稿が残ることも確かめる。
// output.dir の相対パスは実行したフォルダを基準に書き込まれるので、ビルドするテストでは絶対パスにする。
test.each<[string, (root: string) => InlineConfig]>([
  ['outDir が原稿のフォルダ', () => ({ build: { outDir: 'posts' } })],
  ['outDir が原稿のフォルダの配下', () => ({ build: { outDir: 'posts/drafts' } })],
  ['outDir が原稿のフォルダの親', () => ({ build: { outDir: '.', emptyOutDir: false } })],
  ['output.dir が原稿のフォルダ', (root) => withOutput({ dir: join(root, 'posts') })],
  ['output.dir が原稿のフォルダの配下', (root) => withOutput({ dir: join(root, 'posts/drafts') })],
  [
    '複数の output の1つが原稿のフォルダの配下',
    (root) => withOutput([{ dir: join(root, 'dist') }, { dir: join(root, 'posts/drafts') }]),
  ],
  ['output.dir が予約データのフォルダ', (root) => withOutput({ dir: join(root, '.vite-blog') })],
  [
    'rollupOptions の output.dir',
    (root) => ({ build: { rollupOptions: { output: { dir: join(root, 'posts/drafts') } } } }),
  ],
  ['環境ごとの outDir', () => ({ environments: { client: { build: { outDir: 'posts/drafts' } } } })],
])('出力先が原稿や予約データと重なるなら、何も消さずに中断する（%s）', async (_, config) => {
  const { root, run, sources } = await setup()
  await expect(run(config(root))).rejects.toThrow(/must be outside/)
  expect(await sources()).toEqual(SOURCES)
})

test.each<[string, (root: string) => InlineConfig]>([
  ['posts-dist', () => ({ build: { outDir: 'posts-dist' } })],
  ['site', (root) => withOutput({ dir: join(root, 'site') })],
])('原稿と重ならない出力先 %s にはビルドできる', async (outDir, config) => {
  const { root, run, sources } = await setup()
  await run(config(root))
  expect(await readdir(join(root, outDir))).toContain('blog')
  expect(await sources()).toEqual(SOURCES)
})

// 検査が働かないとリポジトリに書き込む設定も含むので、ビルドせずに設定の解決だけを行う。
test.each<[string, (root: string) => InlineConfig, BlogOptions?]>([
  ['ルート基準の相対パスの output.dir', () => withOutput({ dir: 'posts/drafts' })],
  [
    '実行したフォルダ基準の相対パスの output.dir',
    (root) => withOutput({ dir: relative(process.cwd(), join(root, 'posts/drafts')) }),
  ],
  ['client 以外の環境の outDir', () => ({ environments: { ssr: { build: { outDir: 'posts/drafts' } } } })],
  [
    'ルートの外にある原稿の親',
    () => ({ build: { outDir: '../content', emptyOutDir: true } }),
    { directory: '../content/posts' },
  ],
  ['publicDir が原稿のフォルダ', () => ({ publicDir: 'posts' })],
  ['publicDir が下書きのフォルダ', () => ({ publicDir: 'posts/drafts' })],
  ['publicDir が下書きのフォルダの配下', () => ({ publicDir: 'posts/drafts/images' })],
])('原稿と重なる設定を拒否する（%s）', async (_, config, options) => {
  const { root } = await createTempDir()
  await expect(resolve(root, config(root), options)).rejects.toThrow(/must be outside/)
})

test('下書き以外なら、publicDir を原稿のフォルダの中に置ける', async () => {
  const { root } = await createTempDir()
  expect((await resolve(root, { publicDir: 'posts/public' })).publicDir).toBe(join(root, 'posts/public'))
})

test('publicDir を無効にできる', async () => {
  const { root } = await createTempDir()
  expect((await resolve(root, { publicDir: false })).publicDir).toBe('')
})

function resolve(root: string, config: InlineConfig, options?: BlogOptions) {
  return resolveConfig({ ...config, root, configFile: false, logLevel: 'silent', plugins: [blog(options)] }, 'build')
}

function withOutput(output: NonNullable<BuildEnvironmentOptions['rolldownOptions']>['output']): InlineConfig {
  return { build: { rolldownOptions: { output } } }
}
