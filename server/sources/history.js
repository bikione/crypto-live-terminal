// Daily BTC/USD closes back to 2011 (Bitstamp), cached on disk,
// with Binance daily candles as a fallback (from 2017 only).
const { state, setSource } = require('../state');
const { getJson, readJson, writeJson, every, sleep, DAY } = require('../util');

const CACHE = 'data/btc_daily.json';
let daily = readJson(CACHE, []); // [[dayStartUtc, close], ...]

function merge(rows) {
  const map = new Map(daily);
  for (const [t, c] of rows) map.set(Math.floor(t / DAY) * DAY, c);
  daily = [...map.entries()].sort((a, b) => a[0] - b[0]);
}

async function fromBitstamp() {
  let start = daily.length ? daily[daily.length - 1][0] / 1000 - 86400 * 3 : Date.UTC(2011, 7, 18) / 1000;
  for (let page = 0; page < 12; page++) {
    const j = await getJson(`https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000&start=${Math.floor(start)}`);
    const rows = (j.data && j.data.ohlc) || [];
    if (!rows.length) break;
    merge(rows.map((r) => [+r.timestamp * 1000, +r.close]));
    const last = +rows[rows.length - 1].timestamp;
    if (rows.length < 1000 || last * 1000 > Date.now() - DAY * 2) break;
    start = last + 86400;
    await sleep(400);
  }
}

async function fromBinance() {
  let startTime = daily.length ? daily[daily.length - 1][0] - DAY * 3 : Date.UTC(2017, 7, 17);
  for (let page = 0; page < 6; page++) {
    const rows = await getJson(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=1000&startTime=${startTime}`);
    if (!rows.length) break;
    merge(rows.map((k) => [k[0], +k[4]]));
    if (rows.length < 1000) break;
    startTime = rows[rows.length - 1][0] + DAY;
  }
}

async function refresh() {
  try {
    await fromBitstamp();
    setSource('history', 'ok', 'Bitstamp daily');
  } catch (e) {
    console.warn('[history] Bitstamp failed, using Binance:', e.message);
    await fromBinance();
    setSource('history', 'ok', 'Binance daily (from 2017)');
  }
  if (daily.length) writeJson(CACHE, daily);
}

// Daily series with today's close replaced by the live price.
function getDaily() {
  const out = daily.slice();
  const live = state.ticker?.price;
  if (live && out.length) {
    const today = Math.floor(Date.now() / DAY) * DAY;
    if (out[out.length - 1][0] === today) out[out.length - 1] = [today, live];
    else if (out[out.length - 1][0] < today) out.push([today, live]);
  }
  return out;
}

function setDaily(rows) {
  daily = rows;
}

function start(onUpdate) {
  every(6 * 3600000, 'history', async () => {
    await refresh();
    onUpdate();
  });
}

module.exports = { start, getDaily, setDaily };
