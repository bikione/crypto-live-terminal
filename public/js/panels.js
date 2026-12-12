// Side panels that rotate on the right: big picture timeframes,
// order flow, upcoming events and news.
import { C, SANS, MONO, fmt, fitCanvas, ema, sma, el, esc } from './util.js';
import { store } from './store.js';

// ---------- big picture ----------
const TFS = [
  { tf: '4h', name: '4 hour', span: 90, desc: 'last 15 days', lines: [['ema', 20, C.amber], ['ema', 50, C.series[3]]], trend: ['EMA 50', 'ema', 50] },
  { tf: '1d', name: 'Daily', span: 150, desc: 'last 5 months', lines: [['sma', 50, C.amber], ['sma', 200, C.series[3]]], trend: ['200-day', 'sma', 200] },
  { tf: '1w', name: 'Weekly', span: 156, desc: 'last 3 years', lines: [['sma', 50, C.amber], ['sma', 200, C.series[3]]], trend: ['200-week', 'sma', 200] },
];

function miniChart(canvas, spec) {
  const arr = store.state?.candles?.[spec.tf] || [];
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  if (arr.length < 5) return null;
  const closes = arr.map((c) => c[4]);
  const lines = spec.lines.map(([k, n, col]) => ({ v: k === 'ema' ? ema(closes, n) : sma(closes, n), col, n, k }));
  const start = Math.max(0, arr.length - spec.span);
  const view = arr.slice(start);
  let lo = Infinity; let hi = -Infinity;
  for (const c of view) { lo = Math.min(lo, c[3]); hi = Math.max(hi, c[2]); }
  for (const l of lines) for (let i = start; i < arr.length; i++) if (l.v[i] != null) { lo = Math.min(lo, l.v[i]); hi = Math.max(hi, l.v[i]); }
  const L = 10; const R = w - 64; const T = 38; const B = h - 12;
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const xOf = (i) => L + ((i - start + 0.5) / view.length) * (R - L);
  const yOf = (p) => T + ((hi - p) / (hi - lo)) * (B - T);
  const cw = Math.max(1.5, ((R - L) / view.length) * 0.62);
  for (let k = 0; k < 4; k++) {
    const p = lo + ((hi - lo) * k) / 3;
    const y = Math.round(yOf(p)) + 0.5;
    ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
    ctx.fillStyle = C.dim; ctx.font = `500 11px ${MONO}`; ctx.fillText(fmt.num(p, 0), R + 6, y + 4);
  }
  view.forEach((c, j) => {
    const x = xOf(start + j); const up = c[4] >= c[1];
    ctx.strokeStyle = up ? C.up : C.down; ctx.fillStyle = up ? C.up : C.down;
    ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, yOf(c[2])); ctx.lineTo(Math.round(x) + 0.5, yOf(c[3])); ctx.stroke();
    const yo = yOf(c[1]); const yc = yOf(c[4]);
    ctx.fillRect(Math.round(x - cw / 2), Math.min(yo, yc), Math.round(cw), Math.max(1, Math.abs(yc - yo)));
  });
  for (const l of lines) {
    ctx.beginPath(); let started = false;
    for (let i = start; i < arr.length; i++) {
      if (l.v[i] == null) continue;
      const x = xOf(i); const y = yOf(l.v[i]);
      if (started) ctx.lineTo(x, y); else { ctx.moveTo(x, y); started = true; }
    }
    ctx.strokeStyle = l.col; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.9; ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  const last = closes[closes.length - 1];
  const y = yOf(last);
  ctx.fillStyle = last >= view[0][1] ? C.up : C.down;
  ctx.fillRect(R + 2, y - 9, 60, 18);
  ctx.fillStyle = C.bg; ctx.font = `700 11px ${MONO}`; ctx.fillText(fmt.num(last, 0), R + 6, y + 4);
  const [tName, tk, tn] = spec.trend;
  const tv = tk === 'ema' ? ema(closes, tn) : sma(closes, tn);
  const ref = tv[tv.length - 1];
  return {
    chg: (last / view[0][1] - 1) * 100,
    above: ref != null ? last >= ref : null,
    trendName: tName,
    legend: spec.lines.map(([k, n, col]) => `<span style="color:${col}">${k.toUpperCase()} ${n}</span>`).join('  '),
  };
}

