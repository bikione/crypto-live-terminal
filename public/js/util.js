export const C = {
  bg: '#0b0a08', panel: '#14120e', line: '#2b251d', line2: '#3a3226',
  grid: 'rgba(214, 178, 120, 0.075)', gridStrong: 'rgba(214, 178, 120, 0.16)',
  text: '#f1e9d8', muted: '#a3967f', dim: '#6d6352',
  ember: '#ff6a2b', amber: '#ffb547', teal: '#2fd3b0', up: '#2fd3b0', down: '#ff5a3c',
  violet: '#9d8cff', cream: '#f1e9d8',
};

export const SANS = "'Space Grotesk', 'Segoe UI', Roboto, sans-serif";
export const MONO = "'JetBrains Mono', Consolas, monospace";

export let TZ = 'America/New_York';
export let TZ_LABEL = 'ET';
export function setTz(tz, label) { if (tz) TZ = tz; if (label) TZ_LABEL = label; }

export const fmt = {
  usd(v, d = 0) {
    if (v == null || isNaN(v)) return '--';
    return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  },
  num(v, d = 0) {
    if (v == null || isNaN(v)) return '--';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  },
  big(v) {
    if (v == null || isNaN(v)) return '--';
    const a = Math.abs(v);
    if (a >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
    return '$' + v.toFixed(0);
  },
  pct(v, d = 2) {
    if (v == null || isNaN(v)) return '--';
    return (v >= 0 ? '+' : '') + v.toFixed(d) + '%';
  },
  coinPrice(v) {
    if (v == null) return '--';
    if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (v >= 1) return '$' + v.toFixed(2);
    return '$' + v.toPrecision(3);
  },
  time(ts, opts = {}) {
    return new Date(ts).toLocaleTimeString('en-US', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false, ...opts });
  },
  dateEt(ts) {
    return new Date(ts).toLocaleString('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ' + TZ_LABEL;
  },
  countdown(ts, now = Date.now()) {
    let s = Math.max(0, Math.floor((ts - now) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    return { d, h, m, s };
  },
  countdownText(ts, now = Date.now()) {
    const { d, h, m, s } = fmt.countdown(ts, now);
    const p = (x) => String(x).padStart(2, '0');
    if (ts <= now) return 'now';
    if (d > 0) return `${d}d ${p(h)}h ${p(m)}m`;
    return `${p(h)}:${p(m)}:${p(s)}`;
  },
  ago(ts, now = Date.now()) {
    const m = Math.max(0, Math.round((now - ts) / 60000));
    if (m < 60) return `${m}m ago`;
    const h = Math.round(m / 60);
    if (h < 48) return `${h}h ago`;
    return `${Math.round(h / 24)}d ago`;
  },
};

// canvas sized to its element, sharp on any output scale
export function fitCanvas(canvas, scale = 1) {
  const r = canvas.getBoundingClientRect();
  const w = Math.round(canvas.clientWidth || r.width);
  const h = Math.round(canvas.clientHeight || r.height);
  const dpr = Math.min(2, Math.max(1, (window.devicePixelRatio || 1) * scale));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function niceStep(range, target) {
  const raw = range / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10;
  return step * mag;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(a, b, t) {
  const A = hexToRgb(a); const B = hexToRgb(b);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}

// diverging colour for % changes: down ember-red, flat dark, up teal
export function changeColor(v, cap = 8) {
  const t = clamp(Math.abs(v) / cap, 0, 1);
  const base = '#2a241c';
  return v >= 0 ? mix(base, '#1fb595', 0.25 + 0.75 * t) : mix(base, '#e0452a', 0.25 + 0.75 * t);
}

// cool-to-hot colour for 0..1 scores
export function riskColor(t) {
  t = clamp(t, 0, 1);
  if (t < 0.35) return mix('#2fd3b0', '#7bd389', t / 0.35);
  if (t < 0.6) return mix('#7bd389', '#ffb547', (t - 0.35) / 0.25);
  return mix('#ffb547', '#ff4a2a', (t - 0.6) / 0.4);
}

export function ema(values, n) {
  const k = 2 / (n + 1);
  const out = [];
  let prev = null;
  for (const v of values) { prev = prev == null ? v : v * k + prev * (1 - k); out.push(prev); }
  return out;
}

export function sma(values, n) {
  const out = []; let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]; if (i >= n) sum -= values[i - n];
    out.push(i >= n - 1 ? sum / n : null);
  }
  return out;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
