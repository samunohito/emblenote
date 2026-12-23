import { parse } from 'yaml'

/**
 * YAMLに書かれた値。splitFrontMatter が確かめるのは published の型だけで、
 * 残りは公開対象と決まった記事に限って validateFields で検証する。
 */
export type FrontMatter = {
  id?: string
  published?: boolean
  publishedAt?: string
  category?: string
  tags?: string[]
  image?: string
  description?: string
}

const FRONT_MATTER = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*\n/
const SITE_PATH_OR_HTTPS_URL = /^(?:\/(?![/\\])|https:\/\/)/

export function splitFrontMatter(source: string): { meta: FrontMatter; content: string } {
  const text = source.trimStart().replaceAll('\r\n', '\n')
  const match = FRONT_MATTER.exec(text)
  if (!match) return { meta: {}, content: text.trimStart() }

  const [block, yaml] = match
  const meta = parse(yaml) ?? {}
  const isMapping = typeof meta === 'object' && !Array.isArray(meta)
  if (!isMapping || (meta.published !== undefined && typeof meta.published !== 'boolean')) {
    throw Error('Invalid metadata')
  }
  return { meta, content: text.slice(block.length).trimStart() }
}

export function validateFields(meta: FrontMatter) {
  const { tags, category, image, description } = meta
  const validTags = tags == null || (Array.isArray(tags) && tags.every((tag) => typeof tag === 'string'))
  const validTexts = [category, image, description].every((value) => value == null || typeof value === 'string')
  if (!validTags || !validTexts) throw Error('Invalid article fields')
  if (image && !SITE_PATH_OR_HTTPS_URL.test(image)) throw Error('Invalid image')
}
