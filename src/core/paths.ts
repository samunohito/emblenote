// Vite・Worker・ブラウザが共有する、basePath からの相対パスとURLの解釈。

export const articleDataPath = (slug: string) => `data/${slug}.json`
export const ogImagePath = (slug: string) => `og/${slug}.png`

/**
 * ページのURLから記事のスラッグを読み取る。一覧なら空文字、ブログの外なら undefined を返す。
 * 静的配信は末尾に /、.html、/index、/index.html などが付いたURLにも応じるため、どれも同じページとみなす。
 */
export function readSlug(basePath: string, pathname: string) {
  const path = pathname.replace(/(?:\/index)?(?:\.html|\/)?$/, '')
  if (path === basePath) return ''
  return path.startsWith(basePath + '/') ? path.slice(basePath.length + 1) : undefined
}
