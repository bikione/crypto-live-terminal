// Live connection to the data engine. Keeps a copy of the server state.
export const store = {
  state: null,
  config: null,
  heat: [],          // heatmap columns
  heatVersion: 0,    // bumps when a column arrives
  connected: false,
  listeners: new Set(),
  control: null,
};

function emit(keys) {
  for (const fn of store.listeners) fn(keys);
}

export function onChange(fn) {
  store.listeners.add(fn);
}

function applyLiveCandles(live) {
  const c = store.state.candles;
  for (const tf of Object.keys(live)) {
    const arr = c[tf];
    if (!arr) continue;
    for (const k of live[tf]) {
      const i = arr.length - 1;
      if (i >= 0 && arr[i][0] === k[0]) arr[i] = k;
      else if (i >= 1 && arr[i - 1][0] === k[0]) arr[i - 1] = k;
      else if (i < 0 || k[0] > arr[i][0]) { arr.push(k); if (arr.length > 650) arr.shift(); }
    }
  }
}

export function connect() {
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  const ws = new WebSocket(url);
  ws.onopen = () => { store.connected = true; emit(['connection']); };
  ws.onclose = () => {
    store.connected = false;
    emit(['connection']);
    setTimeout(connect, 2000);
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'config') {
      store.config = msg.config;
      emit(['config']);
    } else if (msg.type === 'full') {
      store.state = msg.state;
      store.heat = msg.state.heat.columns || [];
      store.heatVersion++;
      emit(['full']);
    } else if (msg.type === 'patch' && store.state) {
      const keys = Object.keys(msg.parts);
      for (const k of keys) {
        if (k === 'liveCandle') applyLiveCandles(msg.parts.liveCandle);
        else store.state[k] = msg.parts[k];
      }
      emit(keys);
    } else if (msg.type === 'heatcol') {
      store.heat.push(msg.col);
      const nc = store.config?.nowChart || {};
      const keep = Math.ceil(((nc.chartMinutes || 480) * 60) / (nc.heatmapSampleSeconds || 30)) + 20;
      if (store.heat.length > keep) store.heat.splice(0, store.heat.length - keep);
      store.heatVersion++;
      emit(['heat']);
    } else if (msg.type === 'control') {
      store.control = msg;
      emit(['control']);
    }
  };
}
