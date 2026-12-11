// Stacked "fan line" versions of the cycle and bear-market scenes,
// in the style of a print infographic: the current one big on top,
// every past one as its own smaller chart below, all on the same day axis.
import { C, SANS, MONO, fmt, fitCanvas, easeInOut, easeOut, clamp, lerp, mix, niceStep, roundRect } from '../util.js';
import { store } from '../store.js';

const FAN_BASE = '#1d5a78';
const CURRENT = '#ff6a2b';
const PAST = ['#f4e04d', '#f7c548', '#f5a742', '#ef8a3c', '#e8683a'];
const ZOOM_AT = 13000;

// many thin lines fanning out from the baseline to the real line
function fan(ctx, pts, baseY, color, thick, n = 14) {
  for (let k = 1; k <= n; k++) {
    const f = k / n;
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const yy = baseY + (y - baseY) * f;
      if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
    });
    ctx.strokeStyle = mix(FAN_BASE, color, Math.pow(f, 0.85));
    ctx.globalAlpha = k === n ? 1 : 0.22 + 0.6 * f;
    ctx.lineWidth = k === n ? thick : 1;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
}

function label(ctx, text, x, y, color, size = 16, align = 'left', bg = true) {
  ctx.font = `700 ${size}px ${SANS}`;
  const tw = ctx.measureText(text).width;
  const lx = align === 'right' ? x - tw : align === 'center' ? x - tw / 2 : x;
  if (bg) { ctx.fillStyle = 'rgba(11,10,8,0.82)'; roundRect(ctx, lx - 6, y - size, tw + 12, size + 8, 5); ctx.fill(); }
  ctx.fillStyle = color; ctx.fillText(text, lx, y);
}

// Shared layout: one big panel on top, small panels below.
function panels(h, count, axisH = 34) {
  const gap = 10;
  const bigH = Math.round((h - axisH) * 0.4);
  const smallH = count > 1 ? Math.floor((h - axisH - bigH - gap * count) / (count - 1)) : 0;
  const out = [];
  let y = 6;
  for (let i = 0; i < count; i++) {
    const ph = i === 0 ? bigH : smallH;
    out.push({ y, h: ph });
    y += ph + gap;
  }
  return { list: out, axisY: y };
}

