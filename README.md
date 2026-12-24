# Emblenote

既存のReactアプリにMarkdownブログを追加するViteプラグインとReactコンポーネントです。DBや外部サービスは不要です。React 19、Vite 8、Node.js 26で検証しています。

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

`pnpm add @samunohito/emblenote` を実行し、ESMのVite設定にプラグインを追加します。

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { blog } from '@samunohito/emblenote/vite'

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
import { Blog } from '@samunohito/emblenote/react'
import '@samunohito/emblenote/style.css'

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

ファイル名は YYYY-MM-DD と英小文字・数字・ハイフンのスラッグです。先頭の `#` 見出しから強調やリンクなどの装飾を取り除き、タイトルに使います。記事のURLは `/blog/2026-12-24-first` です。IDの既定値は拡張子を除いたファイル名で、コメントの紐付けを保ちたい場合は固定IDを指定します。GFMに対応し、生HTMLは無効です。

- `published: false` または `posts/drafts/` の記事は開発時のみ表示します。開発サーバーを公開しないでください。
- `publishedAt: 2026-12-24 12:00` で予約します。オフセットなしの日時は `timeZone`（既定は Asia/Tokyo）で解釈します。夏時間の境界では明示的なオフセットを推奨します。ファイル名の日付だけでは予約されません。
- 一覧は公開時刻の降順です。時刻省略時はファイル名の日付の午前0時を使い、同時刻ならファイル名の昇順です。
- `description` は省略時に本文から抽出し、`image` はサイト内の絶対パスまたはHTTPSのURLを指定します。
- `siteUrl` は本番のオリジンを指定します。省略時は http://localhost:5173 です。ブログ用のパスは `basePath` に指定します。末尾を `/index` にはできません。

## 見た目とルーティング

標準CSSは任意です。インポートを省けばアプリのCSSだけで描画できます。標準CSSでは `--en-accent` と `--en-border` を上書きできます。

Tailwind 4は原稿のMarkdownも走査します。そのままでは、下書きや予約記事のコード例に書いたクラス名や画像のパスが配信用のCSSに出力されるため、原稿のフォルダを除外してください。パスはCSSファイルからの相対パスです。標準CSSを併用するときは、ユーティリティで上書きできるように `components` レイヤーで読み込みます。JS側の標準CSSのインポートは省いてください。

```css
@import 'tailwindcss';
@import '@samunohito/emblenote/style.css' layer(components);
@source not './posts';
```

原稿やそのフォルダをシンボリックリンクやハードリンクで置いている場合、リンク元もTailwindの走査範囲にあれば、同じように除外してください。出力先の `dist` も、`.gitignore` に含めていなければ除外してください。

画面の部品は `components` と `classNames`、本文のMarkdownのタグは `markdown` で変えます。

```tsx
import { Blog, type BlogComponents, type MarkdownOptions } from '@samunohito/emblenote/react'

const components: BlogComponents = {
  PostCard: ({ post, href, onClick, className }) => (
    <a {...{ href, onClick, className }}>{post.title}</a>
  ),
}
const markdown: MarkdownOptions = {
  classNames: { h2: 'section', p: 'body-text' },
  components: { h2: ({ node, ...props }) => <h3 {...props} /> },
}

export function BlogPage() {
  return (
    <Blog
      headingLevel={2}
      classNames={{ articleTitle: 'title' }}
      components={components}
      markdown={markdown}
    />
  )
}
```

`components` と `markdown` は、例のようにコンポーネントの外で定義してください。描画のたびに作り直すと本文も作り直され、再生中のプレイヤーが止まります。

`headingLevel` は1〜6で記事タイトルと一覧タイトルのレベルを設定します。本文は元の見出しから同じだけずらし、h6を上限とします。`markdown` のキーはずらす前のタグ名です。上の例では本文の ## に h2 の指定が適用されます。独自コンポーネントでは最終的なタグを自分で選び、目次のために id と children を引き継いでください。node はDOMに渡さないでください。

