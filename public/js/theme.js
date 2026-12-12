// Colour themes. Pick one with "theme" in config/screen.json (reload the screen after
// changing it), or try one quickly with ?theme=NAME in the address bar.
// Themes: neon (default), ember, paper, fortune, editorial, nightowl, tokyo
const RGB = (h) => { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };

const BASE = {
  ember: {
    bg: '#0b0a08', panel: '#14120e', panel2: '#1b1813', line: '#2b251d', line2: '#3a3226',
    grid: 'rgba(214,178,120,0.075)', gridStrong: 'rgba(214,178,120,0.16)',
    text: '#f1e9d8', muted: '#a3967f', dim: '#6d6352',
    accent: '#ff6a2b', accent2: '#ffb547', up: '#2fd3b0', down: '#ff5a3c', upStrong: '#1fb595', downStrong: '#e0452a',
    neutral: '#2a241c', vwap: '#ffd678', fanBase: '#1d5a78', onTile: '#fff7ea', onAccent: '#1a0800', overlay: '#ffffff',
    series: ['#8a7f6c', '#c9a66b', '#4fb3a0', '#e6d6b2', '#9d8cff'],
    fan: ['#f4e04d', '#f7c548', '#f5a742', '#ef8a3c', '#e8683a'],
    heat: [[0, 20, 30, 44, 0], [0.25, 28, 48, 72, 0.28], [0.5, 40, 72, 104, 0.42], [0.72, 70, 104, 138, 0.55], [0.86, 176, 132, 72, 0.68], [1, 236, 176, 96, 0.82]],
    glow: 'radial-gradient(1200px 600px at 20% -10%, rgba(255,106,43,0.07), transparent 60%), radial-gradient(900px 500px at 110% 110%, rgba(47,211,176,0.05), transparent 60%)',
  },
  // Layered paper charts: slate navy, cream, coral, mustard, sage, sky
  paper: {
    bg: '#1e2531', panel: '#252d3a', panel2: '#2b3443', line: '#394355', line2: '#4a5568',
    grid: 'rgba(243,234,216,0.07)', gridStrong: 'rgba(243,234,216,0.17)',
    text: '#f3ead8', muted: '#b9ae99', dim: '#7f7a6c',
    accent: '#f2c14e', accent2: '#f29e4c', up: '#9fd3a8', down: '#ef6f55', upStrong: '#5f9f78', downStrong: '#d6553d',
    neutral: '#2f3747', vwap: '#f3ead8', fanBase: '#3a4f6a', onTile: '#fffaf0', onAccent: '#1e2531', overlay: '#f3ead8',
    series: ['#9fcfe0', '#a8b99a', '#f29e4c', '#f3e9d6', '#c9a0dc'],
    fan: ['#f3e9d6', '#f2c14e', '#f29e4c', '#e8664a', '#c9503a'],
    heat: [[0, 40, 50, 70, 0], [0.3, 70, 100, 130, 0.3], [0.55, 159, 207, 224, 0.42], [0.75, 243, 233, 214, 0.55], [0.9, 242, 158, 76, 0.72], [1, 232, 102, 74, 0.88]],
    glow: 'radial-gradient(1400px 700px at 0% 0%, rgba(242,193,78,0.06), transparent 60%), radial-gradient(1000px 600px at 100% 100%, rgba(159,207,224,0.06), transparent 60%)',
  },
  // Fortune / Nicolas Rapp: charcoal with a green-yellow-orange-red scale
  fortune: {
    bg: '#232427', panel: '#2a2b2f', panel2: '#303136', line: '#3d3e44', line2: '#4b4c53',
    grid: 'rgba(255,255,255,0.06)', gridStrong: 'rgba(255,255,255,0.15)',
    text: '#f6f6f3', muted: '#acacb0', dim: '#77787e',
    accent: '#f57f29', accent2: '#f9b233', up: '#7ed957', down: '#f0452a', upStrong: '#4fae3c', downStrong: '#df3a20',
    neutral: '#35363b', vwap: '#ffffff', fanBase: '#2f6f8f', onTile: '#ffffff', onAccent: '#232427', overlay: '#ffffff',
    series: ['#bdbdbd', '#f9e04b', '#7ed957', '#4fc3e8', '#f57f29'],
    fan: ['#f9e04b', '#f9b233', '#f57f29', '#f05a28', '#e03c31'],
    heat: [[0, 35, 40, 50, 0], [0.3, 47, 111, 143, 0.32], [0.55, 110, 140, 160, 0.45], [0.75, 249, 224, 75, 0.62], [0.9, 249, 178, 51, 0.78], [1, 240, 90, 40, 0.92]],
    glow: 'none',
  },
  // Flow lines and glowing curves: near-black, cyan, violet, coral, amber
  neon: {
    bg: '#0d0e12', panel: '#14151a', panel2: '#191a21', line: '#262731', line2: '#343542',
    grid: 'rgba(140,160,255,0.06)', gridStrong: 'rgba(140,160,255,0.16)',
    text: '#eceef6', muted: '#9a9fb2', dim: '#646a7e',
    accent: '#4fc3f7', accent2: '#ffc857', up: '#36e2b4', down: '#ff5f6d', upStrong: '#14b88f', downStrong: '#e8364a',
    neutral: '#1c1e27', vwap: '#ffc857', fanBase: '#3a2f7a', onTile: '#ffffff', onAccent: '#0d0e12', overlay: '#ffffff',
    series: ['#b388ff', '#7b9bff', '#36e2b4', '#ffc857', '#ff8f5a'],
    fan: ['#4fc3f7', '#7b9bff', '#b388ff', '#ff6f9f', '#ff8f5a'],
    heat: [[0, 20, 20, 40, 0], [0.3, 58, 47, 122, 0.35], [0.55, 79, 195, 247, 0.48], [0.75, 54, 226, 180, 0.62], [0.9, 255, 200, 87, 0.8], [1, 255, 111, 97, 0.95]],
    glow: 'radial-gradient(1200px 700px at 15% 0%, rgba(79,195,247,0.08), transparent 60%), radial-gradient(1000px 600px at 100% 100%, rgba(179,136,255,0.08), transparent 60%)',
    glowLines: true,
  },
  // Visual Capitalist style: light cream paper, deep teal, red, navy ink
  editorial: {
    bg: '#ece6da', panel: '#f6f2e9', panel2: '#fbf8f1', line: '#dad1bf', line2: '#c7bca7',
    grid: 'rgba(27,42,54,0.08)', gridStrong: 'rgba(27,42,54,0.2)',
    text: '#1b2a36', muted: '#56626c', dim: '#8a8f93',
    accent: '#d93a2b', accent2: '#1f5c5c', up: '#1f8a70', down: '#d93a2b', upStrong: '#1f8a70', downStrong: '#c9302c',
    neutral: '#e2dbcc', vwap: '#1b2a36', fanBase: '#b9cccc', onTile: '#ffffff', onAccent: '#ffffff', overlay: '#1b2a36',
    series: ['#8a8f94', '#e0a458', '#1f5c5c', '#2c7da0', '#7b4f9d'],
    fan: ['#2c7da0', '#1f5c5c', '#e0a458', '#e07a5f', '#d93a2b'],
    heat: [[0, 236, 230, 218, 0], [0.3, 183, 201, 201, 0.4], [0.55, 44, 125, 160, 0.5], [0.75, 31, 92, 92, 0.65], [0.9, 224, 164, 88, 0.82], [1, 217, 58, 43, 0.92]],
    glow: 'none',
    plotBg: 'rgba(27,42,54,0.035)',
  },
  // Night Owl (Sarah Drasner): deep ocean navy, soft blue, purple, mint, tan
  nightowl: {
    bg: '#011627', panel: '#0b253a', panel2: '#0e2a43', line: '#1d3b53', line2: '#2a4a66',
    grid: 'rgba(130,170,255,0.07)', gridStrong: 'rgba(130,170,255,0.16)',
    text: '#d6deeb', muted: '#8aa2b8', dim: '#5f7e97',
    accent: '#82aaff', accent2: '#ecc48d', up: '#addb67', down: '#ef5350', upStrong: '#7fb83d', downStrong: '#d63e3b',
    neutral: '#0f2c45', vwap: '#ecc48d', fanBase: '#1d3b53', onTile: '#ffffff', onAccent: '#011627', overlay: '#d6deeb',
    series: ['#5f7e97', '#c792ea', '#7fdbca', '#f78c6c', '#ecc48d'],
    fan: ['#7fdbca', '#82aaff', '#c792ea', '#f78c6c', '#ef5350'],
    heat: [[0, 1, 22, 39, 0], [0.3, 29, 59, 83, 0.4], [0.55, 130, 170, 255, 0.45], [0.75, 127, 219, 202, 0.6], [0.9, 236, 196, 141, 0.78], [1, 247, 140, 108, 0.92]],
    glow: 'radial-gradient(1200px 700px at 10% 0%, rgba(130,170,255,0.07), transparent 60%), radial-gradient(1000px 600px at 100% 100%, rgba(199,146,234,0.06), transparent 60%)',
  },
  // Tokyo Night: midnight indigo, neon blue, violet, cyan, warm yellow
  tokyo: {
    bg: '#1a1b26', panel: '#1f2335', panel2: '#24283b', line: '#292e42', line2: '#3b4261',
    grid: 'rgba(122,162,247,0.07)', gridStrong: 'rgba(122,162,247,0.17)',
    text: '#c0caf5', muted: '#9aa5ce', dim: '#565f89',
    accent: '#bb9af7', accent2: '#e0af68', up: '#9ece6a', down: '#f7768e', upStrong: '#73a942', downStrong: '#e0566f',
    neutral: '#232436', vwap: '#e0af68', fanBase: '#292e42', onTile: '#ffffff', onAccent: '#1a1b26', overlay: '#c0caf5',
    series: ['#565f89', '#7aa2f7', '#7dcfff', '#73daca', '#ff9e64'],
    fan: ['#7dcfff', '#7aa2f7', '#bb9af7', '#ff9e64', '#f7768e'],
    heat: [[0, 26, 27, 38, 0], [0.3, 59, 66, 97, 0.42], [0.55, 122, 162, 247, 0.48], [0.75, 187, 154, 247, 0.62], [0.9, 224, 175, 104, 0.8], [1, 255, 158, 100, 0.93]],
    glow: 'radial-gradient(1300px 700px at 15% -10%, rgba(187,154,247,0.09), transparent 60%), radial-gradient(1000px 600px at 105% 105%, rgba(125,207,255,0.07), transparent 60%)',
  },
};

