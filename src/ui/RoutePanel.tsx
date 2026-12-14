import { useState } from "react";
import { floorLabel, japaneseLabel } from "./labels";
import type { Dataset, Route } from "../data/types";
import type { RouteLookupResult } from "../routes/catalog";
export function timeLabel(seconds: number) {
  const n = Math.round(seconds);
  return n < 60
    ? n + "秒"
    : Math.floor(n / 60) + "分" + String(n % 60).padStart(2, "0") + "秒";
}
const messages = {
  same_place: "出発地と目的地が同じです",
  reverse_not_supplied: "逆方向の経路データは未提供",
  outside_coverage: "この地点は対象範囲外です",
  not_supplied: "この組合せの結果は未提供",
};
export default function RoutePanel({
  lookup,
  dataset,
  selected,
  onRankChange,
  onStepSelect,
  selectedStepId,
}: {
  lookup: RouteLookupResult;
  dataset: Dataset;
  selected: Route | undefined;
  onRankChange: (rank: number) => void;
  onStepSelect: (id: string) => void;
  selectedStepId: string | null;
}) {
  const [elevatorSelection, setElevatorSelection] = useState<string | null>(
    null,
  );
  if (lookup.status !== "available")
    return (
      <section className="empty-result" role="status">
        <div className="empty-symbol">↝</div>
        <h3>{messages[lookup.status]}</h3>
        <p>
          {lookup.status === "reverse_not_supplied"
            ? "提供された方向の結果だけを表示します。出発地と目的地を入れ替えて確認できます。"
            : "登録された第二・第三エリアの地点を選んでください。"}
        </p>
      </section>
    );
  if (!selected) return null;
  const elevatorRoute = lookup.routes
    .filter((r) => r.elevatorCount > 0 && r.stairsCount === 0)
    .sort((a, b) => a.sourceTimeSeconds - b.sourceTimeSeconds)[0];
  const endpointWarnings = [selected.originId, selected.destinationId]
    .filter((id, i, a) => a.indexOf(id) === i)
    .flatMap((id) => {
      const p = dataset.places.features.find((f) => f.properties.id === id);
      const room = dataset.rooms.features.find((f) => f.properties.id === id);
      return [
        ...(room?.properties.boundaryCheck ? ["境界要確認：" + id] : []),
        ...(p?.properties.sourceConfidence === "low"
          ? ["地点の確度が低い：" + id]
          : []),
      ];
    });
  const selectedSegments = new Set(selected.segmentIds);
  const outdoor = dataset.segments.features.some(
    (f) =>
      selectedSegments.has(f.properties.id) &&
      f.properties.linkKind.startsWith("屋外"),
  );
  const roadway = dataset.segments.features.some(
    (f) =>
      selectedSegments.has(f.properties.id) &&
      f.properties.linkKind === "屋外車道",
  );
  const wanted = new Set(selected.stepIds);
  const steps = dataset.steps.filter((s) => wanted.has(s.id));
  return (
    <section className="route-results">
      <div className="section-heading">
        <span>経路の候補</span>
        <span>徒歩のみ</span>
      </div>
      <details className="route-options">
        <summary>経路オプション</summary>
        <fieldset>
          <legend>経路の選び方</legend>
          <label>
            <input
              type="radio"
              name="route-preference"
              checked={
                selected.rank === lookup.routes[0].rank &&
                elevatorSelection !== selected.id
              }
              onChange={() => {
                setElevatorSelection(null);
                onRankChange(lookup.routes[0].rank);
              }}
            />
            最速の経路
          </label>
          <label>
            <input
              type="radio"
              name="route-preference"
              disabled={!elevatorRoute}
              checked={
                !!elevatorRoute &&
                selected.id === elevatorRoute.id &&
                elevatorSelection === selected.id
              }
              onChange={() => {
                if (elevatorRoute) {
                  setElevatorSelection(elevatorRoute.id);
                  onRankChange(elevatorRoute.rank);
                }
              }}
            />
            エレベーター経路
          </label>
          {!elevatorRoute && (
            <p className="small-note">
              {selected.floorChanges === 0
                ? "この経路は階の移動がありません。"
                : "階段を使わないエレベーター経路は提供結果にありません。"}
            </p>
          )}
          <p className="small-note">
            提供された候補から選択します。階段を避ける経路の再計算には未対応です。
          </p>
        </fieldset>
      </details>
      <div className="route-tabs">
        {lookup.routes.map((r) => (
          <button
            key={r.id}
            aria-pressed={r.rank === selected.rank}
            onClick={() => {
              setElevatorSelection(null);
              onRankChange(r.rank);
            }}
          >
            <span>
              {r.rank === 1
                ? r.id.startsWith("campus/")
                  ? "地図から推定した最速経路"
                  : "提供データ内の最速結果"
                : "別の経路"}
            </span>
            <strong>{timeLabel(r.sourceTimeSeconds)}</strong>
            <small>
              {r.sourceLengthM.toFixed(0)} m ·{" "}
              {r.floorChanges === 0
                ? "同じ階"
                : r.stairsCount === 0
                  ? "エレベーター"
                  : "階段あり"}
            </small>
          </button>
        ))}
      </div>
      {lookup.routes.length === 1 && (
        <p className="small-note">代替結果は未提供</p>
      )}
      <div className="route-summary">
        <div>
          <span className="eyebrow">推定所要時間</span>
          <strong data-testid="route-time">
            {timeLabel(selected.sourceTimeSeconds)}
          </strong>
        </div>
        <div className="route-distance">
          <strong>
            {selected.sourceLengthM.toFixed(1)}
            <small> m</small>
          </strong>
          <span>データ上の経路長</span>
        </div>
      </div>
      {roadway && (
        <p className="route-warning">
          車道として登録された区間を含みます。横断できる場所は現地で確認してください。
        </p>
      )}
      {outdoor && <p className="route-warning">一部の屋外通路を含みます</p>}
      {endpointWarnings.map((message) => (
        <p key={message} className="route-warning">
          {message}
        </p>
      ))}
      <div className="route-facts">
        <span>↟ 階段 {selected.stairsCount}回</span>
        <span>↕ エレベーター {selected.elevatorCount}回</span>
        <span>{selected.floorChanges}回の階移動</span>
      </div>
      {selected.lowConfidenceCount > 0 && (
        <div className="route-warning">
          <span aria-hidden="true">△</span> 要確認の区間を
          {selected.lowConfidenceCount}件含みます
        </div>
      )}
      <details className="route-directions">
        <summary>経路の詳細</summary>
        <div className="section-heading steps-heading">
          <span>経由地点</span>
          <span>経由地点・階移動</span>
        </div>
        <p className="small-note">位置の自動追跡・右左折案内はありません。</p>
        <ol className="steps">
          {steps.map((s, i) => (
            <li
              key={s.id}
              className={s.kind === "transition" ? "is-transition" : ""}
            >
              <button
                aria-pressed={selectedStepId === s.id}
                onClick={() => onStepSelect(s.id)}
              >
                <span className="step-number">
                  {s.kind === "transition"
                    ? "↕"
                    : String(i + 1).padStart(2, "0")}
                </span>
                <span className="step-text">
                  {japaneseLabel(s.text)}
                  <small>
                    {s.fromFloor === s.toFloor
                      ? floorLabel(s.toFloor)
                      : floorLabel(s.fromFloor) + " → " + floorLabel(s.toFloor)}
                  </small>
                </span>
                {s.kind === "transition" && <span className="step-go">↗</span>}
              </button>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
