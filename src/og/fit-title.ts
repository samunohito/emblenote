import type { SKRSContext2D } from '@napi-rs/canvas'
import { cardFont } from './font.js'

const SINGLE_LINE_SIZES = [74, 66]
const SINGLE_LINE_WIDTH = 1040
const WRAPPED_SIZES = [74, 66, 58, 50]
const WRAPPED_WIDTH = 1010
const MAX_LINES = 3

type FittedTitle = { size: number; lines: string[] }

/** 1行、折り返しの順に、収まる最大の文字サイズを選ぶ。最小でも収まらなければ末尾を省略する。 */
export function fitTitle(ctx: SKRSContext2D, title: string): FittedTitle {
  for (const size of SINGLE_LINE_SIZES) {
    ctx.font = cardFont(size)
    if (ctx.measureText(title).width <= SINGLE_LINE_WIDTH) return { size, lines: [title] }
  }

  let truncated: FittedTitle = { size: 0, lines: [] }
  for (const size of WRAPPED_SIZES) {
    ctx.font = cardFont(size)
    const { lines, overflow } = wrap(ctx, title, balancedWidth(ctx, title, size))
    if (!overflow) return { size, lines }
    truncated = { size, lines }
  }
  truncated.lines[MAX_LINES - 1] += '…'
  return truncated
}

/** 最終行だけが極端に短くならないよう、必要な行数で均等に割った幅に1文字分の余裕を足す。 */
function balancedWidth(ctx: SKRSContext2D, title: string, size: number) {
  const width = ctx.measureText(title).width
  const lineCount = Math.ceil(width / WRAPPED_WIDTH)
  return Math.min(WRAPPED_WIDTH, width / lineCount + size)
}

function wrap(ctx: SKRSContext2D, title: string, maxWidth: number) {
  const lines: string[] = []
  let line = ''
  for (const { segment } of new Intl.Segmenter('ja').segment(title)) {
    if (ctx.measureText(line + segment).width > maxWidth) {
      lines.push(line)
      if (lines.length === MAX_LINES) return { lines, overflow: true }
      line = ''
    }
    line += segment
  }
  return { lines: [...lines, line], overflow: false }
}
