import { existsSync, lstatSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import type { ResolvedConfig } from 'vite'
import { DRAFTS, isMarkdownFile } from '../markdown/load-posts.js'

// 原稿や予約記事が、公開されたり消されたりする設定を拒否する。
// Viteはシンボリックリンクをたどって読み書きするため、書かれたパスと実体の両方で調べる。

/** 出力先と予約データの保存先を調べる。 */
export function assertSafeOutput(config: ResolvedConfig, postsDir: string, scheduleFiles: string[]) {
  const privateDirs = scheduleFiles.map((file) => dirname(file))
  // リンクだと、書き込んだ予約記事が公開されたり、原稿が上書きされたりする。
  // シンボリックリンクの行き先はビルド中にも変わるため、どこを指していても拒否する。
  for (const path of [...privateDirs, ...scheduleFiles]) {
    const stats = lstatSync(path, { throwIfNoEntry: false })
    if (stats?.isSymbolicLink() || (stats?.isFile() && stats.nlink > 1)) {
      throw Error(`Schedule data must not be a link: ${path}`)
    }
  }

  // Viteはビルドの前に出力先を空にするため、重なると原稿が消える。
  const { articleDirs, articleFiles } = getArticlePaths(postsDir)
  const sources = [...articleDirs, ...privateDirs, ...articleFiles].flatMap(withRealPath)
  const parents = articleDirs.flatMap(withRealPath)
  for (const dir of getOutputDirs(config)) {
    const isSafe = withRealPath(dir).every(
      (path) => !sources.some((source) => isInside(path, source)) && !parents.some((parent) => isInside(parent, path)),
    )
    if (!isSafe) throw Error(`Build output must be outside blog sources: ${dir}`)
  }
}

/**
 * publicDir のように、リンク先も含めてそのまま公開されるフォルダを調べる。
 * 原稿のフォルダの中でも、下書き以外なら置いてよい。
 */
export function assertSafePublic(publicDir: string, postsDir: string, scheduleFiles: string[]) {
  const { articleDirs, draftsDir, articleFiles } = getArticlePaths(postsDir)
  const privateDirs = scheduleFiles.map((file) => dirname(file))
  const sourceDirs = [...articleDirs, ...privateDirs].flatMap(withRealPath)
  const secretDirs = [draftsDir, ...privateDirs].flatMap(withRealPath)
  const articleFileIds = new Set(articleFiles.map(getFileId))
  for (const publicPath of walk(publicDir)) {
    const isSafe = withRealPath(publicPath).every(
      (path) =>
        !sourceDirs.some((source) => isInside(path, source)) && !secretDirs.some((parent) => isInside(parent, path)),
    )
    const fileId = getFileId(publicPath)
    if (!isSafe || (fileId && articleFileIds.has(fileId))) {
      throw Error(`Blog sources must be outside public assets: ${publicPath}`)
    }
  }
}

/** 監視すると原稿の変更に気づけるパス。リンク元だけの変更は、フォルダを監視しても分からない。 */
export function getWatchPaths(postsDir: string) {
  return [postsDir, ...getArticlePaths(postsDir).articleFiles].flatMap(withRealPath)
}

function getArticlePaths(postsDir: string) {
  const draftsDir = resolve(postsDir, DRAFTS)
  const articleDirs = [postsDir, draftsDir]
  return { articleDirs, draftsDir, articleFiles: articleDirs.flatMap((dir) => listFiles(dir).filter(isMarkdownFile)) }
}

/** 全環境の出力先を絶対パスで返す。 */
function getOutputDirs({ root, environments }: ResolvedConfig) {
  const outputDirs = Object.values(environments).flatMap(({ build }) => {
    const dirs = [build.rolldownOptions.output ?? []].flat().flatMap(({ dir }) => dir ?? [])
    // output.dir の相対パスは、空にする場所はルート、書き込む場所は実行したフォルダが基準になる。
    return [resolve(root, build.outDir), ...dirs.flatMap((dir) => [resolve(root, dir), resolve(dir)])]
  })
  // 出力先が入れ子だと、Viteは外側から内側までの途中のフォルダも、リンクをたどって空にする。
  return outputDirs.flatMap((dir) => {
    const paths = [dir]
    let parent = dirname(dir)
    while (parent !== paths.at(-1) && outputDirs.some((outer) => isInside(outer, parent))) {
      paths.push(parent)
      parent = dirname(parent)
    }
    return paths
  })
}

/** 指定したパスと、その配下の全てのパス。リンクが循環していても止まるよう、同じ実体のフォルダは1度だけたどる。 */
function* walk(path: string, visited = new Set<string>()): Generator<string> {
  yield path
  if (!statSync(path, { throwIfNoEntry: false })?.isDirectory()) return
  const real = realPath(path)
  if (visited.has(real)) return
  visited.add(real)
  for (const child of listFiles(path)) yield* walk(child, visited)
}

function listFiles(dir: string) {
  return existsSync(dir) ? readdirSync(dir).map((name) => join(dir, name)) : []
}

/** ハードリンクはパスから見分けられないため、ファイルの識別番号で比べる。 */
function getFileId(path: string) {
  const stats = statSync(path, { bigint: true, throwIfNoEntry: false })
  return stats?.isFile() ? `${stats.dev}:${stats.ino}` : undefined
}

function withRealPath(path: string) {
  return [path, realPath(path)]
}

/** 出力先などまだないフォルダは、存在する最も近い親の実体から組み立てる。 */
function realPath(path: string): string {
  try {
    return realpathSync.native(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return join(realPath(dirname(path)), basename(path))
  }
}

function isInside(parent: string, child: string) {
  return child === parent || child.startsWith(parent.endsWith(sep) ? parent : parent + sep)
}
