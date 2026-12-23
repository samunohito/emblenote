import { type ComponentType, createElement, type HTMLAttributes, type JSX, memo } from 'react'
import Markdown, { type Components, type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Article } from '../core/types.js'
import { cx } from './class-names.js'
import { RecordingPlayer } from './recording-player.js'
import type { BlogClassNames, BlogComponents } from './types.js'

type MarkdownBodyProps = {
  article: Article
  classNames: BlogClassNames
  components: BlogComponents
  headingLevel: number
}
type Tag = keyof JSX.IntrinsicElements
type ElementProps = HTMLAttributes<HTMLElement> & ExtraProps

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']

export const MarkdownBody = memo(function MarkdownBody(props: MarkdownBodyProps) {
  return (
    <Markdown skipHtml remarkPlugins={[remarkGfm]} components={createMarkdownComponents(props)}>
      {props.article.body}
    </Markdown>
  )
})

/** 見出しとリンク、および利用者がクラス名か部品を指定したタグの描画方法を決める。 */
function createMarkdownComponents(props: MarkdownBodyProps): Components {
  const keys = new Set([...HEADINGS, 'a', ...Object.keys(props.classNames), ...Object.keys(props.components)])
  // 大文字で始まるキーは Slots の部品なので、ここでは扱わない。
  const tags = [...keys].filter((key) => !/^[A-Z]/.test(key)) as Tag[]
  return Object.fromEntries(tags.map((tag) => [tag, createTagComponent(tag, props)]))
}

function createTagComponent(tag: Tag, { article, classNames, components, headingLevel }: MarkdownBodyProps) {
  const isHeading = HEADINGS.includes(tag)
  const defaultTag = isHeading ? shiftHeading(tag, headingLevel) : tag
  const Element = (components[tag] ?? defaultTag) as string | ComponentType<ElementProps>

  return function MarkdownElement({ node, className, ...props }: ElementProps) {
    // 見出しのIDと曲情報は、Markdownの行番号で対応付ける。
    const line = node?.position?.start.line
    const recording = tag === 'a' && line ? article.players[line] : undefined
    if (recording) return <RecordingPlayer recording={recording} />

    const heading = isHeading ? article.headings.find((heading) => heading.line === line) : undefined
    return createElement(Element, {
      ...props,
      ...(heading && { id: heading.id }),
      className: cx(className, classNames[tag]),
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
