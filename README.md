# Emblenote

既存の React アプリに Markdown ブログを追加する Vite プラグインと React コンポーネントです。記事を Markdown ファイルで管理し、データベースや専用のサーバーを用意せずに静的サイトとして配信できます。

- 標準の `<Blog />` で、記事一覧、全文検索、カテゴリ・タグの絞り込み、目次、ページ送りを使えます。
- Vite が記事ごとに SNS 向けのメタデータを含む HTML を生成し、React が JSON を読み込んで本文を表示します。**本文の表示には JavaScript が必要です。**
- 開発中は下書きや予約記事も確認できます。[Cloudflare Workers](docs/integrations.md#cloudflare-workers) を使うと、再ビルドなしで予約公開できます。

[記事の書き方](#記事の書き方) · [配信](#配信) · [Vite の設定](#vite-の設定と出力) · [画面のカスタマイズ](#見た目とルーティング) · [外部サービスとの連携](docs/integrations.md) · [サンプル](#ローカルで試す) · [開発](#開発)

## 既存の Vite アプリに導入する

React 19、React DOM 19、Vite 8 を使い、サイト直下（`base: '/'`）で配信するアプリが対象です。Node.js 26 で動作を確認しています。

```sh
pnpm add @samunohito/emblenote
```

### 1. Vite にプラグインを追加する

ESM 形式の `vite.config.ts` に `blog()` を追加します。次は `@vitejs/plugin-react` を使っている場合の例です。`siteUrl` は記事の canonical URL と RSS に使うので、本番サイトのオリジンに置き換えてください。

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { blog } from '@samunohito/emblenote/vite'

export default defineConfig({
  plugins: [
    react(),
    blog({ title: '制作ノート', siteUrl: 'https://example.com' }),
  ],
})
```

既定では Vite のルートにある `posts/` を読み込み、`/blog` にブログを置きます。原稿フォルダは `directory`、ブログのパスは `basePath` で変更できます。`basePath` は React 側にも反映されます。

### 2. ブログを表示する

次の `BlogPage` を作り、ブログを表示したい場所で `<BlogPage />` を描画します。アプリ側にルーターがある場合は、一覧の `/blog` と記事の `/blog/*` の両方でこのページを表示し、[ルーターを接続](#独自ルーター)してください。

```tsx
import { Blog } from '@samunohito/emblenote/react'
import '@samunohito/emblenote/style.css'

export function BlogPage() {
  return <Blog />
}
```

### 3. 最初の記事を書く

`posts/2026-12-24-first.md` を作成します。

```md
# 最初の記事

## 試してみたこと

本文です。
```

`pnpm exec vite` を実行し、開発サーバーの `/blog` を開きます。「最初の記事」を選ぶと `/blog/2026-12-24-first` に本文が表示されます。

**この例のように公開設定を省略すると、記事は配信用のビルドに含まれます。** 書きかけの記事には `published: false` を指定してください。

## 記事の書き方

原稿は `posts/` 直下に置きます。サブフォルダの原稿は読み込みません。ファイル名は `YYYY-MM-DD-slug.md` です。`slug` の部分は英小文字か数字で始め、以降はハイフンも使えます。記事の URL と `post.slug` には、日付を含む拡張子なしのファイル名を使います。

先頭の `#` 見出しから強調やリンクなどの装飾を取り除いたものがタイトルになります。本文は GitHub Flavored Markdown（GFM）に対応し、生の HTML は表示しません。

タイトルの前に YAML 形式で記事の情報を指定できます。次はカテゴリとタグを付けた下書きの例です。

```md
---
published: false
id: my-first-article
category: 開発
tags: [React, Vite]
---

# 最初の記事

本文です。
```

| 項目 | 用途 |
| --- | --- |
| `published` | `true` または省略で公開対象。`false` で下書き |
| `publishedAt` | 公開日時。未来の日時を指定すると予約記事になる。下書きの指定が優先される |
| `id` | 記事ごとに一意の文字列。既定は `post.slug`。ファイル名を変えても RSS やコメントの紐付けを保つには固定値を指定 |
| `category`、`tags` | カテゴリは文字列、タグは文字列の配列。検索と絞り込みに使用 |
| `description` | 記事の説明。省略すると本文の段落から最大120文字を抽出 |
| `image` | OGP 画像。サイト内の絶対パスまたは HTTPS の URL |

### 公開日時と並び順

**ファイル名を未来の日付にしても予約にはなりません。** 予約するには `published: false` を外して `publishedAt: 2099-01-01 12:00` のように指定します。

オフセットのない日時は `blog()` の `timeZone`（既定は `Asia/Tokyo`）で解釈します。夏時間の切り替わりには `2026-11-01T01:30:00-04:00` のようにオフセットを指定してください。

一覧は公開時刻の新しい順で、同時刻ならスラッグの昇順です。`publishedAt` を省略すると、ファイル名の日付の午前0時を使います。標準 UI に表示される日付は、`publishedAt` を指定してもファイル名の日付です。

## 配信

`pnpm exec vite build` でビルドし、出力先（既定は `dist/`）の中身をサイト直下に配信します。記事の URL を直接開いたときに、各パスの `index.html` がアプリ共通の `index.html` より優先されるように設定してください。

| 環境 | 一覧・検索・記事ページに出る記事 |
| --- | --- |
| 開発サーバー | 公開済み、下書き、予約中。RSS（既定は `/blog/feed.xml`）は公開済みのみ |
| 静的配信 | ビルド時点で公開済みの記事。予約日時を過ぎたら再ビルド・再配信が必要 |
| [Cloudflare Workers](docs/integrations.md#cloudflare-workers) | 公開済みの記事に加え、リクエスト時点で公開時刻を迎えた予約記事 |

### 未公開の記事や画像を配信しないために

- 開発サーバーを外部に公開しないでください。公開リポジトリに置いた原稿も誰でも読めます。
- Vite は `public/` のファイルをそのままコピーします。未公開の画像は置かないでください。Tailwind 4 を使う場合は[原稿を走査対象から除外](#tailwind-4)してください。
- ビルドごとに出力先を空にし、配信先にも古いファイルを残さないでください。下書きに戻した記事や削除した記事の HTML と JSON が残ることがあります。特に `build.emptyOutDir: false`、プロジェクト外への出力、`createBuilder()` で作ったビルダーを再利用する場合は注意してください。
- `cloudflare: true` のときだけ、予約記事を `.emblenote/schedule.json` に書き出します。未公開の本文を含むため、Worker だけに渡してください。

## Vite の設定と出力

`blog()` の設定はすべて任意です。連携の手順は [docs/integrations.md](docs/integrations.md) にあります。npm パッケージにも同じファイルが含まれています。

| オプション | 既定値 | 用途 |
| --- | --- | --- |
| `title` | `'Blog'` | ページタイトル、RSS、自動生成する OGP 画像のブログ名 |
| `siteUrl` | `'http://localhost:5173'` | サイトのオリジン。ブログのパスは `basePath` に指定 |
| `basePath` | `'/blog'` | `/` で始まるブログのパス。各区間には半角英数字・`_`・`-` だけを使用。末尾の `/` と `/index` は不可 |
| `directory` | `'posts'` | 原稿フォルダ。相対パスは Vite の `root` が基準。出力先と重なるとエラー |
| `timeZone` | `'Asia/Tokyo'` | オフセットのない公開日時のタイムゾーン |
| `ogImage` | `false` | [OGP 画像を自動生成](docs/integrations.md#ogp画像とメディア)（追加パッケージが必要） |
| `music` | `false` | [SoundCloud・Suno の埋め込み](docs/integrations.md#ogp画像とメディア)（開発・ビルド時に外部通信する場合あり） |
| `cloudflare` | `false` | [Workers 用の予約データを生成](docs/integrations.md#cloudflare-workers) |

ブログ用の HTML はアプリの `index.html` を元に生成し、`head` 直下のタイトル、説明、canonical、OGP、Twitter カードの情報を差し替えます。SSR ビルドと設定を共有する場合も、ブログ用のファイルはクライアントビルドでのみ生成します。

## 見た目とルーティング

標準 CSS は任意です。`--en-accent` と `--en-border` を上書きするか、インポートを省いてアプリの CSS だけで表示できます。

[Tailwind 4](#tailwind-4) · [標準 UI を変更する](#標準-ui-を変更する) · [独自ルーター](#独自ルーター) · [画面を自作する](#画面を自作する) · [本文だけを表示する](#本文だけを表示する)

### Tailwind 4

Tailwind 4 は Markdown も走査するため、下書きや予約記事のコード例にあるクラス名や画像のパスが配信用の CSS に残ることがあります。`@source not` で原稿フォルダを除外してください。パスは CSS ファイルからの相対パスです。たとえば `src/app.css` なら `../posts` を指定します。

次はルートの `app.css` で標準 CSS を併用する例です。ユーティリティで上書きできるように `components` レイヤーで読み込み、JavaScript 側の標準 CSS のインポートは外します。

```css
@import 'tailwindcss';
@import '@samunohito/emblenote/style.css' layer(components);
@source not './posts';
```

原稿へのシンボリックリンクやハードリンクを使う場合は、走査範囲内にあるリンク元も除外します。`dist/` を `.gitignore` に含めていない場合は `dist/` も、[Cloudflare Workers](docs/integrations.md#cloudflare-workers) を使う場合は `.emblenote/` と `.wrangler/` も除外してください。

### 標準 UI を変更する

`<Blog />` の `components` で画面の部品を差し替え、`classNames` でクラス名を追加できます。本文のタグには `markdown` を使います。次の例では一覧のカードをリンクに変え、記事タイトルを `h2`、本文の `##` を `h3` として表示します。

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

`markdown` の `embeds` を使うと、URLだけの段落を音楽や動画のプレイヤーなどに置き換えられます。書き方は [URL の埋め込み](docs/integrations.md#urlの埋め込み)にあります。

`components` と `markdown` は、例のようにコンポーネントの外で定義してください。描画のたびに作り直すと本文も作り直され、再生中のプレイヤーが止まります。

`headingLevel` は一覧と記事のタイトルの見出しレベル（1〜6）です。本文の見出しも同じだけ下がり、上限は `h6` です。`markdown` のキーには元のタグ名を使います。見出しを差し替えるときは最終的なタグを選び、目次のために `id` と `children` を引き継いでください。`node` は DOM に渡しません。

| 設定 | 使い方 |
| --- | --- |
| `classNames` | `PostCard` には `postCard` のように部品名の先頭を小文字にして指定。ブログ全体は `root` |
| `pageSize` | 1ページの件数。既定は10件。`Infinity` ですべて表示 |
| `locale`、`labels` | 表示言語は `ja`（既定）か `en`。文言は個別に変更可能。絞り込み件数の表示には `labels.resultCount` に関数を指定 |
| `formatDate` | 記事を受け取り、表示する日付を文字列で返す関数 |

<details>
<summary>差し替えられる部品の一覧</summary>

- 一覧・検索 — `PostList`、`PostCard`、`Category`、`Tag`、`TagList`、`SearchInput`、`SearchResults`、`Pagination`
- 記事 — `Article`、`ArticleHeader`、`ArticleTitle`、`ArticleFooter`、`TableOfContents`
- その他 — `PostDate`、`Loading`、`Empty`、`Error`

検索結果が0件のときは `Empty` を表示します。標準の目次は、アプリや別のブログと重複する見出し ID に接頭辞を付けます。目次を差し替えるときは、`TableOfContents` に渡された `post.headings` の ID をリンクに使ってください。

</details>

`ArticleFooter` で[コメントやリアクション](docs/integrations.md#コメントとリアクション)を追加したり、`onPostView` で[記事の閲覧を計測](docs/integrations.md#閲覧計測)したりできます。

### 独自ルーター

内蔵ルーターでは同じページのブログが URL の変更を共有します。キーボードで記事を開くとタイトルにフォーカスが移り、一覧に戻ると元のリンクに戻ります。

アプリのルーターを使う場合は、`basePath` を含む現在のパスと移動用の関数を `router` に渡し、フォーカスもアプリ側で管理します。`pathname` は移動や「戻る」に応じて更新される React の状態から渡してください。`window.location` を直接渡すと URL だけが変わり、画面が切り替わりません。

React Router を使う場合の例です。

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
| `useBlog()` | 表示中の記事の `slug`（一覧では `undefined`）、全記事の一覧 `posts`、リンク用の props を返す `link(post)` と `link()` |
| `useBlogList()` | 検索・カテゴリ・タグの条件と設定関数、絞り込み結果 `results`、現在のページの記事 `visiblePosts`、ページ送り |
| `useBlogPost(slug)` | 本文を含む `post` と `loading`、`error`、`stale`。引数を省略すると表示中の記事が対象。再取得中に前回の内容を返している間は `stale` が `true` |

記事の `status` は `published`、`scheduled`、`draft` のいずれかです。検索を始めると検索用データを取得し、本文・タイトル・カテゴリ・タグの部分一致で絞り込みます。非表示のタブなどでは `active={false}` でデータ取得を止められます。

### 本文だけを表示する

取得済みの `Article` を `ArticleBody` に渡せば、`BlogProvider` なしで本文を表示できます。見出し、GFM、音楽プレイヤー、`headingLevel`、`markdown` は標準 UI と同じ処理を使います。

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

`ArticleBody` 単体では見出し ID に `post.headings` の値を使います。同じ画面で複数の本文を表示する場合は、表示ごとに異なる `headingIdPrefix` を指定します。独自の目次にも同じ接頭辞を付けてください。

<details>
<summary>旧版の tgz から移行する場合</summary>

`useBlogPost` の引数には `post.slug` を渡してください。固定 ID を渡しても型検査は通りますが、該当するスラッグがなければ404になり、他の記事のスラッグと一致すればその記事を取得します。

| 以前の指定 | 現在の指定 |
| --- | --- |
| `postId` と `onNavigate` | `router` の `pathname` と `navigate` |
| `useBlogSearch` | `useBlogList` |
| 本文タグの `components` と `classNames` | `markdown.components` と `markdown.classNames` |
| SearchInput の `search`、Pagination の `setPage` | `onChange`、`onPageChange` |
| `time`、`draft` と `scheduled` | `publishedAt` と `status` |

`/core`、`/embeds`、`/og` は内部用になりました。`Post` と `Article` は `/react`、`Schedule` は `/cloudflare` から読み込めます。記事 JSON と予約データは同じ版で再ビルドしてください。

</details>

## ローカルで試す

サンプルはリポジトリの `examples/` にあります。リポジトリにアクセスできる場合は、Node.js 26 と pnpm 12 で次のように起動できます。

```sh
git clone https://github.com/samunohito/emblenote.git
cd emblenote
pnpm install --frozen-lockfile
pnpm build
pnpm exec vite examples/minimal
```

開発サーバーの `/blog` を開きます。サンプルはビルド済みのライブラリを使うため、ライブラリの変更後は `pnpm build` を再実行してください。

| サンプル | 確認できること |
| --- | --- |
| [minimal](examples/minimal) | 標準 UI、検索、下書き、予約記事のプレビュー |
| [custom-ui](examples/custom-ui) | `/notes` での既存 SPA との共存、Tailwind、独自コンポーネント |
| [cloudflare](examples/cloudflare) | OGP 画像と再ビルド不要の予約公開。[Worker の起動手順](docs/integrations.md#cloudflare-workers) |

## 開発

[GitHub Issues](https://github.com/samunohito/emblenote/issues) で不具合を報告するときは、再現手順と使用した Emblenote、React、Vite、Node.js のバージョンを添えてください。

### ソースの構成

`src/` 直下のフォルダのうち、`vite`、`cloudflare`、`react` が `@samunohito/emblenote/<フォルダ名>` として公開され、`index.ts` が入口です。ほかは内部用です。

| フォルダ | 役割 | 動作する場所 |
| --- | --- | --- |
| core | 型と、一覧・検索・RSS の出力の定義（`list-outputs.ts`） | すべて |
| markdown | 原稿の読み込みと検証 | Node.js |
| embeds | SoundCloud・Suno の URL から曲情報への変換 | Node.js |
| og | OGP 画像の描画 | Node.js |
| vite | プラグイン本体。開発サーバーとビルド出力 | Node.js |
| cloudflare | 予約記事を公開時刻から配信するハンドラー | Workers |
| react | 画面。データと状態は `blog-provider.tsx`、見た目は `blog.tsx` が起点 | ブラウザ |

### 変更を確認する

[ローカルで試す](#ローカルで試す)の手順で依存パッケージをインストールした後、リポジトリのルートで実行します。`pnpm test` はライブラリをビルドしてテストを実行します。テストやサンプルの型検査には、Cloudflare のサンプルをビルドして生成する `schedule.json` も必要です。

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

利用者に影響する変更には `pnpm changeset` で変更の記録を付け、同じ PR に含めます。

<details>
<summary>メンテナー向けの公開手順と設定</summary>

変更が `main` に入ると次の順で公開されます。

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

</details>

## ライセンス

[MIT License](LICENSE)
