# 画面と標準CSS

「現状」は変更時点の制約を示す。直したら、その項目も消す。

- **`ArticleBody` と内部の `MarkdownBody` に渡す値**: 参照が変わると、見出し、リンク、利用者が指定したタグが中身ごと作り直され、再生中のプレイヤーも止まる。描画中に作ったオブジェクトや関数を渡さない。利用者が `markdown` を JSX の中に直接書いた場合も、親の再描画のたびに同じことが起きる。例では、コンポーネントの外に定義する。
- **React の対応範囲**: `peerDependencies` の下限は 19.0。`useEffectEvent` と `Activity` は 19.2 から、`ViewTransition` は 19.3 から使える。
- **CSS のレイヤー**: 標準CSSは `:where()` で詳細度を0にしているが、レイヤーには入っていない。そのため、Tailwind 4 のユーティリティでは上書きできない。`@import '@samunohito/emblenote/style.css' layer(components);` と読み込めば上書きできる。`examples/custom-ui` は標準CSSを読まないので、e2e では検出できない。
- **Tailwind と未公開の原稿**: Tailwind 4 は Markdown も走査するため、下書きや予約記事のコード例にあるクラス名や画像のパス（`bg-[url(...)]` など）が生成CSSに入る。CSS で `@source not './posts';`（CSSファイルからの相対パス）と書いて原稿を除外する。原稿がシンボリックリンクやハードリンクで、リンク元も走査範囲にあれば、リンク元も除外する。`.gitignore` にない出力先も、前回の出力から混入するので除外する。`cloudflare: true` では `.emblenote` と `.wrangler` も除外する。`.gitignore` にもなければ、前回のビルドの `schedule.json` や、`wrangler dev` の実行中に置かれる Worker から予約記事の内容が入る。CSS やサンプルを変えたら、`tests/publication.test.ts` の Tailwind のテストで確かめる。
- **SSR**: `router` を渡さない `<Blog />` は、サーバーでは一覧の読み込み中として描画し、ブラウザで現在のURLに切り替わる。`location` は、`useSyncExternalStore` のブラウザ用の関数か、effect、イベント処理の中で読む。
- **差し替えと補助技術**: `Slot` の既定タグには `className`、`children`、`aria-label` しか渡らない。ほかの属性は、`Slot` を拡張するか内側の要素に付ける。1ページに `nav` が複数あるなら名前を付ける。読み上げ用の `role="status"` は、差し替えで消えないよう `Slot` の外に置き、常に描画する。
- **Markdown のURL**: `react-markdown` の既定処理が `javascript:` を空にしている。`tel:` も空になる。許可を増やすときは `defaultUrlTransform` を残し、必要なスキームだけを個別に扱う。
- **脚注**: 現状、日本語表示でも見出しが英語の `Footnotes` になる。`sr-only` のスタイルも標準CSSにはない。

出典: [React 19.2](https://react.dev/blog/2025/10/01/react-19-2)、[React 19.3](https://react.dev/blog/2026/09/09/react-19-3)、[CSS の @layer](https://developer.mozilla.org/docs/Web/CSS/@layer)、[Tailwind の走査対象](https://tailwindcss.com/docs/detecting-classes-in-source-files)
