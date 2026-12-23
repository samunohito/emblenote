# エージェント向けの開発ガイド

使い方、公開API、フォルダの役割は [README.md](README.md)、Workers との連携は [docs/integrations.md](docs/integrations.md) にある。ここには、コードを読んだだけでは気づきにくいことだけを書く。

## コマンド

| 目的 | コマンド |
| --- | --- |
| 1ファイルだけテスト（ビルド不要） | `pnpm exec vitest run tests/load-posts.test.ts` |
| 整形と import の並べ替え | `pnpm exec biome check --write src tests examples e2e playwright.config.ts` |
| ビルドと `tests/` の全テスト | `pnpm test` |
| tests・examples・e2e の型検査 | `pnpm build && pnpm exec vite build examples/cloudflare && pnpm exec tsc -p tsconfig.check.json` |
| ブラウザと Worker の確認 | `pnpm e2e` |

- `vitest` には必ずパスを渡す。省くと `e2e/` まで拾って失敗する。
- examples と e2e は `dist` を参照する。`src` を変えたら、ビルドするまで反映されない。e2e が使う `examples/cloudflare` は、`pnpm build` の後に `pnpm exec vite build examples/cloudflare` も要る（`pnpm e2e` は両方を行う）。
- `pnpm test` は tests の型を検査しない。型検査には `dist` と、サンプルのビルドで生成される `schedule.json` が要る。
- リンターは無効なので、`pnpm check` が通ってもフックの依存配列や未使用コードは確認されていない。
- `pnpm run` と `pnpm exec` は、依存のずれを見つけると自動でインストールし、失敗しても警告だけで続行する。古い依存のまま成功することがあるので、依存を変えたら先に `pnpm install --frozen-lockfile` が成功することを確かめる。失敗したら、その変更は未検証と報告する。

コードや設定を変えたら、完了とする前に `pnpm check`、`pnpm test`、上の型検査を通す。`src`、examples、e2e、`playwright.config.ts`、依存を変えたら `pnpm e2e` も通す。文書だけの変更では不要。

## 未公開の記事を配信物に入れない

最も優先する約束。下書きと予約記事に由来する情報は、ビルドの出力先（`dist`）に一切入れない。

- 本文だけでなく、題名、タグ、スラッグ、日付、件数、OGP画像、ファイル名も対象になる。推測しにくい名前を付けても、暗号化しても、置かない。
- このプラグインを通らずに `dist` へ入る経路もある。`public/` のファイル（記事の画像など）は、未公開記事のものでも Vite がそのままコピーする（`docs/integrations.md` に記載済みの制約）。Tailwind 4 は原稿も走査するため、未公開記事に書かれたクラス名が生成CSSに残る（対処は `implement-emble-note-change` の `references/react-ui.md`）。
- 予約記事は、`cloudflare: true` のときだけ `.emble-note/schedule.json`（旧フォルダ `.emblenote/` だけがあればその中）に書き、Worker だけが読む。それ以外のビルドでは、どこにも書き出さない。下書きは `schedule.json` にも入れない。
- 開発サーバーが一覧・検索・記事ページに下書きと予約記事を出すのは仕様なので、除外しない。RSS だけは、開発時も公開済みの記事に限る（`src/core/feed.ts` で除外）。

## 離れた場所をそろえる

- **一覧系の出力（`posts.json`、`search.json`、`feed.xml`）**: 名前と形式は `src/core/list-outputs.ts` に1か所だけ定義し、ビルド・開発サーバー・Worker がこれを使う。渡す記事の範囲は、上の約束に従って呼び出し側ごとに異なる。
- **記事ごとの出力（HTML、JSON、OGP画像）**: ビルド（`src/vite/blog-files.ts`）、開発サーバー、Worker（`src/cloudflare/index.ts`）の3経路で、名前と形式をそろえる。JSONと画像のパス、ページのURLの解釈は `src/core/paths.ts` で共有する。開発サーバーは、JSON・画像を `src/vite/dev-server.ts`、HTML を `src/vite/index.ts` の `transformIndexHtml` が返す。
- **`Article` への項目追加**: `src/core/posts.ts` の `toPost` は、列挙した項目だけを除く。何もしなければ `posts.json` で公開される。
- **Markdown の構文**: 見出しIDとプレイヤーは行番号で対応付けている。`src/markdown/parser.ts` と `src/react/markdown-body.tsx` で同じ構文プラグインを使う。

## 実行環境の境界

`src/core`、`src/react`、`src/cloudflare` では Node.js の API（`node:*`、`Buffer`、`process`）を使わず、`markdown`、`embeds`、`og`、`vite` も import しない。全体を Node.js の型付きで検査しているため、違反してもコンパイルは通る。

## 先に確認すること

次の変更は、理由を示して了承を得てから行う。

- 依存の追加、`peerDependencies` の範囲変更
- `pnpm-workspace.yaml` で依存に与える許可（`allowBuilds`、`permissions`）の追加や変更。ビルドスクリプトの実行だけでなく、依存に同梱されたスキルの取り込みも含む
- `package.json` の `exports` の変更、公開済みの型・JSON・URL を壊す変更
- 未公開記事の混入を調べるテストの条件を緩めること

## 書き方

- コメント、テスト名、文書は日本語、例外のメッセージは英語で書く。コメントには、コードから分からない理由を書く。
- `docs/` は npm の配布物に入る。設計メモや作業記録を置かない。

## 作業別のスキル

コードを一通り確認したら、作業に合うスキルを読む。

| 作業 | スキル |
| --- | --- |
| 仕様、方式、公開APIを決める | `design-emble-note-change` |
| 機能追加、不具合修正、リファクタリング、依存・配布・CI の変更 | `implement-emble-note-change` |
| テストの追加や修正、落ちたテストの調査 | `test-emble-note-change` |
| 差分やPRの確認、自分の変更の仕上げ前の点検 | `review-emble-note-change` |

実体は `.agents/skills/` にあり、`.claude/skills/` はそこへのリンク。編集は実体に行う。コマンド、出力、公開APIを変えて記述が古くなったら、同じ変更の中で直す。
