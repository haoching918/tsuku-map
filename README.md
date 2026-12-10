# 3A Walking Atlas

筑波大学3A棟の屋内歩行経路を表示する、日本語の研究用Web PoCです。

**暫定・実地未検証。一般向けの検証済みナビゲーションではありません。** 3A棟1F〜5F（5Fは一部）の46地点と、チーム提供の最速結果・代替結果を表示します。自転車、駐車・駐輪場、他棟、バス停までの案内は含みません。提供結果の一部は、3A棟の入口間をつなぐ短い屋外通路を含み、該当する結果と案内に明示します。

## 起動

Node.js 22.12以上の対応環境で実行します。開発時はNode.js 26.8.2を使用しました。

```sh
npm ci
npm run dev
```

表示されるローカルURLを開きます。派生データはコミットされているため、通常の起動・VercelビルドにArcGISやPythonは不要です。

## 機能

- 46地点の教室番号・名称検索（全角英数字対応）と部屋ポリゴン表示
- 1F〜5Fの階切替、入口・階段・EVの確認
- 提供済み方向の最速結果と代替結果の比較
- 階に沿った経路表示と階移動マーカー
- 経由地点と階移動の案内（右左折・位置自動追跡なし）
- 推定時間、データ上の経路長、低確度区間・境界CHECK・データ版の表示
- スマホ画面対応、タイル取得失敗時もベクターを表示

最初は3A102→3A101を表示します。3A102→3A201では最速結果62秒（階段）、代替76秒（EV）を比較できます。3A103→3A113は11秒で、代替結果は未提供です。

逆向き経路は元データにないため自動生成しません。部屋の位置や通行権限は未確認であり、到達可能と計算されても立入り可能とは限りません。

## 技術構成

React 19、TypeScript、Vite、Leaflet 1.9.4、React Leaflet 5。ブラウザでは新しい最短路を計算せず、同じ版の結果と形状を照合して表示します。データ読込時はSHA-256・型・参照を検証します。

- 元のネットワーク編集・経路計算：グループ側のGIS作業
- データ変換：Python/PyShp
- Web：静的ファイルのみ。DB・認証・バックエンドはありません。

## データの再生成

元のGISデータはリポジトリに含めていません。手元のチーム受渡し一式をnetwork-dataに配置します。具体的なパス・項目は[実装計画](docs/superpowers/plans/2026-12-10-3a-web-poc.md)と[監査記録](NETWORK_DATA_AUDIT.md)を参照してください。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-data.txt
npm run data:prepare
.venv/bin/python -m unittest discover -s scripts -p 'test_*.py' -v
```

座標変換済み4レイヤーのSHP形状（WGS84）を使用し、投影座標のまま残るX/Y属性は描画しません。階移動は別CSVから再構成します。元ファイルを変更せず、公開する派生ファイルだけをpublic/data/3aへ出力します。修正・再計算した版は一式で更新してください。

元データのCONF、チェック付きポリゴン、推定所要時間を引き継ぎます。下記の仮定を実測と混同しないでください。

- 歩行速度：1.2m/s
- 階段：25秒/階
- EV：待ち時間込み40秒/階
- 扉・混雑・通行許可：未検証
- 垂直辺の距離：0mとして提供されており、経路長には上下方向の距離を含みません

4件のSTATUSフィールドには元のDBF文字列の途中切れがあり、読める文言・CHECKフラグを表示し、rawバイトをreports/data-validation.jsonに記録します。

## 確認コマンド

```sh
npm run test -- --run
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

ブラウザテストはデスクトップと390px幅のモバイルで実行します。再現性のため背景タイルは失敗状態をモックし、経路表示・検索・階切替・代替・逆向き・読込失敗を確認します。Pythonの実データテストには非同梱の元GISデータが必要です。

サブディレクトリに配置する場合：

```sh
APP_BASE=/tsuku-map/ npm run build
```

## Vercelへのデプロイ

1. このGitHubリポジトリをVercelにインポート。
2. Framework PresetはVite、Root Directoryはリポジトリ直下（.）。
3. Build Commandはnpm run build、Output Directoryはdist。
4. Python変換処理をビルドに追加しない。生成済みデータを利用。
5. データの公開条件と研究用表記を確認してからDeploy。

今回の作業ではVercelへのデプロイを自動では行いません。ネットワーク更新後は派生データとmanifestを同時にコミットしてください。古いファイルの混在はハッシュ検証で拒否されます。

## 出典・制約

- 経路・教室データ：都市・地域解析学グループ提供3Aデータ。変換元の一覧・SHA-256はpublic/data/3a/manifest.jsonに記録。
- 背景地図：[地理院タイル（国土地理院）](https://maps.gsi.go.jp/development/ichiran.html)。地図上にも常時クレジットを表示。
- [PRD](PRD.md)、[仕様](SPEC.md)、[実装計画](docs/superpowers/plans/2026-12-10-3a-web-poc.md)、[受入記録](reports/acceptance.md)。

提供結果は内部の時間モデルに対して整合していますが、実地の正確さ・部屋利用権限・安全性を保証しません。低確度経路を単純に消して「最速」を再掲することも行っていません。元GIS・平面図・ロックファイルはGitおよび配布対象から除外しています。
