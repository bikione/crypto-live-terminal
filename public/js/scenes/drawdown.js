// Bear markets compared: drop from each cycle top, day by day.
// The current one is drawn as a filled "pit".
import { C, SANS, MONO, fmt, fitCanvas, easeInOut, clamp, roundRect } from '../util.js';
import { store } from '../store.js';

// same colours as the matching cycle on the cycles scene
const PAST = ['#8a7f6c', '#c9a66b', '#4fb3a0', '#e6d6b2', '#9d8cff'];

export const scene = {
  id: 'drawdown',
  title: () => 'Bear markets compared · drop from each cycle top',
  subtitle: () => 'Every line starts at an all-time high (day 0) and shows how far price fell, and how long it took to bottom.',

  draw(canvas, now, age) {
    const cy = store.state?.cycles;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!cy?.bears?.length) { ctx.fillStyle = C.muted; ctx.font = `500 18px ${SANS}`; ctx.fillText('Price is near its all-time high, so there is no bear market to compare.', 30, 50); return; }

    const cardW = 330;
    const L = 70; const T = 34; const R = w - cardW - 34; const B = h - 44;
    const maxDay = Math.min(900, Math.max(...cy.bears.map((b) => b.points[b.points.length - 1][0])) + 20);
    const yMin = -95;
    const xOf = (d) => L + (d / maxDay) * (R - L);
    const yOf = (p) => T + (p / yMin) * (B - T);

    ctx.font = `500 15px ${MONO}`; ctx.textBaseline = 'middle';
    for (let p = 0; p >= -90; p -= 10) {
      const y = Math.round(yOf(p)) + 0.5;
      ctx.strokeStyle = p === 0 ? C.gridStrong : C.grid;
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.fillText(p + '%', L - 10, y);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (let d = 0; d <= maxDay; d += 90) {
      const x = Math.round(xOf(d)) + 0.5;
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, B); ctx.stroke();
      ctx.fillStyle = C.dim; ctx.font = `500 14px ${MONO}`; ctx.fillText(`day ${d}`, x, B + 20);
    }
    ctx.textAlign = 'left';

    const reveal = easeInOut(age / 2800);
    const curReveal = easeInOut((age - 2200) / 1500);
    const past = cy.bears.filter((b) => !b.current);
    const cur = cy.bears.find((b) => b.current);

    ctx.save(); ctx.beginPath(); ctx.rect(L, T - 4, R - L, B - T + 8); ctx.clip();
    past.forEach((b, i) => {
      b._col = PAST[i % PAST.length];
      const pts = b.points.filter((p) => p[0] <= maxDay * reveal);
      if (pts.length < 2) return;
      ctx.beginPath(); pts.forEach(([d, v], k) => (k ? ctx.lineTo(xOf(d) + 3, yOf(v) + 4) : ctx.moveTo(xOf(d) + 3, yOf(v) + 4)));
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); pts.forEach(([d, v], k) => (k ? ctx.lineTo(xOf(d), yOf(v)) : ctx.moveTo(xOf(d), yOf(v))));
      ctx.strokeStyle = b._col; ctx.lineWidth = 2.2; ctx.stroke();
      if (b.bottomDay <= maxDay * reveal) {
        const x = xOf(b.bottomDay); const y = yOf(b.bottomPct);
        ctx.fillStyle = b._col; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
        ctx.font = `700 18px ${SANS}`;
        const label = `${b.label} ${Math.round(b.bottomPct)}%`;
        const tw = ctx.measureText(label).width;
        const lx = x + 10; const ly = y + 6 + (i % 2 ? 22 : 0);
        ctx.fillStyle = 'rgba(11,10,8,0.82)'; roundRect(ctx, lx - 6, ly - 18, tw + 12, 25, 5); ctx.fill();
        ctx.fillStyle = b._col; ctx.fillText(label, lx, ly);
      }
    });

    if (cur && curReveal > 0) {
      const lastDay = cur.points[cur.points.length - 1][0];
      const pts = cur.points.filter((p) => p[0] <= lastDay * curReveal);
      if (pts.length > 1) {
        ctx.beginPath(); ctx.moveTo(xOf(0), yOf(0));
        pts.forEach(([d, v]) => ctx.lineTo(xOf(d), yOf(v)));
        ctx.lineTo(xOf(pts[pts.length - 1][0]), yOf(0)); ctx.closePath();
        const g = ctx.createLinearGradient(0, T, 0, B);
        g.addColorStop(0, 'rgba(255,106,43,0.05)'); g.addColorStop(1, 'rgba(255,106,43,0.42)');
        ctx.fillStyle = g; ctx.fill();
        ctx.beginPath(); pts.forEach(([d, v], k) => (k ? ctx.lineTo(xOf(d), yOf(v)) : ctx.moveTo(xOf(d), yOf(v))));
        ctx.shadowColor = 'rgba(255,106,43,0.8)'; ctx.shadowBlur = 12;
        ctx.strokeStyle = C.ember; ctx.lineWidth = 4; ctx.stroke(); ctx.shadowBlur = 0;
      }
    }
    ctx.restore();

    if (cur && curReveal >= 1) {
      const head = cur.points[cur.points.length - 1];
      const x = xOf(head[0]); const y = yOf(head[1]);
      const pulse = 1 + 0.5 * Math.sin(now / 250);
      ctx.fillStyle = C.ember; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,106,43,0.6)'; ctx.beginPath(); ctx.arc(x, y, 6 + pulse * 6, 0, 7); ctx.stroke();
      const lowPt = cur.points.reduce((a, b) => (b[1] < a[1] ? b : a));
      const label = `Now ${head[1].toFixed(1)}% · day ${head[0]} · worst so far ${lowPt[1].toFixed(1)}%`;
      ctx.font = `700 16px ${SANS}`;
      const tw = ctx.measureText(label).width;
      const lx = clamp(x + 14, L, R - tw - 16); const ly = y - 22;
      ctx.fillStyle = 'rgba(11,10,8,0.85)'; roundRect(ctx, lx - 8, ly - 16, tw + 16, 24, 5); ctx.fill();
      ctx.fillStyle = C.amber; ctx.fillText(label, lx, ly);
    }

    // legend
    let lx = L + 4; const ly = 14;
    ctx.font = `600 15px ${SANS}`;
    for (const b of cy.bears) {
      const col = b.current ? C.ember : b._col || C.muted;
      ctx.fillStyle = col; ctx.fillRect(lx, ly - 4, 18, b.current ? 4 : 3);
      const label = b.label + (b.current ? ' (now)' : '');
      ctx.fillText(label, lx + 24, ly + 1);
      lx += ctx.measureText(label).width + 46;
    }

    // side card
    const cx = w - cardW - 14; const top = 10;
    ctx.fillStyle = 'rgba(255,255,255,0.025)'; roundRect(ctx, cx, top, cardW, h - 30, 12); ctx.fill();
    ctx.strokeStyle = C.line; ctx.stroke();
    ctx.fillStyle = C.muted; ctx.font = `600 14px ${SANS}`;
    ctx.fillText('FROM THE ALL-TIME HIGH', cx + 18, top + 30);
    ctx.fillStyle = cy.fromAthPct < 0 ? C.down : C.up; ctx.font = `700 34px ${MONO}`;
    ctx.fillText(fmt.pct(cy.fromAthPct, 1), cx + 18, top + 72);
    ctx.fillStyle = C.dim; ctx.font = `500 14px ${SANS}`;
    ctx.fillText(`ATH ${fmt.usd(cy.ath)} on ${cy.athDate} · ${cy.daysSinceAth} days ago`, cx + 18, top + 94);

    ctx.fillStyle = C.muted; ctx.font = `600 14px ${SANS}`;
    ctx.fillText('PAST BEAR MARKETS', cx + 18, top + 136);
    past.forEach((b, i) => {
      const y = top + 168 + i * 50;
      ctx.fillStyle = b._col; ctx.font = `600 17px ${SANS}`; ctx.fillText(b.label, cx + 18, y);
      ctx.fillStyle = C.dim; ctx.font = `500 14px ${SANS}`; ctx.fillText(`top ${fmt.usd(b.peakPrice)} · bottom on day ${b.bottomDay}`, cx + 18, y + 18);
      ctx.fillStyle = C.down; ctx.font = `700 17px ${MONO}`; ctx.textAlign = 'right';
      ctx.fillText(b.bottomPct + '%', cx + cardW - 18, y); ctx.textAlign = 'left';
    });
    if (past.length) {
      const avgDay = Math.round(past.reduce((a, b) => a + b.bottomDay, 0) / past.length);
      const avgDrop = (past.reduce((a, b) => a + b.bottomPct, 0) / past.length).toFixed(0);
      const y = h - 70;
      ctx.fillStyle = C.text; ctx.font = `500 16px ${SANS}`;
      ctx.fillText(`Average past bear: ${avgDrop}% over ${avgDay} days.`, cx + 18, y);
      ctx.fillStyle = C.dim; ctx.font = `500 14px ${SANS}`;
      ctx.fillText('History, not a forecast.', cx + 18, y + 20);
    }
  },
};
