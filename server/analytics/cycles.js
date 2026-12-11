// Long-term Bitcoin views built from daily closes:
//  - cycle comparison (growth from each cycle low, log scale)
//  - bear markets (drawdown from each cycle top)
//  - a price-based cycle risk score (0 = cheap, 1 = hot)
//  - monthly returns grid
const { state, markDirty } = require('../state');
const { readJson, DAY } = require('../util');

const cfg = readJson('config/screen.json', {}).cycles || {};
const GENESIS = Date.UTC(2009, 0, 3);

const iso = (t) => new Date(t).toISOString().slice(0, 10);

function lowNear(daily, dateStr, windowDays = 60) {
  const t0 = Date.parse(dateStr);
  let best = -1;
  for (let i = 0; i < daily.length; i++) {
    if (Math.abs(daily[i][0] - t0) > windowDays * DAY) continue;
    if (best < 0 || daily[i][1] < daily[best][1]) best = i;
  }
  return best;
}

function argMax(daily, from, to) {
  let best = from;
  for (let i = from; i <= to; i++) if (daily[i][1] > daily[best][1]) best = i;
  return best;
}

function argMin(daily, from, to) {
  let best = from;
  for (let i = from; i <= to; i++) if (daily[i][1] < daily[best][1]) best = i;
  return best;
}

function sample(points, step) {
  return points.filter((_, i) => i % step === 0 || i === points.length - 1);
}

function buildCycles(daily) {
  const maxDays = cfg.maxDays || 1500;
  const lows = (cfg.lows || [])
    .map((l) => ({ ...l, idx: lowNear(daily, l.date) }))
    .filter((l) => l.idx >= 0)
    .sort((a, b) => a.idx - b.idx);
  if (!lows.length) return null;

  const last = daily.length - 1;
  const cycles = [];
  for (let k = 0; k < lows.length; k++) {
    const startIdx = lows[k].idx;
    const endIdx = k + 1 < lows.length ? lows[k + 1].idx : last;
    const peakIdx = argMax(daily, startIdx, endIdx);
    cycles.push({ label: lows[k].label, lowIdx: startIdx, peakIdx, endIdx });
  }

  // Current cycle: starts at the lowest close after the latest top,
  // but only once that top is at least 30 days old.
  const lastC = cycles[cycles.length - 1];
  let current = null;
  if ((daily[last][0] - daily[lastC.peakIdx][0]) / DAY >= 30) {
    const lowIdx = argMin(daily, lastC.peakIdx, last);
    lastC.endIdx = lowIdx;
    current = { label: cfg.currentLabel || 'Current', lowIdx, peakIdx: null, endIdx: last, current: true };
    cycles.push(current);
  }

  const growth = cycles.map((c) => {
    const base = daily[c.lowIdx][1];
    const pts = [];
    for (let i = c.lowIdx; i <= Math.min(c.endIdx + (c.current ? 0 : 0), daily.length - 1); i++) {
      const day = Math.round((daily[i][0] - daily[c.lowIdx][0]) / DAY);
      if (day > maxDays) break;
      pts.push([day, +(daily[i][1] / base).toFixed(4)]);
    }
    // past cycles: keep going past the next low so the line covers maxDays
    if (!c.current) {
      for (let i = c.endIdx + 1; i < daily.length; i++) {
        const day = Math.round((daily[i][0] - daily[c.lowIdx][0]) / DAY);
        if (day > maxDays) break;
        pts.push([day, +(daily[i][1] / base).toFixed(4)]);
      }
    }
    const peakDay = c.peakIdx != null ? Math.round((daily[c.peakIdx][0] - daily[c.lowIdx][0]) / DAY) : null;
    return {
      label: c.label, current: !!c.current,
      lowDate: iso(daily[c.lowIdx][0]), lowPrice: base,
      peakDate: c.peakIdx != null ? iso(daily[c.peakIdx][0]) : null,
      peakPrice: c.peakIdx != null ? daily[c.peakIdx][1] : null,
      peakDay, peakMultiple: c.peakIdx != null ? daily[c.peakIdx][1] / base : null,
      points: c.current ? pts : sample(pts, 2),
    };
  });

  // Bear markets: drawdown from each completed cycle's top.
  const bears = [];
  for (let k = 0; k < cycles.length; k++) {
    const c = cycles[k];
    if (c.current || c.peakIdx == null || !cycles[k + 1]) continue;
    const peak = daily[c.peakIdx][1];
    const ongoing = !!cycles[k + 1].current;
    const nextLow = cycles[k + 1].lowIdx;
    const stop = ongoing ? last : Math.min(last, nextLow + 120);
    const pts = [];
    for (let i = c.peakIdx; i <= stop; i++) {
      pts.push([Math.round((daily[i][0] - daily[c.peakIdx][0]) / DAY), +((daily[i][1] / peak - 1) * 100).toFixed(2)]);
    }
    const bottomIdx = argMin(daily, c.peakIdx, ongoing ? last : nextLow);
    const label = `${new Date(daily[c.peakIdx][0]).getUTCFullYear()} top`;
    bears.push({
      label, peakDate: iso(daily[c.peakIdx][0]), peakPrice: peak,
      bottomPct: +((daily[bottomIdx][1] / peak - 1) * 100).toFixed(1),
      bottomDay: Math.round((daily[bottomIdx][0] - daily[c.peakIdx][0]) / DAY),
      current: ongoing,
      points: ongoing ? pts : sample(pts, 2),
    });
  }

  // Same-day comparison for the current cycle
  let compare = null;
  const cur = growth.find((g) => g.current);
  if (cur && cur.points.length) {
    const day = cur.points[cur.points.length - 1][0];
    compare = growth.filter((g) => !g.current).map((g) => {
      let v = null;
      for (const [d, m] of g.points) { if (d <= day) v = m; else break; }
      return { label: g.label, multiple: v };
    });
    compare.unshift({ label: cur.label, multiple: cur.points[cur.points.length - 1][1], current: true });
  }

  let ath = 0; let athTs = 0;
  for (const [t, c] of daily) if (c > ath) { ath = c; athTs = t; }

  return {
    growth, bears, compare,
    currentDay: cur ? cur.points[cur.points.length - 1][0] : null,
    ath, athDate: iso(athTs),
    fromAthPct: +((daily[last][1] / ath - 1) * 100).toFixed(2),
    daysSinceAth: Math.round((daily[last][0] - athTs) / DAY),
  };
}

