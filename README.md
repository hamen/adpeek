<p align="center">
  <img src="docs/banner.png" alt="AdPeek — a sharper view of your AdMob account" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/hamen/adpeek?color=1a73e8"></a>
  <img alt="Chrome Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white">
  <img alt="Firefox Manifest V3" src="https://img.shields.io/badge/Firefox-128%2B%20MV3-FF7139?logo=firefoxbrowser&logoColor=white">
  <img alt="Version" src="https://img.shields.io/github/manifest-json/v/hamen/adpeek?filename=ext%2Fmanifest.json&color=7b1fa2">
  <img alt="Vanilla JS" src="https://img.shields.io/badge/vanilla-JS-F7DF1E?logo=javascript&logoColor=black">
  <img alt="No tracking" src="https://img.shields.io/badge/tracking-none-34d399">
  <a href="https://github.com/hamen/adpeek/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/hamen/adpeek?color=1a73e8"></a>
  <a href="https://github.com/hamen/adpeek/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/hamen/adpeek?color=7b1fa2"></a>
  <a href="https://github.com/hamen/adpeek/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/hamen/adpeek?style=social"></a>
</p>

**AdPeek** is a Chrome and Firefox extension that gives the AdMob console the views it is missing:
your money in EUR, a 28-day default, a projection for the current month, period-over-period trends
and an ad unit show-rate audit.

> Unofficial. Not affiliated with or endorsed by Google. AdMob is a trademark of Google LLC.
> AdPeek uses AdMob's internal web API, which can change without notice.

## ✨ Features

| | |
|---|---|
| 💶 **EUR everywhere** | The whole AdMob site shows EUR, converted by AdMob itself (falls back to the ECB rate). |
| 📅 **28-day default** | AdMob Home opens on "Last 28 days vs previous 28 days", not 7. |
| 📈 **Month on Home** | "This month so far" shows the change vs the same days of last month. A card after "Last month" and a line under "Estimated earnings" show a projection for the current month. |
| 📊 **Dashboard panel** | 7 / 28 / 90 days vs the previous period: KPIs, daily earnings chart, all apps, all networks and formats. |
| 🔍 **Show-rate audit** | Ad units sorted from worst to best show rate (impressions ÷ matched requests), to spot misconfigured units. |

<p align="center">
  <img src="docs/panel.png" alt="AdPeek dashboard panel (demo data)" width="560"><br>
  <sub>Dashboard panel with fictional demo data.</sub>
</p>

## 🚀 Install

Clone the repo: `git clone https://github.com/hamen/adpeek.git`

### Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `ext/` folder.
3. Open [AdMob](https://admob.google.com) and click the **€ 28d** button at the bottom right.

To update: `git pull`, click reload on the extension in `chrome://extensions`, then reload AdMob.
Chrome keeps the old code until you do this.

### Firefox (128+)

Firefox 128 or later is required (`world: "MAIN"` for the page script).

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `ext/manifest.json`.
3. Open [AdMob](https://admob.google.com) and click the **€ 28d** button at the bottom right.

Temporary add-ons are removed when Firefox restarts; load again after an update (`git pull`).

## 🔒 Privacy

AdPeek runs only on `admob.google.com`. It has no backend, no analytics and no tracking:
it calls AdMob with your own browser session, and your data stays in your browser.
The only external call is the GBP→EUR rate from [frankfurter.dev](https://frankfurter.dev) (ECB data),
and only when AdMob rejects EUR.

## 🛠️ How it works

`ext/main.js` runs in the page (MAIN world). It wraps `XMLHttpRequest` to copy the URL and headers
(including `X-Framework-Xsrf-Token`) of the page's own
`/v2/reporting/_/rpc/AnjiReportingService/GetReportData` call, then sends its own queries with them.

Request body: `f.req=<JSON>`:

```json
{"1": {"1": "EUR", "2": "en_US", "3": false},
 "2": [{"1": [{"1": 8}],
        "2": [{"1": 11, "3": "publisherEarnings"}],
        "3": [{"1": 1, "2": {"2": {"1": "20261119", "2": "20261216"}}, "3": 1}]}]}
```

| Dimension | ID |
|---|---|
| date / week / month | 1 / 2 / 3 |
| country code / name | 6 / 7 |
| app id / name / platform | 8 / 9 / 11 |
| ad unit id / name | 16 / 17 |
| ad source | 15 |
| consent status | 13 |
| network & format | 24, 25, 20, 21 |

| Metric | ID |
|---|---|
| publisherEarnings | 11 |
| requests | 15 |
| impressions | 2 |
| matchRate | 17 |
| ecpm | 12 |

### Month numbers on Home

- **Change vs last month** compares full days only: on 17 December it compares 1–16 December with 1–16 November.
- **Projection** = earnings of the full days this month + the average of the last 7 full days for each day left.
  Today counts at that average, or at its real value when that is higher.

## 🧪 Development

There is no build step. `bin/ci` runs the Biome linter, the format check and the tests in `tests/`.
It needs Node 22 or later, and gets Biome through `mise` or `npx`.

Run the same checks before every push (once per clone):

```sh
git config core.hooksPath .githooks
```

## 📄 License

[MIT](LICENSE)
