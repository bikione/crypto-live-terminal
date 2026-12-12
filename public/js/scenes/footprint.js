// Market "footprint": the top 50 coins as packed bubbles, sized by
// market cap, grouped and coloured by category. Small coins get a
// leader line to a label column, like a print infographic.
import { C, SANS, MONO, fmt, fitCanvas, easeOut, clamp } from '../util.js';
import { store } from '../store.js';

export const CATEGORIES = [
  { id: 'btc', name: 'Bitcoin', color: '#f08c4a', syms: ['BTC', 'BCH', 'BSV'] },
  { id: 'l1', name: 'Smart-contract chains', color: '#8cbf3f', syms: ['ETH', 'SOL', 'ADA', 'AVAX', 'SUI', 'TRX', 'TON', 'DOT', 'NEAR', 'APT', 'ICP', 'ETC', 'KAS', 'ALGO', 'ATOM', 'SEI', 'HBAR', 'XTZ', 'EGLD', 'S', 'FTM', 'TIA', 'MOVE', 'BERA', 'XDC', 'FLOW', 'MINA', 'KAIA'] },
  { id: 'pay', name: 'Payments', color: '#5bc8e8', syms: ['XRP', 'XLM', 'LTC', 'XMR', 'ZEC', 'DASH', 'BTT', 'PI'] },
  { id: 'cex', name: 'Exchange tokens', color: '#b07a56', syms: ['BNB', 'CRO', 'LEO', 'OKB', 'BGB', 'KCS', 'GT', 'HT', 'WBT', 'MX'] },
  { id: 'defi', name: 'DeFi', color: '#9a7fd1', syms: ['UNI', 'AAVE', 'ONDO', 'ENA', 'JUP', 'INJ', 'MKR', 'SKY', 'LDO', 'CRV', 'PENDLE', 'HYPE', 'RAY', 'CAKE', 'ENS', 'COMP', 'SYRUP', 'MORPHO', 'ETHFI', 'JTO', 'DYDX', 'GMX', '1INCH'] },
  { id: 'meme', name: 'Meme coins', color: '#e64aa8', syms: ['DOGE', 'SHIB', 'PEPE', 'BONK', 'WIF', 'TRUMP', 'FLOKI', 'PENGU', 'SPX', 'FARTCOIN', 'BRETT', 'POPCAT'] },
  { id: 'l2', name: 'Layer 2 and scaling', color: '#4a90d9', syms: ['ARB', 'OP', 'POL', 'MATIC', 'IMX', 'STX', 'MNT', 'STRK', 'ZK', 'BASE'] },
  { id: 'ai', name: 'AI and data', color: '#e03c31', syms: ['TAO', 'RENDER', 'FET', 'GRT', 'WLD', 'VIRTUAL', 'AKT', 'AR', 'FIL', 'IP'] },
  { id: 'infra', name: 'Oracles and infrastructure', color: '#c8d94a', syms: ['LINK', 'VET', 'QNT', 'THETA', 'HNT', 'JASMY', 'PYTH', 'W'] },
  { id: 'other', name: 'Other', color: '#8a8070', syms: [] },
];
const CAT_OF = new Map();
for (const c of CATEGORIES) for (const s of c.syms) CAT_OF.set(s, c);
const catFor = (sym) => CAT_OF.get(sym) || CATEGORIES[CATEGORIES.length - 1];

let layout = null; // { key, w, h, nodes: [{ sym, x, y, r, cat, coin }] }

