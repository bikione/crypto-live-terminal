// Stacked "fan line" version of the bear-market scene,
// in the style of a print infographic: the current one big on top,
// every past one as its own smaller chart below, all on the same day axis.
import { C, SANS, MONO, fmt, fitCanvas, easeInOut, easeOut, clamp, lerp, mix, niceStep, roundRect } from '../util.js';
import { store } from '../store.js';

const FAN_BASE = C.fanBase;
const CURRENT = C.accent;
const PAST = C.fan;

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
    if (k === n && C.glowLines) { ctx.shadowColor = color; ctx.shadowBlur = 10; }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
}

function label(ctx, text, x, y, color, size = 16, align = 'left', bg = true) {
  ctx.font = `700 ${size}px ${SANS}`;
  const tw = ctx.measureText(text).width;
  const lx = align === 'right' ? x - tw : align === 'center' ? x - tw / 2 : x;
  if (bg) { ctx.fillStyle = `rgba(${C.rgb.bg},0.82)`; roundRect(ctx, lx - 6, y - size, tw + 12, size + 8, 5); ctx.fill(); }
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

      ctx.fillStyle = b.current ? `rgba(${C.rgb.accent},0.05)` : `rgba(${C.rgb.overlay},0.018)`;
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
      ctx.strokeStyle = `rgba(${C.rgb.fanBase},0.8)`; ctx.setLineDash([2, 3]);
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
      ctx.strokeStyle = `rgba(${C.rgb.accent2},0.7)`; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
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
