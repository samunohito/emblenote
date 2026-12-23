# Vite プラグインと出力

「現状」は変更時点の制約を示す。直したら、その項目も消す。

- **環境ごとの実行**: `generateBundle` は環境と出力設定の数だけ呼ばれる。現状、SSR など `index.html` を持たないビルドでは `emble-note requires index.html` で失敗する。クライアント専用の出力フックには `applyToEnvironment: (environment) => environment.config.consumer === 'client'` を使う。`apply: 'build'` では除外できない。
- **時刻**: ビルド中に `Date.now()` を何度も読むと、公開時刻をまたいだときに出力どうしが食い違う。出力を複数指定すると、`buildStart` から `writeBundle` まで（監視ビルドでは `closeBundle` も）が出力ごとに繰り返される。そのため記事は最初の `generateBundle` で1度だけ読み込み、出力どうしで共有する。読み込み結果は、通常のビルドでは `closeBundle`、監視ビルドでは再ビルドの前に呼ばれる `watchChange` で破棄する。監視を終えた後に同じプラグインを使い回す場合に備え、`configResolved` でも破棄する。なお Vite 8.4 では、出力が複数ある監視ビルドで変更の通知がずれると、片方だけが再ビルドされ、もう片方の出力が空のまま残ることがある（`blog()` がなくても起きる）。テストで再ビルドを確かめるときは、出力を1つにする。
- **出力**: `this.emitFile` を使う。Vite 8 では `bundle[name] = ...` と代入しない。
- **出力先の検査**: Vite は書き込む前に出力先を空にするため、原稿と重なると原稿が消える。`src/vite/safe-dirs.ts` の `assertSafeOutput`（出力先と予約データの保存先）と `assertSafePublic`（そのまま公開されるフォルダ）で調べる。前者は `configResolved`、`renderStart`、予約データを書き込む直前に呼ぶ。後者は、開発サーバーでは `publicDir`、preview では出力先を `configResolved` で調べ、ビルドでは `publicDir` をコピーする環境だけを `renderStart` で調べる。`renderStart` は `order: 'pre'` にして、Vite が出力先を空にして `publicDir` をコピーする前に実行する。`blog()` より後のプラグインが `renderStart` で置いたリンクまでは防げない。`rolldownOptions.output.dir` の相対パスは、空にする場所がルート基準、書き込む場所が実行したフォルダ基準になる。テストで指定するときは絶対パスにする（相対パスではリポジトリに書き込まれる）。
- **予約データの旧フォルダ**: `.emblenote/` だけがあれば、そこに書き出す。書き出し先は `configResolved` で1度だけ決める。出力先や `publicDir` の検査には、使わないほうにも予約記事が残りうるため、常に新旧両方を渡す。
- **`base`**: 現状、サイト直下での配信だけに対応する。`base: './'` では、記事ページのスクリプトが `./assets/...` となり読み込めない。
- **開発サーバー**: `/.emble-note/schedule.json` や `/posts/drafts/*.md` は、URLを指定すれば取得できる。外部に公開する設定をサンプルや文書に載せない。
- **モジュール用フック**: `resolveId`、`load`、`transform` を足すときは、`filter` 付きのオブジェクト形式で書く。JS以外をJSに変換したら `moduleType: 'js'` を返す。

出典: [Vite 8 移行ガイド](https://vite.dev/guide/migration)、[環境とプラグイン](https://vite.dev/guide/api-environment-plugins)
