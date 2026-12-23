---
name: test-vite-blog-change
description: vite-blog のテストを追加・修正するとき、または落ちたテストを調べるときに使う。tests/ の Vitest、e2e/ の Playwright、予約公開の時刻境界、未公開記事の混入検査、外部サービスのURL解決、Worker の実ランタイム確認が対象。
---

# テスト

## 手本にするファイル

| 対象 | 手本 |
| --- | --- |
| ビルド出力、未公開記事の混入、Worker | `tests/publication.test.ts` |
| 原稿の読み込み、日時、エラー | `tests/load-posts.test.ts` |
| React の画面 | `tests/blog.test.tsx` |
| ブラウザでの操作 | `e2e/blog.spec.ts` |

- 振る舞いを日本語の文で書いた `test` を並べ、分類のためだけに `describe` で囲まない。Playwright で `test.use` の範囲を限定するときは `test.describe` を使う。
- 自作のモジュールは `vi.mock` で置き換えない。実ファイル（`tests/temp-dir.ts` の `createTempDir`）と実際の `build()` を使い、`now`、`timeZone`、`assets`、`resolve` は引数で渡す。差し替えるのは `fetch` などの外部との境界だけにする。
- 外部サービスには、調査や確認のためでも接続しない。応答の形は実装と公式資料から決め、実物と照合していないことを報告する。

## 未公開記事の混入

出力やデータ項目を増やしたら、次をそろえる。

1. 下書きと予約記事の両方のテスト用原稿で、**増やした項目そのもの**に目印の文字列を入れ、`UNPUBLISHED` で検出できるようにする。目印がなければ、漏れていても検査は通る。数値や真偽値など文字列を入れられない項目は、出力を解析し、未公開記事の分が含まれないことを直接確かめる。
2. 同じ出力に公開記事の内容が含まれることも確かめる。空の出力で通るのを防ぐ。
3. ファイル名も調べる。既存の検査は中身だけを見るため、未公開記事の画像が出力されても気づけない。
4. Worker の応答は、公開時刻の1ミリ秒前、ちょうど、1ミリ秒後で確かめる。公開前の応答には、増やした項目の目印も含まれないこと、公開後には、載るべき応答に含まれることを調べる。既存の Worker のテストは題名の `timed-secret` しか見ていないため、本文や新しい項目だけが漏れても通る。
5. 下書きと予約記事の目印は別の文字列にする。下書きの目印が、`.vite-blog/schedule.json` にも、公開前後のどの Worker の応答にも含まれないことを確かめる。既存のテストは `schedule.json` の件数と時刻しか見ていないため、下書きの題名がほかの項目に混ざっても通る。新しい一時ディレクトリで `cloudflare` を使わずにビルドし、`schedule.json` が作られないことも確かめる。

これらの条件を緩めないと通らないときは、作業を止めて確認する。

## 失敗を握りつぶす処理

`loadPosts` は、曲のURLを解決できないときに例外を捨て、通常のリンクとして残す。`src/embeds` を変えるときやテストを足すときは、`resolveRecording` 単体に加えて、`music: true` で解決に失敗しても記事が読み込まれ、失敗したURLの行が `players` に入らないことを確かめる。

## 環境の注意

- Vitest の globals は無効。React のテストでは、`afterEach` で `cleanup()` と `vi.unstubAllGlobals()` を呼ぶ。`@testing-library/jest-dom` の matcher は設定していない。
- DOM が要るファイルだけ、先頭に `// @vitest-environment jsdom` を書く。
- `findBy*` と `waitFor` は Vitest の偽タイマーを検出できず、止まることがある。画面のテストでは実際のタイマーを使う。
- Playwright の `page.clock` はブラウザの時刻しか変えない。Worker やビルドでの公開判定には効かない。
- Worker を実際のランタイムで確かめる方法は [workers.md](../implement-vite-blog-change/references/workers.md) にある。
- 夏時間の終わりに2回現れる時刻は、解釈がタイムゾーンで異なる（New York は1回目、Berlin は2回目）。現在の結果を正解として固定せず、仕様を確認する。
- e2e の失敗を調べるには、`pnpm e2e --trace on` で記録を取り（ビルドも行われる）、`pnpm exec playwright trace` の `open`、`actions`、`errors` などで読む。使えるコマンドは `--help` で確かめる。

## 完了の条件

追加したテストごとに、対象の不具合があれば失敗することを確かめる。実装や修正の前に想定した理由で失敗したのを見ていれば、それでよい。見ていなければ、一時的なコピーで対象のコードを壊して確かめる。その後、AGENTS.md の完了条件を実行する。
