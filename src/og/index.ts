import { createRequire } from 'node:module'
import { createCanvas, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas'
import { fitTitle } from './fit-title.js'
import { cardFont, FONT_FAMILY } from './font.js'

const WIDTH = 1200
const HEIGHT = 630
const LINE_HEIGHT = 1.25

const require = createRequire(import.meta.url)
const fontFile = require.resolve('@expo-google-fonts/noto-sans-jp/700Bold/NotoSansJP_700Bold.ttf')
if (!GlobalFonts.registerFromPath(fontFile, FONT_FAMILY)) throw new Error('Cannot load Noto Sans JP')

/** SNS共有用の画像（1200×630のPNG）を描画する。 */
export async function socialImage(title: string, label: string, siteTitle: string, date?: string) {
  const canvas = createCanvas(WIDTH, HEIGHT)
  const ctx = canvas.getContext('2d')
  drawBackground(ctx)
  drawHeader(ctx, label, date)
  drawTitle(ctx, title)
  drawSiteTitle(ctx, siteTitle)
  return canvas.encode('png')
}

function drawBackground(ctx: SKRSContext2D) {
  const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT)
  gradient.addColorStop(0, '#f8fbff')
  gradient.addColorStop(0.6, '#edf3ff')
  gradient.addColorStop(1, '#dce3ff')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  // 右下の波線
  ctx.strokeStyle = '#6487ef77'
  ctx.lineWidth = 2
  for (let y = 0; y < 190; y += 12) {
    ctx.beginPath()
    ctx.moveTo(440, 700 + y)
    ctx.bezierCurveTo(760, 230 + y, 900, 750 + y, 1250, 355 + y)
    ctx.stroke()
  }
}

function drawHeader(ctx: SKRSContext2D, label: string, date?: string) {
  ctx.fillStyle = '#3652ca'
  ctx.fillRect(80, 72, 8, 36)
  ctx.font = cardFont(30)
  ctx.fillText(label, 108, 101)
  if (date) {
    ctx.textAlign = 'right'
    ctx.fillText(date.replaceAll('-', '/'), 1120, 101)
    ctx.textAlign = 'left'
  }
}

/** タイトルを y=296 を中心に、最大3行で描く。 */
function drawTitle(ctx: SKRSContext2D, title: string) {
  const { size, lines } = fitTitle(ctx, title)
  const middleLine = (lines.length - 1) / 2
  ctx.fillStyle = '#192850'
  ctx.font = cardFont(size)
  ctx.textBaseline = 'middle'
  lines.forEach((line, index) => ctx.fillText(line, 78, 296 + (index - middleLine) * size * LINE_HEIGHT))
}

function drawSiteTitle(ctx: SKRSContext2D, siteTitle: string) {
  ctx.fillStyle = '#192850'
  ctx.font = cardFont(34)
  ctx.textBaseline = 'middle'
  ctx.fillText(siteTitle, 80, 507, 1040)
}
