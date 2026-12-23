export type Site = { basePath: string; title: string; siteUrl: string }

export type PostStatus = 'published' | 'scheduled' | 'draft'

/** 一覧に必要な記事情報。本文は含まない。 */
export type Post = {
  id: string
  slug: string
  title: string
  /** ファイル名の日付（YYYY-MM-DD） */
  date: string
  /** 公開時刻（エポックミリ秒） */
  publishedAt: number
  status: PostStatus
  description: string
  image?: string
  category?: string
  tags: string[]
}

export type ArticleHeading = { id: string; level: number; text: string; line: number }

export type Recording = { service: 'SoundCloud'; url: string; id: number } | { service: 'Suno'; url: string }

/** 記事ページに必要な情報。行番号はすべて body の先頭行を1とする。 */
export type Article = Post & {
  body: string
  headings: ArticleHeading[]
  /** プレイヤーに置き換えるリンクの行番号と曲情報 */
  players: Record<number, Recording>
}

export type SearchEntry = { slug: string; text: string }

export type ScheduledArticle = Article & { status: 'scheduled' }

export type ScheduleEntry = {
  article: ScheduledArticle
  html: string
  /** 自動生成したOGP画像（Base64） */
  png?: string
}

/** ビルド時に書き出し、Workerが読み込む予約記事の一覧 */
export type Schedule = { site: Site; entries: ScheduleEntry[] }
