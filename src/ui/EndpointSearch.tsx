import { useId, useRef, useState } from "react";
import type { Places } from "../data/types";
import { normalizeSearch } from "../routes/catalog";
import { floorLabel } from "./labels";
export default function EndpointSearch({
  label,
  places,
  value,
  onSelect,
}: {
  label: "出発地" | "目的地";
  places: Places;
  value: string;
  onSelect: (id: string) => void;
}) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = places.features.find(
    (f) => f.properties.id === value,
  )?.properties;
  const display = selected
    ? selected.id +
      " " +
      selected.name +
      "（" +
      floorLabel(selected.floorId) +
      "）"
    : "";
  const term = normalizeSearch(query)
    .replace(/\([1-5]階\)$/, "")
    .trim();
  const results = places.features
    .filter(
      (f) =>
        !term ||
        normalizeSearch(f.properties.id + " " + f.properties.name).includes(
          term,
        ),
    )
    .slice(0, 8);
  const choose = (id: string) => {
    setOpen(false);
    setEditing(false);
    setActive(0);
    onSelect(id);
    input.current?.focus();
  };
  const close = () => {
    setOpen(false);
    setEditing(false);
  };
  return (
    <div
      className={
        "endpoint-field " +
        (label === "出発地" ? "is-origin" : "is-destination")
      }
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <div className="endpoint-input">
        <input
          ref={input}
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={
            open && results[active] ? listId + "-" + active : undefined
          }
          value={editing ? query : display}
          placeholder={label + "を検索"}
          onFocus={(e) => {
            if (!editing) {
              setQuery(display);
              setEditing(true);
              setActive(0);
            }
            setOpen(true);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setEditing(true);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              close();
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((i) => (i + 1) % Math.max(1, results.length));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              setActive(
                (i) => (i + results.length - 1) % Math.max(1, results.length),
              );
            }
            if (e.key === "Enter" && open && results[active]) {
              e.preventDefault();
              choose(results[active].properties.id);
            }
          }}
        />
        <button
          className="endpoint-clear"
          aria-label={label + "の検索をクリア"}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            input.current?.focus();
            setQuery("");
            setEditing(true);
            setOpen(true);
            setActive(0);
          }}
        >
          ×
        </button>
      </div>
      {open && (
        <ul
          className="endpoint-results"
          role="listbox"
          aria-label={label + "の候補"}
          id={listId}
        >
          {results.map((f, i) => (
            <li
              role="option"
              aria-selected={active === i}
              id={listId + "-" + i}
              key={f.properties.id}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(f.properties.id)}
            >
              <span className="suggestion-pin" aria-hidden="true">
                ⌖
              </span>
              <span>
                <strong>
                  {f.properties.id} {f.properties.name}
                </strong>
                <small>
                  {["屋外", "体育館"].includes(f.properties.buildingId ?? "")
                    ? f.properties.buildingId
                    : f.properties.buildingId + "棟"}{" "}
                  · {floorLabel(f.properties.floorId)}
                </small>
              </span>
              <span aria-hidden="true">↗</span>
            </li>
          ))}
          {!results.length && (
            <li className="no-results" role="presentation">
              該当する地点はありません
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
