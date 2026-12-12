// Whole-market heatmap: top 50 coins as tiles, sized by market cap,
// coloured by 24h change.
import { C, SANS, MONO, fmt, fitCanvas, changeColor, roundRect, clamp, easeOut } from '../util.js';
import { store } from '../store.js';

function squarify(values, x, y, w, h) {
  const out = [];
  let row = [];
  const worst = (r, len) => {
    const s = r.reduce((a, b) => a + b, 0);
    const mx = Math.max(...r); const mn = Math.min(...r);
    return Math.max((len * len * mx) / (s * s), (s * s) / (len * len * mn));
  };
  const layout = () => {
    const s = row.reduce((a, b) => a + b, 0);
    if (w >= h) {
      const cw = s / h; let yy = y;
      for (const v of row) { const rh = v / cw; out.push([x, yy, cw, rh]); yy += rh; }
      x += cw; w -= cw;
    } else {
      const rh = s / w; let xx = x;
      for (const v of row) { const rw = v / rh; out.push([xx, y, rw, rh]); xx += rw; }
      y += rh; h -= rh;
    }
    row = [];
  };
  let i = 0;
  while (i < values.length) {
    const len = Math.min(w, h);
    const v = values[i];
    if (!row.length || worst([...row, v], len) <= worst(row, len)) { row.push(v); i++; } else layout();
  }
  if (row.length) layout();
  return out;
}

export const scene = {
  id: 'market',
  title: () => 'Crypto market heatmap · top 50 coins',
  subtitle: () => 'Tile size = market cap (scaled so smaller coins stay readable). Colour = price change in the last 24 hours. Stablecoins and wrapped tokens left out.',

  draw(canvas, now, age) {
    const m = store.state?.market;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!m?.coins?.length) {
      ctx.fillStyle = C.muted; ctx.font = `500 18px ${SANS}`; ctx.fillText('Loading market data…', 30, 50); return;
    }
    const L = 16; const T = 6; const R = w - 16;
    const headH = 52;

    // header stats
    const g = m.global || {};
    const upCount = m.coins.filter((c) => c.chg24 >= 0).length;
    const stats = [
      ['Total market cap', fmt.big(g.totalMcap), g.mcapChg24],
      ['24h volume', fmt.big(g.totalVol), null],
      ['BTC dominance', g.btcDom != null ? g.btcDom.toFixed(1) + '%' : '--', null],
      ['ETH dominance', g.ethDom != null ? g.ethDom.toFixed(1) + '%' : '--', null],
    ];
    let x = L;
    for (const [label, val, chg] of stats) {
      ctx.fillStyle = C.dim; ctx.font = `500 13px ${SANS}`;
      ctx.fillText(label.toUpperCase(), x, T + 14);
      ctx.fillStyle = C.text; ctx.font = `600 25px ${MONO}`;
      ctx.fillText(val, x, T + 40);
      let wv = ctx.measureText(val).width;
      if (chg != null) {
        ctx.fillStyle = chg >= 0 ? C.up : C.down; ctx.font = `600 16px ${MONO}`;
        ctx.fillText(fmt.pct(chg, 1), x + wv + 8, T + 40);
        wv += 70;
      }
      x += Math.max(170, wv + 40);
    }
    // breadth bar
    const bw = 300; const bx = R - bw;
    ctx.fillStyle = C.dim; ctx.font = `500 13px ${SANS}`;
    ctx.fillText(`BREADTH · ${upCount} OF ${m.coins.length} UP TODAY`, bx, T + 14);
    const frac = upCount / m.coins.length;
    ctx.fillStyle = `rgba(${C.rgb.up},0.8)`; roundRect(ctx, bx, T + 26, bw * frac, 14, 3); ctx.fill();
    ctx.fillStyle = `rgba(${C.rgb.down},0.8)`; roundRect(ctx, bx + bw * frac + 2, T + 26, Math.max(0, bw * (1 - frac) - 2), 14, 3); ctx.fill();

    // tiles
    const top = T + headH + 8; const bottom = h - 24;
    const coins = m.coins.slice().sort((a, b) => b.mcap - a.mcap);
    const weights = coins.map((c) => Math.pow(c.mcap, 0.72));
    const total = weights.reduce((a, b) => a + b, 0);
    const areas = weights.map((v) => (v / total) * (R - L) * (bottom - top));
    const rects = squarify(areas, L, top, R - L, bottom - top);

    rects.forEach(([rx, ry, rw, rh], i) => {
      const c = coins[i];
      const appear = easeOut((age - i * 28) / 500);
      if (appear <= 0) return;
      const gap = 2;
      const cx = rx + rw / 2; const cy = ry + rh / 2;
      const sw = (rw - gap * 2) * (0.85 + 0.15 * appear); const sh = (rh - gap * 2) * (0.85 + 0.15 * appear);
      ctx.globalAlpha = appear;
      ctx.fillStyle = changeColor(c.chg24, 8);
      roundRect(ctx, cx - sw / 2, cy - sh / 2, sw, sh, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      if (rw > 44 && rh > 30) {
        const fs = clamp(Math.min(rw / 3.4, rh / 2.9), 13, 60);
        ctx.fillStyle = C.onTile; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `700 ${fs}px ${SANS}`;
        const showPrice = rh > fs * 3.2 && rw > 90;
        const yS = cy - (showPrice ? fs * 0.75 : fs * 0.35);
        ctx.fillText(c.sym, cx, yS);
        ctx.font = `600 ${Math.max(10, fs * 0.46)}px ${MONO}`;
        ctx.fillStyle = `rgba(${C.rgb.onTile},0.9)`;
        ctx.fillText(fmt.pct(c.chg24, 1), cx, yS + fs * 0.78);
        if (showPrice) {
          ctx.font = `500 ${Math.max(10, fs * 0.36)}px ${MONO}`;
          ctx.fillStyle = `rgba(${C.rgb.onTile},0.7)`;
          ctx.fillText(fmt.coinPrice(c.price), cx, yS + fs * 1.35);
        }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      }
      ctx.globalAlpha = 1;
    });

    // scale + credit
    ctx.font = `500 13px ${SANS}`; ctx.fillStyle = C.dim;
    ctx.fillText('Data: CoinGecko', R - 92, h - 7);
    const sy = h - 16;
    ctx.fillText('-8%', L, h - 7);
    [-8, -4, 0, 4, 8].forEach((v, k) => {
      ctx.fillStyle = changeColor(v, 8); ctx.fillRect(L + 30 + k * 36, sy, 34, 10);
    });
    ctx.fillStyle = C.dim;
    ctx.fillText('+8% or more', L + 30 + 5 * 36 + 6, h - 7);
  },
};
