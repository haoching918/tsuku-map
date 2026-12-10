import { useState } from "react";
import type { Places } from "../data/types";
import { normalizeSearch } from "../routes/catalog";
export default function PlaceSearch({
  places,
  onSelect,
}: {
  places: Places;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const term = normalizeSearch(query);
  const results = term
    ? places.features.filter((f) =>
        normalizeSearch(f.properties.id + " " + f.properties.name).includes(
          term,
        ),
      )
    : [];
  const select = (id: string) => {
    setOpen(false);
    onSelect(id);
  };
  return (
    <section
      className="place-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor="place-search">教室・施設を検索</label>
      <div className="search-input">
        <span aria-hidden="true">⌕</span>
        <input
          id="place-search"
          placeholder="教室番号・施設名で探す"
          value={query}
          aria-expanded={!!term && open}
          aria-controls="place-results"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter" && open && results.length) {
              e.preventDefault();
              select(results[0].properties.id);
            }
          }}
        />
        {query && (
          <button
            aria-label="検索をクリア"
            onClick={() => {
              setQuery("");
              setOpen(false);
            }}
          >
            ×
          </button>
        )}
      </div>
      {term && open && (
        <ul id="place-results" className="search-results">
          {results.map((f) => (
            <li key={f.properties.id}>
              <button onClick={() => select(f.properties.id)}>
                <span>
                  {f.properties.id} {f.properties.name}
                </span>
                <small>{f.properties.floorId} ↗</small>
              </button>
            </li>
          ))}
          {!results.length && (
            <li className="no-results">該当する地点はありません</li>
          )}
        </ul>
      )}
    </section>
  );
}
