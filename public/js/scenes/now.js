// Main live chart: 1-minute candles on top of a liquidity heatmap
// (resting limit orders over time), big taker orders as bubbles,
// VWAP, the current order book profile and a CVD strip.
import { C, SANS, MONO, fmt, fitCanvas, niceStep, lerp } from '../util.js';
import { store } from '../store.js';

// Quiet steel-blue for normal liquidity; warm colours only for real walls,
// so the candles stay the brightest thing on the chart.
const STOPS = C.heat;
const LUT = (() => {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
    const a = STOPS[k]; const b = STOPS[k + 1];
    const f = (t - a[0]) / (b[0] - a[0]);
    lut[i * 4] = lerp(a[1], b[1], f);
    lut[i * 4 + 1] = lerp(a[2], b[2], f);
    lut[i * 4 + 2] = lerp(a[3], b[3], f);
    lut[i * 4 + 3] = lerp(a[4], b[4], f) * 255;
  }
  return lut;
})();

let heatImg = null;
const heatBuf = { cv: null, img: null };
let builtVersion = -1;
let view = { lo: null, hi: null };

function buildHeat(windowStart) {
  const cols = store.heat.filter((c) => c.t >= windowStart - 20000);
  if (cols.length < 2) { heatImg = null; return; }
  const bin = store.state.heat.binUsd || 10;
  let lo = Infinity; let hi = -Infinity;
  for (const c of cols) { lo = Math.min(lo, c.base); hi = Math.max(hi, c.base + c.bins.length * bin); }
  const W = cols.length;
  const H = Math.max(1, Math.round((hi - lo) / bin));
  if (H > 4000) { heatImg = null; return; }

  const sample = [];
  for (let i = 0; i < cols.length; i += 3) for (const v of cols[i].bins) if (v > 0) sample.push(v);
  sample.sort((a, b) => a - b);
  const p97 = sample.length ? sample[Math.floor(sample.length * 0.99)] : 1;
  const floor = sample.length ? sample[Math.floor(sample.length * 0.6)] : 0;

  // One canvas and one pixel buffer, reused for the whole run (a 24/7 stream
  // must not allocate a new image every 30 seconds). They only ever grow.
  if (!heatBuf.cv) heatBuf.cv = document.createElement('canvas');
  const cv = heatBuf.cv;
  if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W + 40); cv.height = Math.max(cv.height, H + 60); heatBuf.img = null; }
  const cx = cv.getContext('2d', { willReadFrequently: false });
  if (!heatBuf.img || heatBuf.img.width !== W || heatBuf.img.height !== H) heatBuf.img = cx.createImageData(W, H);
  const img = heatBuf.img;
  img.data.fill(0);
  cx.clearRect(0, 0, cv.width, cv.height);
  const d = img.data;
  cols.forEach((c, x) => {
    for (let j = 0; j < c.bins.length; j++) {
      const v = c.bins[j];
      if (v <= 0) continue;
      const row = Math.round((hi - (c.base + (j + 1) * bin)) / bin);
      if (row < 0 || row >= H) continue;
      const t = Math.pow(Math.min(1, Math.max(0, (v - floor) / Math.max(1e-9, p97 - floor))), 0.8);
      if (t <= 0) continue;
      const li = Math.round(t * 255) * 4;
      const o = (row * W + x) * 4;
      d[o] = LUT[li]; d[o + 1] = LUT[li + 1]; d[o + 2] = LUT[li + 2]; d[o + 3] = LUT[li + 3];
    }
  });
  cx.putImageData(img, 0, 0);
  const dt = (cols[cols.length - 1].t - cols[0].t) / Math.max(1, cols.length - 1);
  heatImg = { canvas: cv, w: W, h: H, t0: cols[0].t, dt, top: hi, bottom: lo, last: cols[cols.length - 1], p97, bin };
}

