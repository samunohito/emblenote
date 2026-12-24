# オプトイン連携

## Cloudflare Workers

Viteの blog オプションに `cloudflare: true` を追加します。生成された `.emblenote/schedule.json` をWorkerにだけバンドルします。ディレクトリをGitの除外設定に加え、静的配信には dist だけを使用してください。`build.rolldownOptions.output` に複数の出力を指定する場合は、スクリプトのファイル名などをそろえてください。予約記事のHTMLが出力ごとに異なると、ビルドはエラーになります。

Tailwind 4を使う場合は、原稿のフォルダに加えて次の2つも走査から除外してください。`.wrangler` には、wrangler dev の実行中に予約記事を含むWorkerが置かれます。どちらも走査の対象に残っていると、ビルド時に予約記事の内容がCSSに出力されます。パスはCSSファイルからの相対パスなので、CSSが `src/` にある場合は `../` で始めます。原稿をシンボリックリンクやハードリンクで置いている場合は、リンク元のパスも除外してください。出力先の `dist` を `.gitignore` に含めていない場合は、`dist` も除外してください。前回のビルドに含まれていた記事を下書きに戻しても、その内容がCSSに残ります。

```css
@source not './posts';
@source not './.emblenote';
@source not './.wrangler';
```

```ts
import { createBlogHandler, type Schedule } from '@samunohito/emblenote/cloudflare'
import schedule from './.emblenote/schedule.json'

const blog = createBlogHandler(schedule as Schedule)
export default {
  async fetch(request, env) {
    return await blog(request, env.ASSETS) ?? env.ASSETS.fetch(request)
  },
}
```

Wranglerの assets に以下を設定します。既存のWorkerでは未処理のリクエストを自分のハンドラーに渡してください。

```json
{
  "directory": "dist",
  "binding": "ASSETS",
  "run_worker_first": ["/blog", "/blog/*"]
}
```

```sh
pnpm build
pnpm exec vite build examples/cloudflare
cd examples/cloudflare
pnpm exec wrangler dev --local
```

リクエストごとに記事の公開時刻を確認します。開いている一覧は再読み込みすると更新されます。予約の変更や取り消しには再デプロイが必要です。`cloudflare: true` をやめるときは、`.emblenote/schedule.json` を削除し、Workerからの読み込みも外してください。残っていると、取り消した予約記事が元の時刻に公開されます。予約記事と自動生成画像がWorkerの容量に含まれるので、大量予約の際は wrangler deploy --dry-run で確認してください。公開リポジトリの原稿、public 配下の画像、外部URLの画像は非公開にできません。

## OGP画像とメディア

`pnpm add -D @napi-rs/canvas @expo-google-fonts/noto-sans-jp` の後、Vite側で `ogImage: true` を指定すると image 未指定の記事に日本語対応の1200×630画像を生成します。

`music: true` を指定すると単独行のSoundCloud・SunoのHTTPS URLをプレイヤーに置換します。短縮リンクとSoundCloudの曲ID解決では開発・ビルド時に外部通信します。解決できない場合はリンクを残します。通常の画像リンクなど、記事で明示した外部コンテンツはブラウザで読み込まれます。

## URLの埋め込み

本文直下にあるURLだけの段落を、好きな部品に置き換えられます。`markdown` の `embeds` に、URLのパターンと部品の組を並べます。次はSoundCloud、Suno、YouTubeのプレイヤーを表示する例です。

```tsx
import { Blog, type EmbedProps, type MarkdownOptions } from '@samunohito/emblenote/react'

const SoundCloud = ({ url, match }: EmbedProps) => (
  <iframe title={url} width="100%" height={166}
    src={`https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com/${match[1]}`)}`} />
)
const Suno = ({ url, match }: EmbedProps) => (
  <iframe title={url} width="100%" height={166} src={`https://suno.com/embed/${match[1]}`} />
)
const YouTube = ({ url, match }: EmbedProps) => (
  <iframe title={url} style={{ width: '100%', aspectRatio: '16 / 9' }} allowFullScreen
    referrerPolicy="strict-origin-when-cross-origin" src={`https://www.youtube.com/embed/${match[1]}`} />
)

const markdown: MarkdownOptions = {
  embeds: [
    { pattern: /^https:\/\/(?:www\.|m\.)?soundcloud\.com\/([\w-]+\/[\w-]+)\/?(?:\?.*)?$/, component: SoundCloud },
    { pattern: /^https:\/\/(?:www\.)?suno\.com\/song\/([\w-]+)\/?(?:\?.*)?$/, component: Suno },
    { pattern: /^https:\/\/(?:www\.youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/)([\w-]+)/, component: YouTube },
  ],
}

export const BlogPage = () => <Blog markdown={markdown} />
```

- 記事にはURLを1つずつ、前後に空行を入れて書きます。続けて書くと1つの段落になり、置き換わりません。
- 先頭のパターンから調べ、最初に一致した部品を使います。自作のカードなども同じ形で指定できます。一致しないURLは通常のリンクになります。
- `on.soundcloud.com` や `suno.com/s/` などの短縮リンクは展開しません。曲のページのURLを書いてください。
- `markdown` は例のようにコンポーネントの外で定義します。描画のたびに作り直すと、再生中のプレイヤーが止まります。

## コメントとリアクション

Giscusを使う場合の例です。利用者側で @giscus/react を追加し、対象リポジトリの設定値に置き換えます。

```tsx
import Giscus from '@giscus/react'
import { Blog, type BlogComponents } from '@samunohito/emblenote/react'

const components: BlogComponents = {
  ArticleFooter: ({ post, children }) => (
    <footer>
      {children}
      {post.status === 'published' && (
        <Giscus key={post.id} repo="owner/repo" repoId="REPO_ID"
          category="Announcements" categoryId="CATEGORY_ID"
          mapping="specific" term={post.id} reactionsEnabled="1" />
      )}
    </footer>
  ),
}

export const BlogPage = () => <Blog components={components} />
```

自前のいいねAPIを使う場合も ArticleFooter を差し替えます。下記はPOSTを受け付けるAPIをサイト側で用意した場合の例です。重複制御と保存はAPI側で行ってください。

```tsx
const components: BlogComponents = {
  ArticleFooter: ({ post }) => post.status !== 'published' ? null : (
    <button type="button" onClick={() => fetch('/api/likes/' + encodeURIComponent(post.id), { method: 'POST' })}>
      いいね
    </button>
  ),
}
```

## 閲覧計測

サイトで有効化した計測タグにイベントを渡します。以下は gtag を初期化済みの場合です。サイト側の自動ページビューと重複しないよう、専用イベントとして送る例です。

```tsx
<Blog onPostView={post => window.gtag('event', 'blog_view', { article_id: post.id })} />
```

公開済みの記事を表示した後で `onPostView` を指定した場合も、その訪問について1回だけ通知します。下書き、予約中の記事、非アクティブタブでは通知しません。開発環境の公開済み記事を計測から除く場合はアプリ側で import.meta.env.PROD を確認してください。
