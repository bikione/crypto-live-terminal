// DEMO mode: made-up data so the screen can be designed and tested
// without any internet connection. Never stream this as real data;
// the screen shows a DEMO DATA badge while it runs.
const { state, markDirty, setSource } = require('../state');
const { DAY } = require('../util');
const { OrderBook } = require('../analytics/orderbook');
const flow = require('../analytics/flow');
const history = require('./history');

let seed = 42;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());

// Rough shape of BTC history (demo only, not real prices)
const ANCHORS = [
  ['2011-08-20', 11], ['2011-11-18', 2.3], ['2012-08-17', 13], ['2013-04-10', 190], ['2013-07-05', 70],
  ['2013-11-30', 1130], ['2014-04-10', 360], ['2014-06-01', 650], ['2015-01-14', 178], ['2016-06-17', 750],
  ['2017-01-04', 1130], ['2017-03-25', 900], ['2017-12-17', 19100], ['2018-02-06', 6900], ['2018-05-05', 9800],
  ['2018-12-15', 3240], ['2019-06-26', 12900], ['2020-03-12', 4900], ['2020-11-30', 19700], ['2021-04-14', 63500],
  ['2021-07-20', 29800], ['2021-11-10', 67500], ['2022-06-18', 19000], ['2022-11-21', 15800], ['2023-07-13', 31400],
  ['2023-09-11', 25100], ['2024-03-14', 73000], ['2024-08-05', 54000], ['2024-12-17', 106000], ['2025-04-08', 76300],
  ['2025-10-06', 124000], ['2026-02-20', 74000], ['2026-06-15', 61000], ['2026-09-10', 55000], ['2026-11-21', 50500],
  ['2026-12-11', 57800],
];

function synthHistory() {
  const pts = ANCHORS.map(([d, p]) => [Date.parse(d), Math.log(p)]);
  const out = [];
  let noise = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const [t0, l0] = pts[k];
    const [t1, l1] = pts[k + 1];
    for (let t = t0; t < t1; t += DAY) {
      const f = (t - t0) / (t1 - t0);
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * f);
      noise = noise * 0.93 + gauss() * 0.022;
      const damp = Math.sin(Math.PI * f);
      out.push([t, +Math.exp(l0 + (l1 - l0) * ease + noise * damp).toFixed(2)]);
    }
  }
  out.push([pts[pts.length - 1][0], Math.exp(pts[pts.length - 1][1])]);
  return out;
}

function resample(daily, days) {
  const out = [];
  for (let i = 0; i < daily.length; i += days) {
    const chunk = daily.slice(i, i + days).map((d) => d[1]);
    out.push([daily[i][0], chunk[0], Math.max(...chunk) * 1.01, Math.min(...chunk) * 0.99, chunk[chunk.length - 1], 1000 + rnd() * 5000]);
  }
  return out;
}

const COINS = [
  ['BTC', 1150e9], ['ETH', 290e9], ['XRP', 120e9], ['BNB', 95e9], ['SOL', 70e9], ['TRX', 26e9], ['DOGE', 24e9], ['ADA', 20e9],
  ['HYPE', 15e9], ['LINK', 11e9], ['BCH', 10e9], ['XLM', 9e9], ['AVAX', 8e9], ['SUI', 8e9], ['LTC', 7e9], ['HBAR', 7e9],
  ['TON', 6e9], ['XMR', 6e9], ['SHIB', 5.5e9], ['DOT', 5e9], ['UNI', 5e9], ['AAVE', 4.5e9], ['CRO', 4e9], ['NEAR', 3.5e9],
  ['APT', 3.2e9], ['PEPE', 3e9], ['ONDO', 3e9], ['ICP', 2.8e9], ['ETC', 2.6e9], ['TAO', 2.6e9], ['KAS', 2.2e9], ['POL', 2e9],
  ['ARB', 1.9e9], ['ATOM', 1.9e9], ['VET', 1.8e9], ['RENDER', 1.7e9], ['ALGO', 1.7e9], ['FIL', 1.6e9], ['ENA', 1.6e9], ['OP', 1.4e9],
  ['INJ', 1.3e9], ['SEI', 1.2e9], ['STX', 1.1e9], ['IMX', 1e9], ['BONK', 1e9], ['GRT', 0.9e9], ['JUP', 0.9e9], ['WLD', 0.9e9], ['FET', 0.8e9], ['TIA', 0.8e9],
];

