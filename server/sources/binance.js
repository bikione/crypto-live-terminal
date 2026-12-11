// Binance SPOT public market data (works from the US through the
// "market data only" hosts). Trades, order book, candles and 24h ticker.
const { state, markDirty, setSource } = require('../state');
const { getJson, every, sleep } = require('../util');
const { OrderBook } = require('../analytics/orderbook');
const flow = require('../analytics/flow');

const REST = 'https://data-api.binance.vision';
const WS = 'wss://data-stream.binance.vision:9443/stream?streams=';

const book = new OrderBook();
flow.attachBook(book);

const toCandle = (k) => [k[0], +k[1], +k[2], +k[3], +k[4], +k[5]];

async function loadCandles(symbol) {
  const plan = [['1m', 500], ['5m', 300], ['4h', 300], ['1d', 400], ['1w', 300]];
  for (const [tf, limit] of plan) {
    const rows = await getJson(`${REST}/api/v3/klines?symbol=${symbol}&interval=${tf}&limit=${limit}`);
    state.candles[tf] = rows.map(toCandle);
  }
  markDirty('candles');
}

async function refreshHigherTf(symbol) {
  for (const [tf, limit] of [['4h', 300], ['1d', 400], ['1w', 300]]) {
    const rows = await getJson(`${REST}/api/v3/klines?symbol=${symbol}&interval=${tf}&limit=${limit}`);
    state.candles[tf] = rows.map(toCandle);
  }
  markDirty('candles');
}

// Keep the last candle of every timeframe in step with the live price.
function touchLive(price) {
  for (const tf of ['4h', '1d', '1w']) {
    const arr = state.candles[tf];
    const last = arr[arr.length - 1];
    if (!last) continue;
    last[4] = price;
    if (price > last[2]) last[2] = price;
    if (price < last[3]) last[3] = price;
  }
}

function onKline(k) {
  const c = [k.t, +k.o, +k.h, +k.l, +k.c, +k.v];
  const arr = state.candles[k.i] || state.candles['1m'];
  const last = arr[arr.length - 1];
  if (last && last[0] === c[0]) arr[arr.length - 1] = c;
  else if (!last || c[0] > last[0]) {
    arr.push(c);
    if (arr.length > 600) arr.shift();
  }
  if (k.i === '1m') touchLive(c[4]);
  markDirty('liveCandle');
}

function onTicker(d) {
  state.ticker = {
    price: +d.c, open24h: +d.o, high24h: +d.h, low24h: +d.l,
    changePct24h: +d.P, volQuote24h: +d.q, ts: d.E,
  };
  markDirty('ticker');
}

function connect(symbol) {
  const s = symbol.toLowerCase();
  const streams = [`${s}@aggTrade`, `${s}@depth@100ms`, `${s}@kline_1m`, `${s}@kline_5m`, `${s}@ticker`].join('/');
  let buffer = [];
  let synced = false;
  let lastU = 0;
  let closed = false;

  const ws = new WebSocket(WS + streams);
  // Watchdog: if the connection goes quiet for 60s without closing
  // (it happens on long 24/7 runs), drop it so it reconnects.
  let lastMsg = Date.now();
  const watchdog = setInterval(() => {
    if (Date.now() - lastMsg > 60000) {
      setSource('binance', 'down', 'No data for 60s, reconnecting');
      try { ws.close(); } catch { /* onclose reconnects */ }
    }
  }, 15000);

  const resync = async () => {
    synced = false;
    buffer = [];
    try {
      await sleep(400);
      const snap = await getJson(`${REST}/api/v3/depth?symbol=${symbol}&limit=5000`);
      book.applySnapshot(snap.bids, snap.asks);
      lastU = snap.lastUpdateId;
      const pending = buffer.filter((e) => e.u > lastU);
      buffer = [];
      for (const e of pending) {
        if (!synced) {
          if (e.U > lastU + 1) { return resync(); }
          synced = true;
        } else if (e.U !== lastU + 1) { return resync(); }
        book.applyDiff(e.b, e.a);
        lastU = e.u;
      }
      synced = true;
      setSource('binance-book', 'ok', 'Order book in sync');
    } catch (err) {
      setSource('binance-book', 'down', err.message);
      if (!closed) setTimeout(resync, 5000);
    }
  };

  ws.onopen = () => {
    setSource('binance', 'ok', 'Spot streams connected');
    resync();
  };

  ws.onmessage = (ev) => {
    lastMsg = Date.now();
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    const d = msg.data;
    if (!d) return;
    if (d.e === 'aggTrade') {
      // m = buyer is the maker -> the taker SOLD
      flow.onTrade(d.T, +d.p, +d.q, d.m ? 'sell' : 'buy');
    } else if (d.e === 'depthUpdate') {
      if (!synced) { buffer.push(d); return; }
      if (d.u <= lastU) return;
      if (d.U !== lastU + 1) { resync(); return; }
      book.applyDiff(d.b, d.a);
      lastU = d.u;
    } else if (d.e === 'kline') {
      onKline(d.k);
    } else if (d.e === '24hrTicker') {
      onTicker(d);
    }
  };

  ws.onclose = () => {
    if (closed) return;
    clearInterval(watchdog);
    closed = true;
    setSource('binance', 'down', 'Reconnecting');
    setTimeout(() => connect(symbol), 3000);
  };
  ws.onerror = () => { /* onclose follows */ };
}

async function start(symbol) {
  try {
    await loadCandles(symbol);
  } catch (e) {
    setSource('binance', 'down', e.message);
    console.warn('[binance] candles:', e.message);
  }
  every(60000, 'binance-tf', () => refreshHigherTf(symbol));
  connect(symbol);
}

module.exports = { start, book };
