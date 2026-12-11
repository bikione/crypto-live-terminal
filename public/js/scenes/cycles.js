// Cycle comparison: every Bitcoin cycle lined up from its cycle low,
// price shown as a multiple of that low on a log scale.
import { C, SANS, MONO, fmt, fitCanvas, easeInOut, clamp, roundRect, lerp, niceStep } from '../util.js';
import { store } from '../store.js';

const PAST = ['#8a7f6c', '#c9a66b', '#4fb3a0', '#e6d6b2', '#9d8cff'];
const TICKS = [0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 7.5, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 2000];
const ZOOM_AT = 12000; // ms after the scene appears, zoom into the early days

export const scene = {
  id: 'cycles',
  title: () => {
    const c = store.state?.cycles;
    const cur = c?.growth?.find((g) => g.current);
    return cur ? `Bitcoin cycles lined up · ${cur.label} vs every past cycle` : 'Bitcoin cycles lined up from the cycle low';
  },
  subtitle: () => 'Each line starts at its cycle low (day 0) and shows price as a multiple of that low (daily closes, BTC/USD). Log scale: equal steps = equal % moves.',

  draw(canvas, now, age) {
    const cy = store.state?.cycles;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!cy?.growth?.length) { ctx.fillStyle = C.muted; ctx.font = `500 18px ${SANS}`; ctx.fillText('Loading price history…', 30, 50); return; }

    const cardW = 330;
    const L = 70; const T = 22; const R = w - cardW - 34; const B = h - 52;
    const maxDays = store.config?.cycles?.maxDays || 1500;
    const curDay = cy.currentDay;
    // after a while, zoom into the first days so the young cycle is readable
    const canZoom = curDay != null && curDay < maxDays * 0.6;
    const zoomDays = canZoom ? clamp(Math.round(curDay * 2.4), 120, maxDays) : maxDays;
    const z = canZoom ? easeInOut((age - ZOOM_AT) / 2200) : 0;
    const visDays = lerp(maxDays, zoomDays, z);
    const rangeOf = (lim) => {
      const v = cy.growth.flatMap((g) => g.points.filter((p) => p[0] <= lim).map((p) => p[1]));
      return [Math.max(0.2, Math.min(...v) * 0.88), Math.max(...v) * (lim < maxDays ? 1.18 : 1.6)];
    };
    const [fMin, fMax] = rangeOf(maxDays);
    const [zMin, zMax] = canZoom ? rangeOf(zoomDays) : [fMin, fMax];
    const lyMin = lerp(Math.log10(fMin), Math.log10(zMin), z);
    const lyMax = lerp(Math.log10(fMax), Math.log10(zMax), z);
    const yMin = 10 ** lyMin; const yMax = 10 ** lyMax;
    const xOf = (d) => L + (d / visDays) * (R - L);
    const yOf = (m) => B - ((Math.log10(m) - lyMin) / (lyMax - lyMin)) * (B - T);

    // grid
    ctx.font = `500 15px ${MONO}`; ctx.textBaseline = 'middle';
    let ticks = TICKS.filter((t) => t >= yMin && t <= yMax);
    while (ticks.length > 9) ticks = ticks.filter((t, i) => t === 1 || i % 2 === 0);
    // keep labels at least 30px apart, always keeping 1x
    const kept = [];
    for (const t of ticks.slice().sort((a, b) => (a === 1 ? -1 : b === 1 ? 1 : a - b))) {
      if (kept.every((k) => Math.abs(yOf(k) - yOf(t)) >= 30)) kept.push(t);
    }
    ticks = kept;
    for (const t of ticks) {
      const y = Math.round(yOf(t)) + 0.5;
      ctx.strokeStyle = t === 1 ? C.gridStrong : C.grid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.textAlign = 'right';
      ctx.fillText(t + 'x', L - 10, y);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (visDays > 700) {
      for (let yr = 0; yr * 365 <= visDays; yr++) {
        const x = Math.round(xOf(yr * 365)) + 0.5;
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, B); ctx.stroke();
        if (yr * 365 + 182 <= visDays) {
          ctx.fillStyle = C.muted; ctx.font = `600 15px ${SANS}`;
          ctx.fillText(`Year ${yr + 1}`, xOf(yr * 365 + 182), B + 22);
        }
        ctx.fillStyle = C.dim; ctx.font = `500 13px ${MONO}`;
        ctx.fillText(`day ${yr * 365}`, x, B + 40);
      }
    } else {
      const step = niceStep(visDays, 7);
      for (let d = 0; d <= visDays; d += step) {
        const x = Math.round(xOf(d)) + 0.5;
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, B); ctx.stroke();
        ctx.fillStyle = C.dim; ctx.font = `500 14px ${MONO}`;
        ctx.fillText(`day ${d}`, x, B + 22);
      }
    }
    ctx.textAlign = 'left';
    if (z > 0.05) {
      ctx.globalAlpha = z; ctx.fillStyle = C.amber; ctx.font = `600 15px ${SANS}`; ctx.textAlign = 'right';
      ctx.fillText(`Zoomed in: first ${zoomDays} days of every cycle`, R, T + 7);
      ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }

    // lines draw in over the first seconds
    const reveal = easeInOut(age / 3200);
    const curReveal = easeInOut((age - 2600) / 1400);
    let colorIdx = 0;
    const past = cy.growth.filter((g) => !g.current);
    const cur = cy.growth.find((g) => g.current);

    ctx.save();
    ctx.beginPath(); ctx.rect(L, T - 10, R - L + 8, B - T + 10); ctx.clip();
    past.forEach((g) => {
      const col = PAST[colorIdx++ % PAST.length];
      g._col = col;
      const lim = maxDays * reveal;
      const pts = g.points.filter((p) => p[0] <= Math.min(lim, visDays + 30));
      if (pts.length < 2) return;
      // paper-layer shadow
      ctx.beginPath(); pts.forEach(([d, m], i) => (i ? ctx.lineTo(xOf(d) + 3, yOf(m) + 4) : ctx.moveTo(xOf(d) + 3, yOf(m) + 4)));
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); pts.forEach(([d, m], i) => (i ? ctx.lineTo(xOf(d), yOf(m)) : ctx.moveTo(xOf(d), yOf(m))));
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.9; ctx.stroke(); ctx.globalAlpha = 1;
      // top marker
      if (g.peakDay != null && g.peakDay <= Math.min(lim, visDays)) {
        const px = xOf(g.peakDay); const py = yOf(g.peakMultiple);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(px, py - 6); ctx.lineTo(px + 6, py); ctx.lineTo(px, py + 6); ctx.lineTo(px - 6, py); ctx.fill();
        ctx.font = `700 19px ${SANS}`;
        const label = `${g.peakDate.slice(0, 4)} top · ${g.peakMultiple >= 100 ? Math.round(g.peakMultiple) : g.peakMultiple.toFixed(1)}x`;
        const tw = ctx.measureText(label).width;
        const lx = clamp(px - tw / 2, L + 4, R - tw - 4); const ly = Math.max(T + 34, py - 14);
        ctx.fillStyle = 'rgba(11,10,8,0.82)'; roundRect(ctx, lx - 7, ly - 19, tw + 14, 27, 6); ctx.fill();
        ctx.fillStyle = col; ctx.fillText(label, lx, ly);
      }
    });

    // current cycle
    if (cur && curReveal > 0) {
      const lastDay = cur.points[cur.points.length - 1][0];
      const lim = lastDay * curReveal;
      const pts = cur.points.filter((p) => p[0] <= lim);
      if (pts.length > 1) {
        ctx.beginPath(); pts.forEach(([d, m], i) => (i ? ctx.lineTo(xOf(d), yOf(m)) : ctx.moveTo(xOf(d), yOf(m))));
        ctx.lineTo(xOf(pts[pts.length - 1][0]), B); ctx.lineTo(xOf(0), B); ctx.closePath();
        const g = ctx.createLinearGradient(0, T, 0, B);
        g.addColorStop(0, 'rgba(255,106,43,0.28)'); g.addColorStop(1, 'rgba(255,106,43,0.02)');
        ctx.fillStyle = g; ctx.fill();
        ctx.beginPath(); pts.forEach(([d, m], i) => (i ? ctx.lineTo(xOf(d), yOf(m)) : ctx.moveTo(xOf(d), yOf(m))));
        ctx.shadowColor = 'rgba(255,106,43,0.8)'; ctx.shadowBlur = 12;
        ctx.strokeStyle = C.ember; ctx.lineWidth = 4; ctx.stroke(); ctx.shadowBlur = 0;
      }
    }
    ctx.restore();

    // today marker across cycles
    if (cur && curReveal >= 1 && cy.currentDay != null) {
      const x = xOf(cy.currentDay);
      ctx.strokeStyle = 'rgba(255,181,71,0.5)'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, B); ctx.stroke(); ctx.setLineDash([]);
      for (const g of past) {
        const v = cy.compare?.find((c) => c.label === g.label)?.multiple;
        if (v == null) continue;
        ctx.fillStyle = g._col; ctx.beginPath(); ctx.arc(x, yOf(v), 4.5, 0, 7); ctx.fill();
      }
      const head = cur.points[cur.points.length - 1];
      const pulse = 1 + 0.5 * Math.sin(now / 250);
      ctx.fillStyle = C.ember; ctx.beginPath(); ctx.arc(x, yOf(head[1]), 6, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,106,43,0.6)'; ctx.beginPath(); ctx.arc(x, yOf(head[1]), 6 + pulse * 6, 0, 7); ctx.stroke();
      const label = `Today · day ${cy.currentDay} · ${head[1].toFixed(2)}x`;
      ctx.font = `700 16px ${SANS}`;
      const tw = ctx.measureText(label).width;
      const lx = clamp(x + 12, L, R - tw - 16); const ly = yOf(head[1]) - 30;
      ctx.fillStyle = 'rgba(11,10,8,0.85)'; roundRect(ctx, lx - 8, ly - 16, tw + 16, 24, 5); ctx.fill();
      ctx.fillStyle = C.amber; ctx.fillText(label, lx, ly);
    }

    // legend
    let lx = L + 70; const ly = T + 6;
    ctx.font = `600 15px ${SANS}`;
    for (const g of cy.growth) {
      const col = g.current ? C.ember : g._col || C.muted;
      ctx.fillStyle = col; ctx.fillRect(lx, ly - 4, 18, g.current ? 4 : 3);
      ctx.fillText(g.label, lx + 24, ly + 1);
      lx += ctx.measureText(g.label).width + 46;
    }

    // side card: same day comparison
    const cx = w - cardW - 14; const cyTop = 10;
    ctx.fillStyle = 'rgba(255,255,255,0.025)'; roundRect(ctx, cx, cyTop, cardW, h - 30, 12); ctx.fill();
    ctx.strokeStyle = C.line; ctx.stroke();
    ctx.fillStyle = C.muted; ctx.font = `600 14px ${SANS}`;
    ctx.fillText('SAME DAY IN EVERY CYCLE', cx + 18, cyTop + 30);
    ctx.fillStyle = C.text; ctx.font = `600 26px ${SANS}`;
    ctx.fillText(cy.currentDay != null ? `Day ${cy.currentDay}` : 'Cycle not started', cx + 18, cyTop + 64);
    ctx.fillStyle = C.dim; ctx.font = `500 14px ${SANS}`;
    ctx.fillText(cur ? `since the ${cur.lowDate} low (${fmt.usd(cur.lowPrice)})` : 'Price is still near its all-time high', cx + 18, cyTop + 84);

    const rows = cy.compare || [];
    const maxM = Math.max(...rows.map((r) => r.multiple || 1), 1.5);
    rows.forEach((r, i) => {
      const y = cyTop + 122 + i * 56;
      const g = cy.growth.find((x) => x.label === r.label);
      const col = r.current ? C.ember : g?._col || C.muted;
      ctx.fillStyle = col; ctx.font = `600 17px ${SANS}`;
      ctx.fillText(r.label + (r.current ? '  (now)' : ''), cx + 18, y);
      ctx.fillStyle = r.current ? C.amber : C.text; ctx.font = `700 17px ${MONO}`;
      const val = r.multiple != null ? r.multiple.toFixed(2) + 'x' : '--';
      ctx.textAlign = 'right'; ctx.fillText(val, cx + cardW - 18, y); ctx.textAlign = 'left';
      const bw = (cardW - 36) * clamp(Math.log(r.multiple || 1) / Math.log(maxM), 0.02, 1) * easeInOut((age - 800 - i * 150) / 900);
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(ctx, cx + 18, y + 10, cardW - 36, 8, 4); ctx.fill();
      ctx.fillStyle = col; roundRect(ctx, cx + 18, y + 10, Math.max(4, bw), 8, 4); ctx.fill();
    });
    const tops = past.filter((g) => g.peakDay != null);
    if (tops.length) {
      const avg = Math.round(tops.reduce((a, g) => a + g.peakDay, 0) / tops.length);
      const y = h - 88;
      ctx.fillStyle = C.muted; ctx.font = `600 14px ${SANS}`;
      ctx.fillText('PAST TOPS CAME ON DAY', cx + 18, y);
      ctx.fillStyle = C.text; ctx.font = `600 17px ${MONO}`;
      ctx.fillText(tops.map((g) => g.peakDay).join(' · '), cx + 18, y + 24);
      ctx.fillStyle = C.dim; ctx.font = `500 14px ${SANS}`;
      ctx.fillText(`average day ${avg}. History, not a forecast.`, cx + 18, y + 44);
    }

  },
};