export const scene = {
  id: 'now',
  title: () => `${store.config?.displayPair || 'BTC/USDT'} · 5 minute · live liquidity heatmap`,
  subtitle: () => 'Binance spot. Blue bands = limit orders waiting to be filled, gold = big walls. Circles = big market orders of $100K or more.',

  draw(canvas, now) {
    const s = store.state;
    if (!s) return;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const nc = store.config?.nowChart || {};
    const minutes = nc.chartMinutes || nc.candleMinutes || 480;
    const tf = nc.candleTf || '5m';
    const tfMs = tf === '1m' ? 60000 : tf === '15m' ? 900000 : 300000;
    const slots = minutes / (tfMs / 60000);       // candles in the window
    const GAP_SLOTS = 3;                          // empty space between the last candle and the order book
    const L = 16; const R = 86; const T = 12; const B = 28;
    const cvdH = 104; const gap = 10;
    const plotR = w - R;
    const profileW = 120;
    const xNowPos = plotR - profileW;
    const mainTop = T; const mainBot = h - B - cvdH - gap;
    const cvdTop = mainBot + gap; const cvdBot = h - B;

    const tStart = now - minutes * 60000;
    const tEnd = now + GAP_SLOTS * tfMs;
    const xOf = (t) => L + ((t - tStart) / (tEnd - tStart)) * (xNowPos - L);
    const xLive = xOf(now);

    if (store.heatVersion !== builtVersion) { buildHeat(tStart); builtVersion = store.heatVersion; }

    const candles = (s.candles[tf] || s.candles['1m'] || []).filter((c) => c[0] >= tStart - tfMs);
    if (!candles.length) {
      ctx.fillStyle = C.muted; ctx.font = `500 18px ${SANS}`;
      ctx.fillText('Waiting for live candles…', L + 20, mainTop + 40);
      return;
    }
    let lo = Infinity; let hi = -Infinity;
    for (const c of candles) { lo = Math.min(lo, c[3]); hi = Math.max(hi, c[2]); }
    const pad = Math.max((hi - lo) * 0.12, lo * 0.0015);
    const tLo = lo - pad; const tHi = hi + pad;
    if (view.lo == null || Math.abs(view.lo - tLo) / tLo > 0.05) { view.lo = tLo; view.hi = tHi; }
    view.lo = lerp(view.lo, tLo, 0.06); view.hi = lerp(view.hi, tHi, 0.06);
    const yOf = (p) => mainTop + ((view.hi - p) / (view.hi - view.lo)) * (mainBot - mainTop);

    // frame
    ctx.fillStyle = C.plotBg;
    ctx.fillRect(L, mainTop, plotR - L, mainBot - mainTop);

    // heatmap
    ctx.save();
    ctx.beginPath(); ctx.rect(L, mainTop, xNowPos - L, mainBot - mainTop); ctx.clip();
    if (heatImg) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const x0 = xOf(heatImg.t0);
      const x1 = xOf(heatImg.t0 + heatImg.dt * heatImg.w);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(heatImg.canvas, 0, 0, heatImg.w, heatImg.h, x0, yOf(heatImg.top), x1 - x0, yOf(heatImg.bottom) - yOf(heatImg.top));
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // grid + price axis
    const step = niceStep(view.hi - view.lo, 7);
    ctx.font = `500 15px ${MONO}`;
    ctx.textBaseline = 'middle';
    for (let p = Math.ceil(view.lo / step) * step; p <= view.hi; p += step) {
      const y = Math.round(yOf(p)) + 0.5;
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(plotR, y); ctx.stroke();
      ctx.fillStyle = C.muted;
      ctx.fillText(fmt.num(p, step < 1 ? 2 : 0), plotR + 10, y);
    }
    // time axis
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    const tz = store.config?.displayTimeZoneLabel || '';
    const tickMs = minutes > 240 ? 3600000 : 900000;
    for (let t = Math.ceil(tStart / tickMs) * tickMs; t < now; t += tickMs) {
      const x = Math.round(xOf(t)) + 0.5;
      ctx.strokeStyle = C.grid;
      ctx.beginPath(); ctx.moveTo(x, mainTop); ctx.lineTo(x, cvdBot); ctx.stroke();
      ctx.fillStyle = C.dim;
      ctx.fillText(fmt.time(t), x, h - 8);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = C.dim;
    ctx.fillText(tz, plotR + 10, h - 8);

    // order book profile right of "now"
    if (heatImg?.last) {
      const col = heatImg.last; const bin = heatImg.bin;
      const maxQ = Math.max(...col.bins, 0.0001);
      const mid = s.book?.mid || candles[candles.length - 1][4];
      for (let j = 0; j < col.bins.length; j++) {
        const q = col.bins[j];
        if (q <= 0) continue;
        const pLo = col.base + j * bin;
        if (pLo + bin < view.lo || pLo > view.hi) continue;
        const y0 = yOf(pLo + bin); const y1 = yOf(pLo);
        const len = Math.sqrt(q / maxQ) * (profileW - 14);
        ctx.fillStyle = pLo >= mid ? `rgba(${C.rgb.down},0.55)` : `rgba(${C.rgb.up},0.5)`;
        ctx.fillRect(xNowPos + 6, y0, len, Math.max(1, y1 - y0 - 0.5));
      }
      ctx.fillStyle = `rgba(${C.rgb.bg},0.8)`; ctx.fillRect(xNowPos + 2, mainTop + 3, profileW - 6, 18);
      ctx.fillStyle = C.muted; ctx.font = `600 12px ${SANS}`;
      ctx.fillText('ORDER BOOK NOW', xNowPos + 8, mainTop + 15);
    }
    ctx.strokeStyle = C.line2; ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(xNowPos + 0.5, mainTop); ctx.lineTo(xNowPos + 0.5, cvdBot); ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.beginPath(); ctx.rect(L, mainTop, xNowPos - L, mainBot - mainTop); ctx.clip();

    // big taker orders (drawn first, so candles sit on top)
    const trades = (s.flow?.bigTrades || []).filter((b) => b.t >= tStart);
    for (const b of trades) {
      const x = xOf(b.t); const y = yOf(b.price);
      const r = Math.min(22, 4 + Math.sqrt(b.usd / 100000) * 3.6);
      const age = (now - b.t) / 1000;
      ctx.fillStyle = b.side === 'buy' ? `rgba(${C.rgb.up},0.12)` : `rgba(${C.rgb.down},0.13)`;
      ctx.strokeStyle = b.side === 'buy' ? `rgba(${C.rgb.up},0.7)` : `rgba(${C.rgb.down},0.7)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (age < 4) {
        ctx.globalAlpha = 1 - age / 4;
        ctx.beginPath(); ctx.arc(x, y, r + age * 12, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // candles: dark outline first, then bright bodies, so they pop off the heatmap
    const cw = Math.max(3, ((xNowPos - L) / (slots + GAP_SLOTS)) * 0.68);
    const UP = C.up; const DOWN = C.down;
    for (const pass of [0, 1]) {
      for (const c of candles) {
        const x = Math.round(xOf(c[0] + tfMs / 2));
        const up = c[4] >= c[1];
        const yo = yOf(c[1]); const yc = yOf(c[4]);
        const top = Math.min(yo, yc); const bh = Math.max(1.5, Math.abs(yc - yo));
        if (pass === 0) {
          ctx.strokeStyle = `rgba(${C.rgb.bg},0.9)`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(x + 0.5, yOf(c[2]) - 1); ctx.lineTo(x + 0.5, yOf(c[3]) + 1); ctx.stroke();
          ctx.fillStyle = `rgba(${C.rgb.bg},0.9)`;
          ctx.fillRect(Math.round(x - cw / 2) - 1, top - 1, Math.round(cw) + 2, bh + 2);
        } else {
          ctx.strokeStyle = up ? UP : DOWN; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(x + 0.5, yOf(c[2])); ctx.lineTo(x + 0.5, yOf(c[3])); ctx.stroke();
          ctx.fillStyle = up ? UP : DOWN;
          ctx.fillRect(Math.round(x - cw / 2), top, Math.round(cw), bh);
        }
      }
    }

    // VWAP over the window
    let pv = 0; let vv = 0;
    ctx.beginPath();
    candles.forEach((c, i) => {
      const tp = (c[2] + c[3] + c[4]) / 3;
      pv += tp * c[5]; vv += c[5];
      const x = xOf(c[0] + tfMs / 2); const y = yOf(pv / vv);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = `rgba(${C.rgb.vwap},0.9)`; ctx.lineWidth = 1.6; ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
    const vwap = vv ? pv / vv : null;

    // $1M+ labels last, on top of everything
    for (const b of trades) {
      if (b.usd < 1e6) continue;
      const r = Math.min(22, 4 + Math.sqrt(b.usd / 100000) * 3.6);
      ctx.fillStyle = C.text; ctx.font = `600 13px ${MONO}`; ctx.textAlign = 'center';
      ctx.fillText(fmt.big(b.usd), xOf(b.t), yOf(b.price) - r - 5);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    // last price line + tag
    const last = candles[candles.length - 1];
    const price = s.ticker?.price || last[4];
    const yP = yOf(price);
    const upNow = last[4] >= last[1];
    ctx.strokeStyle = upNow ? C.up : C.down;
    ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, Math.round(yP) + 0.5); ctx.lineTo(plotR, Math.round(yP) + 0.5); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = upNow ? C.up : C.down;
    ctx.fillRect(plotR + 2, yP - 13, R - 4, 26);
    ctx.fillStyle = C.bg; ctx.font = `700 15px ${MONO}`; ctx.textBaseline = 'middle';
    ctx.fillText(fmt.num(price, price > 1000 ? 1 : 2), plotR + 7, yP);
    if (vwap) {
      const yv = yOf(vwap);
      if (Math.abs(yv - yP) > 24 && yv > mainTop && yv < mainBot) {
        ctx.fillStyle = `rgba(${C.rgb.vwap},0.9)`; ctx.fillRect(plotR + 2, yv - 10, R - 4, 20);
        ctx.fillStyle = C.bg; ctx.font = `600 13px ${MONO}`;
        ctx.fillText('VWAP', plotR + 7, yv);
      }
    }
    ctx.textBaseline = 'alphabetic';

    // CVD strip
    ctx.fillStyle = C.plotBg;
    ctx.fillRect(L, cvdTop, plotR - L, cvdBot - cvdTop);
    const groups = new Map();
    for (const c of s.flow?.cvd || []) {
      if (c[0] < tStart) continue;
      const k = Math.floor(c[0] / tfMs) * tfMs;
      groups.set(k, (groups.get(k) || 0) + c[1]);
    }
    const cvd = [...groups.entries()].sort((a, b) => a[0] - b[0]);
    if (cvd.length) {
      const maxAbs = Math.max(...cvd.map((c) => Math.abs(c[1])), 1);
      const mid = (cvdTop + cvdBot) / 2;
      const half = (cvdBot - cvdTop) / 2 - 8;
      for (const c of cvd) {
        const x = xOf(c[0] + tfMs / 2);
        const bh = (c[1] / maxAbs) * half;
        ctx.fillStyle = c[1] >= 0 ? `rgba(${C.rgb.up},0.55)` : `rgba(${C.rgb.down},0.55)`;
        ctx.fillRect(Math.round(x - cw / 2), bh >= 0 ? mid - bh : mid, Math.round(cw), Math.abs(bh));
      }
      let cum = 0; const pts = cvd.map((c) => { cum += c[1]; return [xOf(c[0] + tfMs / 2), cum]; });
      const cmax = Math.max(...pts.map((p) => Math.abs(p[1])), 1);
      ctx.beginPath();
      pts.forEach(([x, v], i) => { const y = mid - (v / cmax) * half; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.strokeStyle = C.amber; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = `500 13px ${SANS}`;
      ctx.fillText('BUY vs SELL PRESSURE (CVD)  ·  bar up = more market buying in that candle, bar down = more selling  ·  line = running total', L + 8, cvdTop + 14);
      ctx.fillStyle = cum >= 0 ? C.up : C.down; ctx.font = `600 15px ${MONO}`; ctx.textBaseline = 'middle';
      ctx.fillText(fmt.big(cum).replace('$-', '-$'), plotR + 7, mid);
      ctx.textBaseline = 'alphabetic';
    }

    // legend
    ctx.font = `500 14px ${SANS}`;
    const items = [['heat', 'Limit orders waiting (brighter = bigger)'], ['bubble', 'Big market orders ≥ $100K'], ['vwap', 'VWAP']];
    let lx = L + 10; const ly = mainTop + 22;
    ctx.fillStyle = `rgba(${C.rgb.bg},0.78)`; ctx.fillRect(L + 4, mainTop + 4, 660, 28);
    for (const [k, label] of items) {
      if (k === 'heat') {
        const g = ctx.createLinearGradient(lx, 0, lx + 26, 0);
        g.addColorStop(0, 'rgb(40,72,104)'); g.addColorStop(0.6, 'rgb(70,104,138)'); g.addColorStop(1, 'rgb(236,176,96)');
        ctx.fillStyle = g; ctx.fillRect(lx, ly - 8, 26, 9);
        lx += 32;
      } else if (k === 'bubble') {
        ctx.strokeStyle = C.up; ctx.beginPath(); ctx.arc(lx + 5, ly - 4, 5, 0, 7); ctx.stroke();
        ctx.strokeStyle = C.down; ctx.beginPath(); ctx.arc(lx + 17, ly - 4, 5, 0, 7); ctx.stroke();
        lx += 28;
      } else {
        ctx.strokeStyle = 'rgb(255,214,120)'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(lx, ly - 4); ctx.lineTo(lx + 22, ly - 4); ctx.stroke(); ctx.setLineDash([]);
        lx += 28;
      }
      ctx.fillStyle = C.muted; ctx.fillText(label, lx, ly);
      lx += ctx.measureText(label).width + 18;
    }
  },
};