function rand(i) {
  const x = Math.sin(i * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function buildLayout(coins, w, h, area) {
  const key = coins.map((c) => c.sym).join(',') + `|${w}x${h}`;
  const prev = layout && layout.key === key ? layout : null;
  const total = coins.reduce((a, c) => a + c.mcap, 0);
  const k = Math.sqrt((0.45 * area.w * area.h) / (Math.PI * total));
  const cx = area.x + area.w / 2; const cy = area.y + area.h / 2;

  // category centres on an ellipse, the biggest category in the middle
  const cats = CATEGORIES.map((c) => ({ ...c, total: coins.filter((x) => catFor(x.sym).id === c.id).reduce((a, x) => a + x.mcap, 0) }))
    .filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  const centres = new Map();
  cats.forEach((c, i) => {
    if (i === 0) { centres.set(c.id, [cx - area.w * 0.08, cy]); return; }
    const a = -Math.PI / 2 + ((i - 1) / Math.max(1, cats.length - 1)) * Math.PI * 2;
    centres.set(c.id, [cx + Math.cos(a) * area.w * 0.36, cy + Math.sin(a) * area.h * 0.36]);
  });

  const nodes = coins.map((coin, i) => {
    const cat = catFor(coin.sym);
    const r = Math.max(5, k * Math.sqrt(coin.mcap));
    const old = prev?.nodes.find((n) => n.sym === coin.sym);
    const [ccx, ccy] = centres.get(cat.id);
    return { sym: coin.sym, coin, cat, r, x: old ? old.x : ccx + (rand(i) - 0.5) * 60, y: old ? old.y : ccy + (rand(i + 99) - 0.5) * 60 };
  });

  const iters = prev ? 60 : 420;
  for (let it = 0; it < iters; it++) {
    const pull = it < iters * 0.7 ? 0.03 : 0.012;
    for (const n of nodes) {
      const [ccx, ccy] = centres.get(n.cat.id);
      n.x += (ccx - n.x) * pull; n.y += (ccy - n.y) * pull;
      n.x += (cx - n.x) * 0.006; n.y += (cy - n.y) * 0.006;
    }
    for (let a = 0; a < nodes.length; a++) {
      for (let b = a + 1; b < nodes.length; b++) {
        const p = nodes[a]; const q = nodes[b];
        const dx = q.x - p.x; const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const min = p.r + q.r + 2.5;
        if (d < min) {
          const push = (min - d);
          const wp = q.r * q.r / (p.r * p.r + q.r * q.r);
          p.x -= (dx / d) * push * wp; p.y -= (dy / d) * push * wp;
          q.x += (dx / d) * push * (1 - wp); q.y += (dy / d) * push * (1 - wp);
        }
      }
    }
    for (const n of nodes) {
      n.x = clamp(n.x, area.x + n.r, area.x + area.w - n.r);
      n.y = clamp(n.y, area.y + n.r, area.y + area.h - n.r);
    }
  }
  layout = { key, nodes, cats };
  return layout;
}

export const scene = {
  id: 'footprint',
  title: () => 'Crypto market footprint · top 50 coins by size',
  subtitle: () => 'Bubble size = market cap. Colour = what kind of coin it is. Ring and % = price change in the last 24 hours.',

  draw(canvas, now, age) {
    const m = store.state?.market;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (!m?.coins?.length) { ctx.fillStyle = C.muted; ctx.font = `500 20px ${SANS}`; ctx.fillText('Loading market data…', 30, 50); return; }

    const colW = 200;
    const area = { x: colW + 30, y: 14, w: w - colW * 2 - 60, h: h - 40 };
    const coins = m.coins.slice().sort((a, b) => b.mcap - a.mcap);
    const lay = layout && layout.key === coins.map((c) => c.sym).join(',') + `|${w}x${h}` && layout.mcapTs === m.ts ? layout : buildLayout(coins, w, h, area);
    lay.mcapTs = m.ts;
    const cx = area.x + area.w / 2;

    // legend (top left)
    ctx.font = `700 15px ${SANS}`; ctx.fillStyle = C.text;
    ctx.fillText('KIND OF COIN', 20, 30);
    lay.cats.forEach((c, i) => {
      const y = 58 + i * 26;
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(28, y - 5, 7, 0, 7); ctx.fill();
      ctx.fillStyle = C.text; ctx.font = `600 15px ${SANS}`;
      ctx.fillText(c.name, 44, y);
    });
    const legendBottom = 58 + lay.cats.length * 26;

    // bubbles
    const small = [];
    lay.nodes.forEach((n, i) => {
      const p = easeOut((age - i * 40) / 600);
      if (p <= 0) return;
      const fy = Math.sin(now / 1600 + i) * 1.2;
      const r = n.r * (0.6 + 0.4 * p);
      ctx.globalAlpha = p;
      ctx.fillStyle = n.cat.color;
      ctx.beginPath(); ctx.arc(n.x, n.y + fy, r, 0, Math.PI * 2); ctx.fill();
      const chg = n.coin.chg24 ?? 0;
      ctx.strokeStyle = chg >= 0 ? `rgba(${C.rgb.up},0.95)` : `rgba(${C.rgb.down},0.95)`;
      ctx.lineWidth = clamp(r * 0.07, 2, 5);
      ctx.beginPath(); ctx.arc(n.x, n.y + fy, r - ctx.lineWidth / 2, 0, Math.PI * 2); ctx.stroke();
      if (n.r >= 34) {
        const fs = clamp(r * 0.44, 13, 70);
        ctx.fillStyle = C.onTile; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `700 ${fs}px ${SANS}`;
        ctx.fillText(n.sym, n.x, n.y + fy - fs * 0.22);
        ctx.font = `700 ${Math.max(12, fs * 0.42)}px ${MONO}`;
        ctx.fillText(fmt.pct(chg, 1), n.x, n.y + fy + fs * 0.5);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      } else small.push({ n, fy });
      ctx.globalAlpha = 1;
    });

    // leader lines for small coins, like the print infographic
    if (age > 1200) {
      const alpha = easeOut((age - 1200) / 800);
      ctx.globalAlpha = alpha;
      const sides = { left: [], right: [] };
      for (const s of small) (s.n.x < cx ? sides.left : sides.right).push(s);
      // balance the two label columns: move the coins nearest the middle across
      const room = { left: Math.floor((h - 34 - (legendBottom + 20)) / 21), right: Math.floor((h - 64) / 21) };
      const byCentre = (a, b) => Math.abs(a.n.x - cx) - Math.abs(b.n.x - cx);
      while (sides.right.length > room.right && sides.left.length < room.left) { sides.right.sort(byCentre); sides.left.push(sides.right.shift()); }
      while (sides.left.length > room.left && sides.right.length < room.right) { sides.left.sort(byCentre); sides.right.push(sides.left.shift()); }
      for (const [side, list] of Object.entries(sides)) {
        list.sort((a, b) => a.n.y - b.n.y);
        const top = side === 'left' ? legendBottom + 20 : 30;
        const bottom = h - 34;
        const step = list.length > 1 ? Math.min(21, (bottom - top) / (list.length - 1)) : 21;
        // follow each bubble's height where there is room, never closer than one step
        const ys = [];
        list.forEach((s, i) => { ys.push(Math.max(i ? ys[i - 1] + step : top, Math.min(s.n.y, bottom - (list.length - 1 - i) * step))); });
        list.forEach((s, i) => {
          const ly = ys[i];
          const colX = side === 'left' ? colW + 10 : w - colW - 10;
          const ex = s.n.x + (side === 'left' ? -s.n.r : s.n.r);
          ctx.strokeStyle = s.n.cat.color; ctx.lineWidth = 1; ctx.globalAlpha = alpha * 0.7;
          ctx.beginPath(); ctx.moveTo(ex, s.n.y + s.fy);
          const midX = side === 'left' ? Math.min(ex - 8, colX + 30) : Math.max(ex + 8, colX - 30);
          ctx.lineTo(midX, ly - 5); ctx.lineTo(colX, ly - 5); ctx.stroke();
          ctx.globalAlpha = alpha;
          const chg = s.n.coin.chg24 ?? 0;
          const pct = ` ${fmt.pct(chg, 1)}`;
          ctx.font = `600 14px ${MONO}`; const pw = ctx.measureText(pct).width;
          ctx.font = `700 15px ${SANS}`; const sw = ctx.measureText(s.n.sym).width;
          const x0 = side === 'left' ? colX - 6 - pw - sw : colX + 6;
          ctx.fillStyle = s.n.cat.color; ctx.fillText(s.n.sym, x0, ly);
          ctx.font = `600 14px ${MONO}`; ctx.fillStyle = chg >= 0 ? C.up : C.down;
          ctx.fillText(pct, x0 + sw, ly);
        });
      }
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = C.dim; ctx.font = `500 13px ${SANS}`;
    ctx.fillText('Ring: green = up today, red = down today', 20, h - 10);
    ctx.textAlign = 'right'; ctx.fillText('Data: CoinGecko', w - 16, h - 10); ctx.textAlign = 'left';
  },
};