function sma(values, n) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

// Empirical percentile of each value within the series (0..1).
function percentiles(arr) {
  const vals = arr.filter((v) => v != null).slice().sort((a, b) => a - b);
  const rank = (v) => {
    let lo = 0; let hi = vals.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (vals[mid] < v) lo = mid + 1; else hi = mid; }
    return vals.length > 1 ? lo / (vals.length - 1) : 0.5;
  };
  return arr.map((v) => (v == null ? null : Math.min(1, rank(v))));
}

function buildRisk(daily) {
  const closes = daily.map((d) => d[1]);
  const s200 = sma(closes, 200);
  const s1400 = sma(closes, 1400);
  const mayer = closes.map((c, i) => (s200[i] ? Math.log(c / s200[i]) : null));
  const w200 = closes.map((c, i) => (s1400[i] ? Math.log(c / s1400[i]) : null));

  // log-log regression of price against age of the network
  const xs = []; const ys = [];
  daily.forEach(([t, c]) => {
    const days = (t - GENESIS) / DAY;
    if (days > 0 && c > 0) { xs.push(Math.log10(days)); ys.push(Math.log10(c)); }
  });
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0; let den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const slope = num / den;
  const icpt = my - slope * mx;
  const resid = daily.map(([t, c]) => {
    const days = (t - GENESIS) / DAY;
    return days > 0 ? Math.log10(c) - (icpt + slope * Math.log10(days)) : null;
  });

  const pM = percentiles(mayer);
  const pW = percentiles(w200);
  const pR = percentiles(resid);
  const risk = daily.map((_, i) => {
    const parts = [pM[i], pW[i], pR[i]].filter((v) => v != null);
    return parts.length >= 2 ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
  });

  const last = daily.length - 1;
  const history = [];
  for (let i = 0; i < daily.length; i += 3) if (risk[i] != null) history.push([daily[i][0], daily[i][1], +risk[i].toFixed(3)]);
  if (risk[last] != null) history.push([daily[last][0], daily[last][1], +risk[last].toFixed(3)]);

  const fairNow = 10 ** (icpt + slope * Math.log10((daily[last][0] - GENESIS) / DAY));
  return {
    value: risk[last] != null ? +risk[last].toFixed(3) : null,
    components: {
      mayer: { label: 'Price vs 200-day average', ratio: +(closes[last] / s200[last]).toFixed(3), pct: pM[last] },
      w200: { label: 'Price vs 200-week average', ratio: s1400[last] ? +(closes[last] / s1400[last]).toFixed(3) : null, pct: pW[last] },
      regression: { label: 'Price vs long-term trend line', ratio: +(closes[last] / fairNow).toFixed(3), pct: pR[last] },
    },
    sma200: s200[last], sma1400: s1400[last], trendPrice: fairNow,
    history,
    weekAgo: risk[last - 7] ?? null,
    monthAgo: risk[last - 30] ?? null,
  };
}

function buildMonthly(daily) {
  const monthClose = new Map(); // "2021-04" -> close
  for (const [t, c] of daily) {
    const d = new Date(t);
    monthClose.set(`${d.getUTCFullYear()}-${d.getUTCMonth()}`, c);
  }
  const keys = [...monthClose.keys()];
  const grid = {};
  for (let i = 1; i < keys.length; i++) {
    const [y, m] = keys[i].split('-').map(Number);
    const r = (monthClose.get(keys[i]) / monthClose.get(keys[i - 1]) - 1) * 100;
    if (!grid[y]) grid[y] = new Array(12).fill(null);
    grid[y][m] = +r.toFixed(1);
  }
  const years = Object.keys(grid).map(Number).filter((y) => y >= 2013).sort();
  const avg = new Array(12).fill(0).map((_, m) => {
    const v = years.map((y) => grid[y][m]).filter((x) => x != null);
    return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null;
  });
  const yearly = {};
  for (const y of years) {
    const end = monthClose.get(`${y}-11`) ?? daily[daily.length - 1][1];
    const prev = monthClose.get(`${y - 1}-11`);
    if (prev) yearly[y] = +((end / prev - 1) * 100).toFixed(0);
  }
  return { years, grid, avg, yearly };
}

function recompute(daily) {
  if (!daily || daily.length < 400) return;
  try {
    state.cycles = buildCycles(daily);
    state.risk = buildRisk(daily);
    state.monthly = buildMonthly(daily);
    markDirty('cycles'); markDirty('risk'); markDirty('monthly');
  } catch (e) {
    console.warn('[cycles]', e.stack);
  }
}

module.exports = { recompute, buildCycles, buildRisk, buildMonthly };