const bigpicture = {
  id: 'bigpicture',
  title: 'Big picture · now vs the trend',
  mount(host) {
    this.el = el('div', 'panel hidden');
    this.items = TFS.map((spec) => {
      const box = el('div', 'tf');
      const head = el('div', 'tf-head');
      const canvas = el('canvas');
      box.append(canvas, head);
      this.el.append(box);
      return { spec, canvas, head };
    });
    host.append(this.el);
  },
  draw() {
    for (const it of this.items) {
      const r = miniChart(it.canvas, it.spec);
      if (!r) continue;
      const html = `<div><span class="tf-name">${it.spec.name}</span> <span class="muted">${it.spec.desc}</span>
        <span class="${r.chg >= 0 ? 'up' : 'down'}" style="font-family:var(--mono);font-weight:600;margin-left:8px">${fmt.pct(r.chg, 1)}</span></div>
        <div>${r.above == null ? '' : `<span class="tag ${r.above ? 'up' : 'down'}">${r.above ? 'Above' : 'Below'} ${r.trendName}</span>`}</div>`;
      if (it._html !== html) { it.head.innerHTML = html; it._html = html; }
    }
  },
};

// ---------- order flow ----------
function cvdChart(canvas) {
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  const cvd = (store.state?.flow?.cvd || []).slice(-60);
  if (cvd.length < 2) return;
  let cum = 0;
  const pts = cvd.map((c) => { cum += c[1]; return cum; });
  const max = Math.max(...pts.map(Math.abs), 1);
  const L = 12; const R = w - 12; const T = 30; const B = h - 12;
  const mid = (T + B) / 2;
  const xOf = (i) => L + (i / (pts.length - 1)) * (R - L);
  const yOf = (v) => mid - (v / max) * ((B - T) / 2);
  ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(L, mid); ctx.lineTo(R, mid); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(xOf(0), mid);
  pts.forEach((v, i) => ctx.lineTo(xOf(i), yOf(v)));
  ctx.lineTo(xOf(pts.length - 1), mid); ctx.closePath();
  ctx.fillStyle = cum >= 0 ? `rgba(${C.rgb.up},0.18)` : `rgba(${C.rgb.down},0.18)`; ctx.fill();
  ctx.beginPath(); pts.forEach((v, i) => (i ? ctx.lineTo(xOf(i), yOf(v)) : ctx.moveTo(xOf(i), yOf(v))));
  ctx.strokeStyle = cum >= 0 ? C.up : C.down; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  ctx.fillStyle = C.muted; ctx.font = `600 12px ${SANS}`;
  ctx.fillText('CVD · LAST 60 MINUTES', 12, 19);
  ctx.textAlign = 'right'; ctx.fillStyle = cum >= 0 ? C.up : C.down; ctx.font = `700 14px ${MONO}`;
  ctx.fillText((cum >= 0 ? '+' : '-') + fmt.big(Math.abs(cum)).slice(1).replace(/^/, '$'), R, 20);
  ctx.textAlign = 'left';
}

const orderflow = {
  id: 'orderflow',
  title: 'Order flow · who is pushing',
  mount(host) {
    this.el = el('div', 'panel hidden');
    this.el.innerHTML = `
      <div class="pressure"><div class="label">Taker buys vs sells · last 5 minutes</div>
        <div class="pressure-bar"><div class="b" id="pb">--</div><div class="s" id="ps">--</div></div></div>
      <div class="cvd-box"><canvas></canvas></div>
      <div class="label" style="margin-bottom:8px">Big taker orders (≥ $100K)</div>
      <div id="tape"></div>
      <div id="perp" style="position:absolute;left:18px;right:18px;bottom:10px"></div>`;
    this.canvas = this.el.querySelector('canvas');
    host.append(this.el);
    this.seen = new Set();
  },
  draw(now) {
    const s = store.state; if (!s) return;
    cvdChart(this.canvas);
    const b = s.flow?.buyUsd5m || 0; const sl = s.flow?.sellUsd5m || 0;
    const tot = b + sl || 1;
    const pb = this.el.querySelector('#pb'); const ps = this.el.querySelector('#ps');
    pb.style.width = `${Math.max(12, (b / tot) * 100)}%`; ps.style.width = `${Math.max(12, (sl / tot) * 100)}%`;
    pb.textContent = `BUY ${Math.round((b / tot) * 100)}% · ${fmt.big(b)}`;
    ps.textContent = `${fmt.big(sl)} · ${Math.round((sl / tot) * 100)}% SELL`;

    const trades = (s.flow?.bigTrades || []).slice(0, 6);
    const key = trades.map((t) => t.t + t.side).join();
    if (key !== this._key) {
      this._key = key;
      const tape = this.el.querySelector('#tape');
      tape.innerHTML = trades.length ? '' : '<div class="muted" style="font-size:14px">No big orders in the last while.</div>';
      for (const t of trades) {
        const id = t.t + t.side + t.usd;
        const row = el('div', 'tape-row' + (this.seen.has(id) ? '' : ' new'));
        this.seen.add(id);
        if (this.seen.size > 500) this.seen = new Set([...this.seen].slice(-200));
        row.innerHTML = `<span class="side ${t.side === 'buy' ? 'up' : 'down'}">${t.side === 'buy' ? 'BUY' : 'SELL'}</span>
          <span>${fmt.big(t.usd)}</span><span class="muted">${fmt.num(t.qty, 2)} BTC</span><span style="text-align:right">${fmt.num(t.price, 0)}</span>`;
        tape.append(row);
      }
    }
    const p = s.perp;
    const perpHtml = p ? `
      <div class="perp-line"><span class="muted">Funding (${p.source}, per hour)</span><b class="${p.funding >= 0 ? 'up' : 'down'}">${(p.funding * 100).toFixed(4)}%</b></div>
      <div class="perp-line"><span class="muted">Open interest (${p.source})</span><b>${fmt.big(p.oiUsd)}</b></div>` : '';
    if (perpHtml !== this._perp) { this.el.querySelector('#perp').innerHTML = perpHtml; this._perp = perpHtml; }
  },
};

