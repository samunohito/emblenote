/** Viteプラグインで既定値を補い、Workerに渡す配信設定。 */
export type Site = {
  /** Workerがブログへのリクエストを判別する基点パス。 */
  basePath: string
  /** RSSのチャンネル名にも使うブログ名。 */
  title: string
  /** ブログの基点パスを含まないサイトのオリジン。 */
  siteUrl: string
}

export type PostStatus = 'published' | 'scheduled' | 'draft'

/** 一覧に必要な記事情報。本文は含まない。 */
export type Post = {
  /** 記事の識別子。原稿で省略すると `slug` と同じ値になる。ファイル名を変えても保ちたい場合は原稿で指定する。 */
  id: string
  /** 記事URLと `useBlogPost` に使う、拡張子を除いた原稿の相対パス（例 `2026-12-24-first`）。 */
  slug: string
  /** 原稿先頭の `#` 見出しから装飾を除いたタイトル。 */
  title: string
  /** ファイル名の日付（YYYY-MM-DD）。公開日と異なる場合がある。 */
  date: string
  /** 公開時刻（エポックミリ秒）。原稿で省略すると、設定したタイムゾーンでファイル名の日付の午前0時になる。 */
  publishedAt: number
  /** 記事の公開状態。開発時は下書きと予約記事も含む。ファイル名の日付だけでは予約にならない。 */
  status: PostStatus
  /** 原稿で省略すると、URLだけの段落を除いた本文から最大120文字を抽出する。 */
  description: string
  /** 原稿で指定したサイト内絶対パスまたはHTTPS URL。自動生成したOGP画像のURLは含まない。 */
  image?: string
  /** 一覧を絞り込むカテゴリ。未指定の場合は `undefined`。 */
  category?: string
  /** 一覧の絞り込みと検索に使うタグ。未指定の場合は空配列。 */
  tags: string[]
}

export type ArticleHeading = {
  /** 目次からリンクする見出しID。描画時に接頭辞が付く場合がある。 */
  id: string
  /** `headingLevel` で調整する前の見出しレベル（1〜6）。 */
  level: number
  /** 目次に表示する見出しのテキスト。 */
  text: string
  /** `body` の先頭を1とする見出しの開始行。 */
  line: number
}

/** プレイヤー用の曲URL。SoundCloudでは埋め込みに使う曲IDも含む。 */
export type Recording = { service: 'SoundCloud'; url: string; id: number } | { service: 'Suno'; url: string }

/** 一覧用の情報に本文と描画用のデータを加えた記事。`ArticleBody` にそのまま渡せる。 */
export type Article = Post & {
  /** フロントマターと先頭のタイトル行を除いたMarkdown本文。 */
  body: string
  /** 本文直下の見出しを出現順に並べたもの。引用やリスト内の見出しは含まない。 */
  headings: ArticleHeading[]
  /** プレイヤーに置き換えるリンクの曲情報。キーは `body` の先頭を1とする行番号。 */
  players: Record<number, Recording>
}

export type SearchEntry = { slug: string; text: string }

export type ScheduledArticle = Article & { status: 'scheduled' }

export type ScheduleEntry = {
  /** ビルド時点の予約記事。Workerは公開時刻を迎えると `status` を `published` にして配信する。 */
  article: ScheduledArticle
  /** ホストの `index.html` に記事のメタデータを反映したHTML。 */
  html: string
  /** 自動生成したOGP画像（Base64）。`ogImage` が有効で、原稿に `image` の指定がない場合にだけ含まれる。 */
  png?: string
}

/** `cloudflare: true` で生成する予約データ。未公開の本文を含むため、Workerだけに渡し、静的配信から除外する。 */
export type Schedule = {
  /** ビルド時に確定した配信パスとブログの情報。 */
  site: Site
  /** ビルド時点の予約記事。下書きは含まない。 */
  entries: ScheduleEntry[]
}
