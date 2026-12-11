// Crypto Live Terminal - data engine + screen server.
//   npm start          real data
//   npm run demo       made-up data (no internet needed)
const fs = require('fs');
const path = require('path');
const http = require('http');

// tiny .env loader
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const express = require('express');
const { WebSocketServer } = require('ws');
const { state, bus, takeDirty } = require('./state');
const { readJson, ROOT } = require('./util');
const flow = require('./analytics/flow');
const cycles = require('./analytics/cycles');
const history = require('./sources/history');
const events = require('./sources/events');
const bot = require('./chat/bot');

const DEMO = process.env.DEMO === '1' || process.argv.includes('--demo');
const PORT = +(process.env.PORT || 3000);
const screenCfg = () => readJson('config/screen.json', {});

// ---------- data ----------
flow.start();
if (DEMO) {
  require('./sources/demo').start();
  cycles.recompute(history.getDaily());
  setInterval(() => cycles.recompute(history.getDaily()), 60000);
} else {
  require('./sources/binance').start(screenCfg().symbol || 'BTCUSDT');
  require('./sources/feeds').start();
  history.start(() => cycles.recompute(history.getDaily()));
  setInterval(() => cycles.recompute(history.getDaily()), 5 * 60000);
  require('./chat/youtube').run();
}
events.start();

// ---------- web ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(ROOT, 'public')));

app.get('/api/config', (req, res) => res.json(screenCfg()));
app.get('/api/state', (req, res) => res.json({ ...state, heat: { binUsd: state.heat.binUsd, columns: state.heat.columns.length } }));
app.post('/api/chat/test', (req, res) => {
  const a = bot.handle(req.body.user || 'tester', String(req.body.text || ''), { ignoreCooldown: true });
  res.json({ answer: a });
});
app.post('/api/control', (req, res) => {
  broadcast({ type: 'control', action: req.body.action, id: req.body.id });
  res.json({ ok: true });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(msg) {
  const s = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1) c.send(s);
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'config', config: screenCfg() }));
  ws.send(JSON.stringify({ type: 'full', state }));
});

bus.on('heatcol', (col) => broadcast({ type: 'heatcol', col }));

setInterval(() => {
  const keys = takeDirty();
  if (!keys.length || !wss.clients.size) return;
  const parts = {};
  for (const k of keys) {
    if (k === 'liveCandle') {
      parts.liveCandle = {
        '1m': state.candles['1m'].slice(-2),
        '5m': state.candles['5m'].slice(-2),
        '4h': state.candles['4h'].slice(-1),
        '1d': state.candles['1d'].slice(-1),
        '1w': state.candles['1w'].slice(-1),
      };
    } else if (k !== 'heat') {
      parts[k] = state[k];
    }
  }
  broadcast({ type: 'patch', parts });
}, 250);

server.listen(PORT, () => {
  console.log(`\n  Crypto Live Terminal ${DEMO ? '(DEMO DATA)' : ''}`);
  console.log(`  Screen:   http://localhost:${PORT}/`);
  console.log(`  Control:  http://localhost:${PORT}/control.html\n`);
});
