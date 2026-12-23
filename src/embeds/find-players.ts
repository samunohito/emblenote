import type { Recording } from '../core/types.js'
import { parser } from '../markdown/parser.js'

/** 単独行に書かれたURLを曲情報に変換し、行番号をキーにして返す。 */
export async function findPlayers(body: string, resolve: (url: string) => Promise<Recording | undefined>) {
  const players: Record<number, Recording> = {}
  await Promise.all(
    findStandaloneUrls(body).map(async ({ url, line }) => {
      const recording = await resolve(url)
      if (recording) players[line] = recording
    }),
  )
  return players
}

function findStandaloneUrls(body: string) {
  const lines = body.split('\n')
  const found: { url: string; line: number }[] = []
  for (const block of parser.parse(body).children) {
    if (block.type !== 'paragraph') continue
    for (const node of block.children) {
      if (node.type !== 'link' || !node.position) continue
      const { line } = node.position.start
      // 行全体がURLと一致するものだけを対象とし、[文字](URL) 形式のリンクは変換しない。
      const isWholeLine = lines[line - 1].trim() === node.url
      if (isWholeLine && node.url.startsWith('https://')) found.push({ url: node.url, line })
    }
  }
  return found
}