export const cyclesStack = {
  id: 'cyclesStack',
  title: () => 'Bitcoin cycles one by one · this cycle on top, past cycles below',
  subtitle: () => 'Each chart starts at its cycle low (day 0). The lines fan out from 1x, the low price, to where price went. All charts share the same day axis.',

  draw(canvas, now, age) {
    const cy = store.state?.cycles;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!cy?.growth?.length) { ctx.fillStyle = C.muted; ctx.font = `500 20px ${SANS}`; ctx.fillText('Loading price history…', 30, 50); return; }

    const cur = cy.growth.find((g) => g.current);
    const past = cy.growth.filter((g) => !g.current).reverse(); // newest past cycle first
    const rows = cur ? [cur, ...past] : past;
    const { list, axisY } = panels(h, rows.length);
    const LX = 250; const RX = w - 150;
    const maxDays = store.config?.cycles?.maxDays || 1500;
    const curDay = cy.currentDay;
    const canZoom = curDay != null && curDay < maxDays * 0.6;
    const zoomDays = canZoom ? clamp(Math.round(curDay * 2.4), 120, maxDays) : maxDays;
    const z = canZoom ? easeInOut((age - ZOOM_AT) / 2200) : 0;
    const visDays = lerp(maxDays, zoomDays, z);
    const xOf = (d) => LX + (d / visDays) * (RX - LX);

    // day axis + vertical grid through all panels
    ctx.textAlign = 'center';
    if (visDays > 700) {
      for (let yr = 0; yr * 365 <= visDays; yr++) {
        const x = Math.round(xOf(yr * 365)) + 0.5;
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, axisY - 6); ctx.stroke();
        if (yr * 365 + 182 <= visDays) { ctx.fillStyle = C.muted; ctx.font = `700 16px ${SANS}`; ctx.fillText(`Year ${yr + 1}`, xOf(yr * 365 + 182), axisY + 18); }
      }
    } else {
      const step = niceStep(visDays, 7);
      for (let d = 0; d <= visDays; d += step) {
        const x = Math.round(xOf(d)) + 0.5;
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, axisY - 6); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.font = `600 15px ${MONO}`; ctx.fillText(`day ${d}`, x, axisY + 18);
      }
    }
    ctx.textAlign = 'left';
    if (z > 0.05) { ctx.globalAlpha = z; label(ctx, `Zoomed in: first ${zoomDays} days`, RX, 26, C.amber, 15, 'right'); ctx.globalAlpha = 1; }

    rows.forEach((g, i) => {
      const P = list[i];
      const color = g.current ? CURRENT : PAST[(i - 1) % PAST.length];
      const vis = g.points.filter((p) => p[0] <= visDays + 4);
      if (vis.length < 2) return;
      const vals = vis.map((p) => p[1]);
      const lo = Math.min(1, ...vals) * 0.92; const hi = Math.max(1.05, ...vals) * 1.08;
      const top = P.y + (i === 0 ? 26 : 18); const bot = P.y + P.h - 6;
      const yOf = (m) => bot - ((Math.log10(m) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (bot - top);
      const baseY = yOf(1);

      // panel background + name
      ctx.fillStyle = g.current ? 'rgba(255,106,43,0.05)' : 'rgba(255,255,255,0.018)';
      roundRect(ctx, 8, P.y, w - 16, P.h, 8); ctx.fill();
      ctx.fillStyle = color; ctx.font = `700 ${i === 0 ? 26 : 19}px ${SANS}`;
      ctx.fillText(g.label + (g.current ? '  (now)' : ''), 22, P.y + (i === 0 ? 36 : 28));
      ctx.fillStyle = C.muted; ctx.font = `500 ${i === 0 ? 15 : 13}px ${SANS}`;
      ctx.fillText(`low ${fmt.usd(g.lowPrice)} · ${g.lowDate}`, 22, P.y + (i === 0 ? 60 : 48));
      if (i === 0 && cy.currentDay != null) {
        ctx.fillStyle = C.text; ctx.font = `700 20px ${SANS}`;
        ctx.fillText(`Day ${cy.currentDay}`, 22, P.y + 96);
      }

      // baseline
      ctx.strokeStyle = 'rgba(29,90,120,0.8)'; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(LX, baseY); ctx.lineTo(RX, baseY); ctx.stroke(); ctx.setLineDash([]);
      if (i === 0) { ctx.fillStyle = C.dim; ctx.font = `600 14px ${MONO}`; ctx.textAlign = 'right'; ctx.fillText('1x = cycle low', RX - 6, baseY - 8); ctx.textAlign = 'left'; }

      // reveal left to right, one panel after another
      const reveal = easeInOut((age - i * 350) / 2600);
      const lim = visDays * reveal;
      const pts = vis.filter((p) => p[0] <= lim).map(([d, m]) => [xOf(d), yOf(m)]);
      ctx.save(); ctx.beginPath(); ctx.rect(LX, P.y, RX - LX + 4, P.h); ctx.clip();
      if (pts.length > 1) fan(ctx, pts, baseY, color, i === 0 ? 4 : 2.6, i === 0 ? 16 : 12);
      ctx.restore();

      // top marker
      if (g.peakDay != null && g.peakDay <= Math.min(lim, visDays)) {
        const px = xOf(g.peakDay); const py = yOf(g.peakMultiple);
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fill();
        const mult = g.peakMultiple >= 100 ? Math.round(g.peakMultiple) : g.peakMultiple.toFixed(1);
        label(ctx, `${g.peakDate.slice(0, 4)} top · ${mult}x`, clamp(px, LX + 90, RX - 90), Math.max(P.y + 22, py - 10), color, 17, 'center');
      }

      // value at the right edge of the window
      if (reveal >= 1) {
        const last = vis[vis.length - 1];
        const v = last[1];
        const txt = (v >= 100 ? Math.round(v) : v.toFixed(2)) + 'x';
        ctx.font = `700 ${i === 0 ? 30 : 22}px ${MONO}`; ctx.fillStyle = color;
        ctx.fillText(txt, RX + 14, Math.min(bot, Math.max(top + 10, yOf(v) + 8)));
      }
    });

    // today line across every panel
    const ready = age > rows.length * 350 + 2600;
    if (cur && curDay != null && ready) {
      const x = xOf(curDay);
      ctx.strokeStyle = 'rgba(255,181,71,0.7)'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, axisY - 6); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      rows.forEach((g, i) => {
        const P = list[i];
        const v = cy.compare?.find((c) => c.label === g.label)?.multiple;
        if (v == null) return;
        const vis = g.points.filter((p) => p[0] <= visDays + 4).map((p) => p[1]);
        const lo = Math.min(1, ...vis) * 0.92; const hi = Math.max(1.05, ...vis) * 1.08;
        const top = P.y + (i === 0 ? 26 : 18); const bot = P.y + P.h - 6;
        const y = bot - ((Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (bot - top);
        const color = g.current ? CURRENT : PAST[(i - 1) % PAST.length];
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, i === 0 ? 7 : 5, 0, 7); ctx.fill();
        label(ctx, `${v.toFixed(2)}x`, x + 12, clamp(y + 6, P.y + 20, P.y + P.h - 4), color, i === 0 ? 19 : 16);
      });
      label(ctx, `Today = day ${curDay}`, x, list[0].y + 24, C.amber, 17, 'center');
    }
  },
};

