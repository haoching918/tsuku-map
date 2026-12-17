import type { Manifest } from "../data/types";
export default function DataNotice({ manifest }: { manifest: Manifest }) {
  return (
    <section className="data-notice">
      <div className="notice-title">
        <span className="status-dot" />
        実地未検証の研究用データ
      </div>
      <p>
        第二・第三エリアの徒歩経路（一部の屋外通路を含む）。5階は一部、キャンパス全体の屋外・自転車は対象外です。
      </p>
      <p className="symmetry-note">
        往復の通行条件と所要時間は同じと仮定しています。
      </p>
      <details>
        <summary>データと算出条件</summary>
        <dl>
          <dt>収録</dt>
          <dd>2A・2B・2C・2D・2G・2H・3A・3B・3C・3D・3K・3L棟、第3体育館、周辺の屋外地点</dd>
          <dt>歩行速度</dt>
          <dd>毎秒1.2メートル</dd>
          <dt>階段 / エレベーター</dt>
          <dd>提供グラフの区間別所要時間を使用</dd>
          <dt>経路長</dt>
          <dd>上下移動の距離は含みません</dd>
          <dt>制約</dt>
          <dd>
            扉・混雑・通行許可は未検証。階の位置合わせ・部屋の境界に要確認箇所があります。
          </dd>
          <dt>版</dt>
          <dd>{manifest.datasetVersion}</dd>
          <dt>変換日</dt>
          <dd>{manifest.generatedAt}（現地確認日ではありません）</dd>
          <dt>出典</dt>
          <dd>
            グループ提供の3Aネットワーク・経路表。第二・第三エリアの屋内GISと屋外WGS84ネットワーク（12月17日最終版）。入口位置・連絡通路・距離は推定。
          </dd>
        </dl>
      </details>
    </section>
  );
}
