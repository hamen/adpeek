// AdMob EUR Dashboard — runs in the page (MAIN world) at document_start.
(() => {
  'use strict';
  const TAG = '[adpeek]';
  const LS = 'adpeek.settings';
  const settings = Object.assign({ days: 28, autoMenu: true, eurPage: true }, safeJSON(localStorage.getItem(LS)) || {});
  const save = () => {
    try {
      localStorage.setItem(LS, JSON.stringify(settings));
    } catch (_) {}
  };

  function safeJSON(s) {
    try {
      return JSON.parse(s);
    } catch (_) {
      return null;
    }
  }

  // ---------- 1. Capture the page's own RPC template (URL + headers incl. XSRF) ----------
  const X = XMLHttpRequest.prototype;
  const oOpen = X.open,
    oSend = X.send,
    oSet = X.setRequestHeader;
  let tpl = null,
    readyResolve;
  const ready = new Promise((r) => (readyResolve = r));

  X.open = function (m, u) {
    this.__a28 = { url: String(u), h: {} };
    return oOpen.apply(this, arguments);
  };
  X.setRequestHeader = function (k, v) {
    if (this.__a28) this.__a28.h[k] = v;
    return oSet.apply(this, arguments);
  };
  const toEUR = (b) => (settings.eurPage && typeof b === 'string' && b.startsWith('f.req=') ? b.split('%22GBP%22').join('%22EUR%22') : b);
  X.send = function (b) {
    const a = this.__a28;
    if (a && a.url.includes('/_/rpc/')) arguments[0] = toEUR(b);
    if (a && a.url.includes('AnjiReportingService/GetReportData')) {
      const first = !tpl;
      tpl = { url: new URL(a.url, location.href).href, headers: { ...a.h } };
      if (first) {
        console.debug(TAG, 'template captured; header names:', Object.keys(tpl.headers));
        readyResolve();
      }
    }
    return oSend.apply(this, arguments);
  };

  function rpc(payload) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      oOpen.call(x, 'POST', tpl.url);
      const h = { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', ...tpl.headers };
      for (const [k, v] of Object.entries(h)) oSet.call(x, k, v);
      x.withCredentials = true;
      x.onload = () => {
        const j = safeJSON(x.responseText.replace(/^\)\]\}'\s*/, ''));
        if (x.status !== 200 || !j || !j['1']) return reject(new Error((j && j['2']) || `HTTP ${x.status}`));
        resolve(j);
      };
      x.onerror = () => reject(new Error('network error'));
      oSend.call(x, 'f.req=' + encodeURIComponent(JSON.stringify(payload)));
    });
  }

  // ---------- 2. Query building / parsing ----------
  const M = { earnings: [11, 'publisherEarnings'], requests: [15, 'requests'], impressions: [2, 'impressions'], matchRate: [17, 'matchRate'], ecpm: [12, 'ecpm'] };
  const DIM = { date: [1], app: [8, 9, 11], format: [24, 25, 20, 21], adunit: [16, 17, 9, 11] };

  const block = (dims, metrics, [s, e]) => {
    const b = { 2: metrics.map((k) => ({ 1: M[k][0], 3: M[k][1] })), 3: [{ 1: 1, 2: { 2: { 1: s, 2: e } }, 3: 1 }] };
    if (dims) b['1'] = dims.map((d) => ({ 1: d }));
    return b;
  };
  const request = (cc, blocks) => ({ 1: { 1: cc, 2: 'en_US', 3: false }, 2: blocks });
  const num = (v) => (v == null ? 0 : v['2'] != null ? Number(v['2']) : v['1'] != null ? Number(v['1']) : 0);
  const strings = (o, out = []) => {
    if (typeof o === 'string') out.push(o);
    else if (o && typeof o === 'object') Object.values(o).forEach((v) => strings(v, out));
    return out;
  };
  const label = (dimVals) => {
    const s = strings(dimVals).filter((x) => !/^ca-app-pub|^\d+$|^[A-Z0-9_]{8,}$/.test(x));
    const seen = new Set();
    return s.filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).join(' · ') || strings(dimVals).join(' · ') || '—';
  };
  function rows(resBlock, metrics) {
    return (resBlock?.['1'] || []).map((r) => {
      const o = { key: JSON.stringify(r['1'] || []), raw: r['1'], label: label(r['1'] || []) };
      metrics.forEach((k, i) => (o[k] = num(r['2']?.[i])));
      return o;
    });
  }

  const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  function ranges(n) {
    const end = new Date();
    end.setHours(12, 0, 0, 0);
    end.setDate(end.getDate() - 1);
    const start = new Date(end);
    start.setDate(end.getDate() - n + 1);
    const pEnd = new Date(start);
    pEnd.setDate(start.getDate() - 1);
    const pStart = new Date(pEnd);
    pStart.setDate(pEnd.getDate() - n + 1);
    return { cur: [ymd(start), ymd(end)], prev: [ymd(pStart), ymd(pEnd)] };
  }

  let fxCache = null;
  function fx() {
    if (fxCache) return fxCache;
    fxCache = new Promise((resolve, reject) => {
      const id = Math.random().toString(36).slice(2);
      const on = (e) => {
        if (e.source !== window || e.data?.src !== 'adpeek-ext' || e.data.id !== id) return;
        window.removeEventListener('message', on);
        e.data.rate ? resolve(e.data) : reject(new Error(e.data.error || 'fx failed'));
      };
      window.addEventListener('message', on);
      window.postMessage({ src: 'adpeek-page', id, type: 'fx' }, '*');
    });
    fxCache.catch(() => (fxCache = null));
    return fxCache;
  }

  const TOT = ['earnings', 'requests', 'impressions', 'matchRate', 'ecpm'];
  const APP = ['earnings', 'impressions', 'ecpm'];
  const FMT = ['earnings', 'impressions', 'ecpm'];
  const UNIT = ['requests', 'matchRate', 'impressions', 'earnings'];

  async function load(days) {
    const { cur, prev } = ranges(days);
    const blocks = [
      block(null, TOT, cur),
      block(null, TOT, prev),
      block(DIM.date, ['earnings'], cur),
      block(DIM.date, ['earnings'], prev),
      block(DIM.app, APP, cur),
      block(DIM.app, APP, prev),
      block(DIM.format, FMT, cur),
      block(DIM.format, FMT, prev),
      block(DIM.adunit, UNIT, cur),
      block(DIM.adunit, UNIT, prev),
    ];
    const payload = (cc) => request(cc, blocks);
    let res,
      currency = 'EUR',
      note = 'converted by AdMob';
    try {
      res = await rpc(payload('EUR'));
    } catch (e) {
      console.warn(TAG, 'EUR request rejected, falling back to GBP + ECB rate:', e.message);
      res = await rpc(payload('GBP'));
      try {
        const r = await fx();
        scaleMoney(res, r.rate);
        note = `GBP × ${r.rate.toFixed(4)} (ECB ${r.date})`;
      } catch (e2) {
        currency = 'GBP';
        note = 'FX unavailable, showing GBP';
      }
    }
    const b = res['1'];
    const tot = (i) => rows(b[i], TOT)[0] || Object.fromEntries(TOT.map((k) => [k, 0]));
    const out = {
      days,
      cur,
      prev,
      currency,
      note,
      total: tot(0),
      totalPrev: tot(1),
      daily: rows(b[2], ['earnings']).sort((a, c) => a.label.localeCompare(c.label)),
      dailyPrev: rows(b[3], ['earnings']).sort((a, c) => a.label.localeCompare(c.label)),
      apps: join(rows(b[4], APP), rows(b[5], APP)),
      formats: join(rows(b[6], FMT), rows(b[7], FMT)),
      units: showRates(join(rows(b[8], UNIT), rows(b[9], UNIT))),
    };
    console.debug(TAG, 'loaded', out, 'raw sample app dims:', b[4]?.['1']?.[0]?.['1']);
    return out;

    function scaleMoney(r, rate) {
      // money metrics: earnings (all blocks) and ecpm; their indexes per block:
      const moneyIdx = [[0, 4], [0, 4], [0], [0], [0, 2], [0, 2], [0, 2], [0, 2], [3], [3]];
      r['1'].forEach((bl, bi) =>
        (bl?.['1'] || []).forEach((row) =>
          moneyIdx[bi].forEach((mi) => {
            const v = row['2']?.[mi];
            if (v && v['2'] != null) v['2'] = Number(v['2']) * rate;
          }),
        ),
      );
    }
  }
  // show rate = impressions / matched requests; worst first, ignore tiny volumes
  const MIN_MATCHED = 50;
  function showRates(units) {
    const sr = (r) => {
      const m = r.requests * r.matchRate;
      return m > 0 ? r.impressions / m : null;
    };
    return units
      .map((r) => ({ ...r, matched: r.requests * r.matchRate, showRate: sr(r), prevShowRate: r.prev ? sr(r.prev) : null }))
      .filter((r) => r.matched >= MIN_MATCHED && r.showRate != null)
      .sort((a, c) => a.showRate - c.showRate);
  }
  function join(cur, prev) {
    const p = new Map(prev.map((r) => [r.key, r]));
    return cur.map((r) => ({ ...r, prev: p.get(r.key) || null })).sort((a, c) => c.earnings - a.earnings);
  }

  // ---------- 3. UI (shadow DOM) ----------
  let host,
    root,
    panelOpen = false,
    cache = {};
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (v, cc) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: cc, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  const compact = (v) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.round(v));
  const pct = (v) => `${(v * 100).toFixed(2)}%`;
  const fmtDate = (s) => `${s.slice(6, 8)}/${s.slice(4, 6)}`;
  function delta(c, p, invert) {
    if (!p) return '<span class="d n">new</span>';
    const d = (c - p) / Math.abs(p);
    const good = invert ? d < 0 : d > 0;
    return `<span class="d ${Math.abs(d) < 0.005 ? 'n' : good ? 'up' : 'down'}">${d > 0 ? '▲' : d < 0 ? '▼' : '•'} ${Math.abs(d * 100).toFixed(1)}%</span>`;
  }

  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box;font-family:"Google Sans",Roboto,system-ui,sans-serif}
  .fab{position:fixed;right:20px;bottom:20px;z-index:2147483646;border:0;border-radius:28px;padding:12px 18px;
    background:linear-gradient(135deg,#1a73e8,#7b1fa2);color:#fff;font-size:14px;font-weight:600;cursor:pointer;
    box-shadow:0 6px 20px rgba(26,115,232,.45);transition:transform .15s}
  .fab:hover{transform:translateY(-2px)}
  .panel{position:fixed;top:0;right:0;height:100vh;width:min(760px,96vw);z-index:2147483647;background:#0f1218;color:#e8eaed;
    box-shadow:-12px 0 40px rgba(0,0,0,.4);transform:translateX(100%);transition:transform .25s ease;overflow:auto;padding:22px 24px 40px}
  .panel.open{transform:none}
  header{display:flex;align-items:center;gap:12px;margin-bottom:6px}
  h1{font-size:20px;margin:0;flex:1;font-weight:600}
  .x{background:none;border:0;color:#9aa0a6;font-size:22px;cursor:pointer}
  .seg{display:inline-flex;background:#1c2230;border-radius:10px;padding:3px}
  .seg button{background:none;border:0;color:#9aa0a6;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:13px}
  .seg button.on{background:#1a73e8;color:#fff}
  .sub{color:#9aa0a6;font-size:12px;margin:4px 0 18px}
  .kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:18px}
  .kpi{background:#171c26;border-radius:12px;padding:12px}
  .kpi .l{font-size:11px;color:#9aa0a6;text-transform:uppercase;letter-spacing:.04em}
  .kpi .v{font-size:20px;font-weight:600;margin:6px 0 4px}
  .kpi .p{font-size:11px;color:#9aa0a6}
  .kpi.hero{background:linear-gradient(135deg,#1a73e8 0%,#6a1b9a 100%)}
  .kpi.hero .l,.kpi.hero .p{color:#e3e7ff}
  .d{font-size:12px;font-weight:600}.d.up{color:#34d399}.d.down{color:#f87171}.d.n{color:#9aa0a6}
  .kpi.hero .d.up{color:#bbf7d0}.kpi.hero .d.down{color:#fecaca}
  .card{background:#171c26;border-radius:12px;padding:14px 16px;margin-bottom:16px}
  .card h2{font-size:14px;margin:0 0 10px;font-weight:600}
  .legend{font-size:11px;color:#9aa0a6;display:flex;gap:14px;margin-bottom:6px}
  .legend i{display:inline-block;width:14px;height:3px;border-radius:2px;vertical-align:middle;margin-right:5px}
  svg{width:100%;height:160px;display:block}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th{text-align:right;color:#9aa0a6;font-weight:500;font-size:11px;text-transform:uppercase;padding:6px 8px;border-bottom:1px solid #263041}
  th:first-child,td:first-child{text-align:left}
  td{text-align:right;padding:8px;border-bottom:1px solid #1f2735;white-space:nowrap}
  td:first-child{white-space:normal;max-width:300px}
  .bar{height:4px;background:#1a73e8;border-radius:2px;margin-top:4px;opacity:.8}
  .msg{padding:30px 10px;text-align:center;color:#9aa0a6}
  .sr{font-weight:600}.sr.bad{color:#f87171}.sr.warn{color:#fbbf24}.sr.ok{color:#34d399}
  .bar.bad{background:#f87171}.bar.warn{background:#fbbf24}.bar.ok{background:#34d399}
  .err{color:#f87171}
  .spin{width:28px;height:28px;border:3px solid #263041;border-top-color:#1a73e8;border-radius:50%;animation:s 1s linear infinite;margin:40px auto}
  @keyframes s{to{transform:rotate(360deg)}}
  footer{font-size:11px;color:#5f6673;margin-top:10px}
  footer label{cursor:pointer}
  `;

  function mount() {
    if (host || !document.body) return;
    host = document.createElement('div');
    host.id = 'adpeek-host';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style>
      <button class="fab" title="AdMob EUR dashboard">€ ${settings.days}d</button>
      <aside class="panel"><div class="body"></div></aside>`;
    document.body.appendChild(host);
    root.querySelector('.fab').onclick = () => toggle(true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panelOpen) toggle(false);
    });
  }

  function toggle(open) {
    panelOpen = open;
    root.querySelector('.panel').classList.toggle('open', open);
    if (open) refresh();
  }

  async function refresh(force) {
    const body = root.querySelector('.body');
    const d = settings.days;
    root.querySelector('.fab').textContent = `€ ${d}d`;
    if (!force && cache[d] && Date.now() - cache[d].t < 5 * 60e3) return render(cache[d].data);
    body.innerHTML = shell() + `<div class="spin"></div>`;
    wire();
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('NO_TEMPLATE')), 15000));
    try {
      await Promise.race([ready, timeout]);
      const data = await load(d);
      cache[d] = { t: Date.now(), data };
      render(data);
    } catch (e) {
      console.error(TAG, e);
      body.innerHTML =
        shell() + `<div class="msg err">${e.message === 'NO_TEMPLATE' ? 'No session token yet. Open AdMob <b>Home</b> once (or reload this page), then try again.' : 'Error: ' + esc(e.message)}</div>`;
      wire();
    }
  }

  function shell(data) {
    return `<header><h1>AdPeek · last ${settings.days} days</h1>
      <div class="seg">${[7, 28, 90].map((n) => `<button data-d="${n}" class="${n === settings.days ? 'on' : ''}">${n}d</button>`).join('')}</div>
      <button class="x" data-r title="Refresh">⟳</button><button class="x" data-c title="Close">×</button></header>
      <div class="sub">${data ? `${fmtDate(data.cur[0])}–${fmtDate(data.cur[1])} vs ${fmtDate(data.prev[0])}–${fmtDate(data.prev[1])} · ${esc(data.currency)} (${esc(data.note)})` : 'Loading…'}</div>`;
  }

  function wire() {
    root.querySelectorAll('.seg button').forEach(
      (b) =>
        (b.onclick = () => {
          settings.days = +b.dataset.d;
          save();
          refresh();
        }),
    );
    root.querySelector('[data-c]').onclick = () => toggle(false);
    root.querySelector('[data-r]').onclick = () => refresh(true);
    const am = root.querySelector('#am');
    if (am)
      am.onchange = () => {
        settings.autoMenu = am.checked;
        save();
      };
    const eu = root.querySelector('#eu');
    if (eu)
      eu.onchange = () => {
        settings.eurPage = eu.checked;
        save();
        location.reload();
      };
  }

  function chart(cur, prev, cc) {
    const W = 700,
      H = 160,
      P = 8;
    const all = [...cur, ...prev].map((r) => r.earnings);
    const max = Math.max(1e-9, ...all);
    const n = Math.max(cur.length, prev.length, 2);
    const pts = (arr) => arr.map((r, i) => `${(P + (i * (W - 2 * P)) / (n - 1)).toFixed(1)},${(H - P - (r.earnings / max) * (H - 2 * P)).toFixed(1)}`).join(' ');
    const area = cur.length ? `M${P},${H - P} L${pts(cur).split(' ').join(' L')} L${(P + ((cur.length - 1) * (W - 2 * P)) / (n - 1)).toFixed(1)},${H - P} Z` : '';
    return `<div class="legend"><span><i style="background:#1a73e8"></i>current</span><span><i style="background:#5f6673"></i>previous</span><span>max/day ${money(max, cc)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1a73e8" stop-opacity=".35"/><stop offset="1" stop-color="#1a73e8" stop-opacity="0"/></linearGradient></defs>
        <path d="${area}" fill="url(#g)"/>
        <polyline points="${pts(prev)}" fill="none" stroke="#5f6673" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>
        <polyline points="${pts(cur)}" fill="none" stroke="#1a73e8" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      </svg>`;
  }

  function table(rowsArr, cc, title) {
    const max = Math.max(1e-9, ...rowsArr.map((r) => r.earnings));
    return `<div class="card"><h2>${title}</h2><table>
      <tr><th>Name</th><th>Earnings</th><th>Δ</th><th>Impr.</th><th>eCPM</th><th>Δ eCPM</th></tr>
      ${rowsArr
        .map(
          (r) => `<tr><td>${esc(r.label)}<div class="bar" style="width:${((100 * r.earnings) / max).toFixed(1)}%"></div></td>
        <td>${money(r.earnings, cc)}</td><td>${delta(r.earnings, r.prev?.earnings)}</td>
        <td>${compact(r.impressions)}</td><td>${money(r.ecpm, cc)}</td><td>${delta(r.ecpm, r.prev?.ecpm)}</td></tr>`,
        )
        .join('')}
      </table></div>`;
  }

  function unitTable(units, cc) {
    const cls = (v) => (v < 0.5 ? 'bad' : v < 0.8 ? 'warn' : 'ok');
    return `<div class="card"><h2>Ad units · show rate (worst first)</h2>
      <div class="legend">Show rate = impressions ÷ matched requests. Units with fewer than ${MIN_MATCHED} matched requests are hidden.</div>
      <table><tr><th>Ad unit</th><th>Show rate</th><th>Δ</th><th>Matched</th><th>Impr.</th><th>Earnings</th></tr>
      ${units
        .map(
          (r) => `<tr><td>${esc(r.label)}<div class="bar ${cls(r.showRate)}" style="width:${Math.min(100, r.showRate * 100).toFixed(1)}%"></div></td>
        <td><span class="sr ${cls(r.showRate)}">${pct(r.showRate)}</span></td><td>${r.prevShowRate != null ? delta(r.showRate, r.prevShowRate) : '<span class="d n">new</span>'}</td>
        <td>${compact(r.matched)}</td><td>${compact(r.impressions)}</td><td>${money(r.earnings, cc)}</td></tr>`,
        )
        .join('')}
      </table></div>`;
  }

  function render(data) {
    const cc = data.currency,
      t = data.total,
      p = data.totalPrev;
    const kpi = (l, v, pv, cls = '') => `<div class="kpi ${cls}"><div class="l">${l}</div><div class="v">${v}</div>${delta(pv[0], pv[1])} <span class="p">prev ${pv[2]}</span></div>`;
    root.querySelector('.body').innerHTML =
      shell(data) +
      `
      <div class="kpis">
        ${kpi('Earnings', money(t.earnings, cc), [t.earnings, p.earnings, money(p.earnings, cc)], 'hero')}
        ${kpi('Requests', compact(t.requests), [t.requests, p.requests, compact(p.requests)])}
        ${kpi('Impressions', compact(t.impressions), [t.impressions, p.impressions, compact(p.impressions)])}
        ${kpi('Match rate', pct(t.matchRate), [t.matchRate, p.matchRate, pct(p.matchRate)])}
        ${kpi('eCPM', money(t.ecpm, cc), [t.ecpm, p.ecpm, money(p.ecpm, cc)])}
      </div>
      <div class="card"><h2>Daily earnings</h2>${chart(data.daily, data.dailyPrev, cc)}</div>
      ${table(data.apps, cc, 'Apps')}
      ${unitTable(data.units, cc)}
      ${table(data.formats, cc, 'Networks & formats')}
      <footer><label><input type="checkbox" id="am" ${settings.autoMenu ? 'checked' : ''}> Set AdMob Home menu to "Last 28 days" on load</label><br>
      <label><input type="checkbox" id="eu" ${settings.eurPage ? 'checked' : ''}> Show the whole AdMob site in EUR (reloads page)</label></footer>`;
    wire();
  }

  // ---------- 4. Auto-select 28-day menu on AdMob Home ----------
  async function autoMenu() {
    if (!settings.autoMenu || !isHome()) return;
    const find = () => [...document.querySelectorAll('button, [role=button]')].find((b) => /vs previous|vs same day/i.test(b.textContent || ''));
    for (let i = 0; i < 40; i++) {
      const btn = find();
      if (btn) {
        if (/28 days/i.test(btn.textContent)) return;
        btn.click();
        for (let j = 0; j < 20; j++) {
          await new Promise((r) => setTimeout(r, 150));
          const opt = [...document.querySelectorAll('[role=option], material-select-dropdown-item')].find((o) => /last 28 days/i.test(o.textContent || ''));
          if (opt) {
            opt.click();
            console.debug(TAG, 'home menu set to 28 days');
            return;
          }
        }
        return;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // ---------- 5. Home cards: month-to-date delta and end-of-month projection ----------
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

  // byDay: Map of yyyymmdd -> earnings, from the first day of the previous month up to now.
  function monthStats(byDay, now) {
    const get = (d) => byDay.get(ymd(d)) || 0;
    const sum = (from, n) => Array.from({ length: n }, (_, i) => get(addDays(from, i))).reduce((a, v) => a + v, 0);
    // No data for the local date yet: the reporting day (often Pacific time) is still yesterday.
    const today = byDay.has(ymd(now)) ? addDays(now, 0) : addDays(now, -1);
    const first = addDays(today, 1 - today.getDate());
    // First day of the month without data: AdMob still reports the old month, so show nothing.
    if (today.getMonth() !== now.getMonth()) return null;
    const daysIn = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const fullDays = today.getDate() - 1;
    const prevFirst = new Date(first.getFullYear(), first.getMonth() - 1, 1, 12);
    const sameDays = Math.min(fullDays, daysIn(prevFirst)); // e.g. 30 March vs 28 days of February
    const mtd = sum(first, fullDays);
    const prevMtd = sum(prevFirst, sameDays);
    const avg = sum(addDays(today, -7), 7) / 7;
    const daysAfterToday = daysIn(today) - today.getDate();
    return {
      today,
      prevFirst,
      sameDays,
      avg,
      delta: prevMtd > 0 ? (sum(first, sameDays) - prevMtd) / prevMtd : null,
      projection: mtd + Math.max(get(today), avg) + avg * daysAfterToday,
    };
  }

  async function loadMonth(now = new Date()) {
    const y = addDays(now, -1);
    const start = new Date(y.getFullYear(), y.getMonth() - 1, 1, 12);
    const currency = settings.eurPage ? 'EUR' : 'GBP'; // same currency as the page
    const res = await rpc(request(currency, [block(DIM.date, ['earnings'], [ymd(start), ymd(now)])]));
    const byDay = new Map(rows(res['1'][0], ['earnings']).map((r) => [r.label, r.earnings]));
    const stats = monthStats(byDay, now);
    return stats && { currency, ...stats };
  }

  const isHome = () => location.pathname.startsWith('/v2/home') && (!location.hash || location.hash.startsWith('#home'));
  const HOME_TTL = 30 * 60e3;
  let month = null,
    monthNext = 0;

  function put(parent, id, tag, css, text, title) {
    let el = parent.querySelector(`[data-adpeek="${id}"]`);
    if (!el) {
      el = document.createElement(tag);
      el.dataset.adpeek = id;
      parent.append(el);
    }
    // Write only on change: a new title closes the tooltip that the user reads.
    if (el.textContent !== text || el.title !== title) {
      el.textContent = text;
      el.style.cssText = css;
      el.title = title;
    }
  }
  const drop = (id) => document.querySelector(`[data-adpeek="${id}"]`)?.remove();

  // Five cards in one row; they wrap on a narrow window. Removing the card removes the layout too.
  const CARD_ROW = '.scorecards-container:has(> [data-adpeek="projection-card"])';
  const CARD_CSS = `${CARD_ROW}{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}${CARD_ROW}>acx-scorecard{width:auto!important}`;

  // A copy of the "Last month" card, so it keeps AdMob's own look.
  function putCard(last, name, value, title) {
    let el = last.parentElement.querySelector('[data-adpeek="projection-card"]');
    if (!el) {
      if (!last.querySelector('.label-value')) return; // AdMob still fills the card
      el = last.cloneNode(true);
      el.dataset.adpeek = 'projection-card';
      const style = document.createElement('style');
      style.textContent = CARD_CSS;
      el.append(style);
    }
    const set = (sel, text) => {
      const e = el.querySelector(sel);
      if (e && e.textContent !== text) e.textContent = text;
    };
    set('.label-name', name);
    set('.label-value', value);
    if (el.title !== title) el.title = title;
    if (last.nextElementSibling !== el) last.after(el); // new, or AdMob redrew the row
  }

  function renderHome() {
    const named = (sel, name) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(name));
    const mon = (d) => d.toLocaleDateString('en', { month: 'short' });
    if (month?.delta == null) drop('mtd');
    if (!month) {
      drop('projection');
      drop('projection-card');
      return;
    }
    const label = named('acx-scorecard .label-name', 'This month so far');
    if (label && month.delta != null) {
      const d = month.delta;
      const flat = Math.abs(d) < 0.0005;
      const css = `margin-left:8px;font-weight:600;color:${flat ? '#e8eaed' : d > 0 ? '#bbf7d0' : '#fecaca'}`;
      const range = (first, n) => `1–${n} ${mon(first)}`;
      put(
        label,
        'mtd',
        'span',
        css,
        `${flat ? '•' : d > 0 ? '▲' : '▼'} ${Math.abs(d * 100).toFixed(Math.abs(d) < 1 ? 1 : 0)}%`,
        `AdPeek: full days only, ${range(month.today, month.sameDays)} vs ${range(month.prevFirst, month.sameDays)}`,
      );
    }
    const fmt = (v) => new Intl.NumberFormat('en', { style: 'currency', currency: month.currency, maximumFractionDigits: v < 100 ? 2 : 0 }).format(v);
    const projection = fmt(month.projection);
    const how = `AdPeek: earned so far this month + ${fmt(month.avg)}/day (average of the last 7 full days) for the days left`;
    const last = named('acx-scorecard .label-name', 'Last month')?.closest('acx-scorecard');
    if (last) putCard(last, `${mon(month.today)} projection`, projection, how);
    const name = named('admob-scorecard .scorecard-name', 'Estimated earnings');
    const card = name?.closest('.admob-scorecard-container');
    if (card) {
      put(card, 'projection', 'div', 'margin-top:4px;font-size:13px;color:#5f6368;white-space:nowrap', `${mon(month.today)} projection: ${projection}`, how);
    }
  }

  async function tickHome() {
    if (!tpl || !isHome()) return;
    if (Date.now() >= monthNext) {
      monthNext = Date.now() + HOME_TTL;
      try {
        month = await loadMonth();
      } catch (e) {
        monthNext = Date.now() + 5 * 60e3;
        console.warn(TAG, 'month stats failed:', e.message);
      }
    }
    if (isHome()) renderHome(); // the user can leave Home during the request
  }

  // ---------- 6. Page in EUR: values already EUR via request rewrite; swap the £ symbol ----------
  function swapSymbols(node) {
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) if (n.nodeValue.includes('£')) n.nodeValue = n.nodeValue.split('£').join('€');
  }
  function watchSymbols() {
    if (!settings.eurPage) return;
    swapSymbols(document.body);
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') {
          if (m.target.nodeValue.includes('£')) m.target.nodeValue = m.target.nodeValue.split('£').join('€');
        } else m.addedNodes.forEach((n) => (n.nodeType === 3 ? n.nodeValue.includes('£') && (n.nodeValue = n.nodeValue.split('£').join('€')) : n.nodeType === 1 && n !== host && swapSymbols(n)));
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // ---------- boot ----------
  const boot = () => {
    mount();
    watchSymbols();
    autoMenu();
    setInterval(tickHome, 1500); // AdMob re-renders the Home cards, so re-attach when needed
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('hashchange', autoMenu);
  window.__adpeek = {
    load,
    loadMonth,
    tickHome,
    ranges,
    get tpl() {
      return tpl;
    },
  }; // debug hook
})();
