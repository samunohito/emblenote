import type { Root } from 'mdast'
import type { ComponentType } from 'react'

/** URLの代わりに表示する部品が受け取る値。 */
export type EmbedProps = {
  /** 原稿に書かれたURL。 */
  url: string
  /** `pattern` を `exec` した結果。`match[1]` 以降に、括弧で囲んだ部分が入る。 */
  match: RegExpExecArray
}

/** `pattern` に一致するURLを `component` で表示する。 */
export type Embed = { pattern: RegExp; component: ComponentType<EmbedProps> }

/** 置き換える段落に付ける、HTMLにはないタグ名。`Markdown` の `components` で描画方法を決める。 */
export const EMBED_TAG = 'en-embed'

export function findEmbed(embeds: Embed[], url: string) {
  for (const { pattern, component } of embeds) {
    // g や y の付いた正規表現は、前回一致した位置から探し始める。
    pattern.lastIndex = 0
    const match = pattern.exec(url)
    if (match) return { component, match }
  }
}

/** 一致するURLだけの段落に `EMBED_TAG` を付けるremarkプラグインを作る。 */
export function markEmbeds(embeds: Embed[]) {
  return () => (tree: Root, file: { toString(): string }) => {
    const source = String(file)
    // 引用やリストの中を対象にしないよう、本文直下だけを見る。
    for (const node of tree.children) {
      if (node.type !== 'paragraph' || node.children.length !== 1 || !node.position) continue
      const [link] = node.children
      if (link.type !== 'link') continue
      // [URL](URL) も同じ構文木になるので、原稿の文字列と比べて区別する。
      const text = source.slice(node.position.start.offset, node.position.end.offset).trim()
      if (text !== link.url || !findEmbed(embeds, link.url)) continue
      node.data = { ...node.data, hName: EMBED_TAG, hProperties: { url: link.url } }
    }
  }
}
