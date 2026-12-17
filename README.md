# AdPeek

A sharper view of your AdMob account. Chrome extension (MV3).

> Unofficial. Not affiliated with or endorsed by Google. AdMob is a trademark of Google LLC.
> It uses AdMob's internal web API, which can change without notice.

## Features

- Shows the whole AdMob site in EUR (rewrites the currency in AdMob's own reporting RPC; swaps £ → €).
- Sets the Home date menu to "Last 28 days vs previous 28 days".
- Adds a dashboard panel (7 / 28 / 90 days vs previous period): KPIs, daily earnings chart, apps, networks & formats.
- Ad unit show-rate audit (impressions ÷ matched requests), worst first, to spot misconfigured ad units.

## Privacy

AdPeek runs only on `admob.google.com`. It sends no data anywhere: it calls AdMob with your own browser session.
The only external call is the GBP→EUR rate from frankfurter.dev (ECB data), as a fallback when AdMob rejects EUR.

## Install

1. `chrome://extensions` → Developer mode → **Load unpacked** → select `ext/`.
2. Reload AdMob.

After a code change: click reload on the extension, then reload AdMob.

## How it works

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

## License

MIT
