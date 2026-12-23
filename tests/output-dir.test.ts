import { chmod, link as hardLink, mkdir, readdir, readFile, stat, symlink, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import {
  type BuildEnvironmentOptions,
  build,
  createLogger,
  type InlineConfig,
  type Plugin,
  preview,
  type Rolldown,
  resolveConfig,
} from 'vite'
import { expect, onTestFinished, test, vi } from 'vitest'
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
    run: (config: InlineConfig, ...plugins: Plugin[]) =>
      build({
        ...{ ...config, root, configFile: false, logLevel: 'silent' },
        plugins: [blog({ cloudflare: true }), ...plugins],
      }),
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
  // 入れ子の出力先は残されるので、その途中にあるリンクの先まで空にされる。
  [
    '入れ子の output の途中が、原稿の親へのリンク',
    (root) => withOutput([{ dir: join(root, 'dist') }, { dir: join(root, 'dist/link/sub') }]),
  ],
  ['output.dir が予約データのフォルダ', (root) => withOutput({ dir: join(root, '.emble-note') })],
  ['output.dir が予約データの旧フォルダ', (root) => withOutput({ dir: join(root, '.emblenote') })],
  [
    'rollupOptions の output.dir',
    (root) => ({ build: { rollupOptions: { output: { dir: join(root, 'posts/drafts') } } } }),
  ],
  ['環境ごとの outDir', () => ({ environments: { client: { build: { outDir: 'posts/drafts' } } } })],
])('出力先が原稿や予約データと重なるなら、何も消さずに中断する（%s）', async (_, config) => {
  const { root, run, sources } = await setup()
  await mkdir(join(root, 'dist'))
  await symlink(root, join(root, 'dist/link'))
  await expect(run(config(root))).rejects.toThrow(/must be outside/)
  expect(await sources()).toEqual(SOURCES)
})

// Viteはリンクをたどってコピーや削除を行うため、パスの文字列だけでは重なりに気づけない。
test.each([
  ['public が原稿のフォルダ', 'public', 'posts'],
  ['public が下書きのフォルダ', 'public', 'posts/drafts'],
  ['dist が原稿のフォルダ', 'dist', 'posts'],
  ['dist が下書きのフォルダ', 'dist', 'posts/drafts'],
])(
  'シンボリックリンクで原稿や予約データと重なるなら、何も消さずに中断する（%s へのリンク）',
  async (_, link, target) => {
    const { root, run, sources } = await setup()
    await mkdir(join(root, target), { recursive: true })
    await symlink(join(root, target), join(root, link))
    await expect(run({})).rejects.toThrow(/must be outside/)
    expect(await sources()).toEqual(SOURCES)
  },
)

test.each([
  ['原稿のフォルダ', 'public/content', 'posts'],
  ['下書きのフォルダの親', 'public/deep/site', '.'],
  ['下書きのファイル', 'public/note.txt', 'posts/drafts/2026-02-01-hidden.md'],
  ['公開記事の原稿', 'public/note.md', 'posts/2026-01-01-live.md'],
])('public の中に%sへのシンボリックリンクがあれば中断する', async (_, link, target) => {
  const { root, run, sources } = await setup()
  await mkdir(dirname(join(root, link)), { recursive: true })
  await symlink(join(root, target), join(root, link))
  await expect(run({})).rejects.toThrow(/must be outside/)
  expect(await sources()).toEqual(SOURCES)
})

test('public の中に原稿のハードリンクがあれば中断する', async () => {
  const { root, run } = await setup()
  await mkdir(join(root, 'public'))
  await hardLink(join(root, 'posts/drafts/2026-02-01-hidden.md'), join(root, 'public/note.txt'))
  await expect(run({})).rejects.toThrow(/must be outside/)
})

test('予約データが public の中のファイルとハードリンクなら中断する', async () => {
  const { root, run } = await setup()
  await run({})
  await mkdir(join(root, 'public'))
  await hardLink(join(root, '.emble-note/schedule.json'), join(root, 'public/note.txt'))
  await expect(run({})).rejects.toThrow(/must not be a link/)
})

test('予約データが原稿とハードリンクなら、原稿を上書きせずに中断する', async () => {
  const { root, run } = await setup()
  const draft = join(root, 'posts/drafts/2026-02-01-hidden.md')
  await mkdir(join(root, '.emble-note'))
  await hardLink(draft, join(root, '.emble-note/schedule.json'))
  await expect(run({})).rejects.toThrow(/must not be a link/)
  expect(await readFile(draft, 'utf8')).toBe('# title')
})

