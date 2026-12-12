// Cycle risk: our own price-based score from 0 (cheap vs history)
// to 1 (hot vs history), with price history coloured by the score.
import { C, SANS, MONO, fmt, fitCanvas, easeOut, clamp, riskColor, roundRect } from '../util.js';
import { store } from '../store.js';

function zone(v) {
  if (v < 0.25) return 'Low risk zone';
  if (v < 0.5) return 'Moderate';
  if (v < 0.75) return 'Elevated';
  return 'High risk zone';
}

export const scene = {
  id: 'risk',
  title: () => 'Bitcoin cycle risk · where price sits vs its own history',
  subtitle: () => 'Our own score: 0 = price far below its long-term averages, 1 = far above. Built from price only (200-day, 200-week and long-term trend).',

  draw(canvas, now, age) {
    const r = store.state?.risk;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!r || r.value == null) { ctx.fillStyle = C.muted; ctx.font = `500 18px ${SANS}`; ctx.fillText('Loading price history…', 30, 50); return; }

    // ----- gauge -----
    const gx = 230; const gy = 236; const rad = 168;
    const segs = 80;
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI + (i / segs) * Math.PI; const a1 = Math.PI + ((i + 1) / segs) * Math.PI + 0.01;
      ctx.beginPath(); ctx.arc(gx, gy, rad, a0, a1); ctx.strokeStyle = riskColor(i / segs); ctx.lineWidth = 26; ctx.stroke();
    }
    ctx.fillStyle = C.dim; ctx.font = `500 14px ${MONO}`; ctx.textAlign = 'center';
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
      const a = Math.PI + t * Math.PI;
      ctx.fillText(t.toFixed(2), gx + Math.cos(a) * (rad + 30), gy + Math.sin(a) * (rad + 30) + 4);
    });
    const v = r.value * easeOut(age / 1600);
    const a = Math.PI + v * Math.PI;
    ctx.strokeStyle = C.text; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(a) * (rad - 28), gy + Math.sin(a) * (rad - 28)); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = C.text; ctx.beginPath(); ctx.arc(gx, gy, 9, 0, 7); ctx.fill();
    ctx.fillStyle = riskColor(r.value); ctx.font = `700 54px ${MONO}`;
    ctx.fillText(v.toFixed(2), gx, gy + 62);
    ctx.fillStyle = C.text; ctx.font = `600 20px ${SANS}`;
    ctx.fillText(zone(r.value), gx, gy + 92);
    ctx.font = `500 15px ${SANS}`; ctx.fillStyle = C.muted;
    const wk = r.weekAgo != null ? `a week ago ${r.weekAgo.toFixed(2)}` : '';
    const mo = r.monthAgo != null ? `a month ago ${r.monthAgo.toFixed(2)}` : '';
    ctx.fillText([wk, mo].filter(Boolean).join('  ·  '), gx, gy + 116);
    ctx.textAlign = 'left';

    // components
    const comps = Object.values(r.components || {});
    comps.forEach((c, i) => {
      const y = gy + 160 + i * 62;
      const x = 34; const bw = 392;
      ctx.fillStyle = C.text; ctx.font = `600 16px ${SANS}`; ctx.fillText(c.label, x, y);
      ctx.fillStyle = C.muted; ctx.font = `500 15px ${MONO}`; ctx.textAlign = 'right';
      ctx.fillText(c.ratio != null ? `${c.ratio.toFixed(2)}x  ·  ${Math.round((c.pct ?? 0) * 100)}th pct` : 'n/a', x + bw, y); ctx.textAlign = 'left';
      ctx.fillStyle = `rgba(${C.rgb.overlay},0.06)`; roundRect(ctx, x, y + 10, bw, 10, 5); ctx.fill();
      const p = clamp((c.pct ?? 0) * easeOut((age - 600 - i * 200) / 900), 0, 1);
      ctx.fillStyle = riskColor(c.pct ?? 0); roundRect(ctx, x, y + 10, Math.max(6, bw * p), 10, 5); ctx.fill();
    });

    // ----- price history coloured by risk -----
    const L = 540; const T = 30; const R = w - 80; const B = h - 52;
    const hist = r.history || [];
    if (hist.length < 2) return;
    const prices = hist.map((x) => x[1]);
    const lMin = Math.log10(Math.min(...prices) * 0.8); const lMax = Math.log10(Math.max(...prices) * 1.4);
    const t0 = hist[0][0]; const t1 = hist[hist.length - 1][0];
    const xOf = (t) => L + ((t - t0) / (t1 - t0)) * (R - L);
    const yOf = (p) => B - ((Math.log10(p) - lMin) / (lMax - lMin)) * (B - T);

    ctx.font = `500 14px ${MONO}`; ctx.textBaseline = 'middle';
    for (const p of [1, 10, 100, 1000, 10000, 100000, 1000000]) {
      const lp = Math.log10(p); if (lp < lMin || lp > lMax) continue;
      const y = Math.round(yOf(p)) + 0.5;
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.fillText(fmt.big(p).replace('.00', ''), R + 10, y);
    }
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
    const y0 = new Date(t0).getUTCFullYear(); const y1 = new Date(t1).getUTCFullYear();
    for (let y = y0 + 1; y <= y1; y++) {
      const x = xOf(Date.UTC(y, 0, 1));
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, B); ctx.stroke();
      if ((y - y0) % 2 === 0 || y1 - y0 < 10) { ctx.fillStyle = C.dim; ctx.fillText(String(y), x, B + 20); }
    }
    ctx.textAlign = 'left';

    const reveal = easeOut((age - 300) / 2600);
    const n = Math.max(2, Math.floor(hist.length * reveal));
    ctx.lineWidth = 2.6;
    for (let i = 1; i < n; i++) {
      ctx.strokeStyle = riskColor(hist[i][2]);
      ctx.beginPath(); ctx.moveTo(xOf(hist[i - 1][0]), yOf(hist[i - 1][1])); ctx.lineTo(xOf(hist[i][0]), yOf(hist[i][1])); ctx.stroke();
    }
    if (reveal >= 1) {
      const last = hist[hist.length - 1];
      const x = xOf(last[0]); const y = yOf(last[1]);
      const pulse = 1 + 0.5 * Math.sin(now / 250);
      ctx.fillStyle = riskColor(last[2]); ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = riskColor(last[2]); ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(x, y, 6 + pulse * 6, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = C.text; ctx.font = `600 15px ${SANS}`; ctx.textAlign = 'right';
      ctx.fillText(`${fmt.usd(last[1])} · risk ${last[2].toFixed(2)}`, x - 14, y - 14); ctx.textAlign = 'left';
    }
    // colour scale
    const sy = T - 16;
    ctx.fillStyle = C.dim; ctx.font = `500 13px ${SANS}`;
    ctx.fillText('cheap', L, sy + 8);
    const sx = L + 40;
    for (let i = 0; i < 100; i++) { ctx.fillStyle = riskColor(i / 100); ctx.fillRect(sx + i * 1.8, sy, 2, 8); }
    ctx.fillStyle = C.dim;
    ctx.fillText('hot', sx + 186, sy + 8);
    ctx.fillText('BTC price, log scale, coloured by the risk score', sx + 230, sy + 8);

    ctx.fillStyle = C.dim; ctx.font = `500 13px ${SANS}`;
    ctx.fillText('Our own model from price data. Not on-chain data and not financial advice.', 34, h - 8);
  },
};
