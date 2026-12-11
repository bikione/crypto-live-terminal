const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function readJson(rel, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  } catch (e) {
    return fallback;
  }
}

function writeJson(rel, data) {
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 15000);
  try {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: { 'User-Agent': 'crypto-live-terminal/1.0', ...(opts.headers || {}) },
      body: opts.body,
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} ${url.split('?')[0]} ${text.slice(0, 120)}`);
    }
    return opts.text ? await res.text() : await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Run fn now and then every ms. Errors are logged, never thrown.
function every(ms, name, fn) {
  const run = async () => {
    try {
      await fn();
    } catch (e) {
      console.warn(`[${name}] ${e.message}`);
    }
  };
  run();
  return setInterval(run, ms);
}

// Offset (ms) between wall-clock time in tz and UTC at the moment ts.
function tzOffsetMs(ts, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

// "2027-01-27" + "14:00" in America/New_York -> UTC milliseconds
function zonedToUtc(dateStr, timeStr, tz) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const off1 = tzOffsetMs(guess, tz);
  let ts = guess - off1;
  const off2 = tzOffsetMs(ts, tz);
  if (off2 !== off1) ts = guess - off2;
  return ts;
}

const DAY = 86400000;

module.exports = { ROOT, readJson, writeJson, sleep, getJson, every, zonedToUtc, DAY };
