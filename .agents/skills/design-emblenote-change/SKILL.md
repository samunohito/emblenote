---
name: design-emblenote-change
description: Emblenote の機能や仕様変更を実装前に設計するときに使う。「設計して」「どう作るか」「方式を比べたい」「API案を出して」という依頼や、出力ファイル、front matter、Blog の props、予約公開の仕組みを増やす・変える検討が対象。実装やテストだけの依頼では使わない。
---

# 設計

AGENTS.md の約束を満たす案だけを候補にする。未公開の情報を `dist` に置く案は、名前を伏せる場合や暗号化する場合も含めて推奨案にしない。

## 決める順序

1. **計算する場所**: ブラウザで `posts.json` から求められるものは、そこで求める。出力が増えず、Worker を使う構成なら、公開時刻の後に取得した時点で予約記事も反映される。静的配信では再ビルドと再配信が要り、開いたままの画面はどちらの構成でも更新されない。ビルド時に他の記事の情報を埋め込むと、公開後の予約記事が抜けるか、公開前に漏れる。
2. **公開状態ごとの振る舞い**: 出力やデータに関わる変更なら、次の表を埋める。

   | | 公開済み | 予約（公開前） | 予約（公開後、再ビルドなし） | 下書き |
   | --- | --- | --- | --- | --- |
   | 開発サーバー | | | | |
   | 静的配信 | | | | |
   | Worker | | | | |

3. **拡張点**: 新しい仕組みを作る前に、`Slot`（`src/react/view.tsx`）、`classNames`、`labels`、`BlogOptions` で足りるか確かめる。画面部品を足すなら、`BlogProvider` で画面を自作する利用者にどう提供するかも決める。
4. **互換性**: 利用者が書く型（`BlogOptions`、`BlogProps`）に必須項目を足す変更も、利用者が受け取る型（`Post`、`Article`、`Schedule`）の項目を削る・省略可能にする変更も、破壊的変更になる。`Post` と `Schedule` は公開関数の引数でもあるため、必須項目を足す変更も同じ扱いにする。JSONの形とURLも公開契約に含める。破壊的変更を含む案では、版の上げ方も依頼者に確認する（公開は changesets で行うが、0.x の間にどの変更を minor とするかはまだ決まっていない）。

## 事実の確認

容量制限や API の対応版は記憶で書かず、公式資料か `node_modules` で確かめる。関係する分野の確認済みの事実は、次のファイルにある。

- Vite: [vite-plugin.md](../implement-emblenote-change/references/vite-plugin.md)
- 画面とCSS: [react-ui.md](../implement-emblenote-change/references/react-ui.md)
- Workers: [workers.md](../implement-emblenote-change/references/workers.md)
- 配布と CI: [packaging.md](../implement-emblenote-change/references/packaging.md)

## 返す内容

結論、公開状態の表（該当する場合）、変更するファイル、公開APIと互換性への影響、採らなかった案と理由、テストで確かめること、依頼者に決めてほしいこと。最後の項目には、推奨案と、別の答えを選んだ場合に変わる点を添える。

設計は返答に書く。ファイルに残すよう頼まれても、`docs/` は npm に入るため避け、置き場所を確認する。
