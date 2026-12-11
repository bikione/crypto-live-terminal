// Local copy of an exchange order book, kept as price -> quantity maps.
class OrderBook {
  constructor() {
    this.bids = new Map();
    this.asks = new Map();
  }

  clear() {
    this.bids.clear();
    this.asks.clear();
  }

  applySide(map, levels) {
    for (const [p, q] of levels) {
      const price = +p;
      const qty = +q;
      if (qty === 0) map.delete(price);
      else map.set(price, qty);
    }
  }

  applySnapshot(bids, asks) {
    this.clear();
    this.applySide(this.bids, bids);
    this.applySide(this.asks, asks);
  }

  applyDiff(bids, asks) {
    this.applySide(this.bids, bids);
    this.applySide(this.asks, asks);
  }

  bestBid() {
    let best = -Infinity;
    for (const p of this.bids.keys()) if (p > best) best = p;
    return best === -Infinity ? null : best;
  }

  bestAsk() {
    let best = Infinity;
    for (const p of this.asks.keys()) if (p < best) best = p;
    return best === Infinity ? null : best;
  }

  mid() {
    const b = this.bestBid();
    const a = this.bestAsk();
    if (b == null || a == null) return b ?? a;
    return (a + b) / 2;
  }

  // Drop levels far from the price so the maps stay small.
  prune(mid, pct = 0.1) {
    const lo = mid * (1 - pct);
    const hi = mid * (1 + pct);
    for (const p of this.bids.keys()) if (p < lo) this.bids.delete(p);
    for (const p of this.asks.keys()) if (p > hi) this.asks.delete(p);
  }

  // Resting size (in coins) per price bin, both sides together.
  column(base, binUsd, nBins) {
    const bins = new Array(nBins).fill(0);
    const add = (map) => {
      for (const [p, q] of map) {
        const i = Math.floor((p - base) / binUsd);
        if (i >= 0 && i < nBins) bins[i] += q;
      }
    };
    add(this.bids);
    add(this.asks);
    return bins.map((v) => Math.round(v * 1000) / 1000);
  }

  // Biggest resting walls near the price, grouped into bucketUsd buckets.
  walls(mid, rangePct = 0.02, bucketUsd = 50, n = 5) {
    const group = (map, isBid) => {
      const buckets = new Map();
      for (const [p, q] of map) {
        if (Math.abs(p - mid) / mid > rangePct) continue;
        const key = isBid ? Math.floor(p / bucketUsd) * bucketUsd : Math.ceil(p / bucketUsd) * bucketUsd;
        buckets.set(key, (buckets.get(key) || 0) + q);
      }
      return [...buckets.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(([p, q]) => [p, Math.round(q * 100) / 100]);
    };
    return { bids: group(this.bids, true), asks: group(this.asks, false) };
  }
}

module.exports = { OrderBook };
