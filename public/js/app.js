import { C, fmt, el, esc, setTz } from './util.js';
import { store, connect, onChange } from './store.js';
import { applyCss, THEME } from './theme.js';
import { PANELS } from './panels.js';
import { scene as now } from './scenes/now.js';
import { scene as market } from './scenes/market.js';
import { scene as cycles } from './scenes/cycles.js';
import { scene as drawdown } from './scenes/drawdown.js';
import { scene as risk } from './scenes/risk.js';
import { scene as monthly } from './scenes/monthly.js';
import { scene as footprint } from './scenes/footprint.js';
import { drawdownStack } from './scenes/stack.js';

const SCENES = { now, market, footprint, cycles, drawdown, drawdownStack, risk, monthly };
const SCENE_NAMES = {
  now: 'Live chart', market: 'Market heatmap', footprint: 'Market footprint', cycles: 'Cycle comparison',
  drawdown: 'Bear markets compared', drawdownStack: 'Bear markets one by one',
  risk: 'Cycle risk', monthly: 'Monthly returns',
};
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- fit 1920x1080 into the window ----------
const frame = $('frame');
applyCss();
let frameScale = 1;
function fit() {
  frameScale = Math.min(innerWidth / 1920, innerHeight / 1080);
  frame.style.transform = `scale(${frameScale})`;
  frame.style.left = `${(innerWidth - 1920 * frameScale) / 2}px`;
  frame.style.top = `${(innerHeight - 1080 * frameScale) / 2}px`;
}
addEventListener('resize', fit);
fit();

// ---------- odometer price ----------
const odo = $('price');
let lastPriceStr = '';
let lastPrice = null;
// Whole dollars roll like an odometer; cents sit still beside them.
function setPrice(p) {
  const full = p >= 1000 ? fmt.num(p, 2) : fmt.num(p, 4);
  if (full === lastPriceStr) return;
  const [str, dec] = full.split('.');
  if (odo.dataset.len !== String(str.length)) {
    odo.innerHTML = '';
    odo.dataset.len = String(str.length);
    [...str].forEach((ch) => {
      if (/\d/.test(ch)) {
        const d = el('div', 'd');
        const roll = el('div', 'roll');
        for (let k = 0; k <= 9; k++) roll.append(el('span', '', String(k)));
        d.append(roll); odo.append(d);
      } else odo.append(el('div', 's', ch));
    });
    odo.append(el('div', 'dec'));
  }
  [...str].forEach((ch, i) => {
    const node = odo.children[i];
    if (/\d/.test(ch)) node.firstChild.style.transform = `translateY(${-50 * +ch}px)`;
    else node.textContent = ch;
  });
  odo.lastChild.textContent = dec ? '.' + dec : '';
  const str2 = full;
  if (lastPrice != null && p !== lastPrice) {
    odo.classList.remove('flash-up', 'flash-down');
    void odo.offsetWidth;
    odo.classList.add(p > lastPrice ? 'flash-up' : 'flash-down');
    clearTimeout(setPrice._t);
    setPrice._t = setTimeout(() => odo.classList.remove('flash-up', 'flash-down'), 700);
  }
  lastPrice = p; lastPriceStr = str2;
}

// ---------- top bar ----------
function fngColor(v) {
  if (v < 25) return C.down;
  if (v < 45) return '#ff7a2f';
  if (v <= 55) return C.accent2;
  if (v <= 75) return '#7bd389';
  return C.up;
}

