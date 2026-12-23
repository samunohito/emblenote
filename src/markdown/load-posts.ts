import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sortPosts } from '../core/posts.js'
import type { Article, PostStatus } from '../core/types.js'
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
  /** 読み込む記事の公開状態。含めなかった記事は結果に現れない。 */
  statuses: PostStatus[]
  /** 単独行のSoundCloud・SunoのURLを曲情報に変換する */
  music?: boolean
}

const EXTENSION = '.md'
export const DRAFTS = 'drafts/'
const SLUG = /^(?:drafts\/)?(\d{4}-\d\d-\d\d)-[a-z0-9][a-z0-9-]*$/

export function isMarkdownFile(name: string) {
  return name.endsWith(EXTENSION)
}

export async function loadPosts(dir: string, options: LoadOptions): Promise<Article[]> {
  const articles: Article[] = []
  const usedIds = new Set<string>()
  for (const file of await listMarkdownFiles(dir, options.statuses.includes('draft'))) {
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
  return names.filter(isMarkdownFile).sort()
}

/** statuses に含まれない記事は undefined を返す。 */
async function parseArticle(
  file: string,
  source: string,
  usedIds: Set<string>,
  { now, timeZone, statuses, music }: LoadOptions,
): Promise<Article | undefined> {
  const { meta, content } = splitFrontMatter(source)
  const isDraft = file.startsWith(DRAFTS) || meta.published === false
  // 書きかけの下書きでビルドが止まらないよう、形式を検証する前に除く。
  if (isDraft && !statuses.includes('draft')) return

  const slug = file.slice(0, -EXTENSION.length)
  const date = SLUG.exec(slug)?.[1]
  const { title, body } = splitTitle(content)
  if (!date || !title) throw Error('Expected YYYY-MM-DD-slug.md and # title')

  // publishedAt があっても、ファイル名の日付が実在するかはここで検証する。
  const midnight = parseTimestamp(`${date} 00:00`, timeZone)
  const publishedAt = meta.publishedAt == null ? midnight : parseTimestamp(meta.publishedAt, timeZone)
  // ファイル名の日付だけでは予約とみなさない。
  const isScheduled = meta.publishedAt != null && publishedAt > now
  const status = isDraft ? 'draft' : isScheduled ? 'scheduled' : 'published'
  if (!statuses.includes(status)) return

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
    publishedAt,
    status,
    description: meta.description || extractExcerpt(nodes),
    body,
    headings: extractHeadings(nodes),
    tags: meta.tags ?? [],
    // YAMLの空欄は null になるので、省略したときと同じ値にそろえる。
    category: meta.category ?? undefined,
    image: meta.image ?? undefined,
    // 解決できないURLは通常のリンクとして残す。
    players: music ? await findPlayers(body, (url) => resolveRecording(url).catch(() => undefined)) : {},
  }
}