export const drawdownStack = {
  id: 'drawdownStack',
  title: () => 'Bear markets one by one · this one on top, past ones below',
  subtitle: () => 'Each chart starts at a cycle top (day 0). The lines fan out from 0% to how far price fell. Same scale on every chart.',

  draw(canvas, now, age) {
    const cy = store.state?.cycles;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!cy?.bears?.length) { ctx.fillStyle = C.muted; ctx.font = `500 20px ${SANS}`; ctx.fillText('No bear market to compare right now.', 30, 50); return; }

    const cur = cy.bears.find((b) => b.current);
    const past = cy.bears.filter((b) => !b.current).reverse();
    const rows = cur ? [cur, ...past] : past;
    const { list, axisY } = panels(h, rows.length);
    const LX = 250; const RX = w - 170;
    const maxDay = Math.min(900, Math.max(...rows.map((b) => b.points[b.points.length - 1][0])) + 10);
    const xOf = (d) => LX + (d / maxDay) * (RX - LX);
    const yMin = -92;

    ctx.textAlign = 'center';
    for (let d = 0; d <= maxDay; d += 90) {
      const x = Math.round(xOf(d)) + 0.5;
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, axisY - 6); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = `600 15px ${MONO}`; ctx.fillText(`day ${d}`, x, axisY + 18);
    }
    ctx.textAlign = 'left';

    const yFns = [];
    rows.forEach((b, i) => {
      const P = list[i];
      const color = b.current ? CURRENT : PAST[(i - 1) % PAST.length];
      const top = P.y + 10; const bot = P.y + P.h - 8;
      const yOf = (v) => top + (v / yMin) * (bot - top);
      yFns.push(yOf);

      ctx.fillStyle = b.current ? 'rgba(255,106,43,0.05)' : 'rgba(255,255,255,0.018)';
      roundRect(ctx, 8, P.y, w - 16, P.h, 8); ctx.fill();
      ctx.fillStyle = color; ctx.font = `700 ${i === 0 ? 26 : 19}px ${SANS}`;
      ctx.fillText(b.label + (b.current ? '  (now)' : ''), 22, P.y + (i === 0 ? 36 : 28));
      ctx.fillStyle = C.muted; ctx.font = `500 ${i === 0 ? 15 : 13}px ${SANS}`;
      ctx.fillText(`top ${fmt.usd(b.peakPrice)} · ${b.peakDate}`, 22, P.y + (i === 0 ? 60 : 48));

      // % guides on the big panel
      if (i === 0) {
        ctx.font = `600 13px ${MONO}`;
        for (const p of [-25, -50, -75]) {
          const y = Math.round(yOf(p)) + 0.5;
          ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(LX, y); ctx.lineTo(RX, y); ctx.stroke();
          ctx.fillStyle = C.dim; ctx.fillText(p + '%', LX + 4, y - 4);
        }
      }
      ctx.strokeStyle = 'rgba(29,90,120,0.8)'; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(LX, yOf(0)); ctx.lineTo(RX, yOf(0)); ctx.stroke(); ctx.setLineDash([]);

      const reveal = easeInOut((age - i * 350) / 2600);
      const pts = b.points.filter((p) => p[0] <= maxDay * reveal).map(([d, v]) => [xOf(d), yOf(v)]);
      ctx.save(); ctx.beginPath(); ctx.rect(LX, P.y, RX - LX + 4, P.h); ctx.clip();
      if (pts.length > 1) fan(ctx, pts, yOf(0), color, i === 0 ? 4 : 2.6, i === 0 ? 16 : 12);
      ctx.restore();

      if (b.bottomDay <= maxDay * reveal) {
        const bx = xOf(b.bottomDay); const by = yOf(b.bottomPct);
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(bx, by, 5, 0, 7); ctx.fill();
      }
      if (reveal >= 1) {
        const v = b.current ? b.points[b.points.length - 1][1] : b.bottomPct;
        const vy = clamp(yOf(v) + 8, P.y + 46, P.y + P.h - (b.current ? 6 : 26));
        ctx.fillStyle = C.muted; ctx.font = `600 13px ${SANS}`;
        ctx.fillText(b.current ? 'so far' : 'worst drop', RX + 14, vy - (i === 0 ? 32 : 24));
        ctx.font = `700 ${i === 0 ? 30 : 22}px ${MONO}`; ctx.fillStyle = color;
        ctx.fillText(`${Math.round(v)}%`, RX + 14, vy);
        if (!b.current) { ctx.fillStyle = C.muted; ctx.font = `600 14px ${SANS}`; ctx.fillText(`on day ${b.bottomDay}`, RX + 14, vy + 20); }
      }
    });

    // today line: where every past bear was on the same day
    const ready = age > rows.length * 350 + 2600;
    if (cur && ready) {
      const day = cur.points[cur.points.length - 1][0];
      const x = xOf(day);
      ctx.strokeStyle = 'rgba(255,181,71,0.7)'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, axisY - 6); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      rows.forEach((b, i) => {
        let v = null;
        for (const [d, p] of b.points) { if (d <= day) v = p; else break; }
        if (v == null) return;
        const color = b.current ? CURRENT : PAST[(i - 1) % PAST.length];
        const y = yFns[i](v);
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, i === 0 ? 7 : 5, 0, 7); ctx.fill();
        label(ctx, `${v.toFixed(0)}%`, x + 12, clamp(y + 6, list[i].y + 20, list[i].y + list[i].h - 4), color, i === 0 ? 19 : 16);
      });
      label(ctx, `Today = day ${day} since the top`, x, list[0].y + 24, C.amber, 17, 'center');
    }
  },
};
