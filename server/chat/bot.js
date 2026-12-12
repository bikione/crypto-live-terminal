// Chat bot with fixed answers filled in from live data.
// handle(user, text) returns an answer string, or null when the
// message isn't a question the bot knows.
const { state, markDirty } = require('../state');
const { readJson } = require('../util');

const cfg = readJson('config/screen.json', {}).chat || {};
const COOLDOWN_MS = (cfg.userCooldownSeconds || 30) * 1000;
const lastAsked = new Map();

const usd = (v, d = 0) => (v == null ? 'n/a' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const big = (v) => {
  if (v == null) return 'n/a';
  const a = Math.abs(v);
  if (a >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
  if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
  return usd(v);
};
const pct = (v, d = 2) => (v == null ? 'n/a' : (v >= 0 ? '+' : '') + v.toFixed(d) + '%');

function countdown(ts) {
  let s = Math.max(0, Math.floor((ts - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function whenEt(ts) {
  return new Date(ts).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
}

function nextEvent(kinds) {
  return state.events.find((e) => e.ts > Date.now() && (!kinds || kinds.includes(e.kind)));
}

function eventAnswer(kinds, name) {
  // state.events only keeps events from today onward, so a past one here happened today
  const today = state.events.find((e) => e.ts <= Date.now() && kinds.includes(e.kind));
  const e = nextEvent(kinds);
  const head = today ? `${today.title} happened today (${whenEt(today.ts)}). ` : '';
  if (!e) return head || `No upcoming ${name} on the calendar yet.`;
  return `${head}Next ${e.title}: ${whenEt(e.ts)}, in ${countdown(e.ts)}.${!today && e.note ? ' ' + e.note + '.' : ''}`;
}

function coinPrice(sym) {
  sym = sym.toUpperCase();
  if (sym === 'BTC' || sym === 'BITCOIN') {
    const t = state.ticker;
    if (!t) return null;
    return `BTC is ${usd(t.price)} (${pct(t.changePct24h)} in 24h). 24h range ${usd(t.low24h)} - ${usd(t.high24h)}.`;
  }
  const c = state.market?.coins.find((x) => x.sym === sym || x.name.toUpperCase() === sym);
  if (!c) return null;
  const p = c.price >= 1 ? usd(c.price, 2) : '$' + c.price.toPrecision(4);
  return `${c.sym} is ${p} (${pct(c.chg24)} in 24h), market cap ${big(c.mcap)}.`;
}

const INTENTS = [
  [/\b(help|commands)\b/, () => 'Ask me: !price, !eth (any top coin), !fng, !funding, !oi, !fomc, !cpi, !jobs, !events, !halving, !risk, !cycle, !ath, !walls, !dom, !news, !fees'],
  [/\b(fng|fear|greed)\b/, () => {
    const f = state.fng; if (!f) return null;
    const prev = f.history?.[f.history.length - 8]?.[1];
    return `Crypto Fear & Greed today: ${f.value} (${f.label})${prev != null ? `, a week ago ${prev}` : ''}. Source: alternative.me`;
  }],
  [/\bfunding\b/, () => {
    const p = state.perp; if (!p) return null;
    return `BTC funding on ${p.source}: ${(p.funding * 100).toFixed(4)}% per hour (about ${(p.fundingApr * 100).toFixed(1)}% a year). ${p.funding >= 0 ? 'Longs pay shorts.' : 'Shorts pay longs.'}`;
  }],
  [/\b(open interest|oi)\b/, () => {
    const p = state.perp; if (!p) return null;
    return `BTC open interest on ${p.source}: ${p.oi.toLocaleString('en-US', { maximumFractionDigits: 0 })} BTC (${big(p.oiUsd)}).`;
  }],
  [/\b(fomc|fed|powell|warsh|rate cut|rate hike|rate decision|interest rate)/, () => eventAnswer(['fomc'], 'FOMC meeting')],
  [/\b(cpi|inflation)\b/, () => eventAnswer(['cpi'], 'CPI report')],
  [/\b(jobs|nfp|payroll|unemployment|employment)\b/, () => eventAnswer(['jobs'], 'jobs report')],
  [/\b(expiry|expiration|options)\b/, () => eventAnswer(['crypto'], 'options expiry')],
  [/\b(events?|calendar|upcoming|schedule|news time)\b/, () => {
    const list = state.events.filter((e) => e.ts > Date.now()).slice(0, 3);
    if (!list.length) return null;
    return 'Next up: ' + list.map((e) => `${e.title} in ${countdown(e.ts)}`).join(' | ');
  }],
  [/\bhalving\b/, () => {
    const h = state.chain?.halving; if (!h) return null;
    return `Next halving at block ${h.block.toLocaleString('en-US')}: ${h.blocksLeft.toLocaleString('en-US')} blocks left, around ${new Date(h.etaTs).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })} (estimate).`;
  }],
  [/\brisk\b/, () => {
    const r = state.risk; if (!r || r.value == null) return null;
    const zone = r.value < 0.25 ? 'low' : r.value < 0.5 ? 'moderate' : r.value < 0.75 ? 'elevated' : 'high';
    return `Our price-based cycle risk score: ${r.value.toFixed(2)} of 1 (${zone}). It compares price to its 200-day, 200-week and long-term trend. Not financial advice.`;
  }],
  [/\bcycles?\b/, () => {
    const c = state.cycles; if (!c?.compare) return null;
    const cur = c.compare[0];
    const others = c.compare.slice(1).filter((x) => x.multiple != null).map((x) => `${x.label} ${x.multiple.toFixed(2)}x`).join(', ');
    return `Day ${c.currentDay} of the ${cur.label} cycle: ${cur.multiple.toFixed(2)}x from the low. Same day in past cycles: ${others}.`;
  }],
  [/\b(ath|all.?time.?high|drawdown|from the top)\b/, () => {
    const c = state.cycles; if (!c) return null;
    return `BTC all-time high: ${usd(c.ath)} on ${c.athDate}. Price is ${pct(c.fromAthPct, 1)} from it, ${c.daysSinceAth} days later.`;
  }],
  [/\b(walls?|support|resistance|levels?|liquidity)\b/, () => {
    const b = state.book; if (!b?.bids?.length) return null;
    const bid = b.bids[0]; const ask = b.asks[0];
    return `Biggest resting orders near price (Binance spot): bid wall ${usd(bid[0])} (${bid[1]} BTC), ask wall ${ask ? usd(ask[0]) + ' (' + ask[1] + ' BTC)' : 'n/a'}. Walls can move or vanish.`;
  }],
  [/\b(dom|dominance)\b/, () => {
    const g = state.market?.global; if (!g) return null;
    return `BTC dominance: ${g.btcDom.toFixed(1)}%, ETH ${g.ethDom.toFixed(1)}%. Total crypto market cap ${big(g.totalMcap)} (${pct(g.mcapChg24, 1)} in 24h).`;
  }],
  [/\b(news|headline)/, () => {
    const n = state.news[0]; if (!n) return null;
    return `Latest: "${n.title.slice(0, 120)}" (${n.source})`;
  }],
  [/\b(fees?|mempool|sats)\b/, () => {
    const c = state.chain; if (!c) return null;
    return `Bitcoin fees now: fast ${c.fees.fast} sat/vB, 30 min ${c.fees.half}, 1 hour ${c.fees.hour}. Block height ${c.height.toLocaleString('en-US')}.`;
  }],
  [/\bhash ?rate\b/, () => {
    const c = state.chain; if (!c?.hashrateEh) return null;
    return `Bitcoin hashrate: about ${Math.round(c.hashrateEh)} EH/s. Next difficulty change ${pct(c.difficulty.changePct, 1)} (estimate).`;
  }],
  [/\b(volume|vol)\b/, () => {
    const t = state.ticker; if (!t) return null;
    return `BTC/USDT 24h volume on Binance spot: ${big(t.volQuote24h)}.`;
  }],
];

function priceIntent(text) {
  // "!eth", "eth price", "price of sol", "how much is doge", "!price"
  let m = text.match(/^!([a-z0-9]{2,10})$/);
  if (m && m[1] !== 'price') return coinPrice(m[1]);
  m = text.match(/\b(?:price of|how much is|how much)\s+([a-z0-9]{2,10})\b/) || text.match(/\b([a-z0-9]{2,10})\s+price\b/);
  if (m && !['the', 'current', 'btc', 'what', 'whats'].includes(m[1])) {
    const a = coinPrice(m[1]);
    if (a) return a;
  }
  if (/\b(price|btc|bitcoin|how much)\b/.test(text)) return coinPrice('BTC');
  return null;
}

function isForBot(text) {
  return text.startsWith('!') || /\?/.test(text) || /^(what|whats|what's|how|when|where|is|any|next|current)\b/.test(text);
}

function answer(raw) {
  const text = raw.toLowerCase().trim();
  if (!text || !isForBot(text)) return null;
  for (const [re, fn] of INTENTS) {
    if (re.test(text)) {
      const a = fn();
      if (a) return a;
    }
  }
  return priceIntent(text);
}

function handle(user, text, opts = {}) {
  const now = Date.now();
  const key = (user || 'anon').toLowerCase();
  if (!opts.ignoreCooldown && lastAsked.has(key) && now - lastAsked.get(key) < COOLDOWN_MS) return null;
  const a = answer(text);
  if (!a) return null;
  lastAsked.set(key, now);
  if (lastAsked.size > 2000) for (const [k, t] of lastAsked) if (now - t > 3600000) lastAsked.delete(k);
  const out = a.length > 195 ? a.slice(0, 192) + '...' : a;
  state.chat.recent.unshift({ user: user || 'viewer', q: text.slice(0, 80), a: out, t: now });
  state.chat.recent.length = Math.min(state.chat.recent.length, 10);
  markDirty('chat');
  return out;
}

module.exports = { handle, answer };
