const ja = {
  list: '記事一覧',
  search: '検索',
  loading: '読み込み中…',
  error: '記事を読み込めませんでした',
  empty: '記事がありません',
  resultCount: (count: number) => `${count}件`,
  prev: '前へ',
  next: '次へ',
  draft: '下書き',
  scheduled: '予約中',
  toc: '目次',
  adjacent: '前後の記事',
  category: 'カテゴリ',
  tag: 'タグ',
}

export type Labels = typeof ja

const en: Labels = {
  list: 'Posts',
  search: 'Search',
  loading: 'Loading…',
  error: 'Could not load post',
  empty: 'No posts',
  resultCount: (count: number) => `Results: ${count}`,
  prev: 'Previous',
  next: 'Next',
  draft: 'Draft',
  scheduled: 'Scheduled',
  toc: 'Contents',
  adjacent: 'Adjacent posts',
  category: 'Category',
  tag: 'Tag',
}

const locales = { ja, en }

export type Locale = keyof typeof locales

export function resolveLabels(locale: Locale = 'ja', overrides?: Partial<Labels>): Labels {
  return { ...locales[locale], ...overrides }
}
