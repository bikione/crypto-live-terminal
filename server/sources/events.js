// Upcoming events: macro calendar from config/events.json plus
// crypto events worked out automatically (options expiry, halving).
const { state, markDirty } = require('../state');
const { readJson, zonedToUtc, every } = require('../util');

function lastFriday(year, month) {
  const d = new Date(Date.UTC(year, month + 1, 0)); // last day of month
  while (d.getUTCDay() !== 5) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

function optionExpiries(now, count = 3) {
  const out = [];
  const d = new Date(now);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  while (out.length < count) {
    const f = lastFriday(y, m);
    const ts = Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate(), 8, 0);
    if (ts > now - 3600000) {
      const quarterly = [2, 5, 8, 11].includes(m);
      out.push({
        ts, kind: 'crypto',
        title: quarterly ? 'Quarterly BTC options expiry' : 'Monthly BTC options expiry',
        note: 'Deribit expiry 08:00 UTC, last Friday of the month',
      });
    }
    m += 1;
    if (m > 11) { m = 0; y += 1; }
  }
  return out;
}

// Midnight of today in the screen's time zone, as UTC milliseconds.
function startOfToday(tz) {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return zonedToUtc(d, '00:00', tz);
}

// Rebuilt every minute. config/events.json is read fresh each time, so
// edits to it show up without a restart. An event stays on the list for
// the rest of the day it happened ("Happened today"), then drops off.
function build() {
  const file = readJson('config/events.json', { events: [], custom: [] });
  const displayTz = readJson('config/screen.json', {}).displayTimeZone || 'America/New_York';
  const tz = file.timeZone || 'America/New_York';
  const now = Date.now();
  const list = [...(file.events || []), ...(file.custom || [])]
    .filter((e) => e.date)
    .map((e) => ({ ts: zonedToUtc(e.date, e.time || '00:00', e.timeZone || tz), title: e.title, kind: e.kind || 'other', note: e.note || '' }));
  list.push(...optionExpiries(now));
  if (state.chain?.halving) {
    list.push({ ts: state.chain.halving.etaTs, kind: 'halving', title: 'Bitcoin halving (estimate)', note: `Block ${state.chain.halving.block.toLocaleString('en-US')}, ${state.chain.halving.blocksLeft.toLocaleString('en-US')} blocks left` });
  }
  const today = startOfToday(displayTz);
  state.events = list
    .filter((e) => e.ts >= today)
    .sort((a, b) => a.ts - b.ts)
    .slice(0, 16);
  markDirty('events');
}

function start() {
  every(60000, 'events', build);
}

module.exports = { start, build };