const HEADLINES = [
  'Demo headline: spot bitcoin ETFs see a third straight day of inflows',
  'Demo headline: Ethereum developers set date for next network upgrade',
  'Demo headline: stablecoin supply reaches a new record',
  'Demo headline: miners move coins to exchanges as hashrate climbs',
  'Demo headline: Solana DeFi volume rises for the fifth week',
  'Demo headline: traders price in the next Fed decision',
  'Demo headline: large options expiry approaches on Friday',
  'Demo headline: exchange reserves of bitcoin fall to a multi-year low',
];

const book = new OrderBook();
let price = 57800;
let walls = [];

function rebuildBook() {
  const bids = []; const asks = [];
  if (rnd() < 0.05 || !walls.length) {
    walls = Array.from({ length: 10 }, () => ({ p: Math.round(price * (1 + (rnd() - 0.5) * 0.035) / 10) * 10, q: 8 + rnd() * 40 }));
  }
  for (let d = 1; d <= 1300; d += 1) {
    const base = 0.4 + 2.5 * Math.exp(-d / 120) + rnd() * 0.6;
    const pb = Math.round((price - d) * 100) / 100;
    const pa = Math.round((price + d) * 100) / 100;
    let qb = base * (Math.round(pb) % 500 === 0 ? 6 : Math.round(pb) % 100 === 0 ? 2.5 : 1);
    let qa = base * (Math.round(pa) % 500 === 0 ? 6 : Math.round(pa) % 100 === 0 ? 2.5 : 1);
    for (const w of walls) { if (Math.abs(w.p - pb) < 1) qb += w.q; if (Math.abs(w.p - pa) < 1) qa += w.q; }
    bids.push([pb, qb.toFixed(3)]); asks.push([pa, qa.toFixed(3)]);
  }
  book.applySnapshot(bids, asks);
}