const cfg = await fetch('/api/config').then((r) => r.json()).catch(() => ({}));
const name = new URLSearchParams(location.search).get('theme') || cfg.theme || 'neon';
const t = { plotBg: 'rgba(0,0,0,0.25)', glowLines: false, ...(BASE[name] || BASE.neon) };
t.name = name;
t.rgb = { bg: RGB(t.bg), accent: RGB(t.accent), accent2: RGB(t.accent2), up: RGB(t.up), down: RGB(t.down), vwap: RGB(t.vwap), fanBase: RGB(t.fanBase), onTile: RGB(t.onTile), overlay: RGB(t.overlay), grid: '214,178,120' };
export const THEME = t;

export function applyCss() {
  const r = document.documentElement.style;
  const map = { bg: t.bg, panel: t.panel, panel2: t.panel2, line: t.line, line2: t.line2, text: t.text, muted: t.muted, dim: t.dim, ember: t.accent, amber: t.accent2, teal: t.up, up: t.up, down: t.down };
  for (const [k, v] of Object.entries(map)) r.setProperty(`--${k}`, v);
  if (t.name === 'editorial') {
    const st = document.createElement('style');
    st.textContent = '.tf,.cvd-box{background:rgba(27,42,54,0.035)!important}.tape-row{background:rgba(27,42,54,0.04)!important}.card,#topbar{box-shadow:0 1px 0 rgba(27,42,54,0.05)}.ticker-label{color:#fff}';
    document.head.append(st);
  }
  document.getElementById('frame').style.background = `${t.glow === 'none' ? '' : t.glow + ', '}${t.bg}`;
}
