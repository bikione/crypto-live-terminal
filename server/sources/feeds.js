// Slower data feeds: perp funding / open interest, market heatmap,
// Fear & Greed, news headlines and Bitcoin network stats.
const { state, markDirty, setSource } = require('../state');
const { getJson, every } = require('../util');

// ---------- Hyperliquid: funding + open interest (works from the US) ----------
async function pollPerp(coin = 'BTC') {
  const [meta, ctxs] = await getJson('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
  });
  const i = meta.universe.findIndex((u) => u.name === coin);
  if (i < 0) throw new Error(`${coin} not on Hyperliquid`);
  const c = ctxs[i];
  const mark = +c.markPx;
  state.perp = {
    source: 'Hyperliquid',
    funding: +c.funding,              // per hour
    fundingApr: +c.funding * 24 * 365,
    oi: +c.openInterest,              // coins
    oiUsd: +c.openInterest * mark,
    markPx: mark,
    premium: +c.premium,
    dayVolUsd: +c.dayNtlVlm,
    ts: Date.now(),
  };
  markDirty('perp');
  setSource('hyperliquid', 'ok');
}

// ---------- CoinGecko: top coins for the market heatmap ----------
const SKIP = new Set([
  'usdt', 'usdc', 'dai', 'usde', 'fdusd', 'usds', 'pyusd', 'tusd', 'usdd', 'usd1', 'rlusd', 'usdtb', 'usdf', 'gho', 'frax', 'bsc-usd', 'buidl', 'usdy', 'susde', 'susds', 'syrupusdc', 'usdg', 'eurc', 'usdx',
  'wbtc', 'weth', 'steth', 'wsteth', 'weeth', 'cbbtc', 'reth', 'meth', 'rseth', 'lbtc', 'solvbtc', 'jitosol', 'msol', 'bnsol', 'wbeth', 'ezeth', 'clbtc', 'tbtc', 'btcb', 'xaut', 'paxg', 'figr_heloc', 'bfusd', 'ustb', 'wbt', 'leo',
]);

async function pollMarket() {
  const key = process.env.COINGECKO_DEMO_KEY;
  const headers = key ? { 'x-cg-demo-api-key': key } : {};
  const rows = await getJson(
    'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h,7d',
    { headers });
  const coins = rows
    .filter((r) => !SKIP.has((r.symbol || '').toLowerCase()) && r.market_cap > 0)
    .slice(0, 50)
    .map((r) => ({
      sym: r.symbol.toUpperCase(), name: r.name, price: r.current_price,
      mcap: r.market_cap, chg24: r.price_change_percentage_24h ?? 0,
      chg7d: r.price_change_percentage_7d_in_currency ?? null,
    }));
  let global = state.market?.global || null;
  try {
    const g = (await getJson('https://api.coingecko.com/api/v3/global', { headers })).data;
    global = {
      totalMcap: g.total_market_cap.usd,
      totalVol: g.total_volume.usd,
      btcDom: g.market_cap_percentage.btc,
      ethDom: g.market_cap_percentage.eth,
      mcapChg24: g.market_cap_change_percentage_24h_usd,
    };
  } catch (e) { console.warn('[coingecko global]', e.message); }
  state.market = { coins, global, ts: Date.now(), source: 'CoinGecko' };
  markDirty('market');
  setSource('coingecko', 'ok');
}

// ---------- Fear & Greed (alternative.me, attribution required on screen) ----------
async function pollFng() {
  const j = await getJson('https://api.alternative.me/fng/?limit=31');
  const d = j.data || [];
  if (!d.length) throw new Error('empty');
  state.fng = {
    value: +d[0].value,
    label: d[0].value_classification,
    ts: +d[0].timestamp * 1000,
    history: d.map((x) => [+x.timestamp * 1000, +x.value]).reverse(),
    source: 'alternative.me',
  };
  markDirty('fng');
  setSource('feargreed', 'ok');
}

// ---------- News: CryptoPanic if a key is set, otherwise RSS headlines ----------
const RSS = [
  ['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'],
  ['Cointelegraph', 'https://cointelegraph.com/rss'],
  ['Decrypt', 'https://decrypt.co/feed'],
  ['The Block', 'https://www.theblock.co/rss.xml'],
];

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#8217;/g, "'")
    .replace(/&#8216;/g, "'").replace(/&#8220;|&#8221;/g, '"').replace(/&#8211;|&#8212;/g, '-')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#\d+;/g, '')
    .trim();
}

function parseRss(xml, source) {
  const items = xml.match(/<item[\s\S]*?<\/item>/g) || [];
  return items.slice(0, 15).map((it) => {
    const tag = (n) => { const m = it.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`)); return m ? decode(m[1]) : ''; };
    return { title: tag('title'), url: tag('link'), ts: Date.parse(tag('pubDate')) || Date.now(), source };
  }).filter((x) => x.title);
}

async function pollNews() {
  const key = process.env.CRYPTOPANIC_KEY;
  let list = [];
  if (key) {
    try {
      const j = await getJson(`https://cryptopanic.com/api/developer/v2/posts/?auth_token=${key}&public=true&kind=news`);
      list = (j.results || []).map((r) => ({
        title: r.title, url: r.original_url || r.url || '', ts: Date.parse(r.published_at),
        source: (r.source && (r.source.title || r.source.domain)) || 'CryptoPanic', via: 'CryptoPanic',
      }));
    } catch (e) { console.warn('[cryptopanic]', e.message); }
  }
  if (!list.length) {
    const results = await Promise.allSettled(RSS.map(([name, url]) => getJson(url, { text: true }).then((x) => parseRss(x, name))));
    for (const r of results) if (r.status === 'fulfilled') list.push(...r.value);
  }
  if (!list.length) throw new Error('no headlines');
  const seen = new Set();
  state.news = list
    .filter((n) => { const k = n.title.toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 25);
  markDirty('news');
  setSource('news', 'ok', key ? 'CryptoPanic' : 'RSS');
}

// ---------- Bitcoin network: mempool.space ----------
const HALVING_BLOCK = 1050000;

async function pollChain() {
  const base = 'https://mempool.space/api';
  const height = +(await getJson(`${base}/blocks/tip/height`, { text: true }));
  const fees = await getJson(`${base}/v1/fees/recommended`);
  const diff = await getJson(`${base}/v1/difficulty-adjustment`);
  let hashrateEh = state.chain?.hashrateEh ?? null;
  try {
    const h = await getJson(`${base}/v1/mining/hashrate/3d`);
    hashrateEh = h.currentHashrate / 1e18;
  } catch (e) { /* keep last */ }
  const avgBlockMs = diff.timeAvg || 600000;
  const blocksLeft = HALVING_BLOCK - height;
  state.chain = {
    height,
    fees: { fast: fees.fastestFee, half: fees.halfHourFee, hour: fees.hourFee },
    hashrateEh,
    difficulty: { changePct: diff.difficultyChange, retargetTs: diff.estimatedRetargetDate, progress: diff.progressPercent },
    halving: { block: HALVING_BLOCK, blocksLeft, etaTs: Date.now() + blocksLeft * avgBlockMs },
    source: 'mempool.space',
  };
  markDirty('chain');
  setSource('mempool', 'ok');
}

function start() {
  every(20000, 'hyperliquid', () => pollPerp('BTC'));
  every(180000, 'coingecko', pollMarket);
  every(15 * 60000, 'feargreed', pollFng);
  every(5 * 60000, 'news', pollNews);
  every(60000, 'mempool', pollChain);
}

module.exports = { start, parseRss };
