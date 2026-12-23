import { type ComponentType, createElement, type HTMLAttributes, type JSX, memo } from 'react'
import Markdown, { type Components, type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Article } from '../core/types.js'
import { cx } from './class-names.js'
import { RecordingPlayer } from './recording-player.js'

type Tag = keyof JSX.IntrinsicElements

/** 本文のタグごとの差し替えとクラス名。キーはMarkdownから変換した直後のタグ名（見出しは下げる前のレベル）。 */
export type MarkdownOptions = {
  components?: Components
  classNames?: Partial<Record<Tag, string>>
}

type MarkdownBodyProps = {
  article: Article
  headingLevel: number
  options?: MarkdownOptions
}
type ElementProps = HTMLAttributes<HTMLElement> & ExtraProps

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']

/** 再描画すると本文の部品が作り直され、再生中のプレイヤーが止まる。表示する内容が変わるまで再描画しない。 */
export const MarkdownBody = memo(function MarkdownBody(props: MarkdownBodyProps) {
  return (
    <Markdown skipHtml remarkPlugins={[remarkGfm]} components={createMarkdownComponents(props)}>
      {props.article.body}
    </Markdown>
  )
}, isSameContent)

/** 取得し直した記事は別のオブジェクトになるので、本文に使う項目の中身を比べる。 */
function isSameContent(previous: MarkdownBodyProps, next: MarkdownBodyProps) {
  const serialize = ({ headings, players }: Article) => JSON.stringify([headings, players])
  return (
    previous.headingLevel === next.headingLevel &&
    previous.options === next.options &&
    previous.article.body === next.article.body &&
    serialize(previous.article) === serialize(next.article)
  )
}

/** 見出しとリンク、および利用者がクラス名か部品を指定したタグの描画方法を決める。 */
function createMarkdownComponents(props: MarkdownBodyProps): Components {
  const { components, classNames } = props.options ?? {}
  const tags = new Set([...HEADINGS, 'a', ...Object.keys({ ...components, ...classNames })]) as Set<Tag>
  return Object.fromEntries([...tags].map((tag) => [tag, createTagComponent(tag, props)]))
}

function createTagComponent(tag: Tag, { article, headingLevel, options }: MarkdownBodyProps) {
  const isHeading = HEADINGS.includes(tag)
  const defaultTag = isHeading ? shiftHeading(tag, headingLevel) : tag
  const Element = (options?.components?.[tag] ?? defaultTag) as string | ComponentType<ElementProps>

  return function MarkdownElement({ node, className, ...props }: ElementProps) {
    // 見出しのIDと曲情報は、Markdownの行番号で対応付ける。
    const line = node?.position?.start.line
    const recording = tag === 'a' && line ? article.players[line] : undefined
    if (recording) return <RecordingPlayer recording={recording} />

    const heading = isHeading ? article.headings.find((heading) => heading.line === line) : undefined
    return createElement(Element, {
      ...props,
      ...(heading && { id: heading.id }),
      className: cx(className, options?.classNames?.[tag]),
      // node はDOMの属性ではないので、独自コンポーネントにだけ渡す。
      ...(typeof Element !== 'string' && { node }),
    })
  }
}

/** 本文の h1 が headingLevel になるように見出しを下げる。h6 が上限。 */
function shiftHeading(tag: string, headingLevel: number) {
  const depth = Number(tag[1])
  return `h${Math.min(6, headingLevel + depth - 1)}`
}
