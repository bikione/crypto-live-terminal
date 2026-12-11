// Order flow built from live trades and the order book:
// per-minute CVD, big taker bursts, buy/sell pressure and the heatmap columns.
const { state, bus, markDirty } = require('../state');
const { readJson } = require('../util');

const cfg = readJson('config/screen.json', {}).nowChart || {};
const BIG_USD = cfg.bigTradeUsd || 100000;
const BIN_USD = cfg.heatmapBinUsd || 10;
const RANGE_PCT = (cfg.heatmapRangePct || 2) / 100;
const SAMPLE_MS = (cfg.heatmapSampleSeconds || 30) * 1000;
const KEEP_MIN = cfg.chartMinutes || cfg.candleMinutes || 480;

state.heat.binUsd = BIN_USD;

let burst = null; // consecutive same-side trades merged into one taker order

function flushBurst() {
  if (!burst) return;
  if (burst.usd >= BIG_USD) {
    const t = {
      t: burst.t,
      price: Math.round((burst.usd / burst.qty) * 100) / 100,
      qty: Math.round(burst.qty * 1000) / 1000,
      usd: Math.round(burst.usd),
      side: burst.side,
    };
    state.flow.bigTrades.unshift(t);
    state.flow.bigTrades.length = Math.min(state.flow.bigTrades.length, 200);
    markDirty('flow');
  }
  burst = null;
}

// side: 'buy' when the taker bought (price lifted), 'sell' when the taker sold
function onTrade(t, price, qty, side) {
  const usd = price * qty;
  const minute = Math.floor(t / 60000) * 60000;
  const cvd = state.flow.cvd;
  let last = cvd[cvd.length - 1];
  if (!last || last[0] !== minute) {
    last = [minute, 0, 0, 0]; // [minute, deltaUsd, buyUsd, sellUsd]
    cvd.push(last);
    while (cvd.length && cvd[0][0] < minute - KEEP_MIN * 60000) cvd.shift();
  }
  if (side === 'buy') { last[1] += usd; last[2] += usd; } else { last[1] -= usd; last[3] += usd; }

  if (burst && burst.side === side && t - burst.lastT <= 120) {
    burst.usd += usd; burst.qty += qty; burst.lastT = t;
  } else {
    flushBurst();
    burst = { side, t, lastT: t, usd, qty };
  }
  markDirty('flow');
}

function updatePressure() {
  const cutoff = Date.now() - 5 * 60000;
  let b = 0;
  let s = 0;
  for (const c of state.flow.cvd) if (c[0] >= cutoff - 60000) { b += c[2]; s += c[3]; }
  state.flow.buyUsd5m = Math.round(b);
  state.flow.sellUsd5m = Math.round(s);
}

let bookRef = null;
function attachBook(book) {
  bookRef = book;
}

function sampleHeat() {
  if (!bookRef) return;
  const mid = bookRef.mid();
  if (!mid) return;
  const lo = mid * (1 - RANGE_PCT);
  const base = Math.floor(lo / BIN_USD) * BIN_USD;
  const nBins = Math.ceil((mid * 2 * RANGE_PCT) / BIN_USD) + 1;
  const col = { t: Date.now(), base, bins: bookRef.column(base, BIN_USD, nBins) };
  const cols = state.heat.columns;
  cols.push(col);
  const keep = Math.ceil((KEEP_MIN * 60000) / SAMPLE_MS) + 6;
  while (cols.length > keep) cols.shift();
  bus.emit('heatcol', col);

  const w = bookRef.walls(mid);
  state.book = { bids: w.bids, asks: w.asks, mid: Math.round(mid * 100) / 100 };
  markDirty('book');
  bookRef.prune(mid);
}

function start() {
  setInterval(flushBurst, 500);
  setInterval(updatePressure, 2000);
  setInterval(sampleHeat, SAMPLE_MS);
}

module.exports = { onTrade, attachBook, start, BIN_USD, SAMPLE_MS, RANGE_PCT, KEEP_MIN };