// ほかのプラグインは、ビルドの途中でも public や予約データの保存先にファイルを作れる。
test('ビルドの途中で public に置かれたリンクも、コピーされる前に調べる', async () => {
  const { root, run } = await setup()
  await mkdir(join(root, 'public'))
  const linker: Plugin = {
    name: 'linker',
    buildEnd: () => symlink(join(root, 'posts/drafts'), join(root, 'public/archive')),
  }
  await expect(run({}, linker)).rejects.toThrow(/must be outside/)
  expect(await readdir(root)).not.toContain('dist')
})

test('ビルドの途中で予約データの保存先がリンクになっても、書き込まずに中断する', async () => {
  const { root, run } = await setup()
  await mkdir(join(root, '.emble-note'))
  await mkdir(join(root, 'dist'))
  const linker: Plugin = {
    name: 'linker',
    generateBundle: () => symlink(join(root, 'dist/plan.json'), join(root, '.emble-note/schedule.json')),
  }
  await expect(run({}, linker)).rejects.toThrow(/must not be a link/)
  expect(await readdir(join(root, 'dist'))).not.toContain('plan.json')
})

test('監視ビルドでは、開始後に追加されたリンクも再ビルドのたびに調べる', async () => {
  const { root, write } = await createTempDir()
  await write('index.html', '<script type="module" src="/main.js"></script>')
  await write('main.js', 'console.log(1)')
  await write('public/robots.txt', '')
  await write('posts/drafts/2026-02-01-hidden.md', '# title')
  const watcher = (await build({
    ...{ root, configFile: false, logLevel: 'silent', plugins: [blog()] },
    build: { watch: {} },
  })) as Rolldown.RolldownWatcher
  onTestFinished(() => watcher.close())
  const events: string[] = []
  watcher.on('event', ({ code }) => void events.push(code))
  await vi.waitFor(() => expect(events).toContain('END'), 5000)

  await symlink(join(root, 'posts/drafts'), join(root, 'public/archive'))
  await write('main.js', 'console.log(2)')
  await vi.waitFor(() => expect(events).toContain('ERROR'), 5000)
  expect(await readdir(join(root, 'dist'))).not.toContain('archive')
}, 15_000)

test('下書きのフォルダがリンクでも、その実体の中には出力しない', async () => {
  const { root, write } = await createTempDir()
  await write('separate/img/one.png', 'image')
  await mkdir(join(root, 'posts'))
  await symlink(join(root, 'separate'), join(root, 'posts/drafts'))
  await expect(resolve(root, { build: { outDir: 'separate/img' } })).rejects.toThrow(/must be outside/)
})

test('原稿と関係のないリンクは、循環していても public に置ける', async () => {
  const { root, write } = await createTempDir()
  await write('shared/image.png', 'image')
  await mkdir(join(root, 'public'))
  await symlink(join(root, 'shared'), join(root, 'public/shared'))
  await symlink(join(root, 'public'), join(root, 'public/loop'))
  await symlink(join(root, 'missing'), join(root, 'public/broken'))
  expect((await resolve(root, {})).publicDir).toBe(join(root, 'public'))
})

// ビルド中に出力先のリンクが作り直されると書き込み先が変わるため、リンク先によらず拒否する。
test.each([
  ['.emble-note', 'dist'],
  ['.emble-note', 'dist/missing'],
  ['.emble-note', 'elsewhere'],
  ['.emble-note/schedule.json', 'dist/plan.json'],
  ['.emblenote', 'dist'],
  ['.emblenote', 'dist/missing'],
  ['.emblenote/schedule.json', 'dist/plan.json'],
])('予約データの保存先 %s がリンクなら中断する（%s へのリンク）', async (link, target) => {
  const { root, run } = await setup()
  await mkdir(join(root, 'dist'))
  await mkdir(join(root, 'elsewhere'))
  await mkdir(dirname(join(root, link)), { recursive: true })
  await symlink(join(root, target), join(root, link))
  await expect(run({})).rejects.toThrow(/must not be a link/)
})

test('予約データの旧フォルダだけがあれば、そこに書き出す', async () => {
  const { root, run } = await setup()
  await mkdir(join(root, '.emblenote'))
  await run({})
  expect(JSON.parse(await readFile(join(root, '.emblenote/schedule.json'), 'utf8')).entries).toEqual([])
  expect(await readdir(root)).not.toContain('.emble-note')
})

// 古いデータを読み込むWorkerが残っていると、取り消した予約記事が公開される。
test('予約データの新旧のフォルダがあれば、新しいほうに書き出し、古いデータが残っていると警告する', async () => {
  const { root, run } = await setup()
  await mkdir(join(root, '.emble-note'))
  await mkdir(join(root, '.emblenote'))
  const warnOnce = vi.fn()
  const customLogger = { ...createLogger('silent'), warnOnce }
  await run({ customLogger })
  expect(JSON.parse(await readFile(join(root, '.emble-note/schedule.json'), 'utf8')).entries).toEqual([])
  expect(await readdir(join(root, '.emblenote'))).toEqual([])
  expect(warnOnce).not.toHaveBeenCalled()

  await writeFile(join(root, '.emblenote/schedule.json'), 'old')
  await run({ customLogger })
  expect(await readFile(join(root, '.emblenote/schedule.json'), 'utf8')).toBe('old')
  expect(warnOnce).toHaveBeenCalledWith(expect.stringContaining('.emblenote/schedule.json'))
})

