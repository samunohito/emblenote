import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sortPosts } from '../core/posts.js'
import type { Article } from '../core/types.js'
import { findPlayers } from '../embeds/find-players.js'
import { resolveRecording } from '../embeds/resolve-recording.js'
import { extractExcerpt, extractHeadings, splitTitle } from './content.js'
import { splitFrontMatter, validateFields } from './front-matter.js'
import { parseTimestamp } from './parse-timestamp.js'
import { parser } from './parser.js'

export type LoadOptions = {
  /** 予約中かどうかを判定する基準時刻（エポックミリ秒） */
  now: number
  timeZone: string
  /** 下書きと予約記事も含める（開発サーバー用） */
  preview?: boolean
  /** 予約記事を含める（Workerでの予約公開用） */
  includeScheduled?: boolean
  /** 単独行のSoundCloud・SunoのURLを曲情報に変換する */
  music?: boolean
}

const EXTENSION = '.md'
export const DRAFTS = 'drafts/'
const SLUG = /^(?:drafts\/)?(\d{4}-\d\d-\d\d)-[a-z0-9][a-z0-9-]*$/

export async function loadPosts(dir: string, options: LoadOptions): Promise<Article[]> {
  const articles: Article[] = []
  const usedIds = new Set<string>()
  for (const file of await listMarkdownFiles(dir, !!options.preview)) {
    try {
      const source = await readFile(join(dir, file), 'utf8')
      const article = await parseArticle(file, source, usedIds, options)
      if (article) articles.push(article)
    } catch (error) {
      throw new Error(`${file}: ${error}`)
    }
  }
  return articles.sort(sortPosts)
}

async function listMarkdownFiles(dir: string, includeDrafts: boolean) {
  const names = await readdir(dir)
  if (includeDrafts && names.includes('drafts')) {
    const drafts = await readdir(join(dir, 'drafts'))
    names.push(...drafts.map((name) => DRAFTS + name))
  }
  return names.filter((name) => name.endsWith(EXTENSION)).sort()
}

/** 公開対象でない記事は undefined を返す。 */
async function parseArticle(
  file: string,
  source: string,
  usedIds: Set<string>,
  { now, timeZone, preview, includeScheduled, music }: LoadOptions,
): Promise<Article | undefined> {
  const { meta, content } = splitFrontMatter(source)
  const draft = file.startsWith(DRAFTS) || meta.published === false
  if (draft && !preview) return

  const slug = file.slice(0, -EXTENSION.length)
  const date = SLUG.exec(slug)?.[1]
  const { title, body } = splitTitle(content)
  if (!date || !title) throw Error('Expected YYYY-MM-DD-slug.md and # title')

  // publishedAt があっても、ファイル名の日付が実在するかはここで検証する。
  const midnight = parseTimestamp(`${date} 00:00`, timeZone)
  const time = meta.publishedAt == null ? midnight : parseTimestamp(meta.publishedAt, timeZone)
  const scheduled = !draft && meta.publishedAt != null && time > now
  if (scheduled && !preview && !includeScheduled) return

  const id = meta.id ?? slug
  if (typeof id !== 'string' || !id.trim() || usedIds.has(id)) throw Error('Invalid or duplicate id')
  usedIds.add(id)
  validateFields(meta)

  const nodes = parser.parse(body).children
  return {
    id,
    slug,
    title,
    date,
    time,
    draft,
    scheduled,
    description: meta.description || extractExcerpt(nodes),
    body,
    headings: extractHeadings(nodes),
    tags: meta.tags ?? [],
    category: meta.category,
    image: meta.image,
    // 解決できないURLは通常のリンクとして残す。
    players: music ? await findPlayers(body, (url) => resolveRecording(url).catch(() => undefined)) : {},
  }
}
