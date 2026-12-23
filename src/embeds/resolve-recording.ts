import type { Recording } from '../core/types.js'

const SUNO_HOSTS = ['suno.com', 'www.suno.com']
const SOUNDCLOUD_SHORT_HOST = 'on.soundcloud.com'
const SOUNDCLOUD_HOSTS = ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', SOUNDCLOUD_SHORT_HOST]
const TIMEOUT_MS = 8000

/** 曲のURLから埋め込みに必要な情報を得る。対象外のURLは undefined を返す。 */
export async function resolveRecording(href: string): Promise<Recording | undefined> {
  const url = new URL(href)
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  if (isServedBy(SUNO_HOSTS, url)) return resolveSuno(url, signal)
  if (isServedBy(SOUNDCLOUD_HOSTS, url)) return resolveSoundCloud(url, signal)
}

async function resolveSuno(url: URL, signal: AbortSignal): Promise<Recording | undefined> {
  const isShortLink = url.pathname.startsWith('/s/')
  const song = isShortLink ? await expandShortLink(url, SUNO_HOSTS, signal) : url
  const id = /^\/song\/([a-z0-9-]+)\/?$/i.exec(song.pathname)?.[1]
  if (id) return { service: 'Suno', url: `https://suno.com/song/${id}` }
}

async function resolveSoundCloud(url: URL, signal: AbortSignal): Promise<Recording | undefined> {
  const isShortLink = url.hostname === SOUNDCLOUD_SHORT_HOST
  const track = isShortLink ? await expandShortLink(url, SOUNDCLOUD_HOSTS, signal) : url
  if (!/^\/[\w-]+\/[\w-]+\/?$/.test(track.pathname)) return

  const permalink = 'https://soundcloud.com' + track.pathname.replace(/\/$/, '')
  return { service: 'SoundCloud', url: permalink, id: await fetchSoundCloudTrackId(permalink, signal) }
}

/** 曲IDはURLに含まれないため、oEmbedが返す埋め込みHTMLから取り出す。 */
async function fetchSoundCloudTrackId(permalink: string, signal: AbortSignal) {
  const query = new URLSearchParams({ format: 'json', url: permalink })
  const response = await fetch('https://soundcloud.com/oembed?' + query, { signal, redirect: 'error' })
  if (!response.ok) throw new Error(`SoundCloud oEmbed: ${response.status}`)

  const { html } = await response.json()
  const playerUrl = /src="([^"]+)"/.exec(html)?.[1]
  const apiUrl = playerUrl && new URL(playerUrl).searchParams.get('url')
  const id = apiUrl && /^https:\/\/api\.soundcloud\.com\/tracks\/(\d+)$/.exec(apiUrl)?.[1]
  if (!id) throw new Error('Missing SoundCloud track ID')
  return Number(id)
}

/** 短縮リンクを1段だけ展開する。別サービスへの転送はエラーにする。 */
async function expandShortLink(url: URL, hosts: string[], signal: AbortSignal) {
  const response = await fetch(url, { method: 'HEAD', redirect: 'manual', signal })
  const location = response.headers.get('location')
  if (!location) throw new Error('Missing redirect')
  const expanded = new URL(location, url)
  if (!isServedBy(hosts, expanded)) throw new Error('Unexpected redirect')
  return expanded
}

function isServedBy(hosts: string[], url: URL) {
  return url.protocol === 'https:' && !url.port && !url.username && !url.password && hosts.includes(url.hostname)
}