// Big Fear & Greed block: large number, large word, and a small 0-100 bar
function fngHtml(f) {
  const col = fngColor(f.value);
  return `<div class="fng-top"><span class="label">Fear &amp; Greed</span><span class="fng-src">alternative.me</span></div>
    <div class="fng-main"><span class="fng-num" style="color:${col}">${f.value}</span><span class="fng-word" style="color:${col};${f.label.length > 8 ? 'font-size:21px' : ''}">${esc(f.label)}</span></div>
    <div class="fng-bar"><i style="left:calc(${f.value}% - 2px)"></i></div>`;
}
function topbar(nowTs) {
  const s = store.state;
  if (!s) return;
  const t = s.ticker;
  if (t) {
    setPrice(t.price);
    const chg = $('chg24');
    chg.textContent = fmt.pct(t.changePct24h);
    chg.className = 'chip ' + (t.changePct24h >= 0 ? 'up' : 'down');
    const f = (t.price - t.low24h) / Math.max(1e-9, t.high24h - t.low24h);
    $('range-mark').style.left = `calc(${Math.max(0, Math.min(1, f)) * 100}% - 2px)`;
    $('range-fill').style.width = `${Math.max(0, Math.min(1, f)) * 100}%`;
    $('range-lo').textContent = fmt.num(t.low24h, 0);
    $('range-hi').textContent = fmt.num(t.high24h, 0);
  }
  const next = (s.events || []).find((e) => e.ts > nowTs);
  const p = s.perp; const g = s.market?.global; const f = s.fng;
  const stats = [
    ['fng', 'Fear & Greed', f ? fngHtml(f) : '--', ''],
    ['', 'Funding / hr', p ? `<span class="${p.funding >= 0 ? 'up' : 'down'}">${(p.funding * 100).toFixed(4)}%</span>` : '--', p?.source || 'Hyperliquid'],
    ['', 'Open interest', p ? fmt.big(p.oiUsd) : '--', p?.source || 'Hyperliquid'],
    ['', 'BTC dominance', g ? g.btcDom.toFixed(1) + '%' : '--', 'CoinGecko'],
    ['', next ? `Next: ${next.kind === 'fomc' ? 'FOMC' : next.kind === 'cpi' ? 'CPI' : next.kind === 'jobs' ? 'Jobs report' : 'Event'}` : 'Next event', next ? fmt.countdownText(next.ts, nowTs) : '--', next ? fmt.dateEt(next.ts) : ''],
  ];
  const html = stats.map(([cls, label, v, sub]) => cls === 'fng'
    ? `<div class="stat fng">${v}</div>`
    : `<div class="stat ${cls}"><div class="label">${label}</div><div class="v">${v}</div><div class="s">${esc(sub)}</div></div>`).join('');
  if (html !== topbar._html) { $('stats').innerHTML = html; topbar._html = html; }
}

