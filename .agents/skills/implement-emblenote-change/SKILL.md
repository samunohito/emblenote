---
name: implement-emblenote-change
description: Emblenote のコードを変更するときに使う。機能追加、不具合修正、リファクタリングのほか、Vite プラグイン、React の画面、標準CSS、Cloudflare Worker、package.json や CI の変更が対象。設計だけ、レビューだけの依頼では使わない。
---

# 実装

## 始める前に

触る分野の参照ファイルを読む。型検査や既存のテストでは分からない、実際に動かして確かめた挙動をまとめてある。

| 触る場所 | 読むもの |
| --- | --- |
| `src/vite`、`src/markdown`、出力ファイル | [references/vite-plugin.md](references/vite-plugin.md) |
| `src/react`、`src/style.css` | [references/react-ui.md](references/react-ui.md) |
| `src/cloudflare`、`examples/cloudflare`、記事のURL | [references/workers.md](references/workers.md) |
| `package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`tsconfig*.json`、`.github` | [references/packaging.md](references/packaging.md) |

URL を載せる出力（sitemap、RSS、canonical など）は、`vite-plugin.md` と `workers.md` の両方が関係する。

## 進め方

1. 振る舞いを変えるなら、先にテストに書き、想定した理由で失敗することを確かめる。書き方は `test-emblenote-change` に従う。変えないなら、既存のテストや変更前後の出力の比較で、変わっていないことを確かめる。
2. 実装する。依頼に含まれない問題を見つけたら、直さずに報告する。
3. 利用者から見える変更は、README.md か `docs/integrations.md` に反映する。文言は `src/react/labels.ts` の `ja` と `en` の両方に足す。npm の利用者に影響する変更なら、`pnpm changeset` で変更の記録も足す。
4. AGENTS.md の完了条件を実行し、実行できなかったものは理由とともに伝える。

## 版の確認

Vite 8、Vitest 5、TypeScript 7、pnpm 12、React 19 は、以前の版の知識では誤りやすい。API を使う前に `node_modules` の型定義で確かめる。React は、導入済みの版ではなく `peerDependencies` の下限で使えるかを基準にする。
