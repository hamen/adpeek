# AdPeek — notes for Claude Code

Chrome / Firefox MV3 extension for admob.google.com. Vanilla JS, no build step. Public repo: hamen/adpeek.
One shared `ext/`: Chrome reads `background.service_worker`, Firefox reads `background.scripts`;
`browser_specific_settings.gecko.strict_min_version` is 128.0 (MAIN world).

## Layout
- `ext/main.js` — runs in the page (MAIN world, document_start). Wraps XMLHttpRequest to:
  1. capture URL + headers (incl. `X-Framework-Xsrf-Token`) of the page's own
     `/v2/reporting/_/rpc/AnjiReportingService/GetReportData` call, then replay queries with them;
  2. rewrite `"GBP"` → `"EUR"` in every `/_/rpc/` request body (setting `eurPage`), and swap `£` → `€` in the DOM.
  Also: auto-selects "Last 28 days vs previous 28 days" on Home, and renders the dashboard panel (shadow DOM).
- `ext/bridge.js` — isolated world, relays FX requests to the background (service worker / event page).
- `ext/background.js` — GBP→EUR rate from frankfurter.dev (fallback only).
- `docs/` — README banner/screenshot/icon sources. `docs/panel.png` uses FICTIONAL demo data.

## RPC format
Body: `f.req=<JSON>`. See README "How it works" for dimension/metric IDs.
Metrics must include the name (`{"1":2,"3":"impressions"}`); ID alone → 400 "Identifier can't be empty".
Response values: `{"2": double}` or `{"1": "int string"}`; dimension values in `{"1":…}` or `{"3":…}`.

## Rules
- Public repo: never commit real account data (app IDs, publisher IDs, figures, screenshots of the real console).
  Use fictional demo data for docs.
- Commit email: hamen@users.noreply.github.com
- Bump `ext/manifest.json` version on each release.
- Checks: `bin/ci` (Biome lint + format, `node --test`). The pre-push hook runs it; enable it once per clone with
  `git config core.hooksPath .githooks`.
- Test: reload in chrome://extensions or load temporary add-on in Firefox `about:debugging`,
  then reload AdMob; logs use the `[adpeek]` prefix. Debug hook: `window.__adpeek.load(28)`.

## Open tasks
- Ideas: country table (dims 6/7), CSV export, currency selector (not only EUR).
