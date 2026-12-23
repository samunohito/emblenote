---
name: review-emble-note-change
description: Emblenote の差分、コミット、ブランチ、PR をレビューするとき、またはマージしてよいか判断するときに使う。自分の変更を仕上げる前の点検も対象。
---

# レビュー

まず差分を読み、CI の結果を確かめる。CI の結果も、同じ内容の差分に対する実行済みの結果もなければ、AGENTS.md の完了条件を一時的なコピーで実行する。そのうえで、CI では見つからない問題を探す。整形と import の順序は指摘しない。

外部から届いた変更は、実行する前に、依存、`pnpm-lock.yaml`、`package.json` のスクリプト、設定ファイル、テストの差分を確かめる。`pnpm run` と `pnpm exec` は、依存のずれを見つけると自動でインストールするため、`pnpm check` だけでも変更されたコードが動くことがある。実行は秘密情報に触れない隔離環境で行い、用意できなければ実行せず、その旨を報告する。

## 見る順序

1. **未公開情報**: 各出力に含まれる記事の範囲が、AGENTS.md の「未公開の記事を配信物に入れない」に合っているか。`Article` に増えた項目が、`posts.json`、`data/<slug>.json`、Worker の応答に出ても問題ないか。絶対パスなど、ビルド環境の情報も含まれないか。
2. **3つの経路**: ビルド、開発サーバー、Worker で出力の名前と形式がそろっているか。Worker では、公開時刻を過ぎた予約記事が再ビルドなしで反映されるか。
3. **実行環境**: `src/core`、`src/react`、`src/cloudflare` に Node.js の API が入っていないか。jsdom のテストは Node.js 上で動くため、`Buffer` を使っていても通る。
4. **互換性**: `peerDependencies` の下限で動くか。公開型、JSON、URL、`classNames` や `components` のキーを壊していないか。
5. **画面**: `MarkdownBody` に毎回新しい値を渡していないか。キーボード操作、フォーカス、読み上げが損なわれていないか。
6. **テスト**: 不具合を入れたら失敗するか。未公開情報の検査には、増えた項目に目印があるか。
7. **文書**: README.md、`docs/integrations.md`、サンプルが実際の動作と合っているか。

関係する分野について、[vite-plugin.md](../implement-emble-note-change/references/vite-plugin.md)、[react-ui.md](../implement-emble-note-change/references/react-ui.md)、[workers.md](../implement-emble-note-change/references/workers.md)、[packaging.md](../implement-emble-note-change/references/packaging.md) と照らし合わせる。

## 指摘の条件

- 起きる条件と結果を具体的に示す。可能なら一時的なテストやビルドで再現し、変更前には起きないことも確かめる。再現していないものは、そう書く。
- 差分が原因の問題と、以前からある問題を分ける。
- レビュー対象の作業ツリーは変更しない。不具合を入れる確認や再現用のテストは、一時的な worktree かコピーで行い、終わったら消す。

## 返す内容

最初に、マージしてよいかを一文で書く。続けて、マージ前に直すもの、判断が必要なもの、軽微なものの順に、`ファイル:行`、起きること、直し方を書く。最後に、実行した確認と実行していない確認を分けて書く。問題がなければ、なかったと書く。
