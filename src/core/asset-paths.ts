// Vite・Worker・ブラウザが共有する、basePath からの相対パス。
export const articleDataPath = (slug: string) => `data/${slug}.json`
export const ogImagePath = (slug: string) => `og/${slug}.png`
