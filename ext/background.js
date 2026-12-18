// Fetches GBP->EUR rate (fallback when AdMob rejects currency=EUR).
// Runs as a Chrome MV3 service worker or a Firefox MV3 event page (same file).
const SOURCES = [
  ['https://api.frankfurter.dev/v1/latest?from=GBP&to=EUR', (j) => j.rates.EUR],
  ['https://api.frankfurter.app/latest?from=GBP&to=EUR', (j) => j.rates.EUR],
];
chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (msg?.type !== 'fx') return;
  (async () => {
    for (const [url, pick] of SOURCES) {
      try {
        const r = await fetch(url);
        if (!r.ok) continue;
        const j = await r.json();
        return send({ rate: pick(j), date: j.date });
      } catch (_) {
        /* next */
      }
    }
    send({ error: 'fx unavailable' });
  })();
  return true;
});