function clock(nowTs) {
  const tz = store.config?.displayTimeZone || 'America/New_York';
  $('clock-time').textContent = new Date(nowTs).toLocaleTimeString('en-US', { timeZone: tz, hour12: false });
  $('clock-date').textContent = new Date(nowTs).toLocaleDateString('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + (store.config?.displayTimeZoneLabel || 'ET');
}

// ---------- rotation helper ----------
// An item is { id, seconds } or { ids: [a, b], seconds }: with ids, the
// slot shows a on one full loop, b on the next, and so on.
function rotation(list, onSwitch) {
  const r = { list, i: 0, loop: 0, start: performance.now(), onSwitch };
  r.current = () => r.list[r.i];
  r.resolve = (item, loop = r.loop) => (item?.ids ? item.ids[loop % item.ids.length] : item?.id);
  r.go = (i) => {
    if (i >= r.list.length) r.loop++;
    r.i = ((i % r.list.length) + r.list.length) % r.list.length;
    r.start = performance.now();
    r.onSwitch(r.current(), r.i);
  };
  r.next = () => {
    const wraps = r.i + 1 >= r.list.length;
    return r.resolve(r.list[(r.i + 1) % r.list.length], r.loop + (wraps ? 1 : 0));
  };
  r.tick = (t) => { const cur = r.current(); if (cur && t - r.start >= cur.seconds * 1000) r.go(r.i + 1); };
  r.progress = (t) => { const cur = r.current(); return cur ? Math.min(1, (t - r.start) / (cur.seconds * 1000)) : 0; };
  return r;
}

// ---------- main scenes ----------
const sceneHost = $('scene-host');
const sceneCanvas = {};
for (const id of Object.keys(SCENES)) {
  const c = el('canvas', 'scene hidden');
  sceneHost.append(c);
  sceneCanvas[id] = c;
}
let activeScene = null; let prevScene = null; let prevUntil = 0; let sceneShownAt = 0;

// Safety net for 24/7 runs: reload the page every few hours (browsers slowly
// gather memory). It happens right as the live chart comes up, takes about
// a second, and all data comes straight back from the data engine.
const pageStart = Date.now();
function maybeReload(id) {
  const hours = store.config?.reloadHours ?? 6;
  if (hours > 0 && id === 'now' && Date.now() - pageStart > hours * 3600000) location.reload();
}

function showScene(item) {
  const id = mainRot ? mainRot.resolve(item) : item.id;
  maybeReload(id);
  if (activeScene && activeScene !== id) { prevScene = activeScene; prevUntil = performance.now() + 800; }
  for (const [k, c] of Object.entries(sceneCanvas)) c.classList.toggle('hidden', k !== id);
  activeScene = id;
  sceneShownAt = performance.now();
  const sc = SCENES[id];
  $('scene-title').textContent = sc.title();
  $('scene-sub').textContent = sc.subtitle();
}

let mainRot = null;
let sideRot = null;

// ---------- side panels ----------
const panelHost = $('panel-host');
for (const p of Object.values(PANELS)) p.mount(panelHost);
let activePanel = null; let panelShownAt = 0;
function showPanel(item, i) {
  activePanel = item.id;
  panelShownAt = performance.now();
  for (const p of Object.values(PANELS)) p.el.classList.toggle('hidden', p.id !== item.id);
  $('panel-title').textContent = PANELS[item.id]?.title || item.id;
  const dots = $('panel-dots');
  if (dots.children.length !== sideRot.list.length) dots.innerHTML = sideRot.list.map(() => '<i><b></b></i>').join('');
  [...dots.children].forEach((d, k) => { d.firstChild.style.width = k < i ? '100%' : '0'; });
}

function setupRotations() {
  const cfg = store.config || {};
  const scenes = (cfg.mainScenes || [{ id: 'now', seconds: 150 }])
    .map((s) => (Array.isArray(s.id) ? { ...s, ids: s.id } : s))
    .map((s) => (s.ids ? { ...s, ids: s.ids.filter((x) => SCENES[x]) } : s))
    .filter((s) => (s.ids ? s.ids.length : SCENES[s.id]));
  const panels = (cfg.sidePanels || []).filter((p) => PANELS[p.id]);
  mainRot = rotation(scenes, showScene);
  sideRot = rotation(panels, showPanel);
  const only = params.get('scene');
  if (only && SCENES[only]) { mainRot.list = [{ id: only, seconds: 1e9 }]; }
  const onlyPanel = params.get('panel');
  if (onlyPanel && PANELS[onlyPanel]) { sideRot.list = [{ id: onlyPanel, seconds: 1e9 }]; }
  mainRot.go(0); sideRot.go(0);
}

// ---------- bottom strip + chat + ticker ----------
function strip(nowTs) {
  // events from today that already happened stay, marked "Happened today"
  const list = (store.state?.events || []).slice(0, 4);
  const label = (k) => ({ fomc: 'FOMC', cpi: 'CPI', jobs: 'Jobs', crypto: 'Crypto', halving: 'Halving' }[k] || k);
  const html = list.map((e) => `<div class="strip-item"><span class="kind ${e.kind}">${label(e.kind)}</span>
    <div class="t">${esc(e.title)}</div><div class="w">${fmt.dateEt(e.ts)}</div>
    ${e.ts <= nowTs ? '<div class="c done">Happened today</div>' : `<div class="c">${fmt.countdownText(e.ts, nowTs)}</div>`}</div>`).join('');
  if (html !== strip._html) { $('strip-items').innerHTML = html; strip._html = html; }
}

function chat() {
  const max = store.config?.chat?.maxOnScreen || 2;
  const items = (store.state?.chat?.recent || []).slice(0, Math.min(2, max));
  const html = items.length
    ? items.map((c) => `<div class="chat-item"><div class="q"><b>${esc(c.user)}</b> ${esc(c.q)}</div><div class="a">${esc(c.a)}</div></div>`).join('')
    : '<div class="chat-empty">Type <b style="color:var(--amber)">!price</b>, <b style="color:var(--amber)">!fomc</b> or <b style="color:var(--amber)">!help</b> in chat and the answer shows up here.</div>';
  if (html !== chat._html) { $('chat-items').innerHTML = html; chat._html = html; }
}

const tickerMove = $('ticker-move');
let tickerX = 0; let tickerW = 0; let tickerKey = '';
function buildTicker() {
  const news = (store.state?.news || []).slice(0, 12);
  const key = news.map((n) => n.title).join('|');
  if (key === tickerKey || !news.length) return;
  tickerKey = key;
  const one = news.map((n) => `<span><b>${esc(n.source)}</b>${esc(n.title)}</span>`).join('');
  tickerMove.innerHTML = one + one;
  tickerW = tickerMove.scrollWidth / 2;
}
function ticker(dt) {
  if (!tickerW) return;
  tickerX -= dt * 0.07;
  if (-tickerX >= tickerW) tickerX += tickerW;
  tickerMove.style.transform = `translateX(${tickerX}px)`;
}

// ---------- data events ----------
onChange((keys) => {
  if (keys.includes('config')) {
    setTz(store.config.displayTimeZone, store.config.displayTimeZoneLabel);
    $('brand-title').textContent = store.config.title || 'BTC Live Terminal';
    $('brand-pair').textContent = `${store.config.displayPair || 'BTC/USDT'} · Binance spot`;
    setupRotations();
  }
  if (keys.includes('connection')) $('offline').hidden = store.connected;
  if (keys.includes('full') || keys.includes('meta')) $('demo-badge').hidden = !store.state?.meta?.demo;
  if (keys.includes('full') || keys.includes('news')) buildTicker();
  if (keys.includes('control') && store.control) {
    const c = store.control;
    if (c.action === 'next-scene') mainRot?.go(mainRot.i + 1);
    if (c.action === 'next-panel') sideRot?.go(sideRot.i + 1);
    if (c.action === 'scene' && mainRot) {
      const i = mainRot.list.findIndex((s) => s.id === c.id || s.ids?.includes(c.id));
      if (i >= 0) {
        const item = mainRot.list[i];
        if (item.ids) mainRot.loop = item.ids.indexOf(c.id);
        mainRot.go(i);
      }
    }
    if (c.action === 'panel' && sideRot) {
      const i = sideRot.list.findIndex((s) => s.id === c.id);
      if (i >= 0) sideRot.go(i);
    }
    store.control = null;
  }
});

// ---------- loop ----------
let lastFrame = 0; let lastSlow = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = t - lastFrame;
  if (dt < 30) return; // ~30 fps
  lastFrame = t;
  const nowTs = Date.now();
  ticker(dt);
  if (!store.state || !mainRot) return;

  mainRot.tick(t); sideRot.tick(t);
  $('scene-progress').style.width = `${mainRot.progress(t) * 100}%`;
  const nextId = mainRot.next();
  $('scene-next').textContent = nextId && mainRot.list.length > 1 ? SCENE_NAMES[nextId] || nextId : '--';
  const dots = $('panel-dots').children;
  if (dots[sideRot.i]) dots[sideRot.i].firstChild.style.width = `${sideRot.progress(t) * 100}%`;

  try {
    SCENES[activeScene]?.draw(sceneCanvas[activeScene], nowTs, t - sceneShownAt);
    if (prevScene && t < prevUntil) SCENES[prevScene].draw(sceneCanvas[prevScene], nowTs, 1e9);
  } catch (e) { console.error(e); }
  try { PANELS[activePanel]?.draw(nowTs, t - panelShownAt); } catch (e) { console.error(e); }

  if (t - lastSlow > 250) {
    lastSlow = t;
    topbar(nowTs); clock(nowTs); strip(nowTs); chat();
    if (SCENES[activeScene]) $('scene-title').textContent = SCENES[activeScene].title();
  }
}
requestAnimationFrame(loop);
connect();
