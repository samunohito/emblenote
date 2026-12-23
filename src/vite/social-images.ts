import { ogImagePath } from '../core/paths.js'
import type { Article, Site } from '../core/types.js'

export type SocialImages = ReturnType<typeof createSocialImages>

/** 記事のOGP画像。記事に image の指定があればそれを使い、なければ enabled のときだけ自動生成する。 */
export function createSocialImages(site: Site, enabled: boolean) {
  return {
    urlFor(article: Article) {
      if (article.image) return article.image
      return enabled ? `${site.basePath}/${ogImagePath(article.slug)}` : undefined
    },

    async render(article: Article) {
      if (!enabled || article.image) return
      // 画像生成用の依存は任意なので、必要になってから読み込む。
      const { socialImage } = await import('../og/social-image.js')
      return socialImage(article.title, 'BLOG', site.title, article.date)
    },
  }
}
