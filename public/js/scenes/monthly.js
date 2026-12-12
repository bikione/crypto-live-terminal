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

    ctx.font = `600 15px ${SANS}`; ctx.textAlign = 'center'; ctx.fillStyle = C.muted;
    MONTHS.forEach((mo, i) => ctx.fillText(mo, L + cw * i + cw / 2, T - 10));
    ctx.fillText('Year', L + cw * 12 + cw / 2, T - 10);

    const draw = (row, col, value, label, isYear) => {
      const delay = row * 55 + col * 18;
      const p = easeOut((age - delay) / 420);
      if (p <= 0) return;
      const x = L + col * cw + 2; const y = T + row * rh + 2;
      const tw = cw - 4; const th = rh - 4;
      const sy = th * p;
      ctx.fillStyle = value == null ? `rgba(${C.rgb.overlay},0.03)` : changeColor(value, isYear ? 120 : 25);
      roundRect(ctx, x, y + (th - sy) / 2, tw, sy, 4); ctx.fill();
      if (p > 0.7 && value != null) {
        ctx.fillStyle = C.onTile; ctx.font = `${isYear ? 700 : 600} ${isYear ? 16 : 15}px ${MONO}`;
        ctx.fillText(label, x + tw / 2, y + th / 2 + 5);
      }
    };

    years.forEach((yr, r) => {
      ctx.fillStyle = yr === curY ? C.amber : C.muted; ctx.font = `600 16px ${MONO}`; ctx.textAlign = 'right';
      ctx.fillText(String(yr), L - 12, T + r * rh + rh / 2 + 5);
      ctx.textAlign = 'center';
      for (let c = 0; c < 12; c++) {
        if (yr === curY && c === curM && age > 1500) continue;
        const v = m.grid[yr]?.[c];
        draw(r, c, v, v == null ? '' : Math.round(v) === 0 ? '0%' : (v > 0 ? '+' : '') + v.toFixed(0) + '%');
      }
      const yv = m.yearly?.[yr];
      draw(r, 12, yv ?? null, yv == null ? '' : (yv > 0 ? '+' : '') + yv + '%', true);
    });
    const ar = years.length;
    ctx.fillStyle = C.text; ctx.font = `600 15px ${SANS}`; ctx.textAlign = 'right';
    ctx.fillText('Average', L - 12, T + ar * rh + rh / 2 + 5);
    ctx.textAlign = 'center';
    m.avg.forEach((v, c) => draw(ar, c, v, v == null ? '' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'));

    // the running month: a bigger, bolder tile on top, so viewers see it at once
    const r = years.indexOf(curY);
    if (r >= 0 && age > 1500) {
      const v = m.grid[curY]?.[curM];
      const pop = easeOut((age - 1500) / 500);
      const tw = (cw - 4) * (1 + 0.45 * pop); const th = (rh - 4) * (1 + 0.6 * pop);
      const x = L + curM * cw + cw / 2 - tw / 2; const y = T + r * rh + rh / 2 - th / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, x + 3, y + 5, tw, th, 7); ctx.fill();
      ctx.fillStyle = v == null ? C.neutral : changeColor(v, 25);
      roundRect(ctx, x, y, tw, th, 7); ctx.fill();
      ctx.strokeStyle = C.amber; ctx.lineWidth = 3;
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(now / 300);
      roundRect(ctx, x, y, tw, th, 7); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
      ctx.fillStyle = C.onTile; ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(20 + 4 * pop)}px ${MONO}`;
      ctx.fillText(v == null ? '--' : (v > 0 ? '+' : '') + v.toFixed(1) + '%', x + tw / 2, y + th / 2 + 8);
      const tag = `${MONTHS[curM]} ${curY} so far`;
      ctx.font = `700 15px ${SANS}`;
      const tgw = ctx.measureText(tag).width;
      ctx.fillStyle = C.amber; roundRect(ctx, x + tw / 2 - tgw / 2 - 8, y - 24, tgw + 16, 22, 5); ctx.fill();
      ctx.fillStyle = C.onAccent; ctx.fillText(tag, x + tw / 2, y - 8);
      ctx.textAlign = 'left';
    }
    // divider before average row
    ctx.strokeStyle = C.line2; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, T + ar * rh); ctx.lineTo(R, T + ar * rh); ctx.stroke();
    ctx.textAlign = 'left';
  },
};
