# Vite プラグインと出力

「現状」は変更時点の制約を示す。直したら、その項目も消す。

- **環境ごとの実行**: `generateBundle` は環境と出力設定の数だけ呼ばれる。現状、SSR など `index.html` を持たないビルドでは `vite-blog requires index.html` で失敗する。クライアント専用の出力フックには `applyToEnvironment: (environment) => environment.config.consumer === 'client'` を使う。`apply: 'build'` では除外できない。
- **時刻**: ビルド中に `Date.now()` を何度も読むと、公開時刻をまたいだときに出力どうしが食い違う。1回のビルドでは同じ値を使う。
- **出力**: `this.emitFile` を使う。Vite 8 では `bundle[name] = ...` と代入しない。
- **出力先の検査**: 現状、`assertOutside` は `build.outDir` と `publicDir` だけを見る。`build.rolldownOptions.output.dir` に `posts` を指定した場合や、`build.outDir` が `posts` の配下にある場合は検出できず、Vite が出力先を空にして原稿を消す。出力先の設定は一時ディレクトリで試す。
- **`base`**: 現状、サイト直下での配信だけに対応する。`base: './'` では、記事ページのスクリプトが `./assets/...` となり読み込めない。
- **開発サーバー**: `/.vite-blog/schedule.json` や `/posts/drafts/*.md` は、URLを指定すれば取得できる。外部に公開する設定をサンプルや文書に載せない。
- **モジュール用フック**: `resolveId`、`load`、`transform` を足すときは、`filter` 付きのオブジェクト形式で書く。JS以外をJSに変換したら `moduleType: 'js'` を返す。

出典: [Vite 8 移行ガイド](https://vite.dev/guide/migration)、[環境とプラグイン](https://vite.dev/guide/api-environment-plugins)
