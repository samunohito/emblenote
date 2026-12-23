import { expect, test } from 'vitest'
import { findPlayers, resolveRecording } from '../src/embeds/index.js'

test('単独行のURLだけをプレイヤーにし、明示的なリンクとコードは変換しない', async () => {
  const url = 'https://suno.com/song/abcd'
  const body = [url, '', `[song](${url})`, '', `    ${url}`].join('\n')
  expect(await findPlayers(body, resolveRecording)).toEqual({ 1: { service: 'Suno', url } })
})