test('新しいフォルダを使っていても、旧フォルダの予約データが public から参照されていれば中断する', async () => {
  const { root, run } = await setup()
  await mkdir(join(root, '.emble-note'))
  await mkdir(join(root, '.emblenote'))
  await mkdir(join(root, 'public'))
  await writeFile(join(root, '.emblenote/schedule.json'), 'old')
  await symlink(join(root, '.emblenote/schedule.json'), join(root, 'public/note.txt'))
  await expect(run({})).rejects.toThrow(/must be outside/)
})

test('予約データのファイルのアクセス権を、再ビルドしても保つ', async () => {
  const { root, run } = await setup()
  await run({})
  const file = join(root, '.emble-note/schedule.json')
  await chmod(file, 0o600)
  await run({})
  expect((await stat(file)).mode & 0o777).toBe(0o600)
})

test.each([
  ['public の中からも参照されている', 'public/note.txt', 'shared/draft.md'],
  ['出力先の中にある', undefined, 'dist/draft.md'],
])('原稿がリンクで、その実体が%sなら中断する', async (_, publicLink, target) => {
  const { root, run } = await setup()
  await mkdir(dirname(join(root, target)))
  await writeFile(join(root, target), '# secret')
  await symlink(join(root, target), join(root, 'posts/drafts/2026-03-01-linked.md'))
  if (publicLink) {
    await mkdir(join(root, 'public'))
    await symlink(join(root, target), join(root, publicLink))
  }
  await expect(run({})).rejects.toThrow(/must be outside/)
  expect(await readFile(join(root, target), 'utf8')).toBe('# secret')
})

test.each<[string, InlineConfig]>([
  ['コピーしない設定', { build: { copyPublicDir: false } }],
  ['ファイルを書き出さない設定', { build: { write: false } }],
  [
    'ビルドしない環境だけがコピーする設定',
    { build: { copyPublicDir: false }, environments: { ssr: { build: { copyPublicDir: true } } } },
  ],
])('public をコピーしないビルドでは、中身を問わない（%s）', async (_, config) => {
  const { root, run } = await setup()
  await mkdir(join(root, 'public'))
  await mkdir(join(root, 'dist'))
  await symlink(join(root, 'posts'), join(root, 'public/content'))
  await run(config)
  expect(await readdir(join(root, 'dist'))).not.toContain('content')

  const server = await preview({ ...config, root, configFile: false, logLevel: 'silent', plugins: [blog()] })
  await server.close()
})

test.each([
  ['下書きのフォルダへのシンボリックリンク', symlink, 'posts/drafts'],
  ['予約データへのシンボリックリンク', symlink, '.emble-note/schedule.json'],
  ['下書きのハードリンク', hardLink, 'posts/drafts/2026-02-01-hidden.md'],
])('preview は、配信するフォルダの中に%sがあれば中断する', async (_, link, target) => {
  const { root, run } = await setup()
  await run({})
  await link(join(root, target), join(root, 'dist/private'))
  const start = async () => (await preview({ root, configFile: false, logLevel: 'silent', plugins: [blog()] })).close()
  await expect(start()).rejects.toThrow(/must be outside/)
})

test.each(['posts', '.emble-note', '.emblenote'])('preview でも、%s を配信する設定は拒否する', async (outDir) => {
  const { root } = await setup()
  const config: InlineConfig = { root, build: { outDir }, configFile: false, logLevel: 'silent', plugins: [blog()] }
  const start = async () => (await preview(config)).close()
  await expect(start()).rejects.toThrow(/must be outside/)
})

test('下書きのフォルダが public へのリンクなら中断する', async () => {
  const { root, write } = await createTempDir()
  await write('public/drafts/2026-02-01-hidden.md', '# title')
  await mkdir(join(root, 'posts'))
  await symlink(join(root, 'public/drafts'), join(root, 'posts/drafts'))
  await expect(resolve(root, {})).rejects.toThrow(/must be outside/)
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
  // 開発サーバーなら、出力先と publicDir の両方を、設定を解決した時点で調べる。
  return resolveConfig({ ...config, root, configFile: false, logLevel: 'silent', plugins: [blog(options)] }, 'serve')
}

function withOutput(output: NonNullable<BuildEnvironmentOptions['rolldownOptions']>['output']): InlineConfig {
  return { build: { rolldownOptions: { output } } }
}
