// Reads YouTube live chat and passes questions to the bot.
//
// Needs in .env:  YT_API_KEY and YT_VIDEO_ID  (reading)
// Optional:       YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN (OAuth)
//                 YT_REPLY_IN_CHAT=1  to also post answers into chat (needs OAuth)
//                 YT_DAILY_QUOTA=10000
//
// Quota: reading costs 5 units per poll and posting about 20 per message.
// The poll interval spreads the day's remaining quota evenly, so the
// stream never runs out of quota before midnight Pacific time.
const bot = require('./bot');
const { setSource } = require('../state');
const { getJson, sleep } = require('../util');

const API = 'https://www.googleapis.com/youtube/v3';
const env = process.env;
const DAILY = +(env.YT_DAILY_QUOTA || 10000);
const MIN_POLL = +(env.YT_POLL_MIN_MS || 5000);
const REPLY = env.YT_REPLY_IN_CHAT === '1';
const PREFIX = '[bot] ';

let used = 0;
let quotaDay = '';
let accessToken = null;
let tokenExpires = 0;

function ptDay() {
  return new Date().toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles' });
}

function msToPtMidnight() {
  const now = Date.now();
  for (let m = 1; m <= 1440; m += 1) {
    const t = now + m * 60000;
    if (new Date(t).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles' }) !== ptDay()) return m * 60000;
  }
  return 86400000;
}

function spend(units) {
  const d = ptDay();
  if (d !== quotaDay) { quotaDay = d; used = 0; }
  used += units;
}

async function token() {
  if (!env.YT_REFRESH_TOKEN) return null;
  if (accessToken && Date.now() < tokenExpires - 60000) return accessToken;
  const body = new URLSearchParams({
    client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET,
    refresh_token: env.YT_REFRESH_TOKEN, grant_type: 'refresh_token',
  });
  const j = await getJson('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString(),
  });
  accessToken = j.access_token;
  tokenExpires = Date.now() + j.expires_in * 1000;
  return accessToken;
}

async function call(path, opts = {}) {
  const t = await token();
  const headers = { ...(opts.headers || {}) };
  let url = API + path;
  if (t) headers.Authorization = `Bearer ${t}`;
  else url += (url.includes('?') ? '&' : '?') + `key=${env.YT_API_KEY}`;
  return getJson(url, { ...opts, headers });
}

async function liveChatId(videoId) {
  spend(1);
  const j = await call(`/videos?part=liveStreamingDetails&id=${videoId}`);
  const id = j.items?.[0]?.liveStreamingDetails?.activeLiveChatId;
  if (!id) throw new Error('No active live chat on that video (is the stream live?)');
  return id;
}

async function postReply(chatId, text) {
  if (!REPLY || !env.YT_REFRESH_TOKEN) return;
  if (used + 20 > DAILY * 0.95) return;
  spend(20);
  await call('/liveChat/messages?part=snippet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snippet: { liveChatId: chatId, type: 'textMessageEvent', textMessageDetails: { messageText: PREFIX + text } } }),
  });
}

async function run() {
  if (!env.YT_VIDEO_ID || !(env.YT_API_KEY || env.YT_REFRESH_TOKEN)) {
    setSource('youtube-chat', 'off', 'Set YT_API_KEY and YT_VIDEO_ID to read live chat');
    return;
  }
  const startedAt = Date.now();
  while (true) {
    try {
      const chatId = await liveChatId(env.YT_VIDEO_ID);
      setSource('youtube-chat', 'ok', 'Reading live chat');
      let pageToken = '';
      while (true) {
        spend(5);
        const j = await call(`/liveChat/messages?liveChatId=${chatId}&part=snippet,authorDetails&maxResults=200${pageToken ? '&pageToken=' + pageToken : ''}`);
        pageToken = j.nextPageToken || '';
        for (const m of j.items || []) {
          const text = m.snippet?.displayMessage || '';
          if (Date.parse(m.snippet?.publishedAt) < startedAt || text.startsWith(PREFIX)) continue;
          const a = bot.handle(m.authorDetails?.displayName, text);
          if (a) postReply(chatId, a).catch((e) => console.warn('[yt reply]', e.message));
        }
        const unitsLeft = Math.max(5, DAILY * 0.95 - used - (REPLY ? 2000 : 0));
        const spread = msToPtMidnight() / (unitsLeft / 5);
        const wait = Math.max(MIN_POLL, j.pollingIntervalMillis || 0, spread);
        setSource('youtube-chat', 'ok', `Quota used today ${used}/${DAILY}, next check in ${Math.round(wait / 1000)}s`);
        await sleep(wait);
      }
    } catch (e) {
      setSource('youtube-chat', 'down', e.message);
      console.warn('[youtube]', e.message);
      await sleep(60000);
    }
  }
}

module.exports = { run };
