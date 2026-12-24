import {
  type ComponentType,
  createContext,
  createElement,
  type HTMLAttributes,
  type JSX,
  memo,
  useContext,
  useMemo,
} from 'react'
import Markdown, { type Components, type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Article } from '../core/types.js'
import { cx } from './class-names.js'
import { EMBED_TAG, type Embed, findEmbed, markEmbeds } from './embeds.js'
import { RecordingPlayer } from './recording-player.js'
import type { HeadingLevel } from './view.js'

type Tag = keyof JSX.IntrinsicElements

/** 本文のタグごとの描画設定。見出しは `headingLevel` による調整前のタグ名で指定する（`##` なら `h2`）。 */
export type MarkdownOptions = {
  /**
   * タグを独自の部品に差し替える。見出しは部品側で最終的なタグを選び、目次用の `id` と `children` を引き継ぐ。
   * `node` はMarkdownの解析情報なのでDOM要素には渡さない。
   */
  components?: Components
  /** 本文の各タグに追加するクラス名。独自の部品には `className` として渡される。 */
  classNames?: Partial<Record<Tag, string>>
  /**
   * 本文直下にあるURLだけの段落を、`pattern` に一致した部品に置き換える。先頭から調べ、最初に一致したものを使う。
   * 段落ごと置き換えるので、`p` と `a` の設定は適用されない。一致しないURLは通常のリンクになる。
   */
  embeds?: Embed[]
}

/** 取得済みの記事を単独で表示するときの本文と見出しの設定。 */
export type ArticleBodyProps = {
  /** `useBlogPost` などで取得した、本文・見出し・プレイヤー情報を含む記事。 */
  post: Article
  /** 本文の `h1` に対応する見出しレベル。既定は1。たとえば2なら `##` は `h3` になり、上限は `h6`。 */
  headingLevel?: HeadingLevel
  /**
   * 本文のタグとクラス名の設定。設定が変わらない間は同じオブジェクトを再利用する。
   * 再描画のたびに作り直すと本文の部品が再マウントされ、独自部品の状態が失われたりプレイヤーが停止したりする。
   */
  markdown?: MarkdownOptions
  /** 見出しIDと本文内の見出しリンクに付ける接頭辞。既定は空文字。本文を複数並べる場合は表示ごとに変える。 */
  headingIdPrefix?: string
}

// 見出しIDの衝突を解消するためだけに本文全体やプレイヤーを作り直さない。
const HeadingIds = createContext<ReadonlyMap<string, string>>(new Map())

/** タイトルや目次を除いた記事本文を、標準UIと同じ規則で描画する。`BlogProvider` は不要。 */
export function ArticleBody({ post, headingLevel = 1, markdown, headingIdPrefix = '' }: ArticleBodyProps) {
  const ids = useMemo(
    () => new Map(post.headings.map(({ id }) => [id, headingIdPrefix + id])),
    [post.headings, headingIdPrefix],
  )
  return <ArticleContent article={post} headingLevel={headingLevel} options={markdown} ids={ids} />
}

export function ArticleContent({ ids, ...props }: MarkdownBodyProps & { ids: ReadonlyMap<string, string> }) {
  return (
    <HeadingIds.Provider value={ids}>
      <MarkdownBody {...props} />
    </HeadingIds.Provider>
  )
}

type MarkdownBodyProps = {
  article: Article
  headingLevel: number
  options?: MarkdownOptions
}
type ElementProps = HTMLAttributes<HTMLElement> & ExtraProps & { href?: string }

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']

/** 再描画すると本文の部品が作り直され、再生中のプレイヤーが止まる。表示する内容が変わるまで再描画しない。 */
const MarkdownBody = memo(function MarkdownBody(props: MarkdownBodyProps) {
  const remarkPlugins = [remarkGfm, markEmbeds(props.options?.embeds ?? [])]
  return (
    <Markdown skipHtml remarkPlugins={remarkPlugins} components={createMarkdownComponents(props)}>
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

/** 見出しとリンク、埋め込み、および利用者がクラス名か部品を指定したタグの描画方法を決める。 */
function createMarkdownComponents(props: MarkdownBodyProps): Components {
  const { components, classNames, embeds = [] } = props.options ?? {}
  const tags = new Set([...HEADINGS, 'a', ...Object.keys({ ...components, ...classNames })]) as Set<Tag>
  return {
    ...Object.fromEntries([...tags].map((tag) => [tag, createTagComponent(tag, props)])),
    [EMBED_TAG]: createEmbedComponent(embeds),
  } as Components
}

function createEmbedComponent(embeds: Embed[]) {
  return function MarkdownEmbed({ url }: { url: string }) {
    const embed = findEmbed(embeds, url)
    return embed && <embed.component url={url} match={embed.match} />
  }
}

function createTagComponent(tag: Tag, { article, headingLevel, options }: MarkdownBodyProps) {
  const isHeading = HEADINGS.includes(tag)
  const defaultTag = isHeading ? shiftHeading(tag, headingLevel) : tag
  const Element = (options?.components?.[tag] ?? defaultTag) as string | ComponentType<ElementProps>

  return function MarkdownElement({ node, className, ...props }: ElementProps) {
    const ids = useContext(HeadingIds)
    // 見出しのIDと曲情報は、Markdownの行番号で対応付ける。
    const line = node?.position?.start.line
    const recording = tag === 'a' && line ? article.players[line] : undefined
    if (recording) return <RecordingPlayer recording={recording} />

    const heading = isHeading ? article.headings.find((heading) => heading.line === line) : undefined
    const target = tag === 'a' && props.href?.startsWith('#') ? ids.get(props.href.slice(1)) : undefined
    return createElement(Element, {
      ...props,
      ...(heading && { id: ids.get(heading.id) ?? heading.id }),
      ...(target && { href: `#${target}` }),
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
