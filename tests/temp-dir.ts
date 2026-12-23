import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { onTestFinished } from 'vitest'

/** テスト終了時に削除される一時ディレクトリを作る。 */
export async function createTempDir() {
  const root = await mkdtemp(join(tmpdir(), 'emble-note-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))

  async function write(file: string, content: string) {
    const path = join(root, file)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, content)
  }
  return { root, write }
}