差し替えられる部品は Article、ArticleHeader、ArticleTitle、ArticleFooter、TableOfContents、PostList、PostCard、PostDate、Category、Tag、TagList、SearchInput、SearchResults、Pagination、Loading、Empty、Error です。検索結果が0件のときは、SearchResults ではなく Empty を表示します。`classNames` のキーは先頭を小文字にし、`root` で全体を指します。既定のページサイズは10で pageSize により変更できます。locale は ja または en、labels と formatDate で個別に上書きできます。

絞り込み結果の件数は `labels.resultCount` に関数を渡して変更できます。標準の目次では、ホストや別のブログと見出しIDが重なる場合に接頭辞を付けます。目次を差し替えるときは、その部品に渡された `post.headings` のIDをリンクに使ってください。

### 独自ルーター

内蔵ルーターでは同じページのブログがURLの変更を共有します。キーボードで記事を開くとタイトルにフォーカスが移り、一覧に戻ると元のリンクに戻ります。`router` を渡す場合、フォーカスの管理もホスト側に任せます。

ホスト側でルーティングしている場合は、現在のパスと移動用の関数を `router` に渡します。パスには `basePath` を含めます。`pathname` は、移動や「戻る」のたびに更新されるReactの状態から渡してください。`window.location` を直接渡すと、URLだけが変わり、画面が切り替わりません。非表示のタブでは `active` を false にできます。

```tsx
import { Blog } from '@samunohito/emblenote/react'
import { useLocation, useNavigate } from 'react-router'

export function BlogPage() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return <Blog router={{ pathname, navigate }} />
}
```

ルーターのライブラリを使わない場合の例は [examples/custom-ui/main.tsx](examples/custom-ui/main.tsx) にあります。

### 画面を自作する

`BlogProvider` の中で次のフックを使います。`basePath`、`router`、`active`、`pageSize` は `BlogProvider` に渡します。

| フック | 返すもの |
| --- | --- |
| useBlog() | 表示中の記事のスラッグ（一覧では undefined）、リンクを作る link(post)、全記事 |
| useBlogList() | 検索・分類・タグの条件と設定関数、絞り込み結果、ページ送り |
| useBlogPost(slug) | 本文を含む記事。スラッグを省略すると表示中の記事。取得し直している間は `stale` が true になり、前回の内容を返す |

記事の `status` は published、scheduled、draft のいずれかです。検索は初回入力時にデータを取得し、本文・タイトル・分類の部分一致で絞り込みます。

記事の本文だけを描画するには `ArticleBody` に `Article` を渡します。見出し、GFM、音楽プレイヤー、`headingLevel`、`markdown` は標準UIと同じ処理を使います。記事を取得済みなら `BlogProvider` は不要です。

```tsx
import { ArticleBody, type Article } from '@samunohito/emblenote/react'

export function CustomArticle({ post }: { post: Article }) {
  return (
    <article>
      <h2>{post.title}</h2>
      <ArticleBody post={post} headingLevel={2} headingIdPrefix={`${post.slug}-`} />
    </article>
  )
}
```

`ArticleBody` 単体では見出しIDに `post.headings` の値を使います。同じ画面で複数の本文を表示する場合は、表示ごとに異なる `headingIdPrefix` を指定します。独自の目次にも同じ接頭辞を付けてください。

### 旧版のtgzから移行する場合

`useBlogPost` の引数には `post.slug` を渡してください。固定IDを渡しても型検査は通りますが、該当するスラッグがなければ404になり、他の記事のスラッグと一致すればその記事を取得します。

| 以前の指定 | 現在の指定 |
| --- | --- |
| `postId` と `onNavigate` | `router` の `pathname` と `navigate` |
| `useBlogSearch` | `useBlogList` |
| 本文タグの `components` と `classNames` | `markdown.components` と `markdown.classNames` |
| SearchInput の `search`、Pagination の `setPage` | `onChange`、`onPageChange` |
| `time`、`draft` と `scheduled` | `publishedAt` と `status` |

