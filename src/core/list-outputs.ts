import { feed } from './feed.js'
import { sortPosts, toPost, toSearchEntry } from './posts.js'
import type { Article, Post, SearchEntry, Site } from './types.js'

/** 静的に出力する一覧のJSONと、その項目の型 */
type Entries = { 'posts.json': Post; 'search.json': SearchEntry }
type Source = keyof Entries

const toEntry: { [S in Source]: (article: Article) => Entries[S] } = {
  'posts.json': toPost,
  'search.json': toSearchEntry,
}

type ListOutput = {
  contentType: string
  /** Workerが公開済みの分を読み込む静的なJSON */
  source: Source
  /** existing には、source から読み込んだ既存の項目を渡す。 */
  render(site: Site, articles: Article[], existing?: unknown[]): string
}

/**
 * 複数の記事をまとめた出力。キーは basePath からの相対パス。
 * ビルド・開発サーバー・Workerがこの定義を使うので、名前と形式は常にそろう。
 * どの公開状態の記事を渡すかは、それぞれの呼び出し側が決める。
 */
export const listOutputs = new Map<string, ListOutput>([
  ['posts.json', defineOutput('posts.json', 'application/json', (_, posts) => JSON.stringify(posts.sort(sortPosts)))],
  ['search.json', defineOutput('search.json', 'application/json', (_, entries) => JSON.stringify(entries))],
  [
    'feed.xml',
    defineOutput('posts.json', 'application/rss+xml; charset=utf-8', (site, posts) =>
      feed(site, posts.sort(sortPosts)),
    ),
  ],
])

/** 項目の型と変換方法は source から決まるので、読み込むJSONと食い違わない。 */
function defineOutput<S extends Source>(
  source: S,
  contentType: string,
  format: (site: Site, entries: Entries[S][]) => string,
): ListOutput {
  return {
    contentType,
    source,
    render: (site, articles, existing = []) =>
      format(site, [...(existing as Entries[S][]), ...articles.map((article) => toEntry[source](article))]),
  }
}
