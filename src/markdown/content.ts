import type { RootContent } from 'mdast'
import { toString } from 'mdast-util-to-string'
import type { ArticleHeading } from '../core/types.js'
import { parser } from './parser.js'

const EXCERPT_LENGTH = 120
const BARE_URL = /^https?:\/\/\S+$/

/** 先頭行の「# タイトル」と本文を分ける。 */
export function splitTitle(content: string) {
  const [firstLine, ...bodyLines] = content.split('\n')
  const heading = parser.parse(firstLine).children[0]
  return {
    title:
      heading?.type === 'heading' && heading.depth === 1 ? toString(heading, { includeHtml: false }).trim() : undefined,
    body: bodyLines.join('\n'),
  }
}

export function extractHeadings(nodes: RootContent[]): ArticleHeading[] {
  return nodes
    .filter((node) => node.type === 'heading')
    .map((node, index) => ({
      level: node.depth,
      id: `section-${index + 1}`,
      line: node.position!.start.line,
      text: toString(node),
    }))
}

/** 段落の冒頭を説明文にする。URLだけの段落は除く。 */
export function extractExcerpt(nodes: RootContent[]) {
  const text = nodes
    .filter((node) => node.type === 'paragraph')
    .map((node) => toString(node, { includeHtml: false }))
    .filter((paragraph) => !BARE_URL.test(paragraph))
    .join(' ')
    .replace(/\s+/g, ' ')
  // 絵文字などのサロゲートペアを途中で切らないよう、コードポイント単位で数える。
  return Array.from(text).slice(0, EXCERPT_LENGTH).join('')
}
