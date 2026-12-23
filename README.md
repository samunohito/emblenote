# @samunohito/vite-blog

既存のReactアプリにMarkdownブログを追加するViteプラグインとReactコンポーネントです。DBや外部サービスは不要です。React 19、Vite 8、Node.js 26で検証しています。現在は公開前の0.1.0です。

## ローカルで試す

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm exec vite examples/minimal
```

起動したサーバーの `/blog` を開きます。サンプルはビルド済みのライブラリを参照するため、ライブラリ変更後は再ビルドしてください。

| サンプル | 確認できること |
| --- | --- |
| examples/minimal | 標準UI、検索、下書き、予約投稿 |
| examples/custom-ui | /notes での既存SPAとの共存、Tailwind、独自コンポーネント |
| examples/cloudflare | OGP画像と再ビルド不要の予約公開 |

## 既存のViteアプリに導入する

このリポジトリで `pnpm pack` を実行し、導入先で `pnpm add /path/to/samunohito-vite-blog-0.1.0.tgz` を実行します。ESMのVite設定にプラグインを追加します。

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { blog } from '@samunohito/vite-blog/vite'

export default defineConfig({
  plugins: [
    react(),
    blog({
      title: '制作ノート',
      siteUrl: 'https://example.com',
      basePath: '/blog',
      directory: 'posts',
    }),
  ],
})
```

ブログを置く場所で以下を表示します。ホスト側でルーティングしている場合は、一覧と記事の両方でこのコンポーネントを表示してください。

```tsx
import { Blog } from '@samunohito/vite-blog/react'
import '@samunohito/vite-blog/style.css'

export function BlogPage() {
  return <Blog />
}
```

`posts/2026-12-24-first.md` を作成します。

```md
---
id: my-first-article
published: true
category: 開発
tags: [React, Vite]
---

# 最初の記事

## 試してみたこと

本文です。
```

ファイル名は YYYY-MM-DD と英小文字・数字・ハイフンのスラッグです。先頭の見出しをタイトルに使います。記事のURLは `/blog/2026-12-24-first` です。IDの既定値は拡張子を除いたファイル名で、コメントの紐付けを保ちたい場合は固定IDを指定します。GFMに対応し、生HTMLは無効です。

- `published: false` または `posts/drafts/` の記事は開発時のみ表示します。開発サーバーを公開しないでください。
- `publishedAt: 2026-12-24 12:00` で予約します。オフセットなしの日時は `timeZone`（既定は Asia/Tokyo）で解釈します。夏時間の境界では明示的なオフセットを推奨します。ファイル名の日付だけでは予約されません。
- 一覧は公開時刻の降順です。時刻省略時はファイル名の日付の午前0時を使い、同時刻ならファイル名の昇順です。
- `description` は省略時に本文から抽出し、`image` はサイト内の絶対パスまたはHTTPSのURLを指定します。
- `siteUrl` は本番のオリジンを指定します。省略時は http://localhost:5173 です。ブログ用のパスは `basePath` に指定します。

## 見た目とルーティング

標準CSSは任意です。インポートを省けばアプリのCSSだけで描画できます。標準CSSでは `--vb-accent` と `--vb-border` を上書きできます。

Tailwind 4は原稿のMarkdownも走査します。そのままでは、下書きや予約記事のコード例に書いたクラス名や画像のパスが配信用のCSSに出力されるため、原稿のフォルダを除外してください。パスはCSSファイルからの相対パスです。

```css
@import 'tailwindcss';
@source not './posts';
```

```tsx
<Blog
  headingLevel={2}
  classNames={{ articleTitle: 'title', h2: 'section', p: 'body-text' }}
  components={{
    h2: ({ node, ...props }) => <h3 {...props} />,
    PostCard: ({ post, href, onClick, className }) => (
      <a {...{ href, onClick, className }}>{post.title}</a>
    ),
  }}
/>
```

`headingLevel` は1〜6で記事タイトルと一覧タイトルのレベルを設定します。本文は元の見出しから同じだけずらし、h6を上限とします。上の例では本文の ## に h2 の指定が適用されます。独自コンポーネントでは最終的なタグを自分で選び、目次のために id と children を引き継いでください。node はDOMに渡さないでください。

Markdownのタグのほか、Article、ArticleHeader、ArticleTitle、ArticleFooter、TableOfContents、PostList、PostCard、PostDate、Category、Tag、TagList、SearchInput、SearchResults、Pagination、Loading、Empty、Error を差し替えられます。クラス名のキーは先頭小文字です。root は全体を指します。既定のページサイズは10で pageSize により変更できます。locale は ja または en、labels と formatDate で個別に上書きできます。

独自ルーターでは `postId`（一覧は空文字、記事はスラッグ）と `onNavigate(path)` をセットで渡してください。非表示のタブでは active を false にできます。全て自作する場合は BlogProvider 内で useBlog()、useBlogPost(id)、useBlogSearch() が利用できます。検索は初回入力時にデータを取得し、本文・タイトル・分類の部分一致で絞り込みます。

## 配信

`vite build` はホストの index.html を元にブログ専用のHTMLを生成します。出力先が原稿のフォルダと重なる設定は、原稿が消えるのを防ぐためエラーになります。サイト直下での配信を想定し、各パスの index.html が優先されるように設定してください。SNS用メタデータはHTMLに含まれ、本文にはJavaScriptが必要です。RSSは `/blog/feed.xml` です。静的配信では予約日時以降に再ビルド・再配信してください。

[予約公開・メディア・コメント・解析の連携例](docs/integrations.md)

## 開発

`src/` 直下のフォルダは、markdown を除いて `@samunohito/vite-blog/<フォルダ名>` として公開され、`index.ts` が入口です。

| フォルダ | 役割 | 動作する場所 |
| --- | --- | --- |
| core | 型、並べ替え、検索、RSSなどの共通処理 | すべて |
| markdown | 原稿の読み込みと検証（非公開） | Node.js |
| embeds | SoundCloud・SunoのURLから曲情報への変換 | Node.js |
| og | OGP画像の描画 | Node.js |
| vite | プラグイン本体。開発サーバーとビルド出力 | Node.js |
| cloudflare | 予約記事を公開時刻から配信するハンドラー | Workers |
| react | 画面。`blog.tsx` が起点、状態は `use-blog-model.ts` | ブラウザ |

原稿は markdown が読み込み、vite がJSON・HTML・RSSとして出力します。react はそのJSONを取得して描画します。予約記事だけは `.vite-blog/schedule.json` に分けて書き出し、cloudflare が配信します。

```sh
pnpm check
pnpm test
pnpm exec vite build examples/cloudflare
pnpm exec tsc -p tsconfig.check.json
pnpm exec playwright install chromium --only-shell
pnpm e2e
pnpm pack
```

MIT License
