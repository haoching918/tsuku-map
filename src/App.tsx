import { useEffect, useMemo, useReducer, useState } from "react";
import type { Dataset, Floor } from "./data/types";
import { loadDataset } from "./data/loadDataset";
import { buildRouteCatalog, getRouteOptions } from "./routes/catalog";
import { appReducer, initialState } from "./state/appState";
import CampusMap from "./map/CampusMap";
import PlaceSearch from "./ui/PlaceSearch";
import RoutePanel from "./ui/RoutePanel";
import DataNotice from "./ui/DataNotice";
const floors: Floor[] = ["1F", "2F", "3F", "4F", "5F"];
function Header() {
  return (
    <header className="app-header">
      <a
        className="brand"
        href={import.meta.env.BASE_URL}
        aria-label="3A Walking Atlas ホーム"
      >
        <span className="brand-icon" aria-hidden="true">
          <svg viewBox="0 0 32 32">
            <path
              d="M6 24V8h9v16h11V8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle cx="6" cy="24" r="3" fill="currentColor" />
            <circle cx="26" cy="8" r="3" fill="currentColor" />
          </svg>
        </span>
        <span>
          <span className="brand-kicker">TSUKUBA CAMPUS / ROUTE STUDY</span>
          <h1>3A Walking Atlas</h1>
        </span>
      </a>
      <div className="header-meta">
        <span className="research-badge">RESEARCH PROTOTYPE</span>
        <span className="header-location">筑波大学 第3エリア · 3A棟</span>
      </div>
    </header>
  );
}
function Viewer({ dataset }: { dataset: Dataset }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const [expanded, setExpanded] = useState(true);
  const catalog = useMemo(() => buildRouteCatalog(dataset), [dataset]);
  const lookup = getRouteOptions(catalog, state.originId, state.destinationId);
  const selected =
    lookup.status === "available"
      ? lookup.routes.find((r) => r.rank === state.selectedRank) ||
        lookup.routes[0]
      : undefined;
  const placeMap = useMemo(
    () => new Map(dataset.places.features.map((f) => [f.properties.id, f])),
    [dataset],
  );
  const getFloor = (id: string) => placeMap.get(id)?.properties.floorId || "1F";
  const selectedPlace = state.selectedPlaceId
    ? placeMap.get(state.selectedPlaceId)
    : undefined;
  const selectedRoom = dataset.rooms.features.find(
    (f) => f.properties.id === state.selectedPlaceId,
  );
  const choosePlace = (id: string) =>
    dispatch({ type: "place", id, floor: getFloor(id) });
  return (
    <>
      <Header />
      <main className="workspace">
        <aside className={"sidebar " + (expanded ? "expanded" : "collapsed")}>
          <button
            className="mobile-toggle"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            {expanded ? "経路パネルを折りたたむ" : "検索・経路を開く"}
            <span>{expanded ? "−" : "＋"}</span>
          </button>
          <div className="sidebar-body">
            <div className="intro">
              <span className="eyebrow">EXPLORE THE INSIDE</span>
              <h2>
                次の場所へ、
                <br />
                ひとつずつ。
              </h2>
              <p>
                教室から教室へ。階をつなぐ、
                <br />
                3A棟の歩行経路を見てみよう。
              </p>
            </div>
            <PlaceSearch places={dataset.places} onSelect={choosePlace} />
            {selectedPlace && (
              <section className="selected-place" data-testid="selected-place">
                <div>
                  <span className="eyebrow">
                    SELECTED PLACE · {selectedPlace.properties.floorId}
                  </span>
                  <strong>{selectedPlace.properties.id}</strong>
                  <p>{selectedPlace.properties.name}</p>
                  <small>
                    データ確度：
                    {(
                      { high: "高", mid: "中", low: "低" } as Record<
                        string,
                        string
                      >
                    )[selectedPlace.properties.sourceConfidence || ""] ||
                      "不明"}
                    （未検証）
                  </small>
                  {selectedRoom?.properties.boundaryCheck && (
                    <span className="check-badge">境界要確認</span>
                  )}
                </div>
                <div className="place-actions">
                  <button
                    onClick={() =>
                      dispatch({
                        type: "origin",
                        id: selectedPlace.properties.id,
                        floor: getFloor(selectedPlace.properties.id),
                      })
                    }
                  >
                    ここから
                  </button>
                  <button
                    onClick={() =>
                      dispatch({
                        type: "destination",
                        id: selectedPlace.properties.id,
                        floor: getFloor(state.originId),
                      })
                    }
                  >
                    ここへ
                  </button>
                </div>
              </section>
            )}
            <section className="journey-form" aria-label="経路の設定">
              <div className="journey-fields">
                <label>
                  <span className="field-marker">A</span>
                  <span className="field-content">
                    <span>出発地</span>
                    <select
                      aria-label="出発地"
                      value={state.originId}
                      onChange={(e) =>
                        dispatch({
                          type: "origin",
                          id: e.target.value,
                          floor: getFloor(e.target.value),
                        })
                      }
                    >
                      {dataset.places.features.map((f) => (
                        <option key={f.properties.id} value={f.properties.id}>
                          {f.properties.id} · {f.properties.name}（
                          {f.properties.floorId}）
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
                <label>
                  <span className="field-marker destination">B</span>
                  <span className="field-content">
                    <span>目的地</span>
                    <select
                      aria-label="目的地"
                      value={state.destinationId}
                      onChange={(e) =>
                        dispatch({
                          type: "destination",
                          id: e.target.value,
                          floor: getFloor(state.originId),
                        })
                      }
                    >
                      {dataset.places.features.map((f) => (
                        <option key={f.properties.id} value={f.properties.id}>
                          {f.properties.id} · {f.properties.name}（
                          {f.properties.floorId}）
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              </div>
              <button
                className="swap-button"
                aria-label="出発地と目的地を入れ替える"
                onClick={() =>
                  dispatch({
                    type: "swap",
                    floor: getFloor(state.destinationId),
                  })
                }
              >
                ↕
              </button>
            </section>
            <RoutePanel
              lookup={lookup}
              dataset={dataset}
              selected={selected}
              selectedStepId={state.selectedStepId}
              onRankChange={(rank) =>
                dispatch({
                  type: "rank",
                  rank,
                  floor: getFloor(state.originId),
                })
              }
              onStepSelect={(id) => {
                const step = dataset.steps.find((s) => s.id === id);
                if (step) dispatch({ type: "step", id, floor: step.toFloor });
              }}
            />
            <DataNotice manifest={dataset.manifest} />
            <footer className="sidebar-footer">
              都市・地域解析学 <span>2026 · GROUP PROJECT</span>
            </footer>
          </div>
        </aside>
        <section className="map-area" aria-label="3A棟の地図">
          <CampusMap
            dataset={dataset}
            floor={state.selectedFloor}
            route={selected}
            selectedPlaceId={state.selectedPlaceId}
            onPlaceSelect={choosePlace}
            stepId={state.selectedStepId}
          />
          <nav className="floor-control" aria-label="表示する階">
            <span>FLOOR</span>
            {floors.map((f) => (
              <button
                key={f}
                aria-label={f}
                title={f === "5F" ? "5F（北側の一部のみ）" : f}
                aria-pressed={state.selectedFloor === f}
                onClick={() => dispatch({ type: "floor", floor: f })}
              >
                {f}
                {f === "5F" && <i aria-hidden="true" />}
              </button>
            ))}
          </nav>
          <div className="coverage-note">
            <span className="status-dot" />
            3A棟の収録範囲 ·{" "}
            {state.selectedFloor === "5F"
              ? "5Fは北側の一部を収録"
              : "46地点 / 1F–5F"}
            <span>研究用・暫定版</span>
          </div>
        </section>
      </main>
    </>
  );
}
export default function App() {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    loadDataset(import.meta.env.BASE_URL + "data/3a/")
      .then((d) => {
        if (active) setDataset(d);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "データ読込エラー");
      });
    return () => {
      active = false;
    };
  }, []);
  if (error)
    return (
      <>
        <Header />
        <main className="loading-screen">
          <span className="eyebrow">DATA UNAVAILABLE</span>
          <h2>データを読み込めませんでした</h2>
          <p role="alert">{error}</p>
          <button onClick={() => location.reload()}>再読み込み</button>
        </main>
      </>
    );
  if (!dataset)
    return (
      <>
        <Header />
        <main className="loading-screen">
          <span className="loading-orbit" />
          <span className="eyebrow">PREPARING YOUR MAP</span>
          <h2>3A棟の経路データを読み込んでいます</h2>
          <p>地点・経路・階の整合性を確認しています。</p>
        </main>
      </>
    );
  return <Viewer dataset={dataset} />;
}