// ---------- events ----------
function kindLabel(k) {
  return { fomc: 'FOMC', cpi: 'CPI', jobs: 'Jobs', crypto: 'Crypto', halving: 'Halving' }[k] || k;
}

const events = {
  id: 'events',
  title: 'Upcoming market events',
  mount(host) {
    this.el = el('div', 'panel hidden');
    host.append(this.el);
  },
  draw(now) {
    const all = store.state?.events || [];
    const done = all.filter((e) => e.ts <= now);        // happened today
    const upcoming = all.filter((e) => e.ts > now);
    if (!upcoming.length && !done.length) { this.el.innerHTML = '<div class="muted">No events loaded.</div>'; return; }
    const [first, ...rest] = upcoming.length ? upcoming : done;
    const cd = fmt.countdown(first.ts, now);
    const p2 = (x) => String(x).padStart(2, '0');
    const live = first.ts <= now;
    const html = `
      <div class="hero-event">
        <span class="kind ${first.kind}" style="padding:4px 9px">${kindLabel(first.kind)}</span>
        <div class="t">${esc(first.title)}</div>
        <div class="when">${fmt.dateEt(first.ts)}</div>
        <div class="cd">${live ? 'Happening now' : `${cd.d}<small>d</small>${p2(cd.h)}<small>h</small>${p2(cd.m)}<small>m</small>${p2(cd.s)}<small>s</small>`}</div>
        ${first.note ? `<div class="note">${esc(first.note)}</div>` : ''}
      </div>
      ${done.slice(0, 2).map((e) => `
        <div class="ev-row"><span class="kind ${e.kind}">${kindLabel(e.kind)}</span>
          <div><div class="t">${esc(e.title)}</div><div class="w">${fmt.dateEt(e.ts)}</div></div>
          <div class="c done">Happened today</div></div>`).join('')}
      ${rest.slice(0, 7 - Math.min(2, done.length)).map((e) => `
        <div class="ev-row"><span class="kind ${e.kind}">${kindLabel(e.kind)}</span>
          <div><div class="t">${esc(e.title)}</div><div class="w">${fmt.dateEt(e.ts)}</div></div>
          <div class="c">${fmt.countdownText(e.ts, now)}</div></div>`).join('')}`;
    if (html !== this._html) { this.el.innerHTML = html; this._html = html; }
  },
};

// ---------- news ----------
const news = {
  id: 'news',
  title: 'Latest crypto news',
  mount(host) {
    this.el = el('div', 'panel hidden');
    host.append(this.el);
  },
  draw(now) {
    const list = (store.state?.news || []).slice(0, 7);
    const html = list.length ? list.map((n) => `
      <div class="news-item"><div class="h">${esc(n.title)}</div>
      <div class="m">${esc(n.source)} · ${fmt.ago(n.ts, now)}</div></div>`).join('') : '<div class="muted">Loading headlines…</div>';
    if (html !== this._html) { this.el.innerHTML = html; this._html = html; }
  },
};

export const PANELS = { bigpicture, orderflow, events, news };
