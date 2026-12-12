# Crypto Live Terminal

A custom 1920×1080 screen for a 24/7 crypto live stream. A small Node.js data engine pulls free market data, and a web page draws everything with its own charts. You capture the page in OBS, or later run it headless on a server.

![Live chart](docs/live-chart.jpg)

*(Screenshots use demo data.)*

## What's on screen

**Top bar** (always on): BTC price, 24h change and range, Fear & Greed, perp funding, open interest, BTC dominance, a countdown to the next event, and the clock.

**Main stage** (rotates; the order and seconds live in `config/screen.json`):

| Scene | What it shows |
|---|---|
| `now` | 5-minute candles over a **liquidity heatmap** (limit orders waiting, last 8 hours), big taker orders as bubbles, VWAP, the order book right now, and a CVD strip |
| `market` | **Heatmap of the top 50 coins**: tile size is market cap, colour is 24h change, plus breadth and dominance |
| `footprint` | **Market footprint**: the top 50 coins as packed bubbles sized by market cap and coloured by kind of coin (chains, DeFi, memes, AI...). The ring and % show the 24h change, and small coins are labelled with leader lines |
| `cycles` | **Every Bitcoin cycle lined up from its cycle low** (2010–13, 2014–17, 2018–21, 2022–25 vs 2026–29), log scale, with a same-day comparison. After 12 seconds it zooms into the first days so a young cycle is readable |
| `drawdown` | **Bear markets compared**: drop from each cycle top, with the current one drawn as a filled "pit" |
| `drawdownStack` | **Bear markets one by one**: the same stacked fan-line layout for drops from each top |
| `risk` | **Cycle risk score** (0 to 1) as a gauge, plus BTC price history coloured by the score |
| `monthly` | **Monthly returns heatmap** since 2013; tiles flip in row by row |

Default loop: live chart (2.5 min) → market heatmap **or** footprint (1 min) → live chart → cycles → bear markets **or** bear markets one by one → live chart → risk → monthly → repeat. Slots written as `"ids": ["market", "footprint"]` take turns: the first loop shows the first scene, the next loop the second.

**Side panel** (rotates): big picture (4h, daily and weekly charts with their trend lines), order flow (buy/sell pressure, CVD, big orders tape, funding/OI), upcoming events (2.5 min, with a live countdown), and news.

**Bottom**: the next 4 events with countdowns, the latest chat bot answers, and a news ticker.

| | |
|---|---|
| ![Market](docs/market-heatmap.jpg) | ![Cycles](docs/cycles-zoomed.jpg) |
| ![Bears](docs/bear-markets.jpg) | ![Risk](docs/risk.jpg) |
| ![Footprint](docs/footprint.jpg) | ![Bear markets one by one](docs/bears-stack.jpg) |

## Run it

Needs **Node.js 22 or newer**.

```bash
npm install
npm run demo     # made-up data, works offline (shows a DEMO DATA badge)
npm start        # real data
```

Open:

- **Screen:** http://localhost:3000
- **Control page:** http://localhost:3000/control.html. Skip to a scene or panel, test the chat bot, and see which data sources are up.

Handy for testing: `http://localhost:3000/?scene=cycles&panel=events` pins one scene and one panel.

## OBS

1. Add a **Browser** source.
2. URL `http://localhost:3000`, width **1920**, height **1080**, FPS **30**.
3. Turn off "Shutdown source when not visible".

The page scales itself to any window size, so you can also full-screen it in a browser and use Window Capture.

## Data sources (all free)

| Data | Source | Notes |
|---|---|---|
| Price, candles, trades, order book | Binance **spot** via `data-api.binance.vision` / `data-stream.binance.vision` | These market-data-only hosts work from the US |
| Funding, open interest | Hyperliquid public API | Binance futures data is blocked from US connections, so liquidations are not included |
| Market heatmap, dominance | CoinGecko | Credit "Data: CoinGecko" is shown on the scene. An optional free demo key goes in `.env` |
| Fear & Greed | alternative.me | Commercial use is allowed only with the credit next to the number, which the top bar shows |
| News | CryptoPanic (if `CRYPTOPANIC_KEY` is set), otherwise RSS from CoinDesk, Cointelegraph, Decrypt and The Block | Headlines only, with the source name |
| Block height, fees, hashrate, halving | mempool.space | |
| Daily history since 2011 (cycles, risk, monthly) | Bitstamp daily candles, cached in `data/` | Falls back to Binance daily (from 2017) |
| FOMC, CPI, jobs dates | `config/events.json` | From federalreserve.gov and bls.gov. **Update this file once a year**; BLS months not yet confirmed are left out |
| Options expiry, halving ETA | Calculated | Deribit expiry is the last Friday of each month at 08:00 UTC |

Before you monetize the stream, read each source's terms yourself. Free API terms change.

## The cycle risk score

This is our own model, built from price only (it is not on-chain data). Each day gets three readings:

- price ÷ 200-day average
- price ÷ 200-week average
- price ÷ a long-term log trend line (price against the age of the network)

Each reading becomes a percentile of its own history (0 = cheapest ever, 1 = hottest ever), and the score is their average. The screen labels it as our model and "not financial advice".

## Chat bot

Viewers type a command or ask a question, and the answer appears in the **chat box on screen** (and optionally in YouTube chat too).

Commands: `!price`, `!eth` (any top-50 coin), `!fng`, `!funding`, `!oi`, `!fomc`, `!cpi`, `!jobs`, `!events`, `!halving`, `!risk`, `!cycle`, `!ath`, `!walls`, `!dom`, `!news`, `!fees`, `!help`.

Plain questions work too ("what's the fear and greed?", "when is the next fomc?", "sol price?"). The bot only answers messages that start with `!` or look like a question, and each viewer has a 30-second cooldown.

### Connect it to YouTube

1. In Google Cloud, enable **YouTube Data API v3** and create an **API key**.
2. Put `YT_API_KEY` and `YT_VIDEO_ID` (your live video's id) in `.env`, then restart.
3. Optional: to also post answers in chat, create OAuth credentials for your channel, put the client id, secret and refresh token in `.env`, and set `YT_REPLY_IN_CHAT=1`.

**About quota:** the default YouTube quota is 10,000 units a day. Each chat check costs 5 units and each posted reply about 20. The bot spreads the day's quota evenly, which means it checks chat **about every 45 seconds** on a 24/7 stream. For faster answers, ask Google for more quota. A later upgrade is the `streamList` streaming endpoint, where one open connection replaces repeated checks.

## Config

`config/screen.json`:

- `mainScenes` / `sidePanels`: order and seconds. Repeat `now` as often as you like. Use `"ids": [a, b]` to alternate two scenes in one slot on each loop.
- `nowChart`: candle timeframe (5m), hours shown (8), heatmap bin size ($10), range (±2%), sample rate (30s), big-order threshold ($100K).
- `cycles.lows`: cycle low dates used to line up the cycles (the real low within 60 days is found automatically). The current cycle starts at the lowest close after the latest all-time high.
- `displayTimeZone`: the clock and event times (ET by default).
- `theme`: colour theme. `neon` (default), `ember`, `paper`, `fortune`, `editorial`, `nightowl` or `tokyo`. Reload the screen (or refresh the OBS source) after changing it. To try one without editing the file, add `?theme=tokyo` to the address.

`config/events.json`: macro events. Add your own crypto events under `custom`.

## Project layout

```
server/
  index.js              web server + websocket, sends changes 4x a second
  state.js              shared state
  sources/              binance, feeds (hyperliquid, coingecko, fng, news, mempool),
                        history (daily closes), events, demo
  analytics/            orderbook, flow (CVD, big orders, heatmap), cycles (cycles, risk, monthly)
  chat/                 bot (answers), youtube (live chat reader)
public/
  index.html, css/screen.css
  js/app.js             layout, rotation, top bar, ticker
  js/scenes/*.js        one file per main scene (canvas)
  js/panels.js          side panels
config/                 screen.json, events.json
```

## Running it 24/7 on a rented server

Measured in a 7-minute soak test (demo data, every scene and panel, 1920×1080, 2-core machine without a GPU):

| Part | Memory | CPU |
|---|---|---|
| Data engine (Node) | about 100 MB, flat | about 1% of one core |
| Screen in headless Chrome | about 1.1–1.3 GB across all Chrome processes. The page process cleans back down to about 280 MB when Chrome collects garbage | about 0.6–0.8 of a core |
| x264 encode, 1080p30 at 6 Mbps, `veryfast` | about 150–300 MB | about 1.4 cores (encoded 1.4× faster than real time on 2 cores) |

- **Server size per live:** 4 vCPU and 4 GB RAM (8 GB is comfortable). Each extra live adds roughly 2 cores and 1.5 GB.
- **Disk:** the app is under 15 MB, and the history cache grows by a few KB a year. Logs are the only thing that grows, so turn on log rotation (pm2 or journald). A 20–25 GB disk is plenty.
- **Bandwidth:** a 6 Mbps stream uploads about 2 TB a month per live. Pick a plan whose monthly traffic covers that.
- **Self-healing:** the screen reloads itself every `reloadHours` (6 by default), right as the live chart comes up. The Binance feed reconnects if it goes quiet for 60 seconds, and every other feed simply tries again on its next refresh.

## Ideas for next steps

- Run on a small server (headless Chrome → ffmpeg → YouTube RTMP) so no home PC has to stay on
- Extra lives for ETH or SOL (the live chart already reads `symbol` from config; funding and the cycle scenes are BTC-only for now)
- More scenes: funding heatmap across coins, ETF flows, stablecoin supply
- The `streamList` chat endpoint for faster bot answers
