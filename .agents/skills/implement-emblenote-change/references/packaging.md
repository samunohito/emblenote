# 配布、依存、CI

「現状」は変更時点の制約を示す。直したら、その項目も消す。

- **CI の pnpm**: `pnpm/action-setup` は v6.1.0 から pnpm 12 に対応する。追加・更新する Action はコミットSHAで固定し、版をコメントに書く。触らない Action は報告にとどめる。
- **配布物の検査**: 作業ツリーではなく、`pnpm pack` で作った tgz を調べる。`attw` を使うなら `--profile esm-only` を付け、`./style.css` を除外する。`attw --pack` は pnpm では使わない。
- **初公開の前に決めること**: 現状、`keywords`（`vite-plugin`）と `engines` がない。npm の Trusted Publishing は、パッケージが npm に存在しないと設定できないので、最初の版だけは手元から公開する。設定は、作ってから2日以内に公開が成功しないと失効する。
- **公開のワークフロー**: `release.yml` は、判定、版上げ、確認、梱包、公開をジョブに分け、`id-token: write` を公開のジョブだけに付けている。npm は `release.yml` というファイル名、`npm` という Environment 名、`repository.url` を照合し、不一致でも設定は通って、公開で初めて失敗する。リポジトリが private の間は provenance が付かない（公開自体はできる）。
- **changesets の設定**: `pnpm-workspace.yaml` の `packages` から `.` を消すと、ルートが公開対象から外れ、エラーなしで何も公開されなくなる。`pnpm exec changeset publish-plan` で確かめられる。`.changeset/config.json` の `format` を既定の `auto` に戻すと、存在しないコマンド `pnpm exec @biomejs/biome` で整形しようとして、`changeset add` と `changeset version` が失敗する。
- **任意の依存**: `@napi-rs/canvas` とフォントは任意なので、`src/og` は動的 import のまま保ち、その型を他の入口の公開型に出さない。このリポジトリには両方が入っているため、ここで動いても利用者の環境で動く証拠にはならない。
- **pnpm の既定の制限**: pnpm 12 は、未許可のインストールスクリプトを既定で実行しない。公開から1日未満の版も既定で避けるが、指定範囲にほかの版がなければ導入するため、版を固定するときや範囲が狭いときは公開日時を確かめる。このとき `pnpm-workspace.yaml` の `minimumReleaseAgeExclude` に例外が自動で書き込まれることがあるので、差分に残さない。急ぐ場合も、これらの制限を緩めない。設定は `pnpm-workspace.yaml` に書く。
- **依存の追加と更新**: `allowBuilds` の許可は版を限定していないため、`esbuild` と `workerd` は、間接依存として入った別の版でもインストールスクリプトが自動で実行される。次の順に進め、手順3が済むまでは `pnpm run` と `pnpm exec` も使わない（自動でインストールされる）。
  1. `pnpm add --lockfile-only <名前>`（開発用なら `-D` も付ける）か `pnpm update --lockfile-only <名前>` を実行する。`update` は、名前を省くと全依存を更新し、`package.json` の指定範囲も書き換える。範囲を変えないなら `--no-save` を付ける。
  2. 間接依存を含む差分を見る。許可済みの依存か、そのスクリプトが実行するプラットフォーム別のパッケージが変わるなら、スクリプトと呼び出し先の変更を確かめる。
  3. `pnpm install --frozen-lockfile` で導入する。任意依存は省略しない（プラットフォーム別のパッケージがないと、スクリプトが別途バイナリを取得する）。
- **TypeScript 7**: 7.0 には、コンパイラを操作する安定した API がない（`typescript/unstable/*` だけ）。`typescript` を import するツール（typescript-eslint、型定義のバンドラーなど）は、動作を確かめてから提案する。
- **型の環境**: `types` は `tsconfig.json` と `tsconfig.check.json` で別々に指定している。グローバルな型を足すときは両方を見る。

出典: [pnpm/action-setup v6.1.0](https://github.com/pnpm/action-setup/releases/tag/v6.1.0)、[npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers)、[npm trust](https://docs.npmjs.com/cli/v11/commands/npm-trust)、[Changesets の自動化](https://changesets.dev/guide/automating)、[pnpm の供給網対策](https://pnpm.io/supply-chain-security)、[TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
