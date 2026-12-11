// Monthly returns as heatmap tiles (year x month) that flip in row by row.
import { C, SANS, MONO, fitCanvas, easeOut, changeColor, roundRect } from '../util.js';
import { store } from '../store.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const scene = {
  id: 'monthly',
  title: () => 'Bitcoin monthly returns · every month since 2013',
  subtitle: () => 'Each tile is one month, from the previous month\'s close. The bottom row is the average for that calendar month.',

  draw(canvas, now, age) {
    const m = store.state?.monthly;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!m?.years?.length) { ctx.fillStyle = C.muted; ctx.font = `500 18px ${SANS}`; ctx.fillText('Loading price history…', 30, 50); return; }

    const years = m.years;
    const L = 74; const T = 30; const R = w - 16; const B = h - 14;
    const cols = 13; // 12 months + year
    const rows = years.length + 1;
    const cw = (R - L) / cols; const rh = Math.min(42, (B - T) / rows);
    const nowD = new Date();
    const curY = nowD.getUTCFullYear(); const curM = nowD.getUTCMonth();

    ctx.font = `600 13px ${SANS}`; ctx.textAlign = 'center'; ctx.fillStyle = C.muted;
    MONTHS.forEach((mo, i) => ctx.fillText(mo, L + cw * i + cw / 2, T - 10));
    ctx.fillText('Year', L + cw * 12 + cw / 2, T - 10);

    const draw = (row, col, value, label, isYear) => {
      const delay = row * 55 + col * 18;
      const p = easeOut((age - delay) / 420);
      if (p <= 0) return;
      const x = L + col * cw + 2; const y = T + row * rh + 2;
      const tw = cw - 4; const th = rh - 4;
      const sy = th * p;
      ctx.fillStyle = value == null ? 'rgba(255,255,255,0.03)' : changeColor(value, isYear ? 120 : 25);
      roundRect(ctx, x, y + (th - sy) / 2, tw, sy, 4); ctx.fill();
      if (p > 0.7 && value != null) {
        ctx.fillStyle = '#fff7ea'; ctx.font = `${isYear ? 700 : 600} ${isYear ? 14 : 13}px ${MONO}`;
        ctx.fillText(label, x + tw / 2, y + th / 2 + 5);
      }
    };

    years.forEach((yr, r) => {
      ctx.fillStyle = yr === curY ? C.amber : C.muted; ctx.font = `600 14px ${MONO}`; ctx.textAlign = 'right';
      ctx.fillText(String(yr), L - 12, T + r * rh + rh / 2 + 5);
      ctx.textAlign = 'center';
      for (let c = 0; c < 12; c++) {
        const v = m.grid[yr]?.[c];
        draw(r, c, v, v == null ? '' : Math.round(v) === 0 ? '0%' : (v > 0 ? '+' : '') + v.toFixed(0) + '%');
      }
      const yv = m.yearly?.[yr];
      draw(r, 12, yv ?? null, yv == null ? '' : (yv > 0 ? '+' : '') + yv + '%', true);
    });
    const ar = years.length;
    ctx.fillStyle = C.text; ctx.font = `600 13px ${SANS}`; ctx.textAlign = 'right';
    ctx.fillText('Average', L - 12, T + ar * rh + rh / 2 + 5);
    ctx.textAlign = 'center';
    m.avg.forEach((v, c) => draw(ar, c, v, v == null ? '' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'));

    // highlight the running month
    const r = years.indexOf(curY);
    if (r >= 0 && age > 1500) {
      const x = L + curM * cw + 1; const y = T + r * rh + 1;
      ctx.strokeStyle = C.amber; ctx.lineWidth = 2;
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now / 300);
      roundRect(ctx, x, y, cw - 2, rh - 2, 5); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // divider before average row
    ctx.strokeStyle = C.line2; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, T + ar * rh); ctx.lineTo(R, T + ar * rh); ctx.stroke();
    ctx.textAlign = 'left';
  },
};