function start() {
  state.meta.demo = true;
  setSource('demo', 'ok', 'Made-up data');
  const daily = synthHistory();
  history.setDaily(daily);
  price = daily[daily.length - 1][1];

  // candles
  state.candles['1d'] = resample(daily.slice(-400), 1);
  state.candles['1w'] = resample(daily.slice(-2100), 7);
  const h4 = [];
  let p4 = daily[daily.length - 51][1];
  const t4 = Math.floor(Date.now() / (4 * 3600000)) * 4 * 3600000 - 299 * 4 * 3600000;
  for (let i = 0; i < 300; i++) {
    const target = daily[Math.min(daily.length - 1, daily.length - 51 + Math.floor(i / 6))][1];
    const o = p4; p4 = p4 + (target - p4) * 0.2 + gauss() * p4 * 0.006;
    h4.push([t4 + i * 4 * 3600000, o, Math.max(o, p4) * (1 + rnd() * 0.004), Math.min(o, p4) * (1 - rnd() * 0.004), p4, 500 + rnd() * 2000]);
  }
  state.candles['4h'] = h4;
  price = h4[h4.length - 1][4];
  // 1-minute candles for the last 10 hours, then 5-minute candles built from them
  const m1 = [];
  let pm = price * 0.99;
  const t0 = Math.floor(Date.now() / 300000) * 300000 - 599 * 60000;
  for (let i = 0; i < 600; i++) {
    const o = pm; pm = pm + gauss() * 22 + (price - pm) * 0.004;
    m1.push([t0 + i * 60000, o, Math.max(o, pm) + rnd() * 15, Math.min(o, pm) - rnd() * 15, pm, 5 + rnd() * 40]);
  }
  state.candles['1m'] = m1;
  const m5 = [];
  for (let i = 0; i < m1.length; i += 5) {
    const ch = m1.slice(i, i + 5);
    m5.push([ch[0][0], ch[0][1], Math.max(...ch.map((c) => c[2])), Math.min(...ch.map((c) => c[3])), ch[ch.length - 1][4], ch.reduce((a, c) => a + c[5], 0)]);
  }
  state.candles['5m'] = m5;
  price = pm;
  markDirty('candles');

  // order-flow history for the chart window
  for (const c of m1.slice(-480, -1)) {
    const buy = 2e6 + rnd() * 6e6; const sell = 2e6 + rnd() * 6e6 + (c[4] < c[1] ? 2e6 : 0);
    state.flow.cvd.push([c[0], buy - sell, buy, sell]);
    if (rnd() < 0.08) {
      const usd = 1e5 * (1 + rnd() * 8) ** 1.3;
      state.flow.bigTrades.unshift({ t: c[0] + rnd() * 60000, price: c[3] + rnd() * (c[2] - c[3]), qty: usd / c[4], usd: Math.round(usd), side: rnd() < 0.5 ? 'buy' : 'sell' });
    }
  }
  state.flow.bigTrades.sort((a, b) => b.t - a.t);
  state.flow.bigTrades.length = Math.min(200, state.flow.bigTrades.length);

  // heat history so the chart isn't empty at start
  rebuildBook();
  flow.attachBook(book);
  const binUsd = state.heat.binUsd;
  const stepMs = flow.SAMPLE_MS;
  const cols = Math.floor((flow.KEEP_MIN * 60000) / stepMs);
  for (let i = cols; i > 0; i--) {
    const t = Date.now() - i * stepMs;
    const c = m1[Math.max(0, m1.length - 1 - Math.floor((i * stepMs) / 60000))];
    const mid = c[4];
    const base = Math.floor((mid * (1 - flow.RANGE_PCT)) / binUsd) * binUsd;
    const n = Math.ceil((mid * 2 * flow.RANGE_PCT) / binUsd) + 1;
    const saved = price; price = mid; rebuildBook(); price = saved;
    state.heat.columns.push({ t, base, bins: book.column(base, binUsd, n) });
  }
  rebuildBook();

  // live loop
  setInterval(() => {
    const now = Date.now();
    const drift = gauss() * 2.2;
    price = Math.max(1000, price + drift);
    const n = 1 + Math.floor(rnd() * 6);
    for (let i = 0; i < n; i++) {
      const side = rnd() < 0.5 + drift * 0.03 ? 'buy' : 'sell';
      const big = rnd() < 0.004;
      const qty = big ? 2 + rnd() * 8 : rnd() * 0.15;
      flow.onTrade(now, price, qty, side);
    }
    for (const [tf, ms] of [['1m', 60000], ['5m', 300000]]) {
      const arr = state.candles[tf];
      const bucket = Math.floor(now / ms) * ms;
      let last = arr[arr.length - 1];
      if (last[0] !== bucket) { last = [bucket, price, price, price, price, 0]; arr.push(last); if (arr.length > 600) arr.shift(); }
      last[2] = Math.max(last[2], price); last[3] = Math.min(last[3], price); last[4] = price; last[5] += n * 0.05;
    }
    for (const tf of ['4h', '1d', '1w']) {
      const l = state.candles[tf][state.candles[tf].length - 1];
      l[4] = price; l[2] = Math.max(l[2], price); l[3] = Math.min(l[3], price);
    }
    markDirty('liveCandle');
    const d24 = daily[daily.length - 2][1];
    state.ticker = {
      price, open24h: d24, high24h: Math.max(price, d24 * 1.03), low24h: Math.min(price, d24 * 0.98),
      changePct24h: (price / d24 - 1) * 100, volQuote24h: 1.8e9 + rnd() * 1e8, ts: now,
    };
    markDirty('ticker');
  }, 250);
  setInterval(rebuildBook, 1000);

  state.perp = { source: 'Hyperliquid', funding: 0.0000125, fundingApr: 0.0000125 * 24 * 365, oi: 31000, oiUsd: 31000 * price, markPx: price, premium: 0.0002, dayVolUsd: 2.1e9, ts: Date.now() };
  state.fng = { value: 34, label: 'Fear', ts: Date.now(), history: Array.from({ length: 31 }, (_, i) => [Date.now() - (30 - i) * DAY, Math.round(25 + 20 * Math.sin(i / 5) + rnd() * 8)]), source: 'alternative.me' };
  const refreshMarket = () => {
    state.market = {
      coins: COINS.map(([sym, mcap], i) => ({ sym, name: sym, mcap: mcap * (0.97 + rnd() * 0.06), price: sym === 'BTC' ? price : +(3000 / (i + 1) ** 1.6).toPrecision(4), chg24: +(gauss() * 4 + 0.8).toFixed(2), chg7d: +(gauss() * 9).toFixed(2) })),
      global: { totalMcap: 2.05e12, totalVol: 9.1e10, btcDom: 58.4, ethDom: 11.2, mcapChg24: 1.3 },
      ts: Date.now(), source: 'CoinGecko',
    };
    markDirty('market');
  };
  refreshMarket();
  setInterval(refreshMarket, 30000);
  state.news = HEADLINES.map((title, i) => ({ title, source: ['CoinDesk', 'Cointelegraph', 'Decrypt', 'The Block'][i % 4], ts: Date.now() - i * 37 * 60000, url: '' }));
  state.chain = {
    height: 927400, fees: { fast: 6, half: 4, hour: 3 }, hashrateEh: 1080,
    difficulty: { changePct: 1.8, retargetTs: Date.now() + 5 * DAY, progress: 62 },
    halving: { block: 1050000, blocksLeft: 1050000 - 927400, etaTs: Date.now() + (1050000 - 927400) * 600000 },
    source: 'mempool.space',
  };
  ['perp', 'fng', 'news', 'chain'].forEach(markDirty);
}

module.exports = { start };
