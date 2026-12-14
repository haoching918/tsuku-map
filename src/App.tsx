import { buildCampusNetwork, routeCampus } from "./routes/campusNetwork";
import { useEffect, useMemo, useReducer, useState } from "react";
import type { Floor } from "./data/types";
import { loadDataset } from "./data/loadDataset";
import { buildRouteCatalog, getRouteOptions } from "./routes/catalog";
import { appReducer, initialState } from "./state/appState";
import CampusMap from "./map/CampusMap";
import EndpointSearch from "./ui/EndpointSearch";
import { floorLabel } from "./ui/labels";
import RoutePanel from "./ui/RoutePanel";
import DataNotice from "./ui/DataNotice";
const floors: Floor[] = ["1F", "2F", "3F", "4F", "5F"];
function Header() {
  return (
    <header className="app-header">
      <a
        className="brand"
        href={import.meta.env.BASE_URL}
        aria-label="TsukuMap ホーム"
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
          <h1>TsukuMap</h1>
        </span>
      </a>
      <div className="header-meta">
        <span className="research-badge">研究用プロトタイプ</span>
        <span className="header-location">筑波大学 第二・第三エリア</span>
      </div>
    </header>
  );
}
function Viewer({
  network,
}: {
  network: ReturnType<typeof buildCampusNetwork>;
}) {
  const [state, dispatch] = useReducer(appReducer, initialState, (defaults) => {
    const query = new URLSearchParams(window.location.search);
    const endpoints = network.dataset.places.features;
    const find = (key: string) =>
      endpoints.find((f) => f.properties.id === query.get(key))?.properties;
    const from = find("from"),
      to = find("to");
    return {
      ...defaults,
      originId: from?.id ?? defaults.originId,
      destinationId: to?.id ?? defaults.destinationId,
      selectedFloor: from?.floorId ?? defaults.selectedFloor,
    };
  });
  const [expanded, setExpanded] = useState(true);
  const catalog = useMemo(() => buildRouteCatalog(network.dataset), [network]);
  const calculated = useMemo(
    () =>
      [state.originId, state.destinationId].some(
        (id) => network.points.get(id)?.properties.buildingId !== "3A",
      )
        ? routeCampus(network, state.originId, state.destinationId)
        : undefined,
    [network, state.originId, state.destinationId],
  );
  const dataset = useMemo(
    () =>
      calculated
        ? {
            ...network.dataset,
            routes: [calculated.route],
            steps: calculated.steps,
            segments: {
              type: "FeatureCollection" as const,
              features: calculated.segments,
            },
          }
        : network.dataset,
    [network, calculated],
  );
  const lookup = calculated
    ? { status: "available" as const, routes: [calculated.route] }
    : getRouteOptions(catalog, state.originId, state.destinationId);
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
  const chooseStep = (id: string, floor?: Floor) => {
    const step = dataset.steps.find((s) => s.id === id);
    if (step) dispatch({ type: "step", id, floor: floor || step.toFloor });
  };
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
            <section className="journey-form" aria-label="経路の設定">
              <div className="journey-rail" aria-hidden="true">
                <span className="origin-ring" />
                <span className="rail-dots">⋮</span>
                <svg className="destination-pin" viewBox="0 0 24 28">
                  <path
                    d="M12 26S3 16 3 10a9 9 0 0 1 18 0c0 6-9 16-9 16Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  />
                  <circle cx="12" cy="10" r="3" fill="currentColor" />
                </svg>
              </div>
              <div className="journey-fields">
                <EndpointSearch
                  label="出発地"
                  places={dataset.places}
                  value={state.originId}
                  onSelect={(id) =>
                    dispatch({ type: "origin", id, floor: getFloor(id) })
                  }
                />
                <EndpointSearch
                  label="目的地"
                  places={dataset.places}
                  value={state.destinationId}
                  onSelect={(id) =>
                    dispatch({
                      type: "destination",
                      id,
                      floor: getFloor(state.originId),
                    })
                  }
                />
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
                chooseStep(id);
                if (window.matchMedia("(max-width: 800px)").matches)
                  document
                    .querySelector(".map-area")
                    ?.scrollIntoView({ block: "start" });
              }}
            />
            <DataNotice manifest={dataset.manifest} />
            <footer className="sidebar-footer">
              都市・地域解析学 <span>2026年度 · グループ研究</span>
            </footer>
          </div>
        </aside>
        <section className="map-area" aria-label="第二・第三エリアの地図">
          {selectedPlace && (
            <section
              className="selected-place place-details"
              aria-label="場所の詳細"
              data-testid="selected-place"
            >
              <button
                className="place-close"
                aria-label="場所の詳細を閉じる"
                onClick={() => dispatch({ type: "clear-place" })}
              >
                ×
              </button>
              <div>
                <span className="eyebrow">
                  選択中の場所 · {floorLabel(selectedPlace.properties.floorId)}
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
                  )[selectedPlace.properties.sourceConfidence || ""] || "不明"}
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

          <CampusMap
            dataset={dataset}
            floor={state.selectedFloor}
            route={selected}
            selectedPlaceId={state.selectedPlaceId}
            onPlaceSelect={choosePlace}
            stepId={state.selectedStepId}
            entrances={network.entrances}
            landings={network.landings}
            onFloorChange={(floor) => dispatch({ type: "landing", floor })}
            onStepSelect={chooseStep}
          />
          <nav className="floor-control" aria-label="表示する階">
            <span>階を選択</span>
            {floors.map((f) => (
              <button
                key={f}
                aria-label={floorLabel(f)}
                title={f === "5F" ? "5階（2B・3A・3L棟）" : floorLabel(f)}
                aria-pressed={state.selectedFloor === f}
                onClick={() => dispatch({ type: "floor", floor: f })}
              >
                {floorLabel(f)}
                {f === "5F" && <i aria-hidden="true" />}
              </button>
            ))}
          </nav>
          <div className="coverage-note">
            <span className="status-dot" />
            第二・第三エリアの収録範囲 ·{" "}
            {state.selectedFloor === "5F"
              ? "5階は2B・3A・3L棟を収録"
              : `${dataset.places.features.length}地点 / 1〜5階`}
            <span>研究用・暫定版</span>
          </div>
        </section>
      </main>
    </>
  );
}
export default function App() {
  const [dataset, setDataset] = useState<ReturnType<
    typeof buildCampusNetwork
  > | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      loadDataset(import.meta.env.BASE_URL + "data/3a/"),
      ...["campus", "bus-stops"].map((layer) => fetch(import.meta.env.BASE_URL + `data/${layer}/network.json`).then(
        (response) => {
          if (!response.ok)
            throw new Error("ネットワークを読み込めませんでした");
          return response.json();
        },
      )),
    ])
      .then(([base, indoor, bus]) => buildCampusNetwork(base, indoor, bus))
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
          <span className="eyebrow">読込エラー</span>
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
          <span className="eyebrow">地図を準備しています</span>
          <h2>第二・第三エリアの経路データを読み込んでいます</h2>
          <p>地点・経路・階の整合性を確認しています。</p>
        </main>
      </>
    );
  return <Viewer network={dataset} />;
}
