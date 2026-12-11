// One shared store for everything the screen shows.
// Sources write into it and call markDirty(key); the server sends the
// changed keys to every open screen a few times a second.
const { EventEmitter } = require('events');

const bus = new EventEmitter();
bus.setMaxListeners(50);

const state = {
  meta: { demo: false, startedAt: Date.now(), sources: {} },
  ticker: null,          // { price, open24h, high24h, low24h, changePct24h, volQuote24h, ts }
  candles: { '1m': [], '5m': [], '4h': [], '1d': [], '1w': [] }, // [t, o, h, l, c, v]
  heat: { binUsd: 10, columns: [] }, // { t, base, bins: [qty...] }
  flow: { cvd: [], bigTrades: [], buyUsd5m: 0, sellUsd5m: 0 },
  book: { bids: [], asks: [], mid: null }, // walls: [price, qtyBtc]
  perp: null,            // { funding, oi, oiUsd, markPx, premium, source }
  fng: null,             // { value, label, ts, history: [[ts, value]] }
  market: null,          // { coins: [...], global: {...}, ts }
  news: [],              // [{ title, source, url, ts }]
  chain: null,           // { height, fees, hashrateEh, difficulty, halving }
  events: [],            // [{ ts, title, kind, note }]
  cycles: null,
  risk: null,
  monthly: null,
  chat: { recent: [] },
};

const dirty = new Set();

function markDirty(key) {
  dirty.add(key);
}

function takeDirty() {
  const keys = [...dirty];
  dirty.clear();
  return keys;
}

function setSource(name, status, detail) {
  state.meta.sources[name] = { status, detail: detail || '', ts: Date.now() };
  markDirty('meta');
}

module.exports = { state, bus, markDirty, takeDirty, setSource };
