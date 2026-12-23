# Cloudflare Workers

- **記事URLの末尾**: canonical、RSS、画面内のリンクは末尾スラッシュなしで出力する。静的ファイルは `<slug>/index.html` なので、`html_handling` が既定のときの応答は、Worker が静的配信へ渡す値で変わる（ローカルの wrangler で、リダイレクトを追跡せずに確認）。

  | 渡す値 | GET `/blog/<slug>` | GET `/blog/<slug>/` | 同、一致する `If-None-Match` 付き | POST（末尾によらず） |
  | --- | --- | --- | --- | --- |
  | `request`（`docs/integrations.md` の例） | 307 で `/blog/<slug>/` へ | 200 | 304 | 405 |
  | `request.url`（`examples/cloudflare`） | 200 | 200 | 200（要求ヘッダーが渡らない） | 200 |

  URL を載せる出力を変えたら、どちらの構成で確かめたかを報告する。
- **予約記事の応答**: 公開後の予約記事は、末尾スラッシュの有無によらず 200 を返す。ハンドラーはメソッドを見ていない。
- **キャッシュ**: 公開時刻で内容が変わる応答は、公開前の 404 も含めて `no-store` にする。Cache API にも入れない。
- **容量**: 上限は圧縮前で 64 MiB（無料・有料とも）。自動生成したOGP画像の Base64 が大半を占める。サンプルでは、ライブラリとサンプルをビルドした後に `pnpm --dir examples/cloudflare exec wrangler deploy --dry-run` を実行し、`Total Upload` で確かめる（ルートで直接実行すると失敗する）。減らすときも、画像を `dist` に移さない。
- **実際のランタイムでのテスト**: 導入済みの wrangler にある `createTestHarness` を使えば、依存を足さずに workerd で確かめられる。Vitest を workerd 内で動かすなら `@cloudflare/vitest-plugin` を使う。旧名の `@cloudflare/vitest-pool-workers` は非推奨で、Vitest 5 に対応しない。
- **互換性フラグ**: ハンドラーは Web 標準の API だけで動かす。利用者に `nodejs_compat` を求めない。

出典: [HTMLの扱い](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/)、[制限](https://developers.cloudflare.com/workers/platform/limits/)、[createTestHarness](https://developers.cloudflare.com/workers/testing/test-harness/)、[Vitest との連携](https://developers.cloudflare.com/workers/testing/vitest-integration/)
