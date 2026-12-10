# PoC acceptance record

Date: 2026-12-10. Scope: provisional 3A walking-route viewer, not campus-wide verified navigation.

## Passed

- Python conversion: 10 tests, actual supplied GIS files. 129 point IDs, 125 planar links, 14 vertical connections, 2,053 precomputed route results.
- Vitest: 16 tests. Includes mixed-file hashes, malformed references, route ownership/order/geometry, missing transition coordinates, reverse/same-place/outside states and floor state changes.
- Playwright: 18 tests, 9 scenarios each at desktop 1440×900 and mobile 390×844. Includes absent tiles, search and floor selection, 62-second stair and 76-second elevator alternatives, missing reverse/alternative, viewport sizing, data errors, outdoor passage notice, keyboard search, endpoint warnings.
- TypeScript project check, ESLint and Vite production build.
- Desktop/mobile screenshots inspected; no horizontal overflow. GSI attribution remains visible.
- Independent review identified five material issues; all reproduced with failing tests and fixed before the final green suite. Review also exposed an accessible-name mismatch on the 5F button; it now has a stable floor label and separate partial-coverage information.

## Review fixes

1. Default 3A102→3A101 includes a source-classified outdoor passage. Affected cards and waypoint instructions now identify it. Campus-wide outdoor routing is still unsupported.
2. Dataset validator rejects references to another route's valid segments or steps; checks ownership, sequence, path IDs, floors and geometry type.
3. Destination changes start on the origin floor rather than an unrelated previously browsed floor.
4. Search closes after selection and Escape, and supports Enter to select a result.
5. Place confidence is visible, and endpoint boundary warnings persist even when selected directly from the origin/destination dropdowns.

## Not established by software testing

- Field accuracy, door permissions, accessibility, safety, exact turn instructions, upper-floor geographic alignment or live conditions.
- Reverse-direction cost symmetry, cycling, parking, bus-stop routing or outdoor network completeness.
- Global second-best optimality of rank 2. It is labelled an alternative result.

The data contains low-confidence links and four CHECK room polygons. The PoC deliberately shows these as provisional rather than claiming they are verified. Source GIS/plan files are excluded from Git; only derived display data is included. No Vercel deployment was performed.

Production smoke check: a compiled build with APP_BASE=/tsuku-map/ was served with the matching preview base. The app loaded its hashed data, displayed the 32-second route and selected the 76-second elevator alternative. The first preview used a mismatched root base and failed to load; correcting the preview configuration resolved it. The final dist build uses / for normal Vercel deployment.


## ユーザー指定による更新：対称アクセスと日本語UI

以前の「逆方向を生成しない」という仕様は、ユーザーの明示指定により変更。元経路を再探索せず、順序・線形状・階移動・案内を反転し、時間・距離を維持する。対称性は仮定として表示し、元CSVは変更しない。

表示結果は4,106件（最速2,070件・代替2,036件）。出発地／目的地の検索候補はマウス・タッチ・上下キー・Enterで選択でき、未確定の入力やEscapeでは経路を勝手に変えない。筑波大学公式サイトの紫・白・日本語書体を参考に、角丸の画面へ更新した。元データの固有名詞と教室識別子は保持。

更新後の確認：Python 12件、Vitest 16件、Playwright 14件（デスクトップ／モバイル）が成功。選択済み検索欄を再フォーカスした場合の候補表示、全角入力、未一致・Escape、往復の同時間・階移動反転、代替なし、境界・低確度警告の維持を確認。型チェック・lint・production buildも成功。大学サイトの実描画を確認し、紫#47216d・白背景・日本語書体を採用した。デスクトップ／モバイルのスクリーンショットを確認済み。