`/core`、`/embeds`、`/og` は内部用になりました。`Post` と `Article` は `/react`、`Schedule` は `/cloudflare` から読み込めます。記事JSONと予約データは同じ版で再ビルドしてください。

## 配信

`vite build` はホストの index.html を元にブログ専用のHTMLを生成します。出力先が原稿のフォルダと重なる設定は、原稿が消えるのを防ぐためエラーになります。サイト直下での配信を想定し、各パスの index.html が優先されるように設定してください。SNS用メタデータはHTMLに含まれ、本文にはJavaScriptが必要です。RSSは `/blog/feed.xml` です。静的配信では予約日時以降に再ビルド・再配信してください。

ブログ用HTMLでは `head` 直下のタイトル、説明、canonical、OGP と Twitter カードの題名・説明・画像などを差し替えます。SSRビルドと設定を共有する場合、ブログ用のファイルはクライアントビルドでのみ生成します。

出力先は毎回空にしてください。Viteの `build.emptyOutDir` を false にした場合や、出力先がプロジェクトの外にある場合、`createBuilder()` で作った同じビルダーで繰り返しビルドした場合は、前回の出力が残ります。そのままでは、下書きに戻した記事や削除した記事のHTMLとJSONが配信され続けます。

[予約公開・メディア・コメント・解析の連携例](docs/integrations.md)

## 開発

`src/` 直下のフォルダのうち、vite、cloudflare、react が `@samunohito/emblenote/<フォルダ名>` として公開され、`index.ts` が入口です。ほかは内部用です。

| フォルダ | 役割 | 動作する場所 |
| --- | --- | --- |
| core | 型と、一覧・検索・RSSの出力の定義（`list-outputs.ts`） | すべて |
| markdown | 原稿の読み込みと検証 | Node.js |
| embeds | SoundCloud・SunoのURLから曲情報への変換 | Node.js |
| og | OGP画像の描画 | Node.js |
| vite | プラグイン本体。開発サーバーとビルド出力 | Node.js |
| cloudflare | 予約記事を公開時刻から配信するハンドラー | Workers |
| react | 画面。データと状態は `blog-provider.tsx`、見た目は `blog.tsx` が起点 | ブラウザ |

原稿は markdown が読み込み、vite がJSON・HTML・RSSとして出力します。react はそのJSONを取得して描画します。予約記事だけは `.emblenote/schedule.json` に分けて書き出し、cloudflare が配信します。

```sh
pnpm check
pnpm test
pnpm exec vite build examples/cloudflare
pnpm exec tsc -p tsconfig.check.json
pnpm exec playwright install chromium --only-shell
pnpm e2e
pnpm pack
```

### リリース

利用者に影響する変更には `pnpm changeset` で変更の記録を付け、同じ PR に含めます。main に入ると次の順で公開されます。

1. 変更の記録が残っていれば、版と `CHANGELOG.md` を更新する PR「Version Packages」が作られます（更新もされます）。
2. その PR をマージすると、CI と同じ確認を通したうえで npm に公開し、タグと GitHub Release を作ります。

「Version Packages」の CI は承認待ちで止まります。PR の画面で「Approve workflows to run」を押すと動きます。

npm の認証には Trusted Publishing（OIDC）を使い、トークンは保存しません。次の設定が前提です。

| 場所 | 設定 |
| --- | --- |
| GitHub の Settings → Actions → General | 「Allow GitHub Actions to create and approve pull requests」を有効にする。無効だと PR を作れない |
| GitHub の Settings → Environments | `npm` を作り、使えるブランチを `main` に限定する |
| npm のパッケージ設定 → Trusted Publisher | リポジトリ、ワークフロー `release.yml`、Environment `npm` を登録し、`npm publish` を許可する |

ワークフローのファイル名や Environment の名前を変えるときは、npm 側の設定も作り直してください。

MIT License
