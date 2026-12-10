# Implementation ledger

Plan: docs/superpowers/plans/2026-12-10-3a-web-poc.md

- Execution authorized: user requested implementing the PoC, initializing Git and pushing a repository. User subsequently explicitly requested public GitHub visibility.
- Ruling: new repository initialized in tsuku-map on feat/3a-walking-poc rather than copying the large untracked GIS data into a worktree. There was no prior Git repository or code to isolate; originals remain untouched and ignored. Cost if wrong: branch/worktree isolation is weaker until the first commit.
- Ruling: converted-data inputs remain private local files; generated display data is tracked for the explicitly requested public PoC and later Vercel build. No original floor-plan images, GIS source folders or secrets are staged. Cost if wrong: generated room layouts are public; original GIS access controls do not carry into a static app.
- Tasks 1–2: 10 Python tests passed. Parsed 129 points, 125 paths, 14 vertical transitions and 2,053 provided routes. Created versioned outputs with SHA-256 and retained encoding warnings.
- Task 3: 12 Vitest tests passed, including hash mismatch, missing references, subpath URLs, reverse/same/outside states and absent alternatives.
- Tasks 4–5: UI implemented, TypeScript, ESLint and production build passed. Desktop/mobile screenshots inspected. First browser run: 6 passed, 6 failed due to substring test selectors matching both destination and swap controls; corrected selectors to exact names.
- Ruling: static release uses the original ordered path results and rejects missing reverse direction. No inferred accessibility, cycling permission or field-verified status is generated. This follows the plan; its user-facing cost is unsupported reverse journeys.
- Final review: fresh independent reviewer; all five material findings reproduced by failing Vitest/Playwright tests, fixed in one pass, and included in final green suite.
- Final: fixed outdoor-passage labelling — outdoor/indoor route regression RED→GREEN.
- Final: fixed route-reference ownership, geometry and transition-coordinate validation — 3 Vitest regressions RED→GREEN.
- Final: fixed new-destination floor reset — reducer and browser regressions RED→GREEN.
- Final: fixed keyboard search menu dismissal — browser regression RED→GREEN.
- Final: fixed selected-place confidence and endpoint CHECK notices — browser regression RED→GREEN.
- Final: fixed 5F accessible-name mismatch found while exercising the above regressions.
- Task 6: final Python 10/10, Vitest 16/16, Playwright 18/18, typecheck/lint/build green. Original raw GIS data remains unchanged and excluded.
- Ruling: dedicated source-classified 3A outdoor passage is retained and identified. The term indoor PoC refers to the project scope, not a false guarantee that all supplied links are indoors. Cost if wrong: affected routes require confirmation of outdoor access.
- Production subpath check: passed after matching preview APP_BASE to build APP_BASE. Root-path build regenerated for Vercel.
- Integration: initial public repository created at haoching918/tsuku-map after user explicitly authorized public visibility. GitHub plugin confirmed identity and repository; CLI was used for repository creation because the connector does not expose that operation.
- Public push blocked by automatic approval review: the commit contains derived university room layouts and indoor route data. The reviewer requires explicit authorization for publishing this specific payload to the public repository, beyond the earlier public-repository request. No workaround was attempted; the public repository remains unpopulated. Awaiting specific user approval for public/data/3a.
- Publication authorization received: user explicitly approved publishing derived 3A room layouts, room names, indoor paths and route tables in public/data/3a to public haoching918/tsuku-map, and instructed the push to proceed. The prior pending-approval entry is resolved. Original GIS files remain excluded.

- User revision: symmetric access explicitly authorized; reversed derived routes and instructions are now generated with unchanged time/distance and explicit assumption metadata. No source GIS data was modified.
- User revision: replaced standalone search and dropdowns with two accessible endpoint autocomplete fields, rounded white/purple theme based on university website, Japanese interface and TsukuMap branding.
- Symmetry/UI revision verified: Python12, Vitest16, Playwright14 green; typecheck/lint/build pass. Added a selected-input focus regression; it exposed and fixed a controlled-value/focus race without changing selected endpoint semantics. Desktop/mobile screenshots inspected.
