(() => {
'use strict';
/* ================= core ================= */
const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');
const Q = new URLSearchParams(location.search);
const OUT = '#2b1a10', FONT = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const DAY = Number(Q.get('day')) || 300;      // seconds per in-game day
const GROW = Number(Q.get('grow')) || 90;     // seconds for a crop to ripen
const SAVE_KEY = 'xmx_v04_save', SET_KEY = 'xmx_v04_settings';
let W = 0, H = 0, DPR = 1, zoom = 1;
function resize() { DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); zoom = Q.get('zoom') ? Number(Q.get('zoom')) : Math.max(0.55, Math.min(1.3, H / 700)); }
addEventListener('resize', resize); resize();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ================= data ================= */
const { ITEMS, MON, SHOP, STONES, CATS } = window.DATA;
const CRIT = { moss: { n: '苔藓团子', sit: 'petSit', walk: 'petWalk', sleep: 'petSleep', w: 54, walkFacesRight: true } };
const IMG_FILES = {
  girlFront: 'assets/g3_0.png', girlSide: 'assets/g3_1.png', girlBack: 'assets/g3_2.png',
  petSit: 'assets/pet_sit.png', petWalk: 'assets/pet_walk.png', petSleep: 'assets/pet_sleep.png',
  chief: 'assets/chief_0.png', npcgirl: 'assets/npcgirl_0.png', merchant: 'assets/merchant_0.png', merchantWalk: 'assets/merchant_1.png',
  npcSnow: 'assets/npc_snow.png', npcLava: 'assets/npc_lava.png', icons: 'assets/icons.png'
};
const STONE_IMG = { stone_g: 'green', stone_b: 'blue', stone_p: 'purple', stone_o: 'orange', stone_r: 'red' };
const IM = {}, MIMG = {};
/* v0.4.5 sprite-sheet animation (WebP atlases; falls back to the old static sprites when WebP is unsupported) */
const AT = {}, MONAT = {}; let ANIM_ON = false;
const NPCAT = { npcgirl: 'npc_npcgirl_0', chief: 'npc_chief_0', merchant: 'npc_merchant_0', npcSnow: 'npc_npc_snow', npcLava: 'npc_npc_lava' };
const ANIM_SKIP = ['girlFront', 'girlSide', 'girlBack', 'petWalk', 'chief', 'npcgirl', 'merchant', 'merchantWalk', 'npcSnow', 'npcLava'];
function mimeOf(s) { return /\.jpe?g$/i.test(s) ? 'image/jpeg' : /\.webp$/i.test(s) ? 'image/webp' : 'image/png'; }
function webpOK() { return new Promise(res => { if (/[?&]nowebp=1/.test(location.search)) return res(false); const im = new Image(); const t = setTimeout(() => res(false), 3000);
  im.onload = () => { clearTimeout(t); res(im.width === 1 && im.height === 1); }; im.onerror = () => { clearTimeout(t); res(false); };
  im.src = 'data:image/webp;base64,UklGRkoAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAwAAAARBxAR/Q9ERP8DAABWUDggGAAAABQBAJ0BKgEAAQAAAP4AAA3AAP7mtQAAAA=='; }); }
window.assetURL = (s) => assetURL(s);
const B64MODE = /\.xhtml($|[?#])/i.test(location.pathname) || /[?&]b64=1/.test(location.search);
const b64cache = {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const assetFail = {}; // src -> last error
// ---- China-friendly asset loading: mirror hosts, limited concurrency, stall (not total) timeout, boot progress ----
const BOOT = { on: true, total: 0, done: 0, bytes: 0 };
function bootMsg() { if (!BOOT.on) return; const el = document.getElementById('loadMsg'); if (!el) return; const p = BOOT.total ? Math.min(99, Math.floor(BOOT.done / BOOT.total * 100)) : 0; el.textContent = '加载中… ' + p + '%（已下载 ' + (BOOT.bytes / 1048576).toFixed(1) + ' MB）'; }
const JSD = /^\/gh\//.test(location.pathname);
const MIRROR_DEFAULT = ['testingcf.jsdelivr.net', 'gcore.jsdelivr.net', 'cdn.jsdelivr.net', 'jsd.onmicrosoft.cn', 'fastly.jsdelivr.net'];
let HOSTS = JSD ? [location.host].concat(MIRROR_DEFAULT.filter(h => h !== location.host)) : [location.host];
let hostsReady = null;
function rankHosts() { // race a tiny file on every mirror, fastest first
  if (hostsReady) return hostsReady;
  if (!JSD) return hostsReady = Promise.resolve(HOSTS);
  const t0 = performance.now(), times = {};
  const probes = HOSTS.map(h => { const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const tm = setTimeout(() => ctl && ctl.abort(), 6000);
    return fetch(mirrorURL('data.js', h), ctl ? { signal: ctl.signal } : undefined).then(r => r.ok ? r.text() : Promise.reject(0)).then(t => { if (t.length > 100) times[h] = performance.now() - t0; }).catch(() => {}).finally(() => clearTimeout(tm)); });
  return hostsReady = Promise.race([Promise.all(probes), sleep(6500)]).then(() => { const ok = HOSTS.filter(h => times[h] != null).sort((a, b) => times[a] - times[b]); HOSTS = ok.concat(HOSTS.filter(h => times[h] == null)); window.ASSET_HOSTS = HOSTS.slice(); return HOSTS; });
}
function mirrorURL(src, host) { const u = new URL(src, location.href); if (host) u.host = host; return u.href; }
let active = 0; const waiters = [];
async function slot() { if (active >= 6) await new Promise(r => waiters.push(r)); active++; }
function unslot() { active--; const w = waiters.shift(); if (w) w(); }
async function fetchText(url) { // abort only when the download stalls for 20s (slow but moving downloads are fine), hard cap 3 min
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; let stall = null;
  const kick = () => { if (!ctl) return; clearTimeout(stall); stall = setTimeout(() => ctl.abort(), 20000); };
  const hard = ctl ? setTimeout(() => ctl.abort(), 180000) : null;
  try {
    kick();
    const r = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (!r.body || !r.body.getReader || typeof TextDecoder === 'undefined') { const t = await r.text(); BOOT.bytes += t.length; return t; }
    const rd = r.body.getReader(), dec = new TextDecoder(); let out = '';
    for (;;) { const { done, value } = await rd.read(); if (done) break; kick(); BOOT.bytes += value.length; out += dec.decode(value, { stream: true }); bootMsg(); }
    return out + dec.decode();
  } finally { clearTimeout(stall); if (hard) clearTimeout(hard); }
}
async function fetchB64(src, tries) {
  tries = Math.max(tries || 4, Math.min(HOSTS.length + 1, 6)); let lastErr;
  if (BOOT.on) { BOOT.total++; bootMsg(); }
  await rankHosts();
  await slot();
  try {
    for (let i = 0; i < tries; i++) {
      const host = HOSTS[i % HOSTS.length];
      try {
        const t = (await fetchText(mirrorURL(src + '.b64', host) + (i >= HOSTS.length ? '?r=' + i : ''))).trim();
        if (t.length < 16 || !/^[A-Za-z0-9+/=]+$/.test(t.slice(0, 64))) throw new Error('内容异常');
        const bin = atob(t), u = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j);
        if (i && HOSTS[0] !== host) { HOSTS.splice(HOSTS.indexOf(host), 1); HOSTS.unshift(host); } // promote the mirror that worked
        return u;
      } catch (e) { lastErr = e; if (i < tries - 1) await sleep(Math.min(4000, 400 * Math.pow(2, i))); }
    }
    throw new Error('加载失败 ' + src + '（' + (lastErr && lastErr.message || lastErr) + '）');
  } finally { unslot(); if (BOOT.on) { BOOT.done++; bootMsg(); } }
}
async function assetURL(src) {
  if (!B64MODE || /^data:/.test(src)) return src;
  if (b64cache[src]) return b64cache[src];
  const u = await fetchB64(src);
  return b64cache[src] = URL.createObjectURL(new Blob([u], { type: mimeOf(src) }));
}
function loadImgURL(url, label) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => { if (!im.naturalWidth) return rej(new Error('解码失败 ' + label)); res(im); }; im.onerror = () => rej(new Error('加载失败 ' + label)); im.src = url; }); }
async function loadImgRetry(src, tries) {
  tries = tries || 3; let err;
  for (let i = 0; i < tries; i++) {
    try {
      if (B64MODE) { const u = await fetchB64(src, 3); const url = URL.createObjectURL(new Blob([u], { type: mimeOf(src) })); try { return await loadImgURL(url, src); } catch (e) { URL.revokeObjectURL(url); throw e; } }
      return await loadImgURL(src + (i ? '?r=' + i : ''), src);
    } catch (e) { err = e; await sleep(500 * (i + 1)); }
  }
  throw err;
}
function loadImg(src) { return assetURL(src).then(url => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('加载失败 ' + src)); im.src = url; })); }
function maskFrom(im) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data, m = new Uint8Array(im.width * im.height);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4] > 128 ? 1 : 0;
  return { w: im.width, h: im.height, d: m };
}
const SCN = {}; // runtime scenes built from window.SCENE_DEFS
async function loadAll() {
  ANIM_ON = await webpOK();
  await rankHosts(); const getJSON = async (p) => { for (const h of HOSTS) { try { return JSON.parse(await fetchText(mirrorURL(p, h))); } catch (e) {} } return {}; };
  const AJ = ANIM_ON ? await getJSON('assets/anim/anim.json') : {}; if (!AJ.player) ANIM_ON = false;
  const FGW = ANIM_ON && AJ._fg || [];
  const loadAt = (n) => AJ[n] ? loadImg(AJ[n].img).then(im => { AT[n] = Object.assign({}, AJ[n], { img: im }); }).catch(() => {}) : Promise.resolve();
  const jobs = Object.entries(IMG_FILES).filter(([k]) => !(ANIM_ON && ANIM_SKIP.includes(k))).map(async ([k, s]) => { IM[k] = await loadImg(s); });
  const atJobs = ANIM_ON ? ['player', 'pet', 'proj'].concat(Object.values(NPCAT)).map(loadAt) : [];
  const fg = await getJSON('assets/fg.json');
  const meta = await getJSON('assets/v04/mon/meta.json');
  const later = {}; // monsters of regions other than the first one load after boot (smaller first download)
  const USED = new Set(Object.values(window.SCENE_DEFS).map(d => d.region).filter(Boolean));
  for (const [id, files] of Object.entries(meta)) { MIMG[id] = []; const reg = id.split('_')[0]; MONAT[id] = files.map(f => 'mon_' + f.replace(/\.\w+$/, '')); if (!USED.has(reg)) continue;
    const sJob = () => Promise.all(files.map((f, i) => loadImg('assets/v04/mon/' + f).then(im => MIMG[id][i] = im)));
    const job = ANIM_ON ? () => Promise.all(MONAT[id].map(loadAt)).then(() => { if (!MONAT[id].every(n => AT[n])) return sJob(); }) : sJob;
    if (reg === 'grass') { (later[reg] = later[reg] || []).push(job); } // v0.4.7: grass monsters load when the grass map is entered (go/start await monsReady)
    else (later[reg] = later[reg] || []).push(job); }
  LATER_MONS = later;
  for (const [k, f] of Object.entries(STONE_IMG)) jobs.push(loadImg('assets/v04/stones/' + f + '.png').then(im => IM[k] = im).catch(() => {}));
  for (const [key, def] of Object.entries(window.SCENE_DEFS)) {
    const k = def.scale, s = { key, def, k, ww: def.src[0] * k, wh: def.src[1] * k, fg: [], A: def.actor || 1 };
    SCN[key] = s;
    jobs.push(loadImg(def.mask).then(im => s.mask = maskFrom(im)));
    if (def.hot) jobs.push(loadImg(def.hot).then(im => s.hot = maskFrom(im)));
    for (const p of (fg[def.fgKey] || [])) jobs.push(loadImg('assets/' + (ANIM_ON && FGW.includes(p.f) ? p.f.replace(/\.png$/i, '.webp') : p.f)).then(im => s.fg.push({ im, x: p.x * k, y: p.y * k, w: p.w * k, h: p.h * k, base: p.base * k })));
  }
  await Promise.all(jobs); await Promise.all(atJobs);
  if (ANIM_ON) { const fb = []; if (!AT.player) fb.push('girlFront', 'girlSide', 'girlBack'); if (!AT.pet) fb.push('petWalk'); for (const [k, n] of Object.entries(NPCAT)) if (!AT[n]) fb.push(k);
    await Promise.all(fb.map(async k => { IM[k] = await loadImg(IMG_FILES[k]); })); if (!AT.player) ANIM_ON = false; }
  await ensureBg('home');
  BOOT.on = false;
}
function homeHD() { const s = SCN.home; if (!s || !s.bg || !s.bg.low || !s.bg.lowOnly || s.bg.tiles.length || s.bg.loading || isMobileLike() && Q.get('hd') !== '1') return; loadManifest().then(man => { const info = man[s.def.bg]; if (info && s.bg && !s.bg.tiles.length) { s.bg.loading = true; bgState.home = bgState.home || { status: 'low', done: 0, total: info.tiles.length }; loadTiles('home', info, s.bg, bgState.home); } }); }
let LATER_MONS = {}; const MONP = {};
function startMons(reg) { if (MONP[reg]) return MONP[reg]; const list = LATER_MONS[reg]; if (!list) return Promise.resolve(); return MONP[reg] = (async () => { for (let a = 0; a < 4; a++) { try { await Promise.all(list.map(f => f())); return; } catch (e) { await sleep(3000); } } })(); }
const monsReady = (reg) => reg ? startMons(reg) : Promise.resolve();
let PREF = null; setInterval(() => { if (!R.started || PREF || !G) return; const reg = Object.keys(LATER_MONS).find(r => !MONP[r] && G.unlocked[r]); if (reg) PREF = startMons(reg).finally(() => { PREF = null; }); }, 12000);
// backgrounds are big: load lazily, keep at most 2 decoded
const bgOrder = [];
let TILEMAN = null;
const bgState = {}; // key -> {status:'loading'|'ok'|'low'|'fail', done, total, err}
const isMobileLike = () => Q.get('low') === '1' ? true : (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 500 && Math.max(innerWidth, innerHeight) <= 1000);
async function loadManifest() { if (TILEMAN) return TILEMAN; for (let i = 0; i < 3; i++) { try { await rankHosts(); TILEMAN = JSON.parse(await fetchText(mirrorURL('assets/tiles/manifest.json', HOSTS[i % HOSTS.length]) + (i >= HOSTS.length ? '?r=' + i : ''))); return TILEMAN; } catch (e) { await sleep(500 * (i + 1)); } } TILEMAN = {}; return TILEMAN; }
function bgProgress(key) { const st = bgState[key]; const el = document.getElementById('bgload'); if (!el) return; if (!st || st.status === 'ok' || (st.status === 'low' && st.done >= st.total)) { if (!st || st.status !== 'fail') el.classList.add('hidden'); } }
function setBgUI(key) {
  const el = document.getElementById('bgload'); if (!el) return; const st = bgState[key];
  if (!st || R.scene && key !== R.scene) { el.classList.add('hidden'); return; }
  if (st.status === 'ok') { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  if (st.status === 'fail') el.innerHTML = '地图背景加载失败 <button id="bgRetry">点此重试</button>';
  else if (st.status === 'low') el.textContent = '低清地图可玩 · 高清加载中 ' + (st.total ? Math.floor((st.ok || 0) / st.total * 100) : 0) + '%' + (st.done > (st.ok || 0) ? '（部分高清图块稍后自动重试）' : '');
  else el.textContent = '地图加载中… ' + (st.total ? Math.floor((st.ok || 0) / st.total * 100) : 0) + '%' + (st.done > (st.ok || 0) ? '（' + (st.done - (st.ok || 0)) + ' 块失败，稍后自动重试）' : '');
  const b = document.getElementById('bgRetry'); if (b) b.onclick = () => { bgState[key] = null; s_reset(key); ensureBg(key).catch(() => {}); };
}
function s_reset(key) { const s = SCN[key]; if (s && s.bg && s.bg.failed) s.bg = null; }
async function ensureBg(key) {
  const s = SCN[key];
  if (s.bg && !s.bg.failed && (s.bg.complete || s.bg.loading)) { { const bi = bgOrder.indexOf(key); if (bi >= 0) bgOrder.splice(bi, 1); bgOrder.push(key); } if (s.bg.failedTiles && !s.bg.loading) retryTiles(key); return; }
  if (s.bgPromise) return s.bgPromise;
  s.bgPromise = (async () => {
    const man = await loadManifest(); const info = man[s.def.bg];
    const st = bgState[key] = { status: 'loading', done: 0, total: info ? info.tiles.length : 1 };
    setBgUI(key);
    const bg = { tiled: true, w: 0, h: 0, tiles: [], low: null, complete: false, loading: true, failed: false, failedTiles: false };
    s.bg = bg;
    if (!info) { // no tiles: fall back to the single image
      try { const im = await loadImgRetry(s.def.bg); bg.single = im; bg.w = im.naturalWidth; bg.h = im.naturalHeight; bg.complete = true; st.status = 'ok'; st.done = 1; }
      catch (e) { bg.failed = true; st.status = 'fail'; st.err = e.message; }
      bg.loading = false; setBgUI(key); if (bg.failed) throw new Error(st.err); return;
    }
    bg.w = info.w; bg.h = info.h;
    // low-res preview first (small file) so the map is never blank while tiles load
    try { bg.low = await loadImgRetry(info.low, 3); st.status = 'low'; } catch (e) { st.err = e.message; }
    setBgUI(key);
    if (!bgOrder.includes(key)) bgOrder.push(key);
    const lowOnly = (isMobileLike() && Q.get('hd') !== '1') || (key === 'home' && !R.started && Q.get('hd') !== '1'); // v0.4.7: title screen only needs the low-res home map
    if (lowOnly && bg.low) { bg.complete = true; bg.loading = false; st.status = 'ok'; st.done = st.ok = st.total; bg.lowOnly = key === 'home' && !R.started; setBgUI(key); }
    else {
      const job = loadTiles(key, info, bg, st);
      if (!bg.low) { await job; if (!bg.complete) { bg.failed = true; bg.loading = false; st.status = 'fail'; setBgUI(key); throw new Error(st.err || '地图加载失败'); } }
      else job.catch(() => {});
    }
    for (let gi = 0; bgOrder.length > 2 && gi < 8; gi++) { const old = bgOrder.shift(); if (old !== R.scene && old !== key) { const o = SCN[old]; if (o.bg) { o.bg = null; o.bgPromise = null; } } else bgOrder.push(old); if (bgOrder.length <= 2) break; }
  })();
  try { await s.bgPromise; } finally { s.bgPromise = null; }
}
async function loadTiles(key, info, bg, st) {
  const res = new Array(info.tiles.length); let idx = 0, fails = 0; st.done = 0; st.ok = 0; st.err = null;
  const worker = async () => { while (idx < info.tiles.length) { const i = idx++; const t = info.tiles[i]; try { const im = await loadImgRetry(t.f, 3); res[i] = { im, x: t.x, y: t.y, w: t.w, h: t.h }; st.ok = (st.ok || 0) + 1; } catch (e) { fails++; st.err = e.message; } st.done++; setBgUI(key); } };
  await Promise.all([worker(), worker(), worker()]);
  bg.loading = false;
  if (!fails) { bg.tiles = res; bg.complete = true; bg.failedTiles = false; st.status = 'ok'; }
  else { bg.tiles = res.map((t, i) => t || (bg.tiles && bg.tiles[i]) || null).filter(Boolean); fails = info.tiles.length - bg.tiles.length; bg.failedTiles = fails > 0; st.status = bg.low ? 'low' : 'fail'; if (!bg.low && bg.tiles.length) { bg.complete = false; } }
  setBgUI(key);
  if (fails) setTimeout(() => { if (bg.failedTiles && !bg.loading && SCN[key].bg === bg) retryTiles(key); }, 8000);
}
setInterval(() => { const key = R.scene; if (!key) return; const s = SCN[key]; if (s && s.bg && s.bg.failed && !s.bgPromise) { s.bg = null; bgState[key] = null; ensureBg(key).catch(() => {}); } }, 10000);
function retryTiles(key) { const s = SCN[key]; loadManifest().then(man => { const info = man[s.def.bg]; if (info && s.bg) { s.bg.loading = true; loadTiles(key, info, s.bg, bgState[key] || (bgState[key] = { status: 'low', done: 0, total: info.tiles.length })); } }); }
function drawBg(s) {
  const bg = s.bg; if (!bg) return false;
  if (!bg.tiled) { ctx.drawImage(bg, 0, 0, s.ww, s.wh); return true; }
  const sx = s.ww / bg.w, sy = s.wh / bg.h;
  if (bg.complete && bg.tiles.length) { for (const t of bg.tiles) ctx.drawImage(t.im, t.x * sx, t.y * sy, t.w * sx + 0.6, t.h * sy + 0.6); return true; }
  if (bg.low) ctx.drawImage(bg.low, 0, 0, s.ww, s.wh);
  if (bg.tiles.length) for (const t of bg.tiles) ctx.drawImage(t.im, t.x * sx, t.y * sy, t.w * sx + 0.6, t.h * sy + 0.6);
  return !!(bg.low || bg.tiles.length);
}
const sample = (m, s, x, y) => { if (!m) return 0; const mx = Math.floor(x / s.k), my = Math.floor(y / s.k); if (mx < 0 || my < 0 || mx >= m.w || my >= m.h) return 0; return m.d[my * m.w + mx]; };
const LOCK = 1; // arena lock radius = painted ring × LOCK (rings in the art are small vs. characters)
function inArena(a, x, y, shrink, mul) { const s = sc(), m = mul || 1, sh = (shrink || 0) / s.k; return ((x / s.k - a.c[0]) / (a.r[0] * m - sh)) ** 2 + ((y / s.k - a.c[1]) / (a.r[1] * m - sh * 0.5)) ** 2 <= 1; }
function walkable(s, x, y) { return !!sample(s.mask, s, x, y); }
const FOOT = [[0, 0], [10, 0], [-10, 0], [0, 5], [0, -5], [7, 4], [-7, 4], [7, -4], [-7, -4]]; // v0.4.3: smaller foot box (was ±13×±7) so narrow stairs/paths/bridges don't snag
const PFOOT = [[0, 0], [9, 0], [-9, 0], [0, 5], [0, -5]];
function canStand(s, x, y, pts) { for (const [dx, dy] of pts) if (!walkable(s, x + dx, y + dy)) return false; return true; }
function playerCan(s, x, y) { if (!canStand(s, x, y, FOOT)) return false; return true; }
// v0.4.3 forgiving movement: sub-steps, then full move -> axis slide -> rotated slide along walls (diagonal input never sticks on corners/stair edges)
function stepSlide(s, o, dx, dy) {
  if (playerCan(s, o.x + dx, o.y + dy)) { o.x += dx; o.y += dy; return true; }
  let mv = false; if (dx && playerCan(s, o.x + dx, o.y)) { o.x += dx; mv = true; } if (dy && playerCan(s, o.x, o.y + dy)) { o.y += dy; mv = true; }
  if (mv) return true;
  const l = Math.hypot(dx, dy); if (l < 1e-6) return false; const ux = dx / l, uy = dy / l;
  if (dx && playerCan(s, o.x + Math.sign(dx) * l, o.y)) { o.x += Math.sign(dx) * l; return true; } if (dy && playerCan(s, o.x, o.y + Math.sign(dy) * l)) { o.y += Math.sign(dy) * l; return true; }
  if (rotSlide(s, o, ux, uy, l)) return true;
  if (dx && dy) { const sx = Math.sign(dx), sy = Math.sign(dy); if (Math.abs(dy) >= Math.abs(dx) ? (rotSlide(s, o, 0, sy, l) || rotSlide(s, o, sx, 0, l)) : (rotSlide(s, o, sx, 0, l) || rotSlide(s, o, 0, sy, l))) return true; }
  return false;
}
function rotSlide(s, o, ux, uy, l) { for (const a of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.5, -1.5]) { const c = Math.cos(a), sn = Math.sin(a), vx = (ux * c - uy * sn) * l, vy = (ux * sn + uy * c) * l; if (playerCan(s, o.x + vx, o.y + vy)) { o.x += vx; o.y += vy; return true; } } return false; }
function slideMove(s, o, dx, dy) { const len = Math.hypot(dx, dy); if (len < 1e-6) return false; const n = Math.max(1, Math.ceil(len / 2.5)), sx = dx / n, sy = dy / n; let moved = false; for (let i = 0; i < n; i++) { if (stepSlide(s, o, sx, sy)) moved = true; else break; } return moved; }
function snap(s, o, pts) {
  if (canStand(s, o.x, o.y, pts)) return o;
  for (let r = 4; r < 400; r += 4) for (let a = 0; a < 6.283; a += 0.25) { const x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r * 0.8; if (canStand(s, x, y, pts)) { o.x = x; o.y = y; return o; } }
  return o;
}
function pip(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; }

/* ================= state ================= */
let G = null; // persistent (saved)
function newGame() {
  return { v: 4, scene: 'home', x: null, y: null, hp: 100, food: 90, coins: 30, lv: 1, xp: 0,
    inv: { onigiri: 3, potion: 2, seed_rice: 2, seed_carrot: 2, stone_g: 5, stone_b: 3, stone_p: 1, staff1: 1 }, equip: { weapon: 'staff1', armor: null, ring: null }, enh: {}, regKills: {},
    pets: [], party: -1, stoneSel: 'stone_g', sv: 2, dry: 0, /*stonefix*/
    q: { q1: 'none', q2: 'none', qj: 'none', qs: 'none', ql: 'none' }, bossDone: {}, unlocked: { home: true, grass: true }, visited: { home: true },
    checkpoint: { scene: 'home', at: 'bed', name: '家里' }, day: 1, dayT: 0, plots: [null, null, null, null], gathered: {}, cooked: 0, chapter: false,
    kills: {}, stats: { faint: 0, caught: 0, harvest: 0, kills: 0 }, tips: {} };
}
const SET = Object.assign({ sfx: true, bgm: true }, (() => { try { const v = JSON.parse(localStorage.getItem(SET_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })());
const R = { started: false, scene: null, transitioning: false, cooldown: 0, ui: null, dlg: null, menu: null, catchG: null, time: 0, idleT: 0,
  npcs: [], mons: [], gath: [], extras: [], penCrits: [], shots: [], pebbles: [], aoes: [], fight: null, hurtT: 0, warnT: {}, flash: 0, shake: 0, combatT: 0, hitstop: 0 };
const player = { x: 0, y: 0, face: 'front', flip: false, t: 0, moving: false, dirx: 0, diry: 1, atkT: 0, atkCd: 0, rollT: 0, rollCd: 0, inv: 0, kx: 0, ky: 0, hitList: null, throwT: 0, thrown: true, target: null };
const pet = { x: 0, y: 0, ph: 0, moving: false, flip: false, sleeping: false, wake: 0, cd: 1 };
const cam = { x: 0, y: 0 };
let particles = [], floaters = [], bubbleRects = [];
const sc = () => SCN[R.scene];
const AS = () => (sc() && sc().A) || 1;
const has = (k, n) => (G.inv[k] || 0) >= (n || 1);
function give(k, n) { G.inv[k] = (G.inv[k] || 0) + (n || 1); }
function take(k, n) { G.inv[k] = Math.max(0, (G.inv[k] || 0) - (n || 1)); if (!G.inv[k]) delete G.inv[k]; }
const maxHp = () => 100 + (G.lv - 1) * 12 + eqSum('hp');
const atkPow = () => (ITEMS[G.equip.weapon] ? 0 : 6) + eqSum('atk') + (G.lv - 1) * 1.5;
const defPow = () => eqSum('def');
const xpNeed = lv => 30 + lv * lv * 14;
function saveGame(silent) {
  if (!G) return; G.scene = R.scene; G.x = player.x / sc().k; G.y = player.y / sc().k;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); if (!silent) toast('已存档 ✓', 1200); } catch (e) { toast('存档失败', 1500, true); }
}
function loadSave() { try { const g = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (g && g.v === 4) { const n = newGame(); const o = Object.assign(n, g); o.q = Object.assign(newGame().q, g.q && typeof g.q === 'object' ? g.q : {}); sanitizeSave(o); if (!(g.sv >= 2)) { o.sv = 2; o.dry = 0; o.inv = o.inv || {}; let got = []; for (const [k, m] of [['stone_g', 3], ['stone_b', 3], ['stone_p', 1]]) { const d = m - (o.inv[k] || 0); if (d > 0) { o.inv[k] = m; got.push(ITEMS[k].n + '×' + d); } } if (got.length) setTimeout(() => toast('补发捕捉石：' + got.join('、'), 3600), 2200); } return o; } } catch (e) {} return null; }

/* ================= input ================= */
const keys = {}; const joy = { x: 0, y: 0 };
const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
function clearKeys() { keys.u = keys.d = keys.l = keys.r = false; }
const busyUI = () => !!(R.ui || R.menu || R.catchG || R.transitioning);
addEventListener('keydown', e => {
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.repeat) return;
  const c = e.code;
  if (c === 'Tab') e.preventDefault();
  if (!R.started) return;
  if (R.catchG) { if (c === 'KeyE' || c === 'Space' || c === 'Enter' || c === 'KeyJ') { e.preventDefault(); catchTry(); } else if (c === 'Escape') catchEnd(false, true); else if (/^Digit[1-5]$/.test(c)) catchSelect(STONES[Number(c.slice(5)) - 1]); return; }
  if (R.menu) { if (c === 'Escape') closeMenu(); else if (/^Digit[1-9]$/.test(c)) { const b = $('menuList').children[Number(c.slice(5)) - 1]; if (b && !b.disabled) b.click(); } return; }
  if (R.ui === 'shop') { if (c === 'Escape') { if (SH.cf) shCfClose(); else closeShop(); } return; }
  if (R.ui === 'panel') { if (c === 'Escape' || ((c === 'Tab' || c === 'KeyI') && PANEL.kind === 'bag') || (c === 'KeyL' && PANEL.kind === 'quests')) closePanel(); return; }
  if (R.ui === 'wmap') { if (c === 'Escape' || c === 'KeyM') toggleMap(false); return; }
  if (R.ui === 'settings') { if (c === 'Escape' || c === 'KeyP') closeSettings(); return; }
  if (R.ui === 'chapter') { if (c === 'Escape' || c === 'Enter') closeChapter(); return; }
  if (R.ui === 'card') { if (c === 'Escape' || c === 'KeyE' || c === 'Space' || c === 'Enter') closeCard(); return; }
  if (R.dlg) { if (R.dlg.choices && R.dlg.i === R.dlg.lines.length - 1) { if (/^Digit[1-9]$/.test(c)) { const b = $('dlgChoices').children[Number(c.slice(5)) - 1]; if (b) b.click(); } else if (c === 'Escape') endDlg(); return; }
    if (c === 'KeyE' || c === 'Space' || c === 'Enter') { e.preventDefault(); advanceDlg(); } else if (c === 'Escape') endDlg(); return; }
  if (c === 'KeyE' || c === 'Space' || c === 'Enter') { e.preventDefault(); interact(); }
  else if (c === 'KeyJ') attack();
  else if (c === 'KeyK' || c === 'ShiftLeft' || c === 'ShiftRight') roll();
  else if (c === 'Escape' || c === 'KeyP') openSettings();
  else if (c === 'Tab' || c === 'KeyI') openPanel('bag');
  else if (c === 'KeyL') openPanel('quests');
  else if (c === 'KeyM') toggleMap(true);
  else if (c === 'Digit1' || c === 'KeyF') quickEat();
  else if (c === 'Digit2') quickPotion();
  else if (c === 'Digit3') cycleStone();
});
addEventListener('keyup', e => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
addEventListener('blur', clearKeys);
function inputVec() { let x = (keys.r ? 1 : 0) - (keys.l ? 1 : 0) + joy.x, y = (keys.d ? 1 : 0) - (keys.u ? 1 : 0) + joy.y; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } return [x, y]; }
function enableTouch() { document.body.classList.add('touch'); }
if (Q.get('touch') === '1' || matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window) enableTouch();
addEventListener('touchstart', enableTouch, { once: true, passive: true });
(function joystick() {
  const stick = $('stick'), knob = $('knob'); let id = null, cx = 0, cy = 0;
  function set(e) { const dx = e.clientX - cx, dy = e.clientY - cy, Rr = stick.clientWidth / 2 - 8, m = Math.hypot(dx, dy) || 1, k = Math.min(1, m / Rr), nx = dx / m * k, ny = dy / m * k;
    knob.style.transform = 'translate(' + (nx * Rr) + 'px,' + (ny * Rr) + 'px)'; joy.x = k < 0.18 ? 0 : nx; joy.y = k < 0.18 ? 0 : ny; }
  stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set(e); e.preventDefault(); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
  const end = e => { if (e.pointerId === id) { id = null; joy.x = joy.y = 0; knob.style.transform = ''; } };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
})();
const on = (id, ev, f) => $(id).addEventListener(ev, f);
on('act', 'pointerdown', e => { e.preventDefault(); if (R.catchG) catchTry(); else if (R.ui === 'card') closeCard(); else if (R.dlg) { if (!(R.dlg.choices && R.dlg.i === R.dlg.lines.length - 1)) advanceDlg(); } else if (!R.menu && !R.ui) interact(); });
on('atkBtn', 'pointerdown', e => { e.preventDefault(); attack(); });
on('rollBtn', 'pointerdown', e => { e.preventDefault(); roll(); });
on('qs1', 'click', () => quickEat()); on('qs2', 'click', () => quickPotion()); on('qs3', 'click', () => cycleStone());
on('cardClose', 'click', () => closeCard());
on('dlg', 'pointerdown', e => { if (e.target.closest('#dlgChoices')) return; e.preventDefault(); if (!(R.dlg && R.dlg.choices && R.dlg.i === R.dlg.lines.length - 1)) advanceDlg(); });
on('menuClose', 'click', () => closeMenu());
on('bagBtn', 'click', () => { if (R.started) (R.ui === 'panel' ? closePanel() : openPanel('bag')); });
on('qBtn', 'click', () => { if (R.started) (R.ui === 'panel' ? closePanel() : openPanel('quests')); });
on('qBtn2', 'click', () => { closeSettings(); openPanel('quests'); });
on('pClose', 'click', () => closePanel());
on('mapBtn', 'click', () => { if (R.started) toggleMap(R.ui !== 'wmap'); });
on('wmapClose', 'click', () => toggleMap(false));
on('setBtn', 'click', () => openSettings());
on('titleSet', 'click', () => openSettings());
on('setClose', 'click', () => closeSettings());
on('saveBtn', 'click', () => { if (R.started) saveGame(); });
on('toTitle', 'click', () => { if (R.started) saveGame(true); location.search = ''; location.reload(); });
on('catchBtn', 'pointerdown', e => { e.preventDefault(); catchTry(); });
on('catchCancel', 'click', () => catchEnd(false, true));
on('chapClose', 'click', () => closeChapter());
on('optSfx', 'change', e => { SET.sfx = e.target.checked; try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (er) {} });
on('optBgm', 'change', e => { SET.bgm = e.target.checked; try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (er) {} });
for (const id of ['card', 'menu', 'panel', 'wmap', 'settings']) on(id, 'pointerdown', e => { if (e.target.id === id) { if (id === 'card') closeCard(); else if (id === 'menu') closeMenu(); else if (id === 'panel') closePanel(); else if (id === 'wmap') toggleMap(false); else closeSettings(); } });
canvas.addEventListener('pointerdown', e => {
  if (!R.started || R.ui || R.menu || R.catchG) return;
  if (R.dlg) { advanceDlg(); return; }
  for (const b of bubbleRects) if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) { openCard(b.lm.title, b.lm.body); return; }
  if (e.pointerType === 'mouse' && e.button === 0) { const wx = e.clientX / zoom + cam.x, wy = e.clientY / zoom + cam.y, dx = wx - player.x, dy = wy - (player.y - 40 * AS()), m = Math.hypot(dx, dy) || 1; player.dirx = dx / m; player.diry = dy / m; faceFromDir(); attack(); }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
// tooltips for any element carrying data-tip
document.addEventListener('pointermove', e => { const t = e.target.closest && e.target.closest('[data-tip]'), tip = $('tip'); if (!t || e.pointerType !== 'mouse') { tip.classList.add('hidden'); return; } tip.innerHTML = t.dataset.tip; tip.classList.remove('hidden'); tip.style.left = Math.min(innerWidth - 270, e.clientX + 14) + 'px'; tip.style.top = Math.min(innerHeight - 90, e.clientY + 14) + 'px'; });

/* ================= audio (synth only) ================= */
let AC = null, master = null;
function audioInit() { if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 1; master.connect(AC.destination); } catch (e) {} }
function tone(f0, f1, dur, type, vol, when) {
  if (!AC) return; const t = (when || AC.currentTime), o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.1, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise(dur, vol, f0, f1) {
  if (!AC) return; if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.6, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
const sfx = new Proxy({
  pop() { tone(520, 980, 0.14, 'triangle', 0.15); setTimeout(() => tone(780, 1300, 0.12, 'sine', 0.09), 70); },
  open() { tone(440, 660, 0.12, 'sine', 0.09); }, whoosh() { tone(300, 120, 0.3, 'sine', 0.07); },
  talk() { tone(620, 700, 0.06, 'square', 0.03); }, coin() { tone(988, 988, 0.08, 'square', 0.04); setTimeout(() => tone(1319, 1319, 0.16, 'square', 0.04), 80); },
  reward() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, f * 1.01, 0.2, 'triangle', 0.11), i * 90)); },
  hurt() { tone(220, 110, 0.18, 'sawtooth', 0.06); noise(0.12, 0.12, 900, 300); }, eat() { tone(330, 500, 0.1, 'triangle', 0.1); setTimeout(() => tone(400, 620, 0.1, 'triangle', 0.1), 110); },
  fail() { tone(300, 180, 0.25, 'square', 0.05); }, night() { tone(392, 196, 0.8, 'sine', 0.09); }, plant() { tone(260, 390, 0.12, 'triangle', 0.1); },
  swing() { noise(0.14, 0.09, 2400, 700); }, hit() { tone(180, 90, 0.09, 'square', 0.08); noise(0.08, 0.16, 1800, 600); }, crit() { tone(900, 300, 0.12, 'square', 0.06); noise(0.1, 0.2, 2600, 800); },
  roll() { noise(0.22, 0.07, 500, 1500); }, die() { tone(500, 120, 0.3, 'triangle', 0.08); setTimeout(() => tone(700, 1400, 0.12, 'sine', 0.06), 160); },
  shoot() { tone(700, 420, 0.12, 'triangle', 0.05); }, warn() { tone(880, 880, 0.08, 'square', 0.04); },
  boom() { noise(0.45, 0.3, 400, 60); tone(110, 40, 0.4, 'sine', 0.18); }, roar() { tone(140, 70, 0.7, 'sawtooth', 0.09); noise(0.6, 0.12, 300, 120); },
  throwS() { tone(400, 900, 0.18, 'sine', 0.08); }, level() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, f, 0.16, 'square', 0.05), i * 70)); },
  win() { [392, 523, 659, 784, 1046, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, f * 1.01, 0.26, 'triangle', 0.12), i * 120)); }
}, { get: (o, k) => (SET.sfx && AC) ? o[k] : () => {} });
// procedural BGM per biome; switches to battle mode in combat
const BGM = { home: { s: [523, 587, 659, 784, 880], b: 131, tempo: 0.42, type: 'triangle' }, grass: { s: [587, 659, 740, 880, 988], b: 147, tempo: 0.38, type: 'triangle' },
  town: { s: [523, 659, 784, 880, 1046], b: 131, tempo: 0.34, type: 'triangle' }, jungle: { s: [440, 494, 587, 659, 784], b: 110, tempo: 0.36, type: 'triangle' },
  snow: { s: [440, 523, 587, 659, 784], b: 110, tempo: 0.55, type: 'sine' }, lava: { s: [330, 349, 415, 494, 523], b: 82, tempo: 0.34, type: 'triangle' },
  battle: { s: [440, 523, 587, 659, 523, 494], b: 110, tempo: 0.16, type: 'square' }, boss: { s: [330, 392, 415, 494, 392, 349], b: 82, tempo: 0.14, type: 'sawtooth' } };
let bgmNext = 0, bgmStep = 0;
setInterval(() => {
  if (!AC || !SET.bgm || !R.started || !sc()) return; const mode = R.fight ? 'boss' : R.combatT > 0 ? 'battle' : sc().def.biome;
  const b = BGM[mode] || BGM.home, night = phase() > 0.72 && !R.fight && R.combatT <= 0, battle = mode === 'boss' || mode === 'battle';
  const tempo = b.tempo * (night ? 1.5 : 1); if (bgmNext < AC.currentTime) bgmNext = AC.currentTime + 0.05;
  while (bgmNext < AC.currentTime + 0.6) {
    const st = bgmStep++; const n = b.s[(st * 3 + (st >> 2) + ((st >> 4) % 3)) % b.s.length];
    if (st % 8 !== 7) tone(n, n, tempo * 1.6, b.type, battle ? 0.012 : night ? 0.016 : 0.022, bgmNext);
    if (st % (battle ? 2 : 4) === 0) tone(b.b * ((st >> 3) % 2 ? 1.5 : 1), b.b, tempo * (battle ? 1.8 : 3.5), 'sine', battle ? 0.05 : 0.03, bgmNext);
    if (battle && st % 4 === 2) { const t0 = bgmNext; setTimeout(() => noise(0.06, 0.05, 6000, 3000), Math.max(0, (t0 - AC.currentTime) * 1000)); }
    bgmNext += tempo;
  }
}, 200);

/* ================= icons ================= */
function stoneShape(c, x, y, s, gem) {
  c.save(); c.translate(x, y); const r = s * 0.42; c.lineJoin = 'round';
  c.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, rr = r * (0.9 + 0.1 * Math.sin(i * 2.7 + 1)); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.92); } c.closePath();
  const gr = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); gr.addColorStop(0, '#cfc6b4'); gr.addColorStop(1, '#8c8170'); c.fillStyle = gr; c.fill(); c.lineWidth = Math.max(2, s / 16); c.strokeStyle = OUT; c.stroke();
  c.fillStyle = 'rgba(60,50,40,.25)'; for (const [dx, dy, rr] of [[-0.45, 0.35, 0.08], [0.5, -0.3, 0.06], [0.35, 0.5, 0.07]]) { c.beginPath(); c.arc(dx * r, dy * r, rr * r, 0, 7); c.fill(); }
  const g = r * 0.48; c.beginPath(); c.moveTo(0, -g); c.lineTo(g * 0.85, -g * 0.3); c.lineTo(g * 0.6, g * 0.7); c.lineTo(-g * 0.6, g * 0.7); c.lineTo(-g * 0.85, -g * 0.3); c.closePath();
  c.fillStyle = gem; c.fill(); c.lineWidth = Math.max(1.5, s / 22); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.moveTo(-g * 0.4, -g * 0.35); c.lineTo(0, -g * 0.7); c.lineTo(g * 0.1, -g * 0.3); c.closePath(); c.fill(); c.restore();
}
function drawIcon(c, key, x, y, s) {
  if (key === 'coin') return c.drawImage(IM.icons, 14 * 96, 0, 96, 96, x - s / 2, y - s / 2, s, s);
  const it = ITEMS[key]; if (!it) return;
  if (it.ic && atlasDraw(c, it.ic, x, y, s)) return;
  if (it.c === 'stone') { const im = IM[key]; if (im) { const k = s / Math.max(im.width, im.height); c.drawImage(im, x - im.width * k / 2, y - im.height * k / 2, im.width * k, im.height * k); } else stoneShape(c, x, y, s, it.gem); return; }
  if (it.i !== undefined) return c.drawImage(IM.icons, it.i * 96, 0, 96, 96, x - s / 2, y - s / 2, s, s);
  c.save(); c.fillStyle = it.bg || '#fff0c8'; c.strokeStyle = OUT; c.lineWidth = Math.max(2, s / 18); c.beginPath(); c.arc(x, y, s * 0.4, 0, 7); c.fill(); c.stroke();
  c.font = Math.round(s * 0.5) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(it.e || '?', x, y + s * 0.03); c.restore();
}
function iconCanvas(key, s) { const cv = document.createElement('canvas'); cv.width = cv.height = s * 2; drawIcon(cv.getContext('2d'), key, s, s, s * 2); return cv; }
function monCanvas(id, s) { const cv = document.createElement('canvas'); cv.width = cv.height = s * 2; const im = MIMG[id] && MIMG[id][0]; const at = !im && MONAT[id] && AT[MONAT[id][0]]; if (at) { const g = cv.getContext('2d'), k = s * 2 / Math.max(+at.cw, +at.ch); g.drawImage(at.img, 0, 0, +at.cw, +at.ch, (s * 2 - at.cw * k) / 2, (s * 2 - at.ch * k) / 2, at.cw * k, at.ch * k); } else if (!im && !MONP[MON[id] && MON[id].reg]) startMons(MON[id] && MON[id].reg); if (im) { const g = cv.getContext('2d'), k = s * 2 / Math.max(im.width, im.height); g.drawImage(im, (s * 2 - im.width * k) / 2, (s * 2 - im.height * k) / 2, im.width * k, im.height * k); } return cv; }
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const tipOf = k => { const it = ITEMS[k]; return '<b>' + it.n + '</b><br/>' + it.d + (it.sell ? '<br/>出售 ' + it.sell + ' 金币' : ''); };
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

/* ================= UI helpers ================= */
let toastT = 0;
function toast(t, ms, warn) { const e = $('toast'); e.textContent = t; e.classList.toggle('warn', !!warn); e.classList.remove('hidden'); e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; clearTimeout(toastT); toastT = setTimeout(() => e.classList.add('hidden'), ms || 1600); }
function warnOnce(key, text, gap) { const t = R.time; if ((R.warnT[key] || -99) + (gap || 12) < t) { R.warnT[key] = t; toast(text, 2400, true); } }
function openCard(title, body) { R.ui = 'card'; $('cardTitle').textContent = title; $('cardBody').innerHTML = body; $('card').classList.remove('hidden'); sfx.open(); clearKeys(); }
function closeCard() { if (R.ui !== 'card') return; R.ui = null; $('card').classList.add('hidden'); }
function openMenu(title, sub, opts) {
  R.menu = { title }; $('menuTitle').textContent = title; $('menuSub').textContent = sub || ''; const L = $('menuList'); L.innerHTML = '';
  opts.forEach((o, i) => { const b = el('button', 'btn' + (o.gray ? ' gray' : '')); b.disabled = !!o.disabled;
    b.innerHTML = '<span>' + (i + 1) + '. ' + o.label + '</span>' + (o.note ? '<small>' + o.note + '</small>' : '');
    b.addEventListener('click', () => { if (o.keep) { o.fn(); } else { closeMenu(); o.fn(); } }); L.appendChild(b); });
  $('menu').classList.remove('hidden'); sfx.open(); clearKeys();
}
function closeMenu() { R.menu = null; $('menu').classList.add('hidden'); }
/* ---- tabbed panel: bag / quests / shop ---- */
const PANEL = { kind: null, tab: null, sel: null, npc: null };
function openPanel(kind, tab, npc) { if (kind === 'shop') return openShop(npc && SHOPS[npc.id] ? npc.id : 'merchant', tab); if (R.ui && R.ui !== 'panel') return; closeDlg(); R.ui = 'panel'; PANEL.kind = kind; PANEL.tab = tab || (kind === 'bag' ? (PANEL.lastBag || 'use') : kind === 'shop' ? 'buy' : 'main'); PANEL.sel = null; PANEL.npc = npc || null; try { renderPanel(); } catch (e) { console.error(e); R.ui = null; toast('界面出错，已自动关闭（' + e.message + '）', 2400, true); return; } $('panel').classList.remove('hidden'); if (kind === 'bag') loadShopArt(); sfx.open(); clearKeys(); }
function closePanel() { if (R.ui !== 'panel') return; R.ui = null; $('panel').classList.add('hidden'); $('tip').classList.add('hidden'); }
function tabs(list) { const T = $('pTabs'); T.innerHTML = ''; for (const [k, n] of list) { const b = el('button', 'tab' + (PANEL.tab === k ? ' on' : ''), n); b.onclick = () => { PANEL.tab = k; PANEL.sel = null; if (PANEL.kind === 'bag') PANEL.lastBag = k; renderPanel(); }; T.appendChild(b); } }
function renderPanel() {
  const B = $('pBody'); B.innerHTML = '';
  if (PANEL.kind === 'bag') { $('pTitle').textContent = '背包'; tabs(CATS); if (PANEL.tab === 'pet') return renderPets(B); if (PANEL.tab === 'char') return renderChar(B); return renderItems(B); }
  if (PANEL.kind === 'quests') { $('pTitle').textContent = '任务日志'; tabs([['main', '任务'], ['world', '区域进度']]); return renderQuests(B); }
  if (PANEL.kind === 'shop') { $('pTitle').textContent = '行脚商人 · 你有 ' + G.coins + ' 金币'; tabs([['buy', '购买'], ['sell', '出售'], ['craft', '合成捕捉石']]); return renderShop(B); }
}
function renderItems(B) {
  const grid = el('div', 'grid'), list = Object.keys(G.inv).filter(k => G.inv[k] > 0 && ITEMS[k] && ITEMS[k].c === PANEL.tab);
  if (PANEL.tab === 'stone') list.sort((a, b) => ITEMS[a].tier - ITEMS[b].tier);
  for (const k of list) { const d = el('div', 'slot' + (PANEL.sel === k ? ' sel' : '') + ((isEq(k) || G.stoneSel === k) ? ' on' : '')); d.dataset.tip = tipOf(k); d.appendChild(iconCanvas(k, 50));
    d.appendChild(el('b', '', G.inv[k])); if (isEq(k)) d.appendChild(el('span', 'eq', '已装备')); if (G.stoneSel === k) d.appendChild(el('span', 'eq', '快捷'));
    d.onclick = () => { PANEL.sel = k; renderPanel(); }; grid.appendChild(d); }
  if (!list.length) grid.innerHTML = '<div style="font-size:14px">这一栏空空的</div>';
  B.appendChild(grid); const info = el('div', 'info'); B.appendChild(info);
  const k = PANEL.sel; if (!k || !G.inv[k]) { info.innerHTML = '点选物品查看。鼠标悬停也会显示说明。'; return; }
  const it = ITEMS[k]; info.innerHTML = '<b>' + it.n + ' ×' + G.inv[k] + '</b><div class="d">' + it.d + '</div>';
  const row = el('div', 'row2'); info.appendChild(row);
  const btn = (t, f, dis) => { const b = el('button', 'btn sm', t); b.disabled = !!dis; b.onclick = () => { f(); renderPanel(); }; row.appendChild(b); };
  if (it.c === 'use') btn('使用', () => useItem(k), (!it.hp || G.hp >= maxHp()) && !it.eat);
  if (it.slot === 'weapon' || it.slot === 'armor' || it.slot === 'ring') btn(isEq(k) ? '卸下' : '装备', () => { fixSave(); if (isEq(k)) unequip(it.slot); else equipItem(k); });
  if (it.c === 'equip' && it.slot !== 'acc') info.appendChild(el('div', 'd', statLine(k)));
  if (it.c === 'stone') btn(G.stoneSel === k ? '已是快捷捕捉石' : '设为快捷捕捉石（3）', () => { G.stoneSel = k; }, G.stoneSel === k);
}
function renderPets(B) {
  const wrap = el('div', 'pets');
  const moss = el('div', 'pet' + (G.party === -1 ? ' on' : ''), '<canvas width="128" height="128" style="height:64px"></canvas><div><b>苔藓团子</b></div><small>初始伙伴</small>');
  moss.querySelector('canvas').getContext('2d').drawImage(IM.petSit, 14, 14, 100, 100 * IM.petSit.height / IM.petSit.width); moss.onclick = () => { G.party = -1; R.compImg = null; renderPanel(); }; wrap.appendChild(moss);
  G.pets.forEach((p, i) => { const m = MON[p.id]; const d = el('div', 'pet' + (G.party === i ? ' on' : '')); d.appendChild(monCanvas(p.id, 64)); d.lastChild.style.height = '64px';
    d.appendChild(el('div', '', '<b>' + m.n + '</b>')); d.appendChild(el('small', '', '阶 ' + Math.min(5, m.tier) + ' · 助战伤害 ' + petDmg(m) + (G.party === i ? ' · 跟随中' : '')));
    d.dataset.tip = '<b>' + m.n + '</b><br/>点击设为跟随伙伴。伙伴会自动攻击附近的怪物。回家园可在宠物小窝看到所有伙伴。'; d.onclick = () => { G.party = i; renderPanel(); toast(m.n + ' 成为你的跟随伙伴！', 1600); }; wrap.appendChild(d); });
  B.appendChild(el('div', 'info', '已捕捉 ' + G.pets.length + ' 只。点选一只作为跟随伙伴（同一时间 1 只）。')); B.insertBefore(wrap, B.firstChild);
}
const petDmg = m => 3 + Math.min(5, m.tier) * 2 + (m.role === 'mini' ? 6 : 0);
function renderChar(B) {
  const n = G.lv, need = xpNeed(n);
  const st = el('div', 'stat', '<b>小冒险家 Lv' + n + '</b>　经验 ' + Math.floor(G.xp) + ' / ' + need + '<br/>生命 ' + Math.ceil(G.hp) + ' / ' + maxHp() + '　饱腹 ' + Math.ceil(G.food) + '<br/>攻击 ' + atkPow().toFixed(0) + '　防御 ' + defPow() + '　暴击 ' + Math.round(critC() * 100) + '%　移速 ' + Math.round(spdMul() * 100) + '%　金币 ' + G.coins + '<br/>击败怪物 ' + G.stats.kills + '　捕捉 ' + G.stats.caught + '　晕倒 ' + G.stats.faint);
  B.appendChild(st); const eq = el('div', 'eqs'); B.appendChild(eq);
  fixSave(); for (const [slot, name] of [['weapon', '武器'], ['armor', '服装'], ['ring', '戒指']]) {
    const box = el('div', 'info', '<b>' + name + '：' + (G.equip[slot] ? enhName(G.equip[slot]) + '</b>　<small>' + statLine(G.equip[slot]) + '</small>' : '无</b>')); const row = el('div', 'row2'); box.appendChild(row);
    for (const k of Object.keys(G.inv)) if (ITEMS[k] && ITEMS[k].slot === slot) { const b = el('button', 'btn sm' + (G.equip[slot] === k ? '' : ' gray'), ITEMS[k].n); b.dataset.tip = tipOf(k); b.onclick = () => { G.equip[slot] = k; sfx.open(); renderPanel(); }; row.appendChild(b); }
    eq.appendChild(box);
  }
  const acc = el('div', 'info', '<b>饰品（拥有即生效）：</b>' + (['headlamp', 'cloak'].filter(k => has(k)).map(k => ITEMS[k].n).join('、') || '无')); B.appendChild(acc);
}
function renderQuests(B) {
  if (PANEL.tab === 'world') {
    for (const w of window.WORLD) { const s = w.scene && SCN[w.scene]; const ar = s ? (s.def.arenas || []) : [];
      const r = el('div', 'row' + (G.unlocked[w.key] ? '' : ' done'), '<div class="g"><b>' + w.n + '</b>　' + (!w.scene ? '<small>（未开放）</small>' : G.unlocked[w.key] ? (G.visited[w.scene] ? '已到访' : '已解锁') : '🔒 未解锁') +
        '<br/><small>' + (ar.length ? ar.map(a => MON[a.boss].n + (G.bossDone[a.id] ? ' ✓' : ' ✗')).join('　') : (w.scene === 'town' ? '安全区：商店、旅店、委托' : w.scene === 'home' ? '种田、做饭、宠物小窝' : '')) + '</small></div>'); B.appendChild(r); }
    return;
  }
  for (const q of questList()) { const r = el('div', 'row ' + (q.st === 'done' ? 'done' : q.st === 'active' ? 'act' : ''), '<div class="g"><b>' + q.t + '</b> <small>' + ({ none: '未接取', active: '进行中', done: '已完成' })[q.st] + ' · ' + q.who + '</small><br/>' + q.d + (q.p ? '<br/><small>进度：' + q.p + '</small>' : '') + '</div>'); B.appendChild(r); }
  B.appendChild(el('div', 'info', '当前目标：' + objective()));
}
function renderShop(B) {
  if (PANEL.tab === 'buy') for (const k of SHOP) { const it = ITEMS[k], own = it.keep && has(k), equipOwned = it.c === 'equip' && has(k);
    const r = el('div', 'row'); r.appendChild(iconCanvas(k, 44)); r.dataset.tip = tipOf(k); r.appendChild(el('div', 'g', '<b>' + it.n + '</b> <small>持有 ' + (G.inv[k] || 0) + '</small><br/><small>' + it.d + '</small>'));
    const b = el('button', 'btn sm', own || equipOwned ? '已拥有' : it.price + ' 金币'); b.disabled = own || equipOwned || G.coins < it.price; b.onclick = () => { G.coins -= it.price; give(k); sfx.coin(); toast('买到了 ' + it.n + '！', 1200); renderPanel(); }; r.appendChild(b); B.appendChild(r); }
  if (PANEL.tab === 'sell') { const list = Object.keys(G.inv).filter(k => ITEMS[k] && ITEMS[k].sell && G.inv[k] > 0); if (!list.length) B.appendChild(el('div', 'info', '没有可以出售的素材。打怪、采集会获得素材。'));
    for (const k of list) { const it = ITEMS[k], r = el('div', 'row'); r.appendChild(iconCanvas(k, 44)); r.appendChild(el('div', 'g', '<b>' + it.n + ' ×' + G.inv[k] + '</b><br/><small>每个 ' + it.sell + ' 金币</small>'));
      const b1 = el('button', 'btn sm', '卖 1'); b1.onclick = () => { take(k); G.coins += it.sell; sfx.coin(); renderPanel(); }; const b2 = el('button', 'btn sm gray', '全部'); b2.onclick = () => { G.coins += it.sell * G.inv[k]; delete G.inv[k]; sfx.coin(); renderPanel(); };
      r.appendChild(b1); r.appendChild(b2); B.appendChild(r); } }
  if (PANEL.tab === 'craft') { B.appendChild(el('div', 'info', '3 颗低阶捕捉石 + 金币 → 1 颗高一阶的捕捉石。'));
    for (let i = 0; i < 4; i++) { const a = STONES[i], b = STONES[i + 1], fee = [5, 15, 40, 90][i], r = el('div', 'row'); r.appendChild(iconCanvas(b, 44)); r.appendChild(el('div', 'g', '<b>' + ITEMS[a].n + ' ×3 → ' + ITEMS[b].n + '</b><br/><small>持有 ' + (G.inv[a] || 0) + ' 颗 · 手续费 ' + fee + ' 金币</small>'));
      const bt = el('button', 'btn sm', '合成'); bt.disabled = (G.inv[a] || 0) < 3 || G.coins < fee; bt.onclick = () => { take(a, 3); G.coins -= fee; give(b); sfx.reward(); toast('合成了 ' + ITEMS[b].n + '！', 1400); renderPanel(); }; r.appendChild(bt); B.appendChild(r); } }
}
function toggleMap(v) {
  if (v) { if (R.ui) return; R.ui = 'wmap'; const L = $('wlinks'); L.innerHTML = '';
    for (const w of window.WORLD) { const open = w.scene && G.unlocked[w.key], here = w.scene === R.scene; const d = el('div', 'wl' + (open ? '' : ' dim') + (here ? ' here' : ''), (here ? '📍' : open ? '' : '🔒') + w.n + (!w.scene ? '（未开放）' : ''));
      d.style.left = w.x + '%'; d.style.top = w.y + '%'; d.dataset.tip = !w.scene ? '后续版本开放' : open ? (here ? '你在这里' : '点击快速旅行') : '尚未解锁：' + unlockHint(w.key);
      d.onclick = () => { if (!w.scene) return toast('「' + w.n + '」将在第三章开放，敬请期待！', 2200); if (!open) return toast('尚未解锁：' + unlockHint(w.key), 2200, true); if (here) return toast('你就在这里', 1200); if (R.fight) return toast('战斗中无法旅行！', 1500, true); toggleMap(false); go(w.scene, 'start'); }; L.appendChild(d); }
    $('wmap').classList.remove('hidden'); sfx.open(); clearKeys(); }
  else if (R.ui === 'wmap') { R.ui = null; $('wmap').classList.add('hidden'); $('tip').classList.add('hidden'); }
}
const unlockHint = k => k === 'town' ? '完成小花的委托' : (k === 'jungle' || k === 'snow' || k === 'lava') ? '在风车小镇接受村长的委托' : '';
function openSettings() { $('optSfx').checked = SET.sfx; $('optBgm').checked = SET.bgm; if (R.started && R.ui) return; if (R.started) { R.ui = 'settings'; clearKeys(); } $('settings').classList.remove('hidden'); $('saveBtn').disabled = !R.started; $('toTitle').disabled = !R.started; $('qBtn2').disabled = !R.started; }
function closeSettings() { if (R.ui === 'settings') R.ui = null; $('settings').classList.add('hidden'); }
function closeChapter() { R.ui = null; $('chapter').classList.add('hidden'); }

/* ===================== v0.4.6: gear stats · shops (blacksmith / merchant / stall / chief) · watchdog · anti-stuck ===================== */
const SHOPS = window.DATA.SHOPS, RECIPES = window.DATA.RECIPES, RARE = window.DATA.RARE, SATLAS = window.DATA.SATLAS || { cells: {} };
const REGN = { grass: '草原', jungle: '丛林', snow: '冰雪山', lava: '火山' };
function fixSave() { if (!G) return; G.equip = G.equip || { weapon: null, armor: null }; if (G.equip.ring === undefined) G.equip.ring = null; G.enh = G.enh || {}; G.regKills = G.regKills || {}; G.stats = G.stats || {}; }
const ENH_MAX = 5;
function gstat(k, key) { const it = ITEMS[k]; if (!it) return 0; const b = it[key] || 0, L = (G.enh && G.enh[k]) || 0; if (!L || !b) return b;
  if (key === 'atk' || key === 'def' || key === 'hp') return b + Math.max(L, Math.round(b * 0.12 * L)); if (key === 'crit') return b + L; return b; }
function eqSum(key) { if (!G || !G.equip) return 0; let s = 0; for (const sl of ['weapon', 'armor', 'ring']) { const k = G.equip[sl]; if (k && ITEMS[k]) s += gstat(k, key); } return s; }
const isEq = k => !!G && !!G.equip && (G.equip.weapon === k || G.equip.armor === k || G.equip.ring === k);
const critC = () => 0.1 + eqSum('crit') / 100;
const spdMul = () => 1 + eqSum('spd');
const wType = () => (ITEMS[G.equip.weapon] || {}).wt || 'stone';
const rangeMul = () => 1 + ((ITEMS[G.equip.weapon] || {}).rng || 0);
const rarOf = k => (ITEMS[k] && ITEMS[k].r) || 1;
const rarCol = k => RARE[rarOf(k)].c;
const enhName = k => ITEMS[k].n + ((G.enh && G.enh[k]) ? ' +' + G.enh[k] : '');
function statLine(k, withEnh) { const it = ITEMS[k], f = key => withEnh === false ? (it[key] || 0) : gstat(k, key), out = [];
  if (f('atk')) out.push('攻击 ' + f('atk')); if (f('def')) out.push('防御 ' + f('def')); if (f('hp')) out.push('生命 +' + f('hp')); if (it.eat) out.push('饱腹 +' + it.eat);
  if (f('crit')) out.push('暴击 +' + f('crit') + '%'); if (it.spd) out.push('移速 +' + Math.round(it.spd * 100) + '%'); if (it.rng) out.push('射程 +' + Math.round(it.rng * 100) + '%');
  if (it.wt === 'bow') out.push('射箭'); return out.join(' · '); }
function equipItem(k) { const it = ITEMS[k]; if (!it || !it.slot || it.slot === 'acc' || !has(k)) return; fixSave(); G.equip[it.slot] = k; sfx.open(); toast('装备了 ' + enhName(k) + (it.wt === 'bow' ? '（改为射箭）' : ''), 1400); }
function unequip(slot) { fixSave(); G.equip[slot] = null; sfx.open(); }
/* ---- lazy shop art (WebP atlas + PNG fallback; forge background) ---- */
const SA = { img: null, loading: null, bg: {} };
function loadShopArt() {
  if (SA.img) return Promise.resolve(); if (SA.loading) return SA.loading;
  SA.loading = loadImg('assets/shop/shop_atlas.' + (ANIM_ON ? 'webp' : 'png')).then(im => { SA.img = im; if (R.ui === 'shop') renderShopUI(); else if (R.ui === 'panel') renderPanel(); })
    .catch(e => { console.warn('shop art', e); SA.loading = null; });
  return SA.loading;
}
function shopBg(kind) { const box = $('shopBox'); box.className = 'panel box bg-' + kind; box.style.backgroundImage = ''; if (kind !== 'forge') return;
  if (SA.bg.forge) { box.style.backgroundImage = 'url(' + SA.bg.forge + ')'; return; }
  assetURL('assets/shop/forge_bg.' + (ANIM_ON ? 'webp' : 'jpg')).then(u => { SA.bg.forge = u; if (R.ui === 'shop' && SH.cfg && SH.cfg.bg === 'forge') box.style.backgroundImage = 'url(' + u + ')'; }).catch(() => {}); }
function atlasDraw(c, key, x, y, s) { const r = SA.img && SATLAS.cells[key]; if (!r) return false; c.drawImage(SA.img, r[0], r[1], r[2], r[3], x - s / 2, y - s / 2, s, s); return true; }
function sIcon(k, s) { const cv = document.createElement('canvas'); cv.width = cv.height = s * 2; const c = cv.getContext('2d'), it = ITEMS[k];
  if (!atlasDraw(c, (it && it.ic) || k, s, s, s * 2)) { if (it) drawIcon(c, k, s, s, s * 2); else if (k === 'coin' && IM.icons) drawIcon(c, 'coin', s, s, s * 2); else { c.fillStyle = 'rgba(255,240,200,.55)'; c.strokeStyle = 'rgba(60,40,20,.55)'; c.lineWidth = Math.max(2, s * .12); c.beginPath(); c.arc(s, s, s * .62, 0, 6.3); c.fill(); c.stroke(); } }
  cv.className = 'ic'; return cv; }
function coinSpan(n, cls) { const sp = el('span', 'price' + (cls ? ' ' + cls : '')); sp.appendChild(sIcon('coin', 12)); sp.appendChild(el('b', '', String(n))); return sp; }
/* ---- shop UI ---- */
const SH = { id: null, cfg: null, tab: null, sel: null, filt: 'all', sfilt: 'all', cf: null };
const TABN = { view: ['图鉴', 't_view'], buy: ['购买', 't_buy'], sell: ['出售', 't_sell'], forge: ['锻造', 't_forge'], enh: ['强化', 't_forge'], craft: ['合成捕捉石', 'stone_p'], inn: ['住宿', 't_food'], quest: ['主线委托', 't_quest'], bounty: ['每日悬赏', 't_quest'] };
function openShop(id, tab) {
  if (!R.started) return; if (R.ui && R.ui !== 'shop') return; closeDlg(); closeMenu(); fixSave();
  SH.id = id; SH.cfg = SHOPS[id] || SHOPS.merchant; SH.tab = SH.cfg.tabs.includes(tab) ? tab : SH.cfg.tabs[0]; SH.sel = null; SH.cf = null;
  R.ui = 'shop'; clearKeys(); joy.x = joy.y = 0;
  try { shopBg(SH.cfg.bg); renderShopUI(); $('shop').classList.remove('hidden'); sfx.open(); }
  catch (e) { console.error(e); closeShop(); toast('商店打开失败，已自动关闭（' + e.message + '）', 2600, true); return; }
  loadShopArt();
}
function closeShop() { $('shop').classList.add('hidden'); $('shConfirm').classList.add('hidden'); $('tip').classList.add('hidden'); SH.cf = null; if (R.ui === 'shop') R.ui = null; clearKeys(); if (G) saveGame(true); }
function shConfirm(html, okText, fn, noText) { SH.cf = fn; $('shCfText').innerHTML = html; $('shCfOk').textContent = okText || '确定'; $('shCfNo').textContent = noText || '取消'; $('shCfNo').classList.toggle('hidden', noText === false); $('shConfirm').classList.remove('hidden'); }
function shCfClose() { SH.cf = null; $('shConfirm').classList.add('hidden'); }
function shRefresh() { try { renderShopUI(); } catch (e) { console.error(e); toast('界面刷新出错：' + e.message, 2000, true); } }
function renderShopUI() {
  if (!SH.cfg) return; $('shTitle').textContent = SH.cfg.title; $('shCoinN').textContent = G.coins;
  const ci = $('shCoinIc'), cc = ci.getContext('2d'); cc.clearRect(0, 0, 44, 44); if (!atlasDraw(cc, 'coin', 22, 22, 44) && IM.icons) drawIcon(cc, 'coin', 22, 22, 44);
  const T = $('shTabs'); T.innerHTML = '';
  for (const k of SH.cfg.tabs) { const b = el('button', 'stab' + (SH.tab === k ? ' on' : '')); b.appendChild(sIcon(TABN[k][1], 12)); b.appendChild(el('span', '', TABN[k][0])); b.dataset.tab = k;
    b.onclick = () => { SH.tab = k; SH.sel = null; sfx.talk(); shRefresh(); $('shBody').scrollTop = 0; }; T.appendChild(b); }
  const B = $('shBody'); B.innerHTML = '';
  ({ view: shView, buy: shBuy, sell: shSell, forge: shForge, enh: shEnh, craft: shCraft, inn: shInn, quest: shQuest, bounty: shBounty })[SH.tab](B);
}
function rowFor(k, nameExtra) { const it = ITEMS[k], r = el('div', 'srow'); r.style.setProperty('--rc', rarCol(k)); const ic = el('div', 'icw'); ic.appendChild(sIcon(k, 24)); r.appendChild(ic);
  const g = el('div', 'g'); const nm = el('div', 'nm'); nm.textContent = enhName(k) + (nameExtra || ''); nm.style.color = it.r ? rarCol(k) : ''; g.appendChild(nm);
  const st = statLine(k); const sub = el('div', 'sst'); sub.textContent = (it.r ? RARE[it.r].n + ' · ' : '') + (st || it.d); g.appendChild(sub); r.appendChild(g); return r; }
const FILTERS = [['all', '全部'], ['blade', '刀剑'], ['bow', '弓箭'], ['armor', '服装'], ['ring', '戒指']];
const fOK = (k, f) => { const it = ITEMS[k]; return f === 'all' || (f === 'blade' && it.wt === 'blade') || (f === 'bow' && it.wt === 'bow') || (f === 'armor' && it.slot === 'armor') || (f === 'ring' && it.slot === 'ring'); };
function chips(B, list, cur, set) { const c = el('div', 'chips'); for (const [k, n] of list) { const b = el('button', 'chip' + (cur === k ? ' on' : '')); b.textContent = n; b.onclick = () => { set(k); shRefresh(); }; c.appendChild(b); } B.appendChild(c); }
function shView(B) {
  chips(B, FILTERS, SH.filt, k => { SH.filt = k; SH.sel = null; });
  const wrap = el('div', 'sview'), grid = el('div', 'sgrid'), det = el('div', 'sdet');
  const list = (SH.cfg.catalog || SH.cfg.goods).filter(k => ITEMS[k] && ITEMS[k].c === 'equip' && fOK(k, SH.filt));
  if (!SH.sel || !list.includes(SH.sel)) SH.sel = list[0];
  for (const k of list) { const d = el('div', 'scard' + (SH.sel === k ? ' sel' : '')); d.style.setProperty('--rc', rarCol(k)); d.appendChild(sIcon(k, 26)); d.dataset.k = k;
    if (has(k)) d.appendChild(el('span', 'own', isEq(k) ? '装备中' : '已拥有')); const nm = el('small', 'cn'); nm.textContent = ITEMS[k].n; d.appendChild(nm);
    d.onclick = () => { SH.sel = k; sfx.talk(); shRefresh(); }; grid.appendChild(d); }
  wrap.appendChild(det); wrap.appendChild(grid); B.appendChild(wrap);
  const k = SH.sel; if (!k) { det.textContent = '没有这类装备'; return; } const it = ITEMS[k];
  det.style.setProperty('--rc', rarCol(k)); const top = el('div', 'dtop'); const big = el('div', 'bigic'); big.appendChild(sIcon(k, 40)); top.appendChild(big);
  const tt = el('div', 'g'); const nm = el('div', 'nm'); nm.textContent = enhName(k); nm.style.color = rarCol(k); tt.appendChild(nm);
  const rr = el('div', 'rar'); rr.textContent = RARE[rarOf(k)].n + ' · ' + ({ weapon: it.wt === 'bow' ? '弓箭' : '刀剑', armor: '服装', ring: '戒指' })[it.slot]; rr.style.background = rarCol(k); tt.appendChild(rr); top.appendChild(tt); det.appendChild(top);
  const st = el('div', 'dstat'); st.textContent = statLine(k); det.appendChild(st);
  const cur = G.equip[it.slot]; if (cur !== k) { const cmp = el('div', 'cmp'), parts = []; for (const [key, n] of [['atk', '攻击'], ['def', '防御'], ['hp', '生命'], ['crit', '暴击']]) { const dv = gstat(k, key) - (cur ? gstat(cur, key) : 0); if (dv) parts.push(n + (dv > 0 ? ' +' : ' ') + dv); }
    cmp.textContent = '对比当前' + (cur ? '「' + ITEMS[cur].n + '」' : '（空）') + '：' + (parts.join('，') || '差不多'); det.appendChild(cmp); }
  const ds = el('div', 'dd'); ds.textContent = it.d; det.appendChild(ds);
  const row = el('div', 'row2'); det.appendChild(row);
  if (has(k)) { const b = el('button', 'btn sm', isEq(k) ? '已装备' : '装备'); b.disabled = isEq(k); b.onclick = () => { equipItem(k); shRefresh(); }; row.appendChild(b); }
  else if (it.forgeOnly) { const b = el('button', 'btn sm', '去锻造'); b.onclick = () => { SH.tab = 'forge'; shRefresh(); }; row.appendChild(b); }
  else if (it.price) { const b = el('button', 'btn sm buy'); b.appendChild(el('span', '', '购买 ')); b.appendChild(coinSpan(it.price)); b.disabled = G.coins < it.price; b.onclick = () => buyItem(k, 1); row.appendChild(b); if (G.coins < it.price) row.appendChild(el('small', 'need', '还差 ' + (it.price - G.coins) + ' 金币')); }
}
function buyItem(k, n) { const it = ITEMS[k], cost = it.price * n; if (G.coins < cost) return toast('金币不够！还差 ' + (cost - G.coins), 1400, true);
  shConfirm('花 <b>' + cost + '</b> 金币购买「' + it.n + '」' + (n > 1 ? '×' + n : '') + '？', '购买', () => {
    if (G.coins < cost) return; G.coins -= cost; give(k, n); sfx.coin(); G.stats.spent = (G.stats.spent || 0) + cost;
    if (it.c === 'equip' && it.slot && it.slot !== 'acc') { shRefresh(); shConfirm('买到了「' + it.n + '」！<br/>' + statLine(k) + '<br/>现在就装备吗？', '装备', () => { equipItem(k); shRefresh(); }, '稍后'); return; }
    toast('买到了 ' + it.n + (n > 1 ? '×' + n : '') + '！', 1200); shRefresh(); }); }
function shBuy(B) {
  const goods = SH.cfg.goods.filter(k => ITEMS[k] && ITEMS[k].price);
  if (SH.cfg.catalog) chips(B, FILTERS.concat([['mat', '材料']]), SH.filt, k => { SH.filt = k; });
  for (const k of goods) { const it = ITEMS[k]; if (SH.cfg.catalog && SH.filt !== 'all' && !(SH.filt === 'mat' ? it.c === 'mat' : it.c === 'equip' && fOK(k, SH.filt))) continue;
    const owned = (it.c === 'equip') && has(k), r = rowFor(k, owned ? (isEq(k) ? '（装备中）' : '（已拥有）') : (G.inv[k] ? '  持有 ' + G.inv[k] : '')); r.dataset.k = k;
    const b = el('button', 'btn sm buy'); if (owned) b.textContent = '已拥有'; else b.appendChild(coinSpan(it.price)); b.disabled = owned || G.coins < it.price; b.onclick = () => buyItem(k, 1); r.appendChild(b);
    if (!owned && it.c !== 'equip') { const b5 = el('button', 'btn sm gray', '×5'); b5.disabled = G.coins < it.price * 5; b5.onclick = () => buyItem(k, 5); r.appendChild(b5); }
    B.appendChild(r); }
}
const sellVal = k => { const it = ITEMS[k], L = (G.enh && G.enh[k]) || 0; return Math.floor((it.sell || 0) * (1 + 0.25 * L)); };
const questNeed = k => (G.q.qj === 'active' && k === 'm_jungle_1') || (G.q.qs === 'active' && k === 'm_snow_1') || (G.q.ql === 'active' && k === 'm_lava_3');
function shSell(B) {
  chips(B, [['all', '全部'], ['equip', '装备'], ['mat', '材料'], ['other', '其他']], SH.sfilt, k => { SH.sfilt = k; });
  const list = Object.keys(G.inv).filter(k => ITEMS[k] && sellVal(k) > 0 && G.inv[k] > 0)
    .filter(k => SH.sfilt === 'all' || (SH.sfilt === 'equip' ? ITEMS[k].c === 'equip' : SH.sfilt === 'mat' ? ITEMS[k].c === 'mat' : ITEMS[k].c !== 'equip' && ITEMS[k].c !== 'mat'))
    .sort((a, b) => (ITEMS[b].c === 'equip') - (ITEMS[a].c === 'equip') || sellVal(b) - sellVal(a));
  const total = list.filter(k => ITEMS[k].c === 'mat' && ITEMS[k].d.indexOf('掉落') >= 0 && !questNeed(k)).reduce((s, k) => s + sellVal(k) * G.inv[k], 0);
  const top = el('div', 'info'); top.textContent = list.length ? '卖价约为买价的 40~45%。装备中的物品需要先卸下。' : '没有可以出售的东西。打怪、采集会获得素材。'; B.appendChild(top);
  if (total > 0) { const b = el('button', 'btn sm sellall'); b.appendChild(el('span', '', '一键卖出全部怪物素材 ')); b.appendChild(coinSpan(total)); b.onclick = () => shConfirm('卖出背包里所有怪物掉落的素材（委托需要的除外），获得 <b>' + total + '</b> 金币？', '全部卖出', () => {
      let g = 0; for (const k of Object.keys(G.inv)) if (ITEMS[k] && ITEMS[k].c === 'mat' && ITEMS[k].d.indexOf('掉落') >= 0 && !questNeed(k)) { g += sellVal(k) * G.inv[k]; delete G.inv[k]; } G.coins += g; G.stats.earned = (G.stats.earned || 0) + g; sfx.coin(); toast('卖出素材，获得 ' + g + ' 金币', 1600); shRefresh(); }); B.appendChild(b); }
  for (const k of list) { const it = ITEMS[k], v = sellVal(k), r = rowFor(k, ' ×' + G.inv[k]); r.dataset.k = k; r.appendChild(coinSpan(v, 'each'));
    const eq = isEq(k), qn = questNeed(k);
    const b1 = el('button', 'btn sm', eq ? '装备中' : '卖 1'); b1.disabled = eq; b1.onclick = () => sellItem(k, 1); r.appendChild(b1);
    if (G.inv[k] > 1 && !eq) { const b2 = el('button', 'btn sm gray', '全部'); b2.onclick = () => sellItem(k, G.inv[k]); r.appendChild(b2); }
    if (qn) r.appendChild(el('small', 'need', '委托需要'));
    B.appendChild(r); }
}
function sellItem(k, n) { const it = ITEMS[k]; if (isEq(k)) return toast('先卸下这件装备', 1200, true); n = Math.min(n, G.inv[k] || 0); if (!n) return; const g = sellVal(k) * n;
  shConfirm('出售「' + enhName(k) + '」×' + n + '，获得 <b>' + g + '</b> 金币？' + (questNeed(k) ? '<br/><small>注意：这是委托需要的素材！</small>' : '') + (it.c === 'equip' ? '<br/><small>装备卖掉后可以再买回来，但强化等级会清空。</small>' : ''), '出售', () => {
    if ((G.inv[k] || 0) < n || isEq(k)) return; take(k, n); if (!G.inv[k] && G.enh) delete G.enh[k]; G.coins += g; G.stats.earned = (G.stats.earned || 0) + g; sfx.coin(); toast('卖出 ' + it.n + '×' + n + '，+' + g + ' 金币', 1400); shRefresh(); }); }
function needList(row, need, gold) { const box = el('div', 'needs'); let ok = true;
  for (const [k, n] of need) { const have = G.inv[k] || 0, s = el('span', 'nd' + (have >= n ? ' ok' : ' no')); s.appendChild(sIcon(k, 11)); s.appendChild(el('span', '', (ITEMS[k] ? ITEMS[k].n : k) + ' ' + have + '/' + n)); if (have < n) ok = false; box.appendChild(s); }
  if (gold) { const s = el('span', 'nd' + (G.coins >= gold ? ' ok' : ' no')); s.appendChild(coinSpan(gold)); if (G.coins < gold) ok = false; box.appendChild(s); } row.appendChild(box); return ok; }
function shForge(B) {
  B.appendChild(el('div', 'info', '用金币和怪物素材锻造装备。精金锭由 3 块铁矿石炼成（坚硬的怪物掉铁矿石，小BOSS掉精金锭）。传说装备只能在这里锻造。'));
  for (const rc of RECIPES) { const k = rc.out, it = ITEMS[k], owned = it.c === 'equip' && has(k), r = rowFor(k, rc.n > 1 ? ' ×' + rc.n : ''); r.dataset.k = k; r.classList.add('tall');
    const g = r.querySelector('.g'); const ds = el('div', 'sst'); ds.textContent = '配方：' + rc.d; g.appendChild(ds); const ok = needList(g, rc.need, rc.gold);
    const b = el('button', 'btn sm', owned ? '已拥有' : '锻造'); b.disabled = !ok || owned; b.onclick = () => shConfirm('消耗材料和 <b>' + rc.gold + '</b> 金币，锻造「' + it.n + '」？', '开始锻造', () => {
      for (const [m, n] of rc.need) if (!has(m, n)) return; if (G.coins < rc.gold) return; for (const [m, n] of rc.need) take(m, n); G.coins -= rc.gold; give(k, rc.n || 1); sfx.reward(); G.stats.forged = (G.stats.forged || 0) + 1;
      if (it.c === 'equip') { shRefresh(); shConfirm('叮——当！锻造成功：「' + it.n + '」<br/>' + statLine(k) + '<br/>现在装备吗？', '装备', () => { equipItem(k); shRefresh(); }, '稍后'); } else { toast('锻造成功：' + it.n, 1400); shRefresh(); } });
    r.appendChild(b); B.appendChild(r); }
}
function enhCost(k) { const it = ITEMS[k], L = (G.enh[k] || 0), v = it.price || it.val || 60; const need = [['ore', L + 1]]; if (it.slot === 'weapon') need.push(['whet', 1]); if (L >= 2) need.push(['ingot', L - 1]); return { gold: Math.max(20, Math.round(v * 0.2 * (L + 1))), need }; }
function shEnh(B) {
  B.appendChild(el('div', 'info', '强化：每级提升攻击/防御/生命约 12%，暴击 +1%，最高 +5。需要铁矿石（武器还要磨刀石），+3 起需要精金锭。100% 成功！'));
  const list = Object.keys(G.inv).filter(k => ITEMS[k] && ITEMS[k].c === 'equip' && ITEMS[k].slot && ITEMS[k].slot !== 'acc').sort((a, b) => isEq(b) - isEq(a) || rarOf(b) - rarOf(a));
  if (!list.length) B.appendChild(el('div', 'info', '你还没有可以强化的装备。先去「购买」看看吧。'));
  for (const k of list) { const L = G.enh[k] || 0, r = rowFor(k, isEq(k) ? '（装备中）' : ''); r.dataset.k = k; r.classList.add('tall'); const g = r.querySelector('.g');
    if (L >= ENH_MAX) { g.appendChild(el('div', 'sst', '已强化到满级 +' + ENH_MAX)); B.appendChild(r); continue; }
    G.enh[k] = L + 1; const nxt = statLine(k); G.enh[k] = L || undefined; if (!L) delete G.enh[k];
    const nx = el('div', 'sst up'); nx.textContent = '+' + (L + 1) + '：' + nxt; g.appendChild(nx); const c = enhCost(k), ok = needList(g, c.need, c.gold);
    const b = el('button', 'btn sm', '强化'); b.disabled = !ok; b.onclick = () => shConfirm('把「' + enhName(k) + '」强化到 +' + (L + 1) + '？<br/>花费 <b>' + c.gold + '</b> 金币和材料。', '强化', () => {
      const c2 = enhCost(k); for (const [m, n] of c2.need) if (!has(m, n)) return; if (G.coins < c2.gold) return; for (const [m, n] of c2.need) take(m, n); G.coins -= c2.gold; G.enh[k] = (G.enh[k] || 0) + 1; sfx.reward(); toast('强化成功！' + enhName(k), 1500); shRefresh(); });
    r.appendChild(b); B.appendChild(r); }
}
function shCraft(B) { B.appendChild(el('div', 'info', '3 颗低阶捕捉石 + 金币 → 1 颗高一阶的捕捉石。'));
  for (let i = 0; i < 4; i++) { const a = STONES[i], b = STONES[i + 1], fee = [5, 15, 40, 90][i], r = rowFor(b, ''); r.dataset.k = b; const g = r.querySelector('.g'); g.querySelector('.sst').textContent = ITEMS[a].n + ' ×3 → ' + ITEMS[b].n; const ok = needList(g, [[a, 3]], fee);
    const bt = el('button', 'btn sm', '合成'); bt.disabled = !ok; bt.onclick = () => { if ((G.inv[a] || 0) < 3 || G.coins < fee) return; take(a, 3); G.coins -= fee; give(b); sfx.reward(); toast('合成了 ' + ITEMS[b].n + '！', 1400); shRefresh(); }; r.appendChild(bt); B.appendChild(r); } }
function shInn(B) { B.appendChild(el('div', 'info', '在风车旅店住一晚：回满生命、进入新的一天（每日悬赏刷新），并把复活点设在旅店。'));
  const r1 = el('div', 'srow'); r1.appendChild(el('div', 'g', '<div class="nm">住一晚</div><div class="sst">回满生命 · 复活点设为旅店</div>')); r1.appendChild(coinSpan(10, 'each'));
  const b1 = el('button', 'btn sm', '住宿'); b1.disabled = G.coins < 10; b1.onclick = () => { if (G.coins < 10) return; G.coins -= 10; G.checkpoint = { scene: 'town', at: [600, 640], name: '风车旅店' }; closeShop(); restNight('在风车旅店睡了个好觉！复活点已设为旅店'); }; r1.appendChild(b1); B.appendChild(r1);
  const r2 = el('div', 'srow'); r2.appendChild(el('div', 'g', '<div class="nm">只设复活点</div><div class="sst">免费</div>')); const b2 = el('button', 'btn sm gray', '设置'); b2.onclick = () => { G.checkpoint = { scene: 'town', at: [600, 640], name: '风车旅店' }; toast('复活点已设为风车旅店', 1600); shRefresh(); }; r2.appendChild(b2); B.appendChild(r2); }
/* ---- chief: quest board + daily bounties ---- */
function chiefQ2Accept() { G.q.q2 = 'active'; G.unlocked.jungle = G.unlocked.snow = G.unlocked.lava = true; toast('接到委托：浮岛的守护者 · 解锁丛林 / 冰雪山 / 火山', 3200); sfx.reward(); saveGame(true); }
function shQuest(B) {
  for (const q of questList()) { const r = el('div', 'srow quest' + (q.st === 'done' ? ' done' : q.st === 'active' ? ' act' : '')); const ic = el('div', 'icw'); ic.appendChild(sIcon('t_quest', 22)); r.appendChild(ic);
    const g = el('div', 'g'); const nm = el('div', 'nm'); nm.textContent = q.t + '　' + ({ none: '未接取', active: '进行中', done: '已完成' })[q.st]; g.appendChild(nm); const w = el('div', 'sst'); w.textContent = '委托人：' + q.who; g.appendChild(w);
    const d = el('div', 'dd'); d.textContent = q.d + (q.p ? '（进度：' + q.p + '）' : ''); g.appendChild(d); r.appendChild(g);
    if (q.id === 'q2') { if (q.st === 'none') { const b = el('button', 'btn sm', '接受'); b.disabled = G.q.q1 !== 'done' && !G.unlocked.town; b.onclick = () => { chiefQ2Accept(); shRefresh(); }; r.appendChild(b); }
      else if (q.st === 'active') { const b = el('button', 'btn sm', '汇报'); b.disabled = bigDone() < 3; b.onclick = () => { if (bigDone() < 3) return; G.q.q2 = 'done'; const n = R.npcs.find(x => x.id === 'chief') || player; closeShop(); reward(200, [['stone_r', 1], ['bigpotion', 2]], '委托完成！获得 200 金币、红宝捕捉石', n.x, n.y); setTimeout(chapterDone, 1400); }; r.appendChild(b); } }
    B.appendChild(r); }
  B.appendChild(el('div', 'info', '当前目标：' + objective()));
}
function bounties() { fixSave();
  if (!G.bounty || G.bounty.day !== G.day) { const regs = ['grass', 'jungle', 'snow', 'lava'].filter(r => G.unlocked[r]); const L = { grass: 1, jungle: 2, snow: 3, lava: 4 }, list = [];
    for (let i = 0; i < 3; i++) { const reg = regs[(G.day + i) % regs.length], lv = L[reg];
      if (i !== 1) { const need = 5 + ((G.day + i * 3) % 4); list.push({ k: 'kill', reg, need, g: 15 + need * 3 * lv, ore: lv >= 2 ? 2 : 1, st: 'open', base: 0 }); }
      else { const mat = 'm_' + reg + '_' + (1 + G.day % 3), need = 3; list.push({ k: 'give', reg, mat, need, g: 20 + 12 * lv + ITEMS[mat].sell * need, ore: 1, st: 'open' }); } }
    G.bounty = { day: G.day, list }; }
  return G.bounty.list; }
const bProg = b => b.k === 'kill' ? Math.min(b.need, (G.regKills[b.reg] || 0) - b.base) : Math.min(b.need, G.inv[b.mat] || 0);
function shBounty(B) {
  B.appendChild(el('div', 'info', '每天 3 个悬赏（在旅店或家里睡觉后刷新）。接下后完成目标，回来领金币和铁矿石。'));
  for (const b of bounties()) { const r = el('div', 'srow' + (b.st === 'claimed' ? ' done' : b.st === 'active' ? ' act' : '')); const ic = el('div', 'icw'); ic.appendChild(b.k === 'kill' ? sIcon('t_forge', 22) : sIcon(b.mat, 22)); r.appendChild(ic);
    const g = el('div', 'g'); const nm = el('div', 'nm'); nm.textContent = b.k === 'kill' ? '讨伐：在' + REGN[b.reg] + '击败 ' + b.need + ' 只怪物' : '收集：交给村长 ' + ITEMS[b.mat].n + ' ×' + b.need; g.appendChild(nm);
    const p = el('div', 'sst'); p.textContent = (b.st === 'open' ? '未接取' : b.st === 'claimed' ? '已领取' : '进度 ' + bProg(b) + '/' + b.need) + ' · 奖励'; p.appendChild(coinSpan(b.g)); p.appendChild(el('span', '', ' + 铁矿石×' + b.ore)); g.appendChild(p); r.appendChild(g);
    if (b.st === 'open') { const bt = el('button', 'btn sm', '接取'); bt.onclick = () => { b.st = 'active'; b.base = G.regKills[b.reg] || 0; sfx.open(); toast('接取悬赏！', 1200); shRefresh(); }; r.appendChild(bt); }
    else if (b.st === 'active') { const bt = el('button', 'btn sm', '交付'); bt.disabled = bProg(b) < b.need; bt.onclick = () => { if (bProg(b) < b.need) return; if (b.k === 'give') take(b.mat, b.need); b.st = 'claimed'; G.coins += b.g; give('ore', b.ore); G.stats.earned = (G.stats.earned || 0) + b.g; sfx.reward(); setTimeout(() => sfx.coin(), 300); toast('悬赏完成！+' + b.g + ' 金币、铁矿石×' + b.ore, 2200); shRefresh(); }; r.appendChild(bt); }
    B.appendChild(r); }
}
/* ---- monster ore drops ---- */
function oreDrops(m, drops) { const role = m.d.role; G.regKills = G.regKills || {}; G.regKills[m.d.reg] = (G.regKills[m.d.reg] || 0) + 1;
  if (role === 'big') drops.push(['ingot', 2], ['ore', 3]); else if (role === 'mini') drops.push(['ingot', 1], ['ore', 2]);
  else if (Math.random() < (role === 'tank' || role === 'mimic' ? 0.4 : 0.1)) drops.push(['ore', 1]); }
/* ---- arrow projectile (bows) ---- */
function drawArrow(x, y, ang, A, col) { ctx.save(); ctx.translate(x, y); ctx.rotate(ang); const L = 30 * A; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = OUT; ctx.lineWidth = 5.5 * A; ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(L / 2, 0); ctx.stroke(); ctx.strokeStyle = '#c08a4a'; ctx.lineWidth = 2.6 * A; ctx.stroke();
  ctx.fillStyle = '#dfe4ea'; ctx.strokeStyle = OUT; ctx.lineWidth = 2.2 * A; ctx.beginPath(); ctx.moveTo(L / 2 + 8 * A, 0); ctx.lineTo(L / 2 - 2 * A, -5 * A); ctx.lineTo(L / 2 - 2 * A, 5 * A); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col; for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-L / 2 + 6 * A, 0); ctx.lineTo(-L / 2 - 3 * A, sgn * 6 * A); ctx.lineTo(-L / 2 - 6 * A, sgn * 5 * A); ctx.lineTo(-L / 2 - 1 * A, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); } ctx.restore(); }
/* ---- watchdog: releases any stuck UI / input lock ---- */
const UI_EL = { panel: 'panel', shop: 'shop', wmap: 'wmap', settings: 'settings', chapter: 'chapter', card: 'card' };
const WD = { bad: 0, trT: 0, fixes: 0 };
function watchdog() {
  if (!R.started) return; const vis = id => { const e = $(id); return !!e && !e.classList.contains('hidden'); }; let fixed = '';
  const bad = (R.ui && !(UI_EL[R.ui] && vis(UI_EL[R.ui]))) || (R.menu && !vis('menu')) || (R.dlg && !vis('dlg')) || (R.catchG && !vis('catch'));
  WD.bad = bad ? WD.bad + 0.5 : 0;
  if (WD.bad >= 1) { if (R.ui && !(UI_EL[R.ui] && vis(UI_EL[R.ui]))) { if (UI_EL[R.ui]) $(UI_EL[R.ui]).classList.add('hidden'); fixed += 'ui:' + R.ui + ' '; R.ui = null; }
    if (R.menu && !vis('menu')) { R.menu = null; fixed += 'menu '; } if (R.dlg && !vis('dlg')) { closeDlg(); fixed += 'dlg '; } if (R.catchG && !vis('catch')) { R.catchG = null; fixed += 'catch '; } WD.bad = 0; }
  if (R.transitioning) { WD.trT += 0.5; if (R.trActive && WD.trT > 20) { cancelTransition('watchdog'); fixed += 'transition '; WD.trT = 0; } else if (!R.trActive && WD.trT > 45) { R.transitioning = false; $('fade').style.opacity = 0; fixed += 'transition '; WD.trT = 0; } } else WD.trT = 0;
  if (!R.dlg) for (const n of R.npcs) n.talking = false;
  if (!R.ui && !R.menu) { const ov = ['panel', 'shop', 'menu', 'wmap'].filter(vis); if (ov.length && !R.dlg) { for (const id of ov) $(id).classList.add('hidden'); fixed += 'orphan:' + ov.join(','); } }
  if (fixed) { WD.fixes++; clearKeys(); joy.x = joy.y = 0; console.warn('[watchdog] released', fixed); toast('界面卡住了，已自动恢复', 1600); }
}
setInterval(() => { try { watchdog(); } catch (e) { console.warn('watchdog', e); } }, 500);
addEventListener('error', () => setTimeout(() => { try { watchdog(); } catch (e) {} }, 50));
/* ---- anti-stuck: nudge the player out of collision / dead pockets ---- */
const roomy = (s, x, y) => canStand(s, x, y, FOOT) && canStand(s, x + 8, y, FOOT) && canStand(s, x - 8, y, FOOT) && canStand(s, x, y + 5, FOOT) && canStand(s, x, y - 5, FOOT);
function unstick(s, why) { const P = player; try { const m = nearestMain(s, P.x, P.y); if (m && Math.hypot(m.x - P.x, m.y - P.y) < 600) { P.x = m.x; P.y = m.y; P.kx = P.ky = 0; G.stats.unstuck = (G.stats.unstuck || 0) + 1; console.warn('[anti-stuck]', why); return true; } } catch (e) {} for (let r = 6; r < 500; r += 6) { const n = Math.max(12, Math.round(r / 3)); for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r * 0.7; if (roomy(s, x, y)) { P.x = x; P.y = y; P.kx = P.ky = 0; G.stats.unstuck = (G.stats.unstuck || 0) + 1; console.warn('[anti-stuck]', why, Math.round(x), Math.round(y)); return true; } } } return false; }
function antiStuck(s, dt, mag) { const P = player; if (!s || R.dying || R.transitioning || busyUI() || R.dlg) { P.stT = 0; P.embT = 0; P.lx = P.x; P.ly = P.y; return; }
  if (!canStand(s, P.x, P.y, FOOT)) { P.embT = (P.embT || 0) + dt; if (P.embT > 0.5) { unstick(s, 'embedded'); P.embT = 0; } } else P.embT = 0;
  if (mag > 0.3 && !(P.rollT > 0) && !(P.atkT > 0)) { const d = Math.hypot(P.x - (P.lx === undefined ? P.x : P.lx), P.y - (P.ly === undefined ? P.y : P.ly)); P.stT = d < 0.4 ? (P.stT || 0) + dt : 0; } else P.stT = 0;
  P.lx = P.x; P.ly = P.y;
  if (mag > 0.3) { const g = reachGrid(s), c = compNear(g, P.x, P.y, 1); P.pkT = (c >= 0 && c !== g.main) ? (P.pkT || 0) + dt : 0; if (P.pkT > 1.5) { P.pkT = 0; const m = nearestMain(s, P.x, P.y); if (m) { P.x = m.x; P.y = m.y; P.kx = P.ky = 0; G.stats.unstuck = (G.stats.unstuck || 0) + 1; console.warn('[anti-stuck] left sealed pocket'); } } }
  if (P.stT > 1.2) { P.stT = 0; const st = 16 * AS(); let free = 0; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (canStand(s, P.x + Math.cos(a) * st, P.y + Math.sin(a) * st * 0.6, FOOT)) free++; } if (free <= 1) unstick(s, 'trapped(free=' + free + ')'); } }
setTimeout(function pre() { if (R.started && typeof ANIM_ON !== 'undefined') loadShopArt(); else setTimeout(pre, 2000); }, 5000);

on('shClose', 'click', () => closeShop());
on('shCfOk', 'click', () => { const f = SH.cf; shCfClose(); if (f) { try { f(); } catch (e) { console.error(e); toast('操作失败：' + e.message, 2000, true); shRefresh(); } } });
on('shCfNo', 'click', () => shCfClose());
on('shConfirm', 'click', e => { if (e.target.id === 'shConfirm') shCfClose(); });


/* ---- walkability: connected-component grid per map (anti-stuck uses it to never leave you in a sealed pocket) ---- */
const RG = new WeakMap();
function reachGrid(s) { let g = RG.get(s); if (g && g.mask === s.mask) return g; const C = 8, W = Math.ceil(s.ww / C), H = Math.ceil(s.wh / C), ok = new Uint8Array(W * H), comp = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H), sizes = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) ok[j * W + i] = canStand(s, i * C + C / 2, j * C + C / 2, FOOT) ? 1 : 0;
  for (let st = 0, nc = 0; st < W * H; st++) { if (!ok[st] || comp[st] >= 0) continue; let h = 0, t = 0, n = 0; q[t++] = st; comp[st] = nc;
    while (h < t) { const c = q[h++]; n++; const ci = c % W, cj = (c / W) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const nn = nj * W + ni; if (ok[nn] && comp[nn] < 0) { comp[nn] = nc; q[t++] = nn; } } }
    sizes.push(n); nc++; }
  g = { mask: s.mask, C, W, H, ok, comp, sizes, main: -1 };
  const sp = s.def.spawns && (s.def.spawns.start || Object.values(s.def.spawns)[0]); if (sp) { const p = P(s, sp); g.main = compNear(g, p.x, p.y, 30); }
  if (g.main < 0) g.main = sizes.indexOf(Math.max(...sizes)); RG.set(s, g); return g; }
function compNear(g, x, y, R) { const i0 = Math.floor(x / g.C), j0 = Math.floor(y / g.C); let best = -1, bd = 1e9; for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= g.W || j >= g.H) continue; const c = g.comp[j * g.W + i]; if (c < 0) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; best = c; } } return best; }
function nearestMain(s, x, y) { const g = reachGrid(s), i0 = Math.floor(x / g.C), j0 = Math.floor(y / g.C); for (let r = 0; r < Math.max(g.W, g.H); r++) { let best = null, bd = 1e9;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= g.W || j >= g.H) continue; if (g.comp[j * g.W + i] !== g.main) continue; const wx = i * g.C + g.C / 2, wy = j * g.C + g.C / 2, d = (wx - x) ** 2 + (wy - y) ** 2; if (d < bd && roomy(s, wx, wy)) { bd = d; best = { x: wx, y: wy }; } }
    if (best) return best; } return null; }
function reachReport(key) { const s = SCN[key], d = s.def, g = reachGrid(s), pts = [];
  const add = (nm, xy) => { const p = P(s, xy); pts.push({ nm, x: xy[0], y: xy[1], comp: compNear(g, p.x, p.y, 8) }); };
  for (const n of d.npcs || []) add('npc:' + n.id, [n.x, n.y]); for (const t of d.gather || []) add('gather:' + t.id, [t.x, t.y]); for (const t of d.stations || []) add('station:' + t.id, [t.x, t.y]);
  for (const e of d.exits || []) { if (e.circle) add('exit:' + e.to, e.circle); if (e.rect) add('exit:' + e.to, [(e.rect[0] + e.rect[2]) / 2, (e.rect[1] + e.rect[3]) / 2]); } if (d.portal) add('portal', d.portal);
  for (const z of d.zones || []) add('zone@' + z.x + ',' + z.y, [z.x, z.y]); for (const a of d.arenas || []) add('arena:' + a.id, a.c); for (const l of d.landmarks || []) add('landmark:' + l.id, l.c);
  const pockets = g.sizes.map((n, i) => ({ i, n })).filter(o => o.i !== g.main).sort((a, b) => b.n - a.n);
  return { key, main: g.main, mainCells: g.sizes[g.main], comps: g.sizes.length, pockets: pockets.slice(0, 8), pocketCells: pockets.reduce((a, o) => a + o.n, 0), bad: pts.filter(p => p.comp !== g.main) }; }

/* ---- v0.4.6 QA helpers ---- */
function bgDrawable(s) { const b = s && s.bg; if (!b) return false; if (!b.tiled) return true; return !!(b.single || b.low || (b.tiles && b.tiles.length && b.complete) || (b.tiles && b.tiles.length)); }
let FE = { n: 0, t: 0 };
function frameErr(e) { FE.n++; const now = performance.now(); if (now - FE.t > 3000) { FE.t = now; console.error('[frame] recovered from error', e); try { if (FE.n > 3) toast('游戏遇到小问题，已自动恢复', 1600, true); } catch (er) {} }
  try { if (R.ui && !(UI_EL[R.ui] && !$(UI_EL[R.ui]).classList.contains('hidden'))) R.ui = null; } catch (er) {} }
function sanitizeSave(o) { const d = newGame(), obj = v => v && typeof v === 'object' && !Array.isArray(v), num = (v, def) => (typeof v === 'number' && isFinite(v)) ? v : def;
  for (const k of ['inv', 'equip', 'bossDone', 'unlocked', 'visited', 'gathered', 'kills', 'stats', 'tips', 'checkpoint', 'q']) if (!obj(o[k])) o[k] = d[k];
  if (!Array.isArray(o.pets)) o.pets = []; o.pets = o.pets.filter(p => p && MON[p.id]); if (!Array.isArray(o.plots) || o.plots.length !== 4) o.plots = d.plots;
  for (const k of ['hp', 'food', 'coins', 'lv', 'xp', 'day', 'dayT', 'party', 'dry', 'cooked']) o[k] = num(o[k], d[k]); o.lv = Math.max(1, Math.floor(o.lv)); o.coins = Math.max(0, Math.floor(o.coins));
  for (const k of Object.keys(o.inv)) if (!ITEMS[k] || !(o.inv[k] > 0)) delete o.inv[k];
  for (const sl of ['weapon', 'armor', 'ring']) if (o.equip[sl] && !ITEMS[o.equip[sl]]) o.equip[sl] = null; if (o.equip.ring === undefined) o.equip.ring = null;
  if (o.party >= o.pets.length) o.party = -1; if (!ITEMS[o.stoneSel]) o.stoneSel = 'stone_g'; if (!o.unlocked.home) o.unlocked.home = true;
  if (!obj(o.enh)) o.enh = {}; if (!obj(o.regKills)) o.regKills = {}; if (o.x != null && !isFinite(o.x)) o.x = o.y = null; if (o.y != null && !isFinite(o.y)) o.x = o.y = null;
  o.lv = clamp(o.lv, 1, 99); o.coins = clamp(o.coins, 0, 9999999); o.day = clamp(Math.floor(o.day), 1, 99999); o.dayT = clamp(o.dayT, 0, 1e6);
  o.food = clamp(o.food, 0, 100); o.hp = clamp(o.hp, 1, 100 + (o.lv - 1) * 12 + 500); o.xp = clamp(Math.floor(o.xp), 0, 1e7);
  for (const k of Object.keys(o.inv)) o.inv[k] = Math.min(9999, Math.floor(o.inv[k]));
  if (!SCN[o.checkpoint.scene]) o.checkpoint = d.checkpoint; return o; }
function spawnSavedPos() { // N3: a saved position must be finite, inside the map and standable; otherwise use the checkpoint / spawn
  const s = SCN[G.scene]; buildScene(G.scene);
  const ok = (x, y) => isFinite(x) && isFinite(y) && x >= 0 && y >= 0 && x <= s.ww && y <= s.wh && canStand(s, x, y, FOOT);
  if (G.x != null && G.y != null && ok(G.x * s.k, G.y * s.k)) return { x: G.x * s.k, y: G.y * s.k };
  if (G.x == null && G.y == null) return null;
  const cp = G.checkpoint; if (cp && cp.scene === G.scene) { const p = P(s, Array.isArray(cp.at) ? cp.at : (s.def.spawns[cp.at] || s.def.spawns.start)); if (p && ok(p.x, p.y)) { G.x = p.x / s.k; G.y = p.y / s.k; return { x: p.x, y: p.y }; } }
  G.x = G.y = null; console.warn('[save] invalid position, using spawn'); return null; }
function caveVisit(o) { if (G.caveDay === G.day) return openCard('大树洞', '今天已经在树洞里找过东西啦，明天再来看看吧。<br/>树洞最深处被粗藤蔓堵住了……（第三章开放）');
  G.caveDay = G.day; const pool = [['ore', 1], ['herb', 2], ['stone_g', 1], ['potion', 1], ['whet', 1], ['m_grass_1', 2]], got = [pool[G.day % pool.length], pool[(G.day * 3 + 1) % pool.length]]; const coins = 8 + (G.day * 7) % 15;
  G.coins += coins; for (const [k, n] of got) give(k, n); sfx.reward(); saveGame(true);
  openCard('大树洞', '你在树洞深处摸到了一个小布包：<br/><b>' + coins + ' 金币、' + got.map(([k, n]) => ITEMS[k].n + '×' + n).join('、') + '</b><br/>每天都会有小动物把捡到的东西藏在这里，记得常来看看！'); }
/* dialogue (with optional choices on the last line) */
function say(name, lines, end, npc, choices) { R.dlg = { name, lines, i: 0, end, npc, choices }; if (npc) npc.talking = true; showDlg(); clearKeys(); sfx.talk(); }
function showDlg() { const d = R.dlg; $('dlgName').textContent = d.name; $('dlgText').textContent = d.lines[d.i]; $('dlg').classList.remove('hidden');
  const C = $('dlgChoices'); C.innerHTML = ''; const last = d.i === d.lines.length - 1 && d.choices; if (last) { R.chT = performance.now(); if (R.chPend) { clearTimeout(R.chPend); R.chPend = null; } }
  if (last) d.choices.forEach((c, i) => { const b = el('button', 'btn sm' + (c.gray ? ' gray' : ''), (i + 1) + '. ' + c.t); b.disabled = !!c.dis; b.onclick = ev => { ev.stopPropagation(); const pick = () => { if (R.dlg !== d) return; R.chPend = null; closeDlg(); c.fn && c.fn(); }; if (b.disabled) return; pick(); };
    if (!c.dis) { b.disabled = true; b.classList.add('guard'); setTimeout(() => { if (R.dlg === d) { b.disabled = false; b.classList.remove('guard'); } }, Math.max(0, 220 - (performance.now() - R.chT))); } C.appendChild(b); });
  $('dlgNext').style.display = last ? 'none' : ''; }
function advanceDlg() { const d = R.dlg; if (!d) return; if (d.choices && d.i === d.lines.length - 1) return; d.i++; if (d.i >= d.lines.length) endDlg(); else { sfx.talk(); showDlg(); } }
function endDlg() { const d = R.dlg; if (!d) return; closeDlg(); if (d.end) d.end(); }
function closeDlg() { if (R.dlg && R.dlg.npc) R.dlg.npc.talking = false; R.dlg = null; $('dlg').classList.add('hidden'); }

/* ================= scenes & transitions ================= */
const phase = () => G ? Math.min(1, G.dayT / DAY) : 0;
const isNight = () => phase() >= 0.75;
function P(s, xy) { return { x: xy[0] * s.k, y: xy[1] * s.k }; }
function mkMon(id, x, y, zone) {
  const d = MON[id], imgs = MIMG[id] || [];
  const m = { d, id, x, y, hx: x, hy: y, zone, hp: d.hp, max: d.hp, st: d.role === 'mimic' ? 'disguise' : 'idle', t: rnd(0.5, 2), cd: rnd(0.5, 2), ph: Math.random() * 6, flash: 0, kx: 0, ky: 0, hurtCd: 0, img: pick(imgs.length ? imgs : [null]), atk: null, boss: d.role === 'mini' || d.role === 'big', shield: 0, stun: 0, vx: 0, vy: 0 };
  m.vi = Math.max(0, imgs.indexOf(m.img)); return m;
}
function spawnZoneMon(s, z) { const reg = s.def.region; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.283, rr = Math.random() * z.r * s.k, o = { x: (z.x * s.k) + Math.cos(a) * rr, y: (z.y * s.k) + Math.sin(a) * rr * 0.6 };
  if (canStand(s, o.x, o.y, PFOOT) && !(s.def.arenas || []).some(ar => inArenaS(s, ar, o.x, o.y))) { return mkMon(reg + '_' + pick(z.mons), o.x, o.y, z); } } const o = snap(s, { x: z.x * s.k, y: z.y * s.k }, PFOOT); return mkMon(reg + '_' + pick(z.mons), o.x, o.y, z); }
const inArenaS = (s, a, x, y) => ((x / s.k - a.c[0]) / (a.r[0] * 0.8)) ** 2 + ((y / s.k - a.c[1]) / (a.r[1] * 0.8)) ** 2 <= 1.1;
function buildScene(key) {
  const s = SCN[key], d = s.def;
  R.npcs = (d.npcs || []).map(n => { const o = Object.assign({}, n, P(s, [n.x, n.y]), { ph: Math.random() * 6 }); snap(s, o, PFOOT); return o; });
  R.gath = (d.gather || []).map(g => { const o = Object.assign({}, g, P(s, [g.x, g.y])); snap(s, o, PFOOT); return o; });
  R.penCrits = key === 'home' ? G.pets.map((c, i) => penCrit(c, i)) : [];
  R.mons = []; R.shots = []; R.aoes = []; R.fight = null;
  if (!d.safe) for (const z of d.zones || []) for (let i = 0; i < z.n; i++) R.mons.push(spawnZoneMon(s, z));
  R.extras = [];
  if (d.portal) R.extras.push(Object.assign({ kind: 'portal', box: d.portalBox }, P(s, d.portal)));
  for (const t of d.stations || []) R.extras.push(Object.assign({ kind: 'station', id: t.id, name: t.name, r: t.r }, P(s, [t.x, t.y])));
  for (const e of d.exits || []) if (e.circle) R.extras.push(Object.assign({ kind: 'door', to: e.to, at: e.at, label: e.label, r: e.circle[2] }, P(s, e.circle)));
  for (const a of d.arenas || []) if (!G.bossDone[a.id]) { const c = P(s, a.c), b = mkMon(a.boss, c.x, c.y, null); snap(s, b, PFOOT); b.hx = b.x; b.hy = b.y; b.st = 'guard'; b.arena = a; b.flip = !!a.flip; R.mons.push(b); }
  (d.plots || []).forEach((p, i) => R.extras.push(Object.assign({ kind: 'plot', i }, P(s, p))));
}
function penCrit(c, i) { const s = SCN.home, poly = s.def.pen; const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  return { id: c.id, x: (cx - 50 + (i % 4) * 34) * s.k, y: (cy - 14 + Math.floor(i / 4) * 22) * s.k, ph: Math.random() * 6, st: 'idle', t: 1 + Math.random() * 2, heart: 0, r: 40 }; }
function setScene(key, spawnKey, pos) {
  R.scene = key; buildScene(key); const s = sc(); G.visited[key] = true;
  const sp = Array.isArray(spawnKey) ? spawnKey : (s.def.spawns[spawnKey] || s.def.spawns.start);
  const p = pos || P(s, sp);
  player.x = p.x; player.y = p.y; snap(s, player, FOOT); player.atkT = player.rollT = player.throwT = 0; player.thrown = true; pet.atkT = 0;
  pet.x = player.x - 40; pet.y = player.y + 10; if (!canStand(s, pet.x, pet.y, PFOOT)) { pet.x = player.x; pet.y = player.y; }
  pet.sleeping = false; R.idleT = 0; particles = []; floaters = []; R.pebbles = []; closeDlg(); R.combatT = 0;
  if (s.def.outdoor && !s.def.safe && G.checkpoint.scene !== key && key !== 'home') G.checkpoint = { scene: key, at: 'start', name: s.def.title + ' 启程石台' };
  $('place').textContent = s.def.title; $('place').style.background = { home: '#d9f0ff', grass: '#d8f5b8', town: '#ffe9c2', jungle: '#c8f0c0', snow: '#eef6ff', lava: '#ffd6c2' }[s.def.biome] || '#fff';
  $('bossbar').classList.add('hidden');
  const t = camTarget(); cam.x = t.x; cam.y = t.y; R.cooldown = 1.0;
}
function camTarget() { const s = sc(), vw = W / zoom, vh = H / zoom; let x = player.x - vw / 2, y = player.y - vh / 2 - 40 * AS();
  if (R.fight) { const b = R.fight.boss; x = x * 0.55 + (b.x - vw / 2) * 0.45; y = y * 0.55 + (b.y - vh / 2 - 40) * 0.45; }
  x = s.ww <= vw ? (s.ww - vw) / 2 : clamp(x, 0, s.ww - vw); y = s.wh <= vh ? (s.wh - vh) / 2 : clamp(y, 0, s.wh - vh); return { x, y }; }
const TR_LIMIT = 13000; // N2: give up (and offer retry / stay) after 13 s instead of ~30 s
function trUI(on, key) { let el = $('trload'); if (!el) { el = document.createElement('div'); el.id = 'trload'; el.className = 'panel'; el.innerHTML = '<div id="trText"></div><div id="trBar"><i></i></div><button class="btn sm" id="trCancel">取消，留在原地</button>'; document.body.appendChild(el); $('trCancel').onclick = () => cancelTransition('cancel'); } el.classList.toggle('hidden', !on); if (on) trTick(key); }
function trTick(key) { const el = $('trload'); if (!el || el.classList.contains('hidden')) return; const st = bgState[key], name = (SCN[key] && SCN[key].def.title) || key; let pct = 0;
  if (st) { if (st.status === 'ok' || st.status === 'low') pct = st.status === 'ok' ? 100 : 60; pct = Math.max(pct, st.total ? Math.floor((st.done || 0) / st.total * 100) : 0); if (st.status === 'low') pct = Math.max(60, Math.min(99, pct)); }
  const secs = Math.max(0, Math.ceil((TR_LIMIT - (performance.now() - (R.trT0 || performance.now()))) / 1000));
  $('trText').textContent = '正在前往「' + name + '」… ' + Math.min(99, pct) + '%（最多再等 ' + secs + ' 秒）'; $('trBar').firstChild.style.width = Math.min(99, pct) + '%'; }
setInterval(() => { if (R.trActive && R.transitioning) trTick(R.trKey); }, 250);
function endTransition(id) { if (id !== R.trId) return false; R.trActive = false; trUI(false); return true; }
setInterval(() => { if (R.dying && !R.transitioning && !R.goQ && R.started && performance.now() - (R.dyingT || 0) > 4000) { recoverDying(); } if (!R.goQ || !R.started) return; if (performance.now() - R.goQ.t > 60000) { R.goQ = null; return; } if (R.transitioning) return; if (R.dying && !R.goQ.prio) return; const q = R.goQ; R.goQ = null; try { go(q.key, q.spawnKey, q.after, q.delay, q.prio); } catch (e) { console.warn('queued go', e); } }, 120);
function cancelTransition(why) { if (!R.trActive) return; R.trId++; R.trActive = false; trUI(false); const f = $('fade'); f.style.opacity = 0; R.transitioning = false; WD.trT = 0; if (why === 'watchdog') toast('地图加载太久，已回到原来的地方', 2000, true); }
function go(key, spawnKey, after, delay, prio) {
  if (R.transitioning || (R.dying && !prio)) { if (R.goQ && R.goQ.prio && !prio) return; R.goQ = { key, spawnKey, after, delay, prio, t: performance.now() }; return; } // v0.4.9: queue (never drop); a respawn (prio) is never replaced and never waits for dying; other requests wait for the respawn // v0.4.8: queue instead of dropping; latest request wins
  R.transitioning = true; const id = R.trId = (R.trId || 0) + 1; R.trActive = true; R.trKey = key; R.trT0 = performance.now(); sfx.whoosh(); closeMenu(); closeCard(); closeDlg();
  const f = $('fade'); f.style.opacity = 1;
  const mp = monsReady(SCN[key] && SCN[key].def.region); let mpDone = false; mp.then(() => mpDone = true); setTimeout(() => { if (!mpDone && id === R.trId) toast('正在加载该区域的怪物…', 2500); }, 1200);
  setTimeout(() => { if (id === R.trId && R.trActive) trUI(true, key); }, 350);
  let timer = null; const limit = new Promise(res => { timer = setTimeout(() => res('timeout'), TR_LIMIT); });
  Promise.race([Promise.all([ensureBg(key).then(() => true, e => e), mp]), limit]).catch(e => [e]).then(([bgRes]) => {
    clearTimeout(timer); if (id !== R.trId) return; // cancelled / superseded: never switch scene afterwards
    endTransition(id);
    if ((bgRes !== true && !bgDrawable(SCN[key])) || bgRes === 'timeout' && !bgDrawable(SCN[key])) { f.style.opacity = 0; R.transitioning = false; openMenu('地图加载失败', '网络不太好，「' + (SCN[key].def.title || key) + '」的地图没下载下来。你还在原地，可以重试。', [{ label: '重试', fn: () => { bgState[key] = null; s_reset(key); go(key, spawnKey, after, delay); } }, { label: '先留在这里', gray: true, fn: () => {} }]); return; }
    setTimeout(() => { if (id !== R.trId) return; setScene(key, spawnKey); if (after) after(); saveGame(true); setTimeout(() => { if (id !== R.trId) return; f.style.opacity = 0; R.transitioning = false; }, 150); }, Math.max(0, (delay || 480) - (performance.now() - R.trT0)));
  });
}

/* ================= survival & day ================= */
function eat(k) {
  const it = ITEMS[k]; if (!it || !has(k) || !(it.eat || it.hp)) return false;
  take(k); if (it.eat) G.food = clamp(G.food + it.eat, 0, 100); if (it.hp) G.hp = clamp(G.hp + it.hp, 0, maxHp()); sfx.eat();
  floaters.push({ x: player.x, y: player.y - 130 * AS(), text: (it.eat ? '饱腹 +' + it.eat : '') + (it.hp ? '  ❤+' + it.hp : ''), life: 0, max: 1.4, col: '#c9ffb0' }); return true;
}
const useItem = k => eat(k);
function quickEat() { if (!R.started || busyUI()) return; if (!eat('onigiri') && !eat('carrot') && !eat('tea')) toast('没有能吃的东西了…（商人有卖饭团）', 1600, true); }
function quickPotion() { if (!R.started || busyUI()) return; if (G.hp >= maxHp()) return toast('生命是满的', 1000); if (!eat('potion') && !eat('bigpotion')) toast('没有药水了…（商人有卖）', 1600, true); }
function cycleStone() { if (!R.started) return; const own = STONES.filter(k => has(k)); if (!own.length) return toast('没有捕捉石', 1200, true); const i = own.indexOf(G.stoneSel); G.stoneSel = own[(i + 1) % own.length]; toast('快捷捕捉石：' + ITEMS[G.stoneSel].n, 1200); updateQuick(); }
function newDay(msg) { G.day++; G.dayT = 0; R.duskShown = false; if (msg) toast(msg, 2800); }
function updateSurvival(dt) {
  const s = sc(), d = s.def, night = isNight();
  if (d.outdoor && !d.safe) {
    let mult = 1; if (night) mult *= 1.4; if (d.cold && !has('cloak')) mult *= 2; if (d.heat) mult *= 1.3;
    G.food = Math.max(0, G.food - (100 / (DAY * 1.3)) * mult * dt);
    let dmg = 0;
    if (G.food <= 0) { dmg += 1.6; warnOnce('starve', '饿得没力气了！快吃点东西（1）'); }
    else if (G.food < 25) warnOnce('hungry', '肚子咕咕叫了……按 1 吃饭团', 30);
    if (night && !has('headlamp')) { dmg += 0.6; warnOnce('dark', '太黑了！回家睡觉，或者买一盏头灯', 20); }
    if (d.cold && !has('cloak')) { dmg += 0.3; warnOnce('cold', '好冷……没有保暖斗篷，饿得很快', 25); }
    if (dmg) hurtRaw(dmg * dt);
  } else {
    G.food = Math.max(0, G.food - 0.04 * dt);
    if (G.food > 20 && !R.fight) G.hp = Math.min(maxHp(), G.hp + (d.safe ? 2.5 : 1.2) * dt);
  }
}
function updateDay(dt) {
  G.dayT += dt; const p = phase();
  if (p >= 0.66 && !R.duskShown) { R.duskShown = true; toast(sc().def.outdoor ? (has('headlamp') ? '天快黑了，头灯会自动点亮' : '天快黑了，回家或去旅店休息吧！') : '天快黑了，可以回小屋睡觉', 3000); }
  if (p >= 1) newDay(sc().def.outdoor ? '天亮了！熬过了一整夜…… 第 ' + (G.day + 1) + ' 天' : '新的一天开始了！');
}
function hurtRaw(n) { G.hp = Math.max(0, G.hp - n); if (G.hp <= 0 && !R.transitioning && !R.dying) faint(); }
function recoverDying() { R.dying = false; R.dyingT = 0; G.hp = Math.max(G.hp, Math.round(maxHp() * 0.7)); G.food = Math.max(G.food, 40); player.inv = 2; toast('你晕倒了，休息了一会儿后醒来', 3000, true); }
function faint() {
  R.dying = true; R.dyingT = performance.now(); G.stats.faint++; const lost = Math.floor(G.coins * 0.15); G.coins -= lost; sfx.night();
  if (R.fight) endFight(false);
  const cp = G.checkpoint; R.transitioning = false; clearKeys();
  setTimeout(() => go(cp.scene, cp.at, () => {
    R.dyingT = 0; G.hp = Math.round(maxHp() * 0.7); G.food = Math.max(G.food, 40); R.dying = false; player.inv = 2;
    setTimeout(() => toast('你晕倒了……在「' + cp.name + '」醒来' + (lost ? '，掉了 ' + lost + ' 金币' : ''), 4200, true), 400);
  }, 900, true), 500); // v0.4.9: respawn has priority (was dropped when a travel was already running -> player stuck in dying state)
}

/* ================= interactions ================= */
function gathVisible(g) { return G.gathered[g.id] !== G.day; }
function candidates() {
  const out = [], s = sc(), A = AS(), px = player.x, py = player.y, dd = (o) => Math.hypot(o.x - px, (o.y - py) * 1.25);
  for (const m of R.mons) if (!m.dead && capturable(m)) { const d = dd(m); if (d < 140 * A) out.push({ d: d - 60, kind: 'capture', o: m, label: '捕捉 ' + m.d.n + '（扔捕捉石）' }); }
  for (const g of R.gath) if (gathVisible(g)) { const d = dd(g); if (d < 85 * A) out.push({ d: d - 5, kind: 'gather', o: g, label: '拾取 ' + ITEMS[g.item].n + (g.n > 1 ? '×' + g.n : '') }); }
  for (const n of R.npcs) { const d = dd(n); if (d < 115 * A) out.push({ d: d - 25, kind: 'npc', o: n, label: '和' + n.name + '说话' }); }
  for (const e of R.extras) { if (e.kind === 'arena') continue; const d = dd(e); const r = e.kind === 'station' ? (e.r * s.k) : e.kind === 'plot' ? 70 : e.kind === 'portal' ? 130 * A : e.kind === 'door' ? 70 : 95;
    if (d < r) out.push({ d, kind: e.kind, o: e, label: e.kind === 'plot' ? plotLabel(e.i) : e.kind === 'portal' ? '启程石台 · 打开世界地图' : e.kind === 'door' ? e.label : e.name }); }
  for (const l of s.def.landmarks || []) { const c = P(s, l.c); const d = Math.hypot(c.x - px, c.y - py); if (d < l.r * s.k) out.push({ d: d + 40, kind: 'landmark', o: l, label: '查看「' + l.title + '」' }); }
  out.sort((a, b) => a.d - b.d); return out;
}
function interact() {
  if (!R.started || busyUI()) return;
  if (R.dlg) { advanceDlg(); return; }
  const c = candidates()[0]; if (!c) return;
  const o = c.o;
  if (c.kind === 'capture') return catchStart(o);
  if (c.kind === 'gather') return collect(o);
  if (c.kind === 'npc') return talk(o);
  if (c.kind === 'landmark') return o.id === 'cave' ? caveVisit(o) : openCard(o.title, o.body);
  if (c.kind === 'plot') return plotAct(o.i);
  if (c.kind === 'portal') { if (R.fight) return; return toggleMap(true); }
  if (c.kind === 'door') return go(o.to, o.at);
  if (c.kind === 'station') { if (o.id === 'cottage') return cottageMenu(); if (o.id === 'pen') return penMenu(); if (o.id === 'inn') return talk({ id: 'innkeeper', name: '旅店老板娘', x: o.x, y: o.y }); }
}
function burst(x, y, n, sp, col) { for (let i = 0; i < n; i++) { const a = i / n * 6.283; particles.push({ k: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: 0.7, r: 6, col }); } particles.push({ k: 'ring', x, y, life: 0, max: 0.45, r: 10 }); }
function collect(g) { G.gathered[g.id] = G.day; give(g.item, g.n || 1); if (ITEMS[g.item].c === 'stone') stoneToast([[g.item, g.n || 1]]); sfx.pop(); burst(g.x, g.y - 20, 10, 140); floaters.push({ x: g.x, y: g.y - 50, text: '+' + (g.n || 1) + ' ' + ITEMS[g.item].n, life: 0, max: 1.3 }); }
function reward(coins, items, text, x, y) {
  G.coins += coins; for (const [k, n] of items) give(k, n); sfx.reward(); setTimeout(() => sfx.coin(), 380);
  burst(x, y - 80, 16, 200); floaters.push({ x, y: y - 140, text: '+' + coins + ' 金币', life: 0, max: 2 });
  if (items.length) floaters.push({ x, y: y - 110, text: items.map(([k, n]) => '+' + n + ' ' + ITEMS[k].n).join('  '), life: 0, max: 2.2 });
  toast(text, 3600); saveGame(true);
}
const bigDone = () => ['grass_big', 'jungle_big', 'snow_big', 'lava_big'].filter(k => G.bossDone[k]).length;
function questList() {
  const q = G.q, qc = G.qc || {};
  return [
    { id: 'q1', t: '草原的麻烦', who: '小花 · 草原', st: q.q1, d: '最近草原上的怪物变多了。帮小花打败 5 只草原怪物，并用捕捉石收服 1 只。', p: q.q1 === 'active' ? '击败 ' + Math.min(5, qc.q1k || 0) + '/5 · 捕捉 ' + Math.min(1, qc.q1c || 0) + '/1' : '' },
    { id: 'q2', t: '浮岛的守护者', who: '村长爷爷 · 风车小镇', st: q.q2, d: '各个浮岛的山顶都盘踞着大BOSS。打败其中任意 3 只，向村长汇报。', p: q.q2 === 'active' ? '大BOSS ' + bigDone() + '/3' : '' },
    { id: 'qj', t: '甲虫壳标本', who: '探险家阿树 · 丛林', st: q.qj, d: '给阿树带 3 个甲虫壳（叶背小甲虫掉落）。', p: q.qj === 'active' ? '甲虫壳 ' + Math.min(3, G.inv.m_jungle_1 || 0) + '/3' : '' },
    { id: 'qs', t: '奶奶的雪花茶', who: '猎人奶奶 · 冰雪山', st: q.qs, d: '给猎人奶奶带 3 片雪花（雪团小球掉落）。', p: q.qs === 'active' ? '雪花 ' + Math.min(3, G.inv.m_snow_1 || 0) + '/3' : '' },
    { id: 'ql', t: '火晶法杖', who: '小铁匠阿炎 · 火山', st: q.ql, d: '给阿炎带 2 块熔岩晶（玄武岩石蟹掉落），他会为你打造火晶法杖。', p: q.ql === 'active' ? '熔岩晶 ' + Math.min(2, G.inv.m_lava_3 || 0) + '/2' : '' }
  ];
}
function objective() {
  const q = G.q, qc = G.qc || {};
  if (q.q1 === 'none') return R.scene === 'home' ? '走出家园南边的拱门，去草原找小花' : '去草原找小花（家园门口）';
  if (q.q1 === 'active') return ((qc.q1k || 0) >= 5 && (qc.q1c || 0) >= 1) ? '回去找小花领取奖励' : '草原：击败怪物 ' + Math.min(5, qc.q1k || 0) + '/5 · 捕捉 ' + Math.min(1, qc.q1c || 0) + '/1（打到 25% 以下按 E）';
  if (q.q2 === 'none') return '去风车小镇找村长爷爷（M 打开地图旅行）';
  if (q.q2 === 'active') return bigDone() >= 3 ? '回风车小镇向村长汇报！' : '打败山顶大BOSS ' + bigDone() + '/3（草原/丛林/冰雪山/火山）';
  return '第二章完成！继续探索、捕捉伙伴吧';
}
function talk(n) {
  const q = G.q; G.qc = G.qc || {}; const qc = G.qc;
  if (n.id === 'girl') {
    if (q.q1 === 'none') return say(n.name, ['啊，是住在大树下的小冒险家！', '最近草原上的怪物变多了，蒲公英绒球、刺猬、还有会装成南瓜的稻草人……', '你能帮我打败 5 只怪物吗？再用捕捉石收服 1 只，带回家养！', '把怪物打到快没力气（25% 以下），走近按 E 扔捕捉石。绿宝石只能抓一阶的小家伙，二阶要蓝宝、三阶要紫宝哦。', '这几颗蓝宝石先送你，不够就多打怪、多逛逛草原，到处都有。'], null, n,
      [{ t: '交给我吧！', fn: () => { q.q1 = 'active'; qc.q1k = 0; qc.q1c = 0; give('stone_b', 2); give('stone_g', 2); toast('接到委托：草原的麻烦　小花送你 蓝宝捕捉石×2、绿宝捕捉石×2', 3600); sfx.open(); saveGame(true); } }, { t: '我再准备一下', gray: true }]);
    if (q.q1 === 'active') { if ((qc.q1k || 0) >= 5 && (qc.q1c || 0) >= 1) return say(n.name, ['哇，你真的做到了！草原安静多了。', '这些蓝宝捕捉石和药水送给你。去东边的风车小镇看看吧，村长爷爷在找能干的冒险家！'], () => { q.q1 = 'done'; G.unlocked.town = true; reward(30, [['stone_b', 3], ['stone_p', 1], ['potion', 2]], '委托完成！获得蓝宝×3、紫宝×1，解锁「风车小镇」（按 M 旅行）', n.x, n.y); }, n);
      return say(n.name, ['还差一点：击败 ' + Math.min(5, qc.q1k || 0) + '/5，捕捉 ' + Math.min(1, qc.q1c || 0) + '/1。', '山坡上的石圈里住着掘土鼹鼠王，很厉害，准备好再去哦。'], null, n); }
    return say(n.name, ['山顶那片石台上，大地鼹王在打呼噜……地都在抖。', '打不过就先去小镇买点药水和更好的手杖吧！'], null, n);
  }
  if (n.id === 'chief') {
    if (q.q2 === 'none') return say(n.name, ['欢迎来到风车小镇！小花托人捎信说你很能干。', '每座浮空岛的山顶都住着一只大BOSS，它们一闹，岛上的怪物就躁动不安。', '能帮我打败其中 3 只吗？我会为你打开去丛林、冰雪山和火山的航线。'], null, n,
      [{ t: '我接受！', fn: () => { q.q2 = 'active'; G.unlocked.jungle = G.unlocked.snow = G.unlocked.lava = true; toast('接到委托：浮岛的守护者 · 解锁丛林 / 冰雪山 / 火山', 3200); sfx.reward(); saveGame(true); } }, { t: '那些BOSS有多强？', fn: () => say(n.name, ['草原的大地鼹王最温和，火山的火山龙龟最凶。', '每片区域半山腰还有一只小BOSS守着，先打它练练手。', '红色圆圈是攻击预警，看到就赶紧翻滚（K / Shift）躲开！'], () => talk(n), n) }, { t: '查看委托板', fn: () => openShop('chief', 'quest') }, { t: '以后再说', gray: true }]);
    if (q.q2 === 'active') { if (bigDone() >= 3) return say(n.name, ['三座浮岛都恢复了平静……你做到了！', '从今天起，你就是浮空群岛认证的小冒险家！'], () => { q.q2 = 'done'; reward(200, [['stone_r', 1], ['bigpotion', 2]], '委托完成！获得 200 金币、红宝捕捉石', n.x, n.y); setTimeout(chapterDone, 1400); }, n);
      return say(n.name, ['已经打败 ' + bigDone() + '/3 只大BOSS。', '记得在旅店休息，去铁匠老锤那里换更好的装备。', '镇上每天也有悬赏，赚点金币吧！'], null, n, [{ t: '查看委托板', fn: () => openShop('chief', 'quest') }, { t: '每日悬赏', fn: () => openShop('chief', 'bounty') }, { t: '再见', gray: true }]); }
    return say(n.name, ['沙漠、精灵森林和沼泽的航线，过一阵子就能开通了。', '这段时间镇上的悬赏还很多，帮帮忙吧！'], null, n, [{ t: '每日悬赏', fn: () => openShop('chief', 'bounty') }, { t: '查看委托板', fn: () => openShop('chief', 'quest') }, { t: '再见', gray: true }]);
  }
  if (n.id === 'merchant') return say(n.name, ['捕捉石、药水、种子、头灯……需要什么尽管挑！', '用不上的素材和装备也可以卖给我换金币。'], null, n, [{ t: '看看商品', fn: () => openShop('merchant', 'buy') }, { t: '出售物品', fn: () => openShop('merchant', 'sell') }, { t: '合成捕捉石', fn: () => openShop('merchant', 'craft') }, { t: '再见', gray: true }]);
  if (n.id === 'blacksmith') return say(n.name, ['叮——当！老锤的铁匠铺：刀剑、弓箭、服装、戒指应有尽有。', '打怪掉的素材、用不上的装备也可以卖给我。带上铁矿石，还能帮你锻造和强化！'], null, n, [{ t: '查看装备图鉴', fn: () => openShop('blacksmith', 'view') }, { t: '购买', fn: () => openShop('blacksmith', 'buy') }, { t: '出售', fn: () => openShop('blacksmith', 'sell') }, { t: '锻造 / 强化', fn: () => openShop('blacksmith', 'forge') }, { t: '再见', gray: true }]);
  if (n.id === 'innkeeper') return say('旅店老板娘', ['欢迎光临「风车旅店」！住一晚只要 10 金币，还能把这里设为复活点。', '门口的小摊也是我开的：衣服、戒指、热乎乎的饭团都有哦。'], null, n, [
    { t: '住一晚（10 金币）', dis: G.coins < 10, fn: () => { G.coins -= 10; G.checkpoint = { scene: 'town', at: [600, 640], name: '风车旅店' }; restNight('在风车旅店睡了个好觉！复活点已设为旅店'); } },
    { t: '只把复活点设在这里', fn: () => { G.checkpoint = { scene: 'town', at: [600, 640], name: '风车旅店' }; toast('复活点已设为风车旅店', 1600); } }, { t: '看看小摊（服装 / 戒指 / 吃的）', fn: () => openShop('innkeeper', 'buy') }, { t: '出售物品', fn: () => openShop('innkeeper', 'sell') }, { t: '不用了', gray: true }]);
  if (n.id === 'explorer') {
    if (q.qj === 'none') return say(n.name, ['嘘——别吓跑甲虫！我在做丛林甲虫标本。', '能帮我收集 3 个甲虫壳吗？叶背小甲虫成群出没。'], null, n, [{ t: '好的', fn: () => { q.qj = 'active'; toast('接到委托：甲虫壳标本', 2400); saveGame(true); } }, { t: '以后吧', gray: true }]);
    if (q.qj === 'active' && has('m_jungle_1', 3)) return say(n.name, ['完美的甲虫壳！这些是谢礼。'], () => { take('m_jungle_1', 3); q.qj = 'done'; reward(40, [['potion', 2], ['stone_b', 2]], '委托完成！获得药水×2、蓝宝捕捉石×2', n.x, n.y); }, n);
    if (q.qj === 'active') return say(n.name, ['甲虫壳还差 ' + (3 - (G.inv.m_jungle_1 || 0)) + ' 个。'], null, n);
    return say(n.name, ['丛林最深处的遗迹里，藤蔓石虎河马额头的琥珀会发光……小心！'], null, n);
  }
  if (n.id === 'granny') {
    if (q.qs === 'none') return say(n.name, ['哎呀，这么冷的天你怎么上山来啦？', '奶奶想泡一壶雪花茶，帮我收集 3 片雪花好吗？雪团小球身上就有。'], null, n, [{ t: '没问题', fn: () => { q.qs = 'active'; toast('接到委托：奶奶的雪花茶', 2400); saveGame(true); } }, { t: '有点冷，下次吧', gray: true }]);
    if (q.qs === 'active' && has('m_snow_1', 3)) return say(n.name, ['好孩子！这件皮甲是老头子年轻时穿的，送给你。'], () => { take('m_snow_1', 3); q.qs = 'done'; reward(30, [['armor2', 1], ['stone_p', 1]], '委托完成！获得皮革护甲、紫宝捕捉石', n.x, n.y); }, n);
    if (q.qs === 'active') return say(n.name, ['雪花还差 ' + (3 - (G.inv.m_snow_1 || 0)) + ' 片，别冻着。'], null, n);
    return say(n.name, ['山顶冰窟里的晶牙霜象……冲撞前会跺脚，看准时机躲开。'], null, n);
  }
  if (n.id === 'smith') {
    if (q.ql === 'none') return say(n.name, ['嘿！我是铁匠阿炎！', '给我 2 块熔岩晶，我就用火晶给你打一把火晶法杖！玄武岩石蟹身上有。'], null, n, [{ t: '成交！', fn: () => { q.ql = 'active'; toast('接到委托：火晶法杖', 2400); saveGame(true); } }, { t: '再想想', gray: true }]);
    if (q.ql === 'active' && has('m_lava_3', 2)) return say(n.name, ['叮叮当当——好了！火晶法杖，攻击力超强！'], () => { take('m_lava_3', 2); q.ql = 'done'; G.equip.weapon = 'staff4'; reward(20, [['staff4', 1], ['stone_o', 1]], '委托完成！获得火晶法杖（已装备）、橙宝捕捉石', n.x, n.y); }, n);
    if (q.ql === 'active') return say(n.name, ['熔岩晶还差 ' + (2 - (G.inv.m_lava_3 || 0)) + ' 块！'], null, n);
    return say(n.name, ['火山龙龟背上的小火山喷发时，记得躲开落点圈！'], null, n);
  }
}
function restNight(msg) {
  R.transitioning = true; const f = $('fade'); f.style.opacity = 1; sfx.night();
  setTimeout(() => { newDay(); G.hp = maxHp(); G.food = Math.max(40, G.food - 10); saveGame(true); setTimeout(() => { f.style.opacity = 0; R.transitioning = false; toast(msg + ' · 第 ' + G.day + ' 天', 2600); }, 600); }, 900);
}
/* cottage, pen, farm */
function cottageMenu() {
  const p = phase(), canSleep = p >= 0.45;
  openMenu('我的小屋', '徒步累了就回来歇歇脚。复活点：' + G.checkpoint.name, [
    { label: '睡觉到天亮', note: canSleep ? '回满生命，自动存档' : '傍晚后才能睡', disabled: !canSleep, fn: () => { G.checkpoint = { scene: 'home', at: 'bed', name: '家里' }; restNight('一夜好眠！'); } },
    { label: '做饭团', note: '稻米×2 → 饭团（有 ' + (G.inv.rice || 0) + '）', disabled: (G.inv.rice || 0) < 2, keep: true, fn: () => { take('rice', 2); give('onigiri'); G.cooked++; sfx.eat(); toast('做好了一个热乎乎的饭团！', 1600); cottageMenu(); } },
    { label: '泡蒲公英茶', note: '蒲公英种子×2 → 茶（有 ' + (G.inv.m_grass_1 || 0) + '）', disabled: (G.inv.m_grass_1 || 0) < 2, keep: true, fn: () => { take('m_grass_1', 2); give('tea'); sfx.eat(); toast('泡好了一杯蒲公英茶！', 1600); cottageMenu(); } },
    { label: '把复活点设在家里', note: '', disabled: G.checkpoint.scene === 'home', fn: () => { G.checkpoint = { scene: 'home', at: 'bed', name: '家里' }; toast('复活点已设为家里', 1400); } },
    { label: '存档', note: '', fn: () => saveGame() }
  ]);
}
function penMenu() {
  openMenu('宠物小窝', '捕捉到的伙伴都会住在这里：' + G.pets.length + ' 只', [
    { label: '喂萝卜', note: '有 ' + (G.inv.carrot || 0) + ' 根', disabled: !has('carrot') || !G.pets.length, fn: () => { take('carrot'); const c = R.penCrits[Math.floor(Math.random() * R.penCrits.length)]; c.heart = 2.2; c.hop = 0.45; sfx.pop(); floaters.push({ x: c.x, y: c.y - 70, text: '♥ 开心！', life: 0, max: 1.6 }); } },
    { label: '选择跟随伙伴', note: '打开背包 · 宠物', fn: () => openPanel('bag', 'pet') }
  ]);
}
function plotLabel(i) { const p = G.plots[i]; if (!p) return '种菜'; return plotRipe(p) ? '收获 ' + (p.crop === 'rice' ? '稻米' : '萝卜') : '查看菜地'; }
const plotRipe = p => p && (Date.now() - p.t0) / 1000 >= GROW;
function plotAct(i) {
  const p = G.plots[i];
  if (!p) return openMenu('菜地', '种下种子，' + GROW + ' 秒后就能收获', [
    { label: '种稻种', note: '有 ' + (G.inv.seed_rice || 0), disabled: !has('seed_rice'), fn: () => { take('seed_rice'); G.plots[i] = { crop: 'rice', t0: Date.now() }; sfx.plant(); toast('种下了稻种', 1200); } },
    { label: '种萝卜', note: '有 ' + (G.inv.seed_carrot || 0), disabled: !has('seed_carrot'), fn: () => { take('seed_carrot'); G.plots[i] = { crop: 'carrot', t0: Date.now() }; sfx.plant(); toast('种下了萝卜种子', 1200); } }
  ]);
  if (plotRipe(p)) { const n = p.crop === 'rice' ? 3 : 2; give(p.crop, n); G.plots[i] = null; G.stats.harvest++; const e = R.extras.find(x => x.kind === 'plot' && x.i === i); sfx.pop(); burst(e.x, e.y - 20, 10, 150); floaters.push({ x: e.x, y: e.y - 50, text: '+' + n + ' ' + ITEMS[p.crop].n, life: 0, max: 1.4 }); saveGame(true); return; }
  toast((p.crop === 'rice' ? '稻子' : '萝卜') + '正在长大……还要 ' + Math.ceil(GROW - (Date.now() - p.t0) / 1000) + ' 秒', 1600);
}
/* ================= capture (gem stones) ================= */
const monTier = m => Math.min(5, m.d.tier);
const capturable = m => m.d.role !== 'big' && !m.dead && m.hp / m.max <= 0.25 && m.st !== 'disguise';
function zoneW(stone, m) { const st = ITEMS[stone].tier, mt = monTier(m); if (st < mt) return 0; return clamp(0.1 + 0.08 * (st - mt) + (0.25 - m.hp / m.max) * 0.6, 0.08, 0.55); }
function catchStart(m) {
  if (m.d.role === 'big') return toast('大BOSS无法被捕捉！', 1500, true);
  if (!capturable(m)) return toast('先把它打到 25% 以下再捕捉', 1500, true);
  const own = STONES.filter(k => has(k)); if (!own.length) return toast('没有捕捉石了！' + stoneHint(), 4200, true);
  const ok = own.filter(k => zoneW(k, m) > 0), sel = ok.includes(G.stoneSel) ? G.stoneSel : ok[0] || null;
  R.catchG = { m, stage: 'pick', sel, pos: 0, dir: 1, speed: 0.9 + 0.12 * monTier(m), lock: 0 }; clearKeys();
  $('catchTitle').textContent = '捕捉 ' + m.d.n + '（' + monTier(m) + ' 阶）'; renderCatch(); $('catch').classList.remove('hidden'); sfx.open();
}
function renderCatch() {
  const g = R.catchG, m = g.m, C = $('cstones'); C.innerHTML = '';
  STONES.forEach((k, i) => { const w = zoneW(k, m), n = G.inv[k] || 0; const b = el('button', 'st' + (g.sel === k ? ' sel' : '')); b.disabled = !n || !w || g.stage !== 'pick'; b.appendChild(iconCanvas(k, 44));
    b.appendChild(el('div', '', (i + 1) + '. ' + ITEMS[k].n.slice(0, 2) + ' ×' + n)); b.appendChild(el('small', '', !w ? '阶数不足' : '成功区 ' + Math.round(w * 100) + '%')); b.dataset.tip = tipOf(k); b.onclick = () => catchSelect(k); C.appendChild(b); });
  const aim = g.stage === 'aim'; $('cstage').classList.toggle('hidden', !aim);
  $('catchSub').textContent = aim ? '指针进入绿色区域时按 E / 空格 / 点击「抓！」' : (g.sel ? '选择一颗捕捉石（1-5），然后扔出。每次扔出消耗 1 颗。' : '没有阶数足够的捕捉石：这只是 ' + monTier(m) + ' 阶，需要「' + ITEMS[stoneOf(monTier(m))].n + '」或更高阶。' + stoneHint());
  $('catchBtn').textContent = aim ? '抓！' : '扔出！'; $('catchBtn').disabled = !g.sel || !has(g.sel);
  if (aim) { const w = zoneW(g.sel, m); g.z = g.z || [rnd(0.12, 0.88 - w), 0]; g.z[1] = g.z[0] + w; $('czone').style.left = (g.z[0] * 100) + '%'; $('czone').style.width = (w * 100) + '%'; $('czone').style.background = ITEMS[g.sel].gem; $('ctries').textContent = '使用：' + ITEMS[g.sel].n + '（剩 ' + (G.inv[g.sel] || 0) + '）'; }
}
function catchSelect(k) { const g = R.catchG; if (!g || g.stage !== 'pick' || !k || !has(k) || !zoneW(k, g.m)) return; g.sel = k; G.stoneSel = k; renderCatch(); }
function catchTry() {
  const g = R.catchG; if (!g || g.lock > 0) return;
  if (g.stage === 'pick') { if (!g.sel || !has(g.sel)) return; g.stage = 'aim'; g.z = null; g.pos = 0; g.dir = 1; g.lock = 0.25; sfx.throwS(); renderCatch(); return; }
  take(g.sel); const ok = g.pos >= g.z[0] && g.pos <= g.z[1]; sfx.throwS();
  particles.push({ k: 'stone', x: player.x, y: player.y - 60, tx: g.m.x, ty: g.m.y - 30, life: 0, max: 0.45, gem: ITEMS[g.sel].gem });
  catchEnd(ok);
}
function catchEnd(ok, quiet) {
  const g = R.catchG; if (!g) return; R.catchG = null; $('catch').classList.add('hidden'); const m = g.m;
  if (quiet) return;
  if (ok) { m.dead = true; m.respawnT = 50; G.pets.push({ id: m.id }); G.stats.caught++; if (G.q.q1 === 'active' && m.d.reg === 'grass') { G.qc.q1c = (G.qc.q1c || 0) + 1; }
    sfx.reward(); burst(m.x, m.y - 30, 14, 180); floaters.push({ x: m.x, y: m.y - 90, text: '捉到了 ' + m.d.n + '！', life: 0, max: 2 }); toast('捕捉成功！' + m.d.n + ' 成为你的伙伴（背包 · 宠物 可设为跟随）', 3200);
    if (m.boss && R.fight) endFight(true, true); saveGame(true); }
  else { m.hp = Math.min(m.max, m.hp + m.max * 0.08); m.flash = 0.3; sfx.fail(); toast(m.d.n + ' 挣脱了！再试一次', 1800, true); }
}
function chapterShow() {
  G.chapter = true;
  $('chapStats').innerHTML = '用了 ' + G.day + ' 天　·　等级 Lv' + G.lv + '　·　金币 ' + G.coins + '<br/>击败怪物 ' + G.stats.kills + ' 只　·　捕捉伙伴 ' + G.stats.caught + ' 只　·　晕倒 ' + G.stats.faint + ' 次<br/>下一章：沙漠之国 · 精灵森林 · 迷雾沼泽（开发中）';
  R.ui = 'chapter'; clearKeys(); $('chapter').classList.remove('hidden'); try { sfx.win(); } catch (e) {} try { saveGame(true); } catch (e) {}
}
function chapterDone() { if (R.chapQ || R.ui === 'chapter') return; R.chapQ = performance.now(); }
function chapterTick() { if (!R.chapQ || !R.started) return; if (performance.now() - R.chapQ < 1200) return; if (R.ui || R.menu || R.dlg || R.catchG || R.transitioning || R.fight || R.dying) return;
  R.chapQ = 0; try { chapterShow(); } catch (e) { console.warn('chapter', e); R.ui = null; $('chapter').classList.add('hidden'); } }
setInterval(() => { try { chapterTick(); } catch (e) { R.chapQ = 0; } }, 250);

/* ================= combat ================= */
function faceFromDir() { const ix = player.dirx, iy = player.diry; if (Math.abs(iy) > Math.abs(ix) * 1.05) { player.face = iy < 0 ? 'back' : 'front'; player.flip = false; } else { player.face = 'side'; player.flip = ix > 0; } }
function attack() {
  if (!R.started || busyUI() || R.dlg || player.atkCd > 0 || player.rollT > 0 || R.dying) return;
  const tg = aimTarget(), A = AS();
  if (tg) { const dx = tg.x - player.x, dy = tg.y - player.y, d = Math.hypot(dx, dy) || 1; player.dirx = dx / d; player.diry = dy / d; faceFromDir(); }
  player.atkT = 0.3; player.throwT = THROW_T; player.thrown = false; player.target = tg; player.atkCd = 0.45; sfx.swing(); R.idleT = 0;
}
const THROW_T = 0.4, THROW_REL = 2 / 15;
function aimTarget() { // auto-aim: nearest monster roughly in the facing direction
  const A = AS(), fa = Math.atan2(player.diry, player.dirx); let best = null, bs = 1e9;
  for (const m of R.mons) { if (m.dead) continue; const dx = m.x - player.x, dy = (m.y - player.y) * 1.15, d = Math.hypot(dx, dy); if (d > 400 * A * rangeMul()) continue;
    let da = Math.abs(Math.atan2(dy, dx) - fa); if (da > Math.PI) da = 6.283 - da; if (da > 1.05 && d > 150 * A) continue;
    const sc = d * (1 + da * 0.9) + (m.st === 'disguise' ? 400 * A : 0); if (sc < bs) { bs = sc; best = m; } }
  return best; }
function throwPebble() {
  const A = AS(), a = ANIM_ON && AT.player; let sx = player.x, sy = player.y - 62 * A;
  if (a) { const k = 112 * A / a.refH, rp = a['rel_' + player.face]; if (rp) { sx = player.x + (rp[0] - a.px) * k * (player.flip ? -1 : 1); sy = player.y + 3 + (rp[1] - a.py) * k; } }
  const m = player.target && !player.target.dead ? player.target : null, range = 400 * A * rangeMul(), bow = wType() === 'bow', sp = 640 * A * (bow ? 1.35 : 1);
  const tx = m ? m.x : sx + player.dirx * range * 0.75, ty = m ? m.y - m.d.h * A * 0.4 : sy + player.diry * range * 0.75;
  R.pebbles.push({ x: sx, y: sy, sx, sy, m, tx, ty, t: 0, dist: 0, max: range, sp, rot: 0, arrow: bow, col: G.equip.weapon && ITEMS[G.equip.weapon] && ITEMS[G.equip.weapon].r ? rarCol(G.equip.weapon) : null, ang: Math.atan2(ty - sy, tx - sx), est: Math.max(0.12, Math.hypot(tx - sx, ty - sy) / sp) }); sfx.throwS();
}
function pebblePuff(x, y) { particles.push({ k: 'puff', x, y, life: 0, max: 0.22 }); }
function updatePebbles(dt) {
  const A = AS();
  for (const p of R.pebbles) { if (p.done) continue; p.t += dt; p.rot += dt * 14;
    if (p.m && p.m.dead) p.m = null; if (p.m) { p.tx = p.m.x; p.ty = p.m.y - p.m.d.h * A * 0.4; }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy) || 1, st = Math.min(d, p.sp * dt);
    p.x += dx / d * st; p.y += dy / d * st; if (d > 2) p.ang = Math.atan2(dy, dx); p.dist += p.sp * dt;
    let hit = null; for (const m of R.mons) { if (m.dead) continue; const mh = m.d.h * A, cy = m.y - mh * 0.4; if (Math.hypot(p.x - m.x, (p.y - cy) * 1.1) < mh * 0.36 + 12 * A) { hit = m; break; } }
    if (hit) { const nx = hit.x - p.sx, ny = hit.y - p.sy, nd = Math.hypot(nx, ny) || 1; damageMon(hit, atkPow() * rnd(0.85, 1.15), Math.random() < critC(), nx / nd, ny / nd); pebblePuff(p.x, p.y); p.done = true; }
    else if (p.dist >= p.max || (!p.m && d < 4)) { pebblePuff(p.x, p.y); p.done = true; } }
  R.pebbles = R.pebbles.filter(p => !p.done);
}
function drawPebbles() {
  const A = AS(), a = ANIM_ON && AT.proj, k = 112 * A / 250;
  for (const p of R.pebbles) { const u = Math.min(1, p.t / p.est), y = p.y - Math.sin(u * Math.PI) * 20 * A;
    ctx.save(); ctx.fillStyle = 'rgba(30,40,10,0.22)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 30 * A, 6 * A, 2.5 * A, 0, 0, 7); ctx.fill(); ctx.restore();
    if (p.arrow) { drawArrow(p.x, p.y - Math.sin(u * Math.PI) * 8 * A, p.ang || 0, A, p.col || '#e8e0c8'); continue; }
    if (p.col) { ctx.save(); ctx.globalAlpha = 0.4; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, y, 12 * A, 0, 7); ctx.fill(); ctx.restore(); }
    if (a && a.pebble) { const r = a.pebble[Math.floor(p.t * 18) % a.pebble.length]; ctx.save(); ctx.translate(p.x, y); ctx.drawImage(a.img, r[0], r[1], r[2], r[3], -r[2] * k / 2, -r[3] * k / 2, r[2] * k, r[3] * k); ctx.restore(); }
    else { ctx.save(); ctx.fillStyle = '#a9a294'; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(p.x, y, 7 * A, 6 * A, p.rot, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); } }
}
function roll() {
  if (!R.started || busyUI() || R.dlg || player.rollCd > 0 || R.dying) return;
  let [ix, iy] = inputVec(); if (Math.hypot(ix, iy) < 0.1) { ix = player.dirx; iy = player.diry; } const m = Math.hypot(ix, iy) || 1;
  player.rdx = ix / m; player.rdy = iy / m; player.rollT = 0.34; player.rollCd = 0.7; player.atkT = 0; if (!player.thrown) { player.thrown = true; player.throwT = 0; } sfx.roll();
  for (let i = 0; i < 4; i++) particles.push({ k: 'dust', x: player.x + rnd(-10, 10), y: player.y - 2, vx: -player.rdx * 60 + rnd(-20, 20), vy: -30, life: 0, max: 0.5, r: 8 });
}
function swingHits() {
  const A = AS(), cx = player.x, cy = player.y - 36 * A, reach = 118 * A, fa = Math.atan2(player.diry, player.dirx);
  for (const m of R.mons) { if (m.dead || player.hitList.has(m)) continue; const mh = m.d.h * A, my = m.y - mh * 0.35, dx = m.x - cx, dy = (my - cy) * 1.15, d = Math.hypot(dx, dy), rad = mh * 0.32;
    if (d - rad > reach) continue; let da = Math.abs(Math.atan2(dy, dx) - fa); if (da > Math.PI) da = 6.283 - da; if (da > 1.25 && d > rad + 20) continue;
    player.hitList.add(m); damageMon(m, atkPow() * rnd(0.85, 1.15), Math.random() < critC(), dx / (d || 1), dy / (d || 1)); }
}
function damageMon(m, dmg, crit, nx, ny, quiet) {
  if (m.dead) return; R.combatT = 5;
  if (m.st === 'disguise') { m.st = 'chase'; m.t = 0; floaters.push({ x: m.x, y: m.y - m.d.h * AS() - 10, text: '！', life: 0, max: 0.8, col: '#ff6b5a', big: true }); }
  let txtc = '#fff3a0', note = '';
  if (crit) { dmg *= 1.6; txtc = '#ffb04a'; note = '暴击 '; }
  if (m.shield > 0) { dmg *= 0.3; note = '格挡 '; txtc = '#c9d4ff'; }
  if (m.stun > 0) { dmg *= 1.5; txtc = '#ff9ae0'; }
  dmg = Math.max(1, Math.round(dmg)); m.hp -= dmg; m.flash = 0.13; R.hitstop = quiet ? 0 : 0.045;
  if (!m.boss) { m.kx = nx * 320; m.ky = ny * 320; if (m.st === 'idle' || m.st === 'wander') m.st = 'chase'; if (m.dash) m.dash = 0; }
  floaters.push({ x: m.x + rnd(-14, 14), y: m.y - m.d.h * AS() * 0.8, text: note + dmg, life: 0, max: 0.8, col: txtc, dmg: true });
  for (let i = 0; i < 5; i++) particles.push({ k: 'spark', x: m.x, y: m.y - m.d.h * AS() * 0.4, vx: rnd(-200, 200), vy: rnd(-240, -40), life: 0, max: 0.35, r: 4 });
  if (!quiet) { crit ? sfx.crit() : sfx.hit(); R.shake = Math.max(R.shake, crit ? 7 : 4); }
  if (m.hp <= 0) killMon(m);
  else if (capturable(m) && !m.capHint) { m.capHint = true; if (!G.tips.cap) { G.tips.cap = true; toast('「' + m.d.n + '」快没力气了！靠近按 E 扔捕捉石', 2800); } }
}
/* ===== v0.4.4 capture-stone supply ===== */
const stoneOf = t => STONES[Math.max(0, Math.min(4, t - 1))];
function stoneHint() { return '获得方式：打怪掉落（打什么阶的怪，掉对应阶的石头）、草原采集点（每天刷新）、小花的委托奖励' + (G && G.unlocked && G.unlocked.town ? '、风车小镇商人购买/合成。' : '；完成小花委托后解锁风车小镇商人。'); }
function rollStoneDrops(m) {
  const role = m.d.role, T = Math.min(5, m.d.tier), out = [];
  if (role === 'big') { out.push(['stone_r', 1], ['stone_o', 1]); }
  else if (role === 'mini') { out.push(['stone_p', 1]); if (Math.random() < 0.7) out.push(['stone_o', 1]); }
  else {
    if (T <= 1) { if (Math.random() < 0.35) out.push(['stone_g', 1]); }
    else { if (Math.random() < 0.3) out.push([stoneOf(T - 1), 1]); if (Math.random() < 0.25) out.push([stoneOf(T), 1]); }
    if (out.length) G.dry = 0; else if (++G.dry >= 3) { out.push([stoneOf(T), 1]); G.dry = 0; }
  }
  return out;
}
function stoneToast(items) { const st = items.filter(([k]) => ITEMS[k] && ITEMS[k].c === 'stone'); if (!st.length) return; toast('获得 ' + st.map(([k, n]) => ITEMS[k].n + '×' + n).join('、') + '（已放入背包）', 2600); sfx.pop(); }
function killMon(m) {
  m.dead = true; m.hp = 0; m.respawnT = m.boss ? 1e9 : 40; G.stats.kills++; G.kills[m.id] = (G.kills[m.id] || 0) + 1; sfx.die();
  if (G.q.q1 === 'active' && m.d.reg === 'grass') { G.qc = G.qc || {}; G.qc.q1k = (G.qc.q1k || 0) + 1; }
  burst(m.x, m.y - m.d.h * AS() * 0.4, m.boss ? 24 : 10, m.boss ? 280 : 160);
  const drops = []; const L = m.d.lv, role = m.d.role;
  if (Math.random() < (m.boss ? 1 : 0.7)) drops.push([m.d.drop, m.d.role === 'big' ? 3 : m.boss ? 2 : 1]);
  const chance = (k, p) => { if (Math.random() < p) drops.push([k, 1]); };
  const sd = rollStoneDrops(m); for (const d of sd) drops.push(d); oreDrops(m, drops);
  if (role === 'big') drops.push(['bigpotion', 1]); else if (role === 'mini') drops.push(['potion', 1]); else chance('potion', 0.04);
  for (const [k, n] of drops) give(k, n);
  stoneToast(sd);
  G.coins += m.d.coins; gainXp(m.d.xp);
  floaters.push({ x: m.x, y: m.y - m.d.h * AS() - 20, text: '+' + m.d.xp + ' 经验  +' + m.d.coins + ' 金币', life: 0, max: 1.6, col: '#bfe8ff' });
  if (drops.length) floaters.push({ x: m.x, y: m.y - m.d.h * AS() + 6, text: drops.map(([k, n]) => ITEMS[k].n + (n > 1 ? '×' + n : '')).join(' '), life: 0, max: 1.9 });
  if (m.boss && R.fight && R.fight.boss === m) endFight(true);
}
function gainXp(n) { G.xp += n; while (G.xp >= xpNeed(G.lv)) { G.xp -= xpNeed(G.lv); G.lv++; G.hp = maxHp(); sfx.level(); burst(player.x, player.y - 60, 18, 220, '#bfe8ff'); floaters.push({ x: player.x, y: player.y - 160 * AS(), text: '升级！Lv' + G.lv, life: 0, max: 2.2, col: '#bfe8ff', big: true }); toast('升级到 Lv' + G.lv + '！生命上限 +12、攻击 +1.5', 2600); } }
function hurt(dmg, sx, sy) {
  if (player.inv > 0 || player.rollT > 0 || R.dying || R.transitioning) return false;
  const n = Math.max(1, Math.round(dmg - defPow())); hurtRaw(n); player.inv = 0.8; R.flash = 0.3; R.shake = Math.max(R.shake, 6); sfx.hurt(); R.combatT = 5;
  const dx = player.x - sx, dy = player.y - sy, d = Math.hypot(dx, dy) || 1; player.kx = dx / d * 380; player.ky = dy / d * 380;
  floaters.push({ x: player.x, y: player.y - 125 * AS(), text: '-' + n, life: 0, max: 0.9, col: '#ff7a6a', dmg: true }); return true;
}
function moveBody(s, o, dx, dy, pts, arena) {
  const ok = (x, y) => arena ? (inArena(arena, x, y, 8, LOCK) && walkable(s, x, y)) : canStand(s, x, y, pts);
  let moved = false; if (ok(o.x + dx, o.y)) { o.x += dx; moved = true; } if (ok(o.x, o.y + dy)) { o.y += dy; moved = true; } return moved;
}
function updateMon(s, m, dt) {
  const A = s.A;
  if (m.dead) { m.respawnT -= dt; if (m.respawnT <= 0 && m.zone && Math.hypot(player.x - m.hx, player.y - m.hy) > 700) Object.assign(m, spawnZoneMon(s, m.zone)); return; }
  m.ph += dt; if (m.atk) { m.atk.t += dt; if (m.atk.t >= m.atk.dur) m.atk = null; } m.flash = Math.max(0, m.flash - dt); m.hurtCd -= dt; m.shield = Math.max(0, m.shield - dt); if (m.stun > 0) m.stun -= dt;
  if (m.kx || m.ky) { moveBody(s, m, m.kx * dt, m.ky * dt, PFOOT, m.boss && R.fight ? R.fight.a : null); m.kx *= Math.pow(0.002, dt); m.ky *= Math.pow(0.002, dt); if (Math.abs(m.kx) + Math.abs(m.ky) < 8) m.kx = m.ky = 0; }
  if (m.boss) return updateBoss(s, m, dt);
  const dx = player.x - m.x, dy = player.y - m.y, d = Math.hypot(dx, dy), sp = m.d.spd * A, home = Math.hypot(m.x - m.hx, m.y - m.hy), role = m.d.role;
  const step = (tx, ty, k) => { const ex = tx - m.x, ey = ty - m.y, dd = Math.hypot(ex, ey); if (dd < 2) return false; const v = sp * (k || 1) * dt; m.moving = moveBody(s, m, ex / dd * v, ey / dd * v, PFOOT); m.flip = ex > 0; return m.moving; };
  m.moving = false; const aggro = (R.fight ? 0 : 340 * A);
  if (m.st === 'disguise') { if (d < 120 * A && !R.dying) { m.st = 'chase'; m.dash = 0.5; monAtk(m); m.ddx = dx / d; m.ddy = dy / d; sfx.warn(); floaters.push({ x: m.x, y: m.y - m.d.h * A - 10, text: '！', life: 0, max: 0.8, col: '#ff6b5a', big: true }); } return; }
  if (m.st !== 'return' && home > 560 * A) m.st = 'return';
  if (m.st === 'return') { if (!step(m.hx, m.hy, 1.3) || home < 30) { m.st = 'idle'; m.hp = Math.min(m.max, m.hp + m.max * 0.5); } return; }
  if (m.st === 'idle' || m.st === 'wander') {
    if (d < aggro && !R.dying) { m.st = 'chase'; m.cd = rnd(0.3, 1); return; }
    m.t -= dt; if (m.st === 'wander') { if (!step(m.tx, m.ty, 0.45) || Math.hypot(m.tx - m.x, m.ty - m.y) < 6) { m.st = 'idle'; m.t = rnd(1, 3); } }
    else if (m.t <= 0) { const a = Math.random() * 6.283, r = rnd(20, 90) * s.k; m.tx = m.hx + Math.cos(a) * r; m.ty = m.hy + Math.sin(a) * r * 0.6; m.st = 'wander'; }
    return;
  }
  // chase-state behaviours
  R.combatT = Math.max(R.combatT, 2);
  if (d > aggro * 1.6 || R.dying) { m.st = 'return'; return; }
  m.cd -= dt;
  if (m.dash > 0) { m.dash -= dt; m.moving = moveBody(s, m, m.ddx * sp * 3.4 * dt, m.ddy * sp * 3.4 * dt, PFOOT); if (!m.moving) m.dash = 0; if (m.dash <= 0) m.cd = rnd(1.2, 2); }
  else if (m.tele > 0) { m.tele -= dt; if (m.tele <= 0) { m.dash = 0.5; m.ddx = dx / d; m.ddy = dy / d; } }
  else if (role === 'ranged') {
    if (d < 210 * A) step(m.x - dx, m.y - dy, 0.9); else if (d > 360 * A) step(player.x, player.y, 1); else { const px = -dy / d, py = dx / d; step(m.x + px * 50, m.y + py * 50, 0.5); }
    if (m.cd <= 0) { m.cd = 2.4; m.wind = 0.35; monAtk(m, 0.35, monRel(m)); } if (m.wind > 0) { m.wind -= dt; if (m.wind <= 0) { const sy = m.y - m.d.h * A * 0.45, ty = player.y - 40 * A, ex = player.x - m.x, ey = ty - sy, dd = Math.hypot(ex, ey) || 1, v = 290 * A;
      R.shots.push({ x: monMouthX(m), y: sy, vx: ex / dd * v, vy: ey / dd * v, r: 12 * A, dmg: m.d.atk, life: 2.4, col: { grass: '#a0683a', jungle: '#f0a030', snow: '#bfe8ff', lava: '#ff7a2a' }[m.d.reg] || '#fff' }); sfx.shoot(); } }
  }
  else if (role === 'fast') { if (m.cd <= 0 && d < 320 * A) { m.tele = 0.55; m.cd = 9; monAtk(m, 0.55, 2); sfx.warn(); } else if (d > 140 * A) step(player.x, player.y, 0.8); else { const px = -dy / d, py = dx / d; step(m.x + px * 60, m.y + py * 60, 0.8); } }
  else if (role === 'tank') { if (m.cd <= 0) { m.shield = 1.8; m.cd = 5; } if (m.shield <= 0) step(player.x, player.y, 1); }
  else step(player.x, player.y, role === 'swarm' ? 1 : 1.1);
  if (!m.atk && role !== 'ranged' && d < (m.d.h * A * 0.33 + 26 * A) * 1.6 && m.hurtCd <= 0.25 && Math.abs(dy) < 60 * A) monAtk(m);
  if (d < m.d.h * A * 0.33 + 26 * A && m.hurtCd <= 0 && Math.abs(dy) < 50 * A) { if (hurt(m.d.atk * (m.dash > 0 ? 1.3 : 1), m.x, m.y)) m.hurtCd = 1; }
}
/* ---- bosses ---- */
const PH = { mini: [['charge', 'slam'], ['summon', 'charge', 'slam', 'slam']], big: [['slam3', 'charge', 'ring'], ['summon', 'slam3', 'ring', 'charge'], ['rage', 'slam3', 'ring', 'summon']] };
function startFight(a) {
  const s = sc(); const b = R.mons.find(m => m.boss && m.arena === a && !m.dead); if (!b) return; b.st = 'boss'; b.cd = 1.4; b.ph2 = 0; b.pi = 0; b.phase = 0; b.act = null;
  for (const m of R.mons) if (!m.boss && !m.dead && inArenaS(s, a, m.x, m.y)) { m.dead = true; m.respawnT = 40; } R.fight = { a, boss: b, t: 0 };
  $('bossbar').classList.remove('hidden'); $('bossName').textContent = (a.kind === 'big' ? '大BOSS · ' : '小BOSS · ') + b.d.n; sfx.roar(); R.shake = 12; R.combatT = 6;
  toast((a.kind === 'big' ? '大BOSS战：' : '小BOSS战：') + b.d.n + '！红圈是攻击预警，K / Shift 翻滚躲避', 3200, true);
}
function endFight(win, captured) {
  const f = R.fight; if (!f) return; R.fight = null; $('bossbar').classList.add('hidden'); R.aoes = []; R.shots = [];
  for (const m of R.mons) if (m.summoned && !m.dead) { m.dead = true; m.respawnT = 1e9; burst(m.x, m.y - 20, 6, 100); }
  if (!win) { const b = f.boss; if (!b.dead) { b.st = 'guard'; b.hp = b.max; b.act = null; b.stun = 0; b.x = b.hx; b.y = b.hy; b.kx = b.ky = 0; } return; }
  const a = f.a, s = sc(); G.bossDone[a.id] = true; G.checkpoint = { scene: R.scene, at: [a.c[0], a.c[1] + 46], name: f.boss.d.n + '附近的营地' }; sfx.win(); R.shake = 10;
  if (!captured) reward(0, [], (a.kind === 'big' ? '击败大BOSS「' : '击败小BOSS「') + f.boss.d.n + '」！获得丰厚奖励，复活点已设在战场旁', f.boss.x, f.boss.y);
  if ((s.def.arenas || []).every(x => G.bossDone[x.id])) setTimeout(() => toast('🎉 ' + s.def.title + ' 已净化！区域内的BOSS全部被打败', 3600), 3700);
  if (G.q.q2 === 'active' && bigDone() >= 3) setTimeout(() => toast('已打败 3 只大BOSS！回风车小镇向村长汇报', 3600), 7400);
  saveGame(true);
}
function updateBoss(s, b, dt) { if (b.atk) { b.atk.t += dt; if (b.atk.t >= b.atk.dur) b.atk = null; }
  const f = R.fight; if (!f || f.boss !== b) return; const A = s.A, a = f.a, big = b.d.role === 'big', ratio = b.hp / b.max;
  const ph = big ? (ratio <= 0.3 ? 2 : ratio <= 0.6 ? 1 : 0) : (ratio <= 0.5 ? 1 : 0);
  if (ph !== b.phase) { b.phase = ph; b.pi = 0; sfx.roar(); R.shake = 10; toast(b.d.n + ' 进入第 ' + (ph + 1) + ' 阶段！', 2000, true); }
  const dx = player.x - b.x, dy = player.y - b.y, d = Math.hypot(dx, dy) || 1, sp = b.d.spd * A * (1 + ph * 0.15);
  b.moving = false; f.t += dt;
  if (b.stun > 0) return;
  const act = b.act;
  if (!act) { b.cd -= dt; if (d > 110 * A) { b.moving = moveBody(s, b, dx / d * sp * 0.6 * dt, dy / d * sp * 0.6 * dt, null, a); b.flip = dx > 0; }
    if (b.cd <= 0) { const list = PH[big ? 'big' : 'mini'][ph]; const k = list[b.pi++ % list.length]; b.act = { k, t: 0, n: 0 }; if (k === 'charge' || k === 'rage') { b.act.tele = k === 'rage' ? 0.45 : 0.75; sfx.warn(); } monAtk(b, b.act.tele, b.act.tele ? 2 : undefined); } }
  else {
    act.t += dt; const atk = b.d.atk;
    if (act.k === 'slam') { if (!act.n) { act.n = 1; R.aoes.push({ x: player.x, y: player.y, r: 78 * A, t: 0, max: 0.9, dmg: atk * 1.2 }); } if (act.t > 1.1) bossNext(b, ph); }
    else if (act.k === 'slam3') { if (!act.n) { act.n = 1; const m = big && ph >= 1 ? 5 : 3; for (let i = 0; i < m; i++) R.aoes.push({ x: player.x + (i ? rnd(-170, 170) * A : 0), y: player.y + (i ? rnd(-90, 90) * A : 0), r: 80 * A, t: -i * 0.18, max: 0.95, dmg: atk * 1.25 }); } if (act.t > 1.7) bossNext(b, ph); }
    else if (act.k === 'ring') { if (act.t > 0.4 && act.n < (ph >= 2 ? 2 : 1) && act.t > 0.4 + act.n * 0.7) { act.n++; const N = 12, off = act.n * 0.26; for (let i = 0; i < N; i++) { const an = i / N * 6.283 + off, v = 230 * A; R.shots.push({ x: b.x, y: b.y - b.d.h * A * 0.4, vx: Math.cos(an) * v, vy: Math.sin(an) * v * 0.7, r: 13 * A, dmg: atk * 0.8, life: 3, col: '#ffcf5a' }); } sfx.shoot(); R.shake = 5; } if (act.t > 1.6 + act.n * 0.3) bossNext(b, ph); }
    else if (act.k === 'summon') { if (!act.n) { act.n = 1; sfx.roar(); const reg = b.d.reg; for (let i = 0; i < 3; i++) { const an = Math.random() * 6.283, m = mkMon(reg + '_1', b.x + Math.cos(an) * 110 * A, b.y + Math.sin(an) * 70 * A, null); snap(s, m, PFOOT); m.st = 'chase'; m.summoned = true; m.respawnT = 1e9; R.mons.push(m); burst(m.x, m.y - 10, 6, 90); } } if (act.t > 1.1) bossNext(b, ph); }
    else if (act.k === 'charge' || act.k === 'rage') {
      if (act.tele > 0) { act.tele -= dt; act.dx = dx / d; act.dy = dy / d; b.flip = dx > 0; }
      else { const v = 600 * A * (act.k === 'rage' ? 1.15 : 1); act.dash = (act.dash || 0) + dt; const moved = moveBody(s, b, act.dx * v * dt, act.dy * v * dt, null, a); b.moving = true;
        if (d < b.d.h * A * 0.4 + 20 && Math.abs(dy) < 70 * A) hurt(atk * 1.3, b.x, b.y);
        if (!moved || act.dash > 0.75) { if (!moved) { R.shake = 9; sfx.boom(); burst(b.x, b.y - 30, 12, 200); }
          if (act.k === 'rage' && act.n < 2) { act.n++; act.tele = 0.45; act.dash = 0; sfx.warn(); }
          else { b.act = null; b.stun = !moved || act.k === 'rage' ? (act.k === 'rage' ? 2.4 : 1.6) : 0.3; b.cd = 0.8; if (b.stun > 1) floaters.push({ x: b.x, y: b.y - b.d.h * A - 10, text: '眩晕！输出时机', life: 0, max: 1.6, col: '#ff9ae0', big: true }); } } }
    }
  }
  if (d < b.d.h * A * 0.33 + 20 && b.hurtCd <= 0 && Math.abs(dy) < 60 * A) { if (hurt(b.d.atk * 0.8, b.x, b.y)) b.hurtCd = 1; }
}
function bossNext(b, ph) { b.act = null; b.cd = [1.3, 1.0, 0.75][ph]; }
function updateShots(dt) {
  const A = AS(), py = player.y - 40 * A;
  for (const p of R.shots) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (Math.hypot(p.x - player.x, p.y - py) < p.r + 20 * A) { if (hurt(p.dmg, p.x - p.vx, p.y - p.vy)) p.life = 0; } }
  R.shots = R.shots.filter(p => p.life > 0);
  for (const e of R.aoes) { e.t += dt; if (e.t >= e.max && !e.done) { e.done = true; sfx.boom(); R.shake = Math.max(R.shake, 7); for (let i = 0; i < 8; i++) particles.push({ k: 'dust', x: e.x + rnd(-e.r, e.r) * 0.7, y: e.y + rnd(-e.r, e.r) * 0.35, vx: rnd(-40, 40), vy: -60, life: 0, max: 0.6, r: 12 });
      const dx = (player.x - e.x) / e.r, dy = (player.y - e.y) / (e.r * 0.55); if (dx * dx + dy * dy <= 1) hurt(e.dmg, e.x, e.y); } }
  R.aoes = R.aoes.filter(e => e.t < e.max + 0.25);
}
const PET_ATK = 0.5;
function updateCompanion(s, dt) {
  if (G.party < 0 && pet.atkT > 0) { // moss pet headbutt (assist); never kills, never hits capturable monsters
    const A = s.A, m = pet.atkTarget; pet.atkT -= dt;
    if (m && !m.dead) { const dx = m.x - pet.x, dy = m.y - pet.y, d = Math.hypot(dx, dy); if (Math.abs(dx) > 3) pet.flip = dx < 0;
      if (d > 48 * A && !pet.atkHit) moveToward(s, pet, m.x - (dx >= 0 ? 1 : -1) * 42 * A, m.y + 2, 560 * A, dt, PFOOT);
      if (!pet.atkHit && PET_ATK - pet.atkT >= 3 / 12) { pet.atkHit = true;
        if (d < 100 * A && !capturable(m) && m.st !== 'disguise' && !R.catchG) { const dmg = Math.min(3, m.hp - 1); if (dmg >= 1) { damageMon(m, dmg, false, dx >= 0 ? 1 : -1, 0, true); particles.push({ k: 'zap', x: pet.x, y: pet.y - 20, tx: m.x, ty: m.y - m.d.h * A * 0.4, life: 0, max: 0.12 }); } } } }
    if (pet.atkT <= 0) pet.atkTarget = null; return;
  }
  if (G.party < 0 && pet.sleeping) return;
  pet.cd -= dt; if (pet.cd > 0) return; pet.cd = G.party >= 0 ? 1.3 : 2.6;
  if (G.party < 0) { const A = s.A; let best = null, bd = 240 * A;
    for (const m of R.mons) { if (m.dead || m.st === 'disguise' || m.st === 'idle' || m.st === 'wander' || capturable(m) || m.hp <= 1) continue; const dp = Math.hypot(m.x - player.x, m.y - player.y), d = Math.hypot(m.x - pet.x, m.y - pet.y); if (dp < 260 * A && d < bd) { bd = d; best = m; } }
    if (best) { pet.atkT = PET_ATK; pet.atkTarget = best; pet.atkHit = false; pet.moving = false; } else pet.cd = 0.6; return; } const A = s.A, dmg = G.party >= 0 && G.pets[G.party] ? petDmg(MON[G.pets[G.party].id]) : 3;
  let best = null, bd = 280 * A; for (const m of R.mons) { if (m.dead || m.st === 'disguise' || m.st === 'idle' || m.st === 'wander' || (capturable(m) && !m.boss)) continue; const d = Math.hypot(m.x - pet.x, m.y - pet.y); if (d < bd) { bd = d; best = m; } }
  if (best) { particles.push({ k: 'zap', x: pet.x, y: pet.y - 30, tx: best.x, ty: best.y - best.d.h * A * 0.4, life: 0, max: 0.25 }); pet.atkT = 0.5; damageMon(best, Math.min(dmg, best.hp - 1), false, 0, 0, true); }
}

/* ================= update ================= */
function moveToward(s, o, tx, ty, sp, dt, pts) {
  const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy); if (d < 2) return 'arrived';
  const st = Math.min(d, sp * dt), nx = o.x + dx / d * st, ny = o.y + dy / d * st;
  if (!pts) { o.x = nx; o.y = ny; return 'moved'; }
  if (canStand(s, nx, ny, pts)) { o.x = nx; o.y = ny; return 'moved'; }
  if (canStand(s, nx, o.y, pts)) { o.x = nx; return 'moved'; } if (canStand(s, o.x, ny, pts)) { o.y = ny; return 'moved'; }
  return 'blocked';
}
function wanderPen(s, m, dt, poly) {
  m.ph += dt; m.hop = Math.max(0, (m.hop || 0) - dt); m.moving = false; if (m.heart > 0) m.heart -= dt;
  if (m.st === 'walk') { const r = moveToward(s, m, m.tx, m.ty, 50, dt, null); if (r === 'moved') { m.moving = true; m.flip = m.tx > m.x; } else { m.st = 'idle'; m.t = 1.5 + Math.random() * 2.5; } }
  else { m.t -= dt; if (m.t <= 0) { for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, rr = Math.random() * 40 * s.k, tx = m.x + Math.cos(a) * rr, ty = m.y + Math.sin(a) * rr * 0.6; if (pip([tx / s.k, ty / s.k], poly)) { m.tx = tx; m.ty = ty; m.st = 'walk'; break; } } if (m.st !== 'walk') m.t = 1; } }
}
let hudT = 0;
function update(dt) {
  R.time += dt; if (R.cooldown > 0) R.cooldown -= dt; if (R.flash > 0) R.flash -= dt; if (R.shake > 0) R.shake = Math.max(0, R.shake - dt * 30); if (R.combatT > 0) R.combatT -= dt;
  if (R.hitstop > 0) { R.hitstop -= dt; return; }
  const s = sc(); if (!s) return; const A = s.A, busy = !!(R.ui || R.menu || R.dlg || R.catchG || R.transitioning);
  const bgOK = bgDrawable(s);
  if (!busy && bgOK) { updateDay(dt); updateSurvival(dt); }
  if (R.catchG && R.catchG.stage === 'aim') { const g = R.catchG; g.pos += g.dir * g.speed * dt; if (g.pos > 1) { g.pos = 1; g.dir = -1; } if (g.pos < 0) { g.pos = 0; g.dir = 1; } $('cptr').style.left = (g.pos * 100) + '%'; }
  if (R.catchG) R.catchG.lock -= dt;
  player.atkCd -= dt; player.rollCd -= dt; player.inv -= dt;
  let ix = 0, iy = 0; if (!busy && !R.dying) [ix, iy] = inputVec();
  const mag = Math.hypot(ix, iy);
  if (player.kx || player.ky) { const kx = player.kx * dt, ky = player.ky * dt; slideMove(s, player, kx, ky); player.kx *= Math.pow(0.001, dt); player.ky *= Math.pow(0.001, dt); if (Math.abs(player.kx) + Math.abs(player.ky) < 10) player.kx = player.ky = 0; }
  if (player.rollT > 0 && !busy) {
    player.rollT -= dt; const v = 265 * A * 2.4 * dt; slideMove(s, player, player.rdx * v, player.rdy * v); player.moving = true; player.t += dt * 2;
  } else {
    const speed = 265 * A * spdMul() * (player.atkT > 0 ? 0.35 : 1); player.moving = mag > 0.05 && !busy;
    if (player.moving) {
      const dx = ix * speed * dt, dy = iy * speed * dt;
      slideMove(s, player, dx, dy);
      if (player.atkT <= 0) { player.dirx = ix / mag; player.diry = iy / mag; faceFromDir(); }
      player.t += dt; R.idleT = 0;
      player.dust = (player.dust || 0) - dt; if (player.dust <= 0) { player.dust = 0.12; particles.push({ k: s.def.biome === 'snow' ? 'snowp' : 'dust', x: player.x - player.dirx * 8 + (Math.random() - .5) * 8, y: player.y - 2, vx: -player.dirx * 20, vy: -22, life: 0, max: 0.5, r: 6 + Math.random() * 3 }); }
    } else { player.t += dt * 0.25; R.idleT += dt; }
  }
  if (player.atkT > 0) player.atkT -= dt;
  if (player.throwT > 0) { player.throwT -= dt; if (!player.thrown && THROW_T - player.throwT >= THROW_REL) { player.thrown = true; throwPebble(); } if (player.rollT > 0) { player.throwT = 0; player.thrown = true; } }
  updatePebbles(dt);
  antiStuck(s, dt, mag);
  // companion pet
  const tx = player.x - player.dirx * 60 * A, ty = player.y - player.diry * 34 * A + 6, dxp = tx - pet.x, dyp = ty - pet.y, dp = Math.hypot(dxp, dyp), pdist = Math.hypot(player.x - pet.x, player.y - pet.y);
  if (pdist > 600) { pet.x = player.x; pet.y = player.y; }
  pet.moving = false;
  if (pet.atkT > 0 && G.party >= 0) pet.atkT -= dt;
  if (dp > 14 && !(pet.sleeping && !player.moving) && !(pet.atkT > 0 && G.party < 0)) { const r = moveToward(s, pet, tx, ty, Math.min(320 * A, 60 + dp * 3.2), dt, PFOOT); if (r === 'moved') { pet.moving = true; if (Math.abs(dxp) > 3) pet.flip = dxp < 0; } else if (r === 'blocked' && dp > 180) { pet.x = player.x; pet.y = player.y; } }
  if (pet.moving) { pet.ph += dt * 13; if (pet.sleeping) { pet.sleeping = false; pet.wake = 0.5; } } else pet.ph += dt * 1.8;
  if (pet.wake > 0) pet.wake -= dt; if (!pet.moving && R.idleT > 5 && pdist < 160 && R.combatT <= 0) pet.sleeping = true; if (player.moving) pet.sleeping = false;
  if (!busy && bgOK) {
    updateCompanion(s, dt);
    for (const m of R.mons) updateMon(s, m, dt);
    R.mons = R.mons.filter(m => !(m.dead && m.respawnT > 1e8 && !m.boss) || m === (R.fight && R.fight.boss));
    updateShots(dt);
    if (!R.fight && !R.dying) { for (const m of R.mons) if (m.boss && !m.dead && m.arena && Math.hypot(player.x - m.x, (player.y - m.y) * 1.3) < (m.arena.aggro || 250) * A) { startFight(m.arena); break; } }
    else if (R.fight && !R.dying) { const f = R.fight; if (!inArena(f.a, player.x, player.y, 0, 2.4)) { endFight(false); toast('离开了 ' + f.boss.d.n + ' 的领地，它回去了', 2200); } }
  }
  for (const n of R.npcs) { n.ph += dt; n.moving = false; }
  for (const c of R.penCrits) wanderPen(s, c, dt, SCN.home.def.pen);
  for (const p of particles) { p.life += dt; if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === 'star' || p.k === 'spark') p.vy += 500 * dt; } }
  particles = particles.filter(p => p.life < p.max);
  for (const f of floaters) { f.life += dt; f.y -= (f.dmg ? 60 : 28) * dt; } floaters = floaters.filter(f => f.life < f.max);
  if (!R.transitioning && R.cooldown <= 0 && !R.fight) { const sx = player.x / s.k, sy = player.y / s.k; for (const e of s.def.exits || []) if (e.rect && sx >= e.rect[0] && sx <= e.rect[2] && sy >= e.rect[1] && sy <= e.rect[3]) { go(e.to, e.at); break; } }
  const t = camTarget(), k = Math.min(1, dt * 7); cam.x += (t.x - cam.x) * k; cam.y += (t.y - cam.y) * k;
  hudT -= dt; if (hudT <= 0) { hudT = 0.1; updateHUD(busy); }
}
let quickKey = '';
function updateQuick() {
  if (!has(G.stoneSel)) { const o = STONES.filter(k => has(k)); if (o.length) G.stoneSel = o[0]; }
  const pot = has('potion') ? 'potion' : has('bigpotion') ? 'bigpotion' : 'potion', food = has('onigiri') ? 'onigiri' : has('carrot') ? 'carrot' : has('tea') ? 'tea' : 'onigiri', st = G.stoneSel && ITEMS[G.stoneSel] ? G.stoneSel : 'stone_g';
  const key = food + pot + st; const slots = [[1, food], [2, pot], [3, st]];
  for (const [i, k] of slots) { const b = $('qs' + i), n = G.inv[k] || 0; b.querySelector('b').textContent = n; b.classList.toggle('empty', !n); b.dataset.tip = tipOf(k);
    if (key !== quickKey) { const c = b.querySelector('canvas'), g = c.getContext('2d'); g.clearRect(0, 0, 80, 80); drawIcon(g, k, 40, 40, 76); } }
  quickKey = key;
}
function updateHUD(busy) {
  const mh = maxHp(); G.hp = Math.min(G.hp, mh);
  $('hpF').style.width = (G.hp / mh * 100) + '%'; $('fdF').style.width = G.food + '%'; $('hpN').textContent = Math.ceil(G.hp); $('fdN').textContent = Math.ceil(G.food); $('coinN').textContent = G.coins;
  $('lvN').textContent = 'Lv' + G.lv; const xp = G.xp / xpNeed(G.lv); $('xpF').style.width = (xp * 100) + '%'; $('xpN').textContent = Math.floor(xp * 100) + '%';
  $('stats').classList.toggle('low', G.hp < mh * 0.3 || G.food < 15);
  $('gear').textContent = '⚔' + Math.round(atkPow()) + (defPow() ? ' 🛡' + defPow() : '') + (wType() === 'bow' ? ' 🏹' : '');
  $('questText').textContent = objective(); updateQuick();
  if (R.fight) $('bossF').style.width = Math.max(0, R.fight.boss.hp / R.fight.boss.max * 100) + '%';
  const p = phase(); $('dot').style.left = (p * 100) + '%'; $('fill').style.width = (p * 100) + '%'; $('dot').style.background = p < 0.6 ? '#fff3a0' : p < 0.75 ? '#ffb04a' : '#c9d4ff'; $('dayN').textContent = '第' + G.day + '天';
  const c = !busy && !R.dlg ? candidates()[0] : null, tch = document.body.classList.contains('touch'), pe = $('prompt');
  if (c) { pe.textContent = (tch ? '点「互动」' : '按 E ') + c.label; pe.classList.remove('hidden'); } else pe.classList.add('hidden');
  $('act').classList.toggle('ready', !!c); $('act').textContent = R.catchG ? '抓！' : c ? ({ gather: '拾取', capture: '捕捉', npc: '对话', plot: '菜地', portal: '地图', door: '进门' }[c.kind] || '互动') : '互动';
}

/* ================= drawing ================= */
function shadow(x, y, rx, ry, a) { ctx.fillStyle = 'rgba(30,40,10,' + (a || 0.3) + ')'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }
function txt(t, x, y, size, fill) { ctx.save(); ctx.font = '900 ' + (size || 16) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.fillStyle = fill || '#fff3cf'; ctx.strokeText(t, x, y); ctx.fillText(t, x, y); ctx.restore(); }
function bubble(x, y, t, fill) { ctx.save(); ctx.font = '900 15px ' + FONT; const tw = ctx.measureText(t).width + 22; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = OUT; ctx.fillStyle = fill || '#e8f6ff';
  roundRect(ctx, x - tw / 2, y - 16, tw, 30, 12); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - 7, y + 14); ctx.lineTo(x, y + 24); ctx.lineTo(x + 7, y + 14); ctx.fill(); ctx.stroke(); ctx.fillRect(x - 6, y + 10, 12, 5);
  ctx.fillStyle = OUT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); ctx.restore(); }
function drawStaff(x, y, ang, len) { ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.lineCap = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
  const w = G.equip.weapon; ctx.strokeStyle = w === 'staff4' ? '#c0502a' : w === 'staff3' ? '#8a96a8' : w === 'staff2' ? '#b07a3a' : '#9a6234'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = w === 'staff4' ? '#ff8a3a' : w === 'staff3' ? '#c9d4e0' : w === 'staff2' ? '#e0a050' : '#7a4c2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(len, 0, 7, 0, 7); ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke(); ctx.restore(); }
function atDraw(a, anim, f, x, y, k, flip, filter) {
  const an = a.anims[anim]; if (!an) return false; f = Math.max(0, Math.min(Math.max(an.n - 1, an.blink || 0), f | 0));
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1); if (filter) ctx.filter = filter;
  ctx.drawImage(a.img, f * a.cw, an.row * a.ch, a.cw, a.ch, -a.px * k, -a.py * k, a.cw * k, a.ch * k); ctx.restore(); return true;
}
function idleFrame(an, t, seed) { const f = Math.floor(t * an.fps) % an.n; return an.blink !== undefined && ((t + (seed || 0)) % 3.6) < 0.13 ? an.blink : f; }
function monAtlas(id, vi) { const l = ANIM_ON && MONAT[id]; const n = l && (l[vi || 0] || l[0]); return n && AT[n] ? AT[n] : null; }
function monRel(m) { const a = monAtlas(m.id, m.vi), an = a && a.anims.attack; return an ? (an.releaseFrame !== undefined ? an.releaseFrame : (an.hitFrame || 2)) : 2; }
function monAtk(m, rel, rf) { const a = monAtlas(m.id, m.vi), an = a && a.anims.attack; if (!an) { m.atk = null; return; }
  if (rf === undefined) rf = an.hitFrame !== undefined ? an.hitFrame : 3; if (rel === undefined) rel = rf / an.fps; m.atk = { t: 0, rel, rf, dur: rel + (an.n - rf) / an.fps }; }
function monMouthX(m) { const a = monAtlas(m.id, m.vi); if (!a || !a.mouth) return m.x; const k = m.d.h * AS() / a.refH; return m.x + (a.mouth[0] - a.px) * k * (m.flip ? -1 : 1); }
function drawMonAnim(o, id, vi, h, x, y) { // monster atlases face LEFT like the static art; o.flip = facing right
  const a = monAtlas(id, vi); if (!a) return false; const k = h / a.refH, at = o.atk; let anim = 'idle', f;
  if (at && at.t < at.dur && a.anims.attack) { anim = 'attack'; f = at.t < at.rel ? Math.floor(at.t / at.rel * at.rf) : at.rf + Math.floor((at.t - at.rel) * a.anims.attack.fps); }
  else if (o.st === 'disguise') f = 0;
  else if (o.moving && a.anims.run) { anim = 'run'; f = Math.floor((o.ph || 0) * a.anims.run.fps) % a.anims.run.n; }
  else f = Math.floor((o.ph || 0) * a.anims.idle.fps) % a.anims.idle.n;
  return atDraw(a, anim, f, x, y + 3, k, o.flip, o.flash > 0 ? 'brightness(2.4) saturate(0.3)' : null);
}
function drawGirl() {
  const a = ANIM_ON && AT.player; if (!a) return drawGirlOld();
  const A = AS(), h = 112 * A, k = h / a.refH, rolling = player.rollT > 0, face = player.face;
  shadow(player.x, player.y + 1, 25 * A, 8.5 * A, 0.32);
  if (player.inv > 0 && !rolling && Math.floor(R.time * 18) % 2) ctx.globalAlpha = 0.45;
  let anim, f;
  if (player.throwT > 0 && !rolling) { anim = 'attack_' + face; f = Math.floor((THROW_T - player.throwT) * a.anims[anim].fps); }
  else if (player.moving || rolling) { anim = 'run_' + face; const an = a.anims[anim]; f = Math.floor(player.t * an.fps) % an.n; }
  else { anim = 'idle_' + face; f = idleFrame(a.anims[anim], R.time); }
  if (rolling) { ctx.save(); ctx.translate(player.x, player.y - h * 0.4); ctx.rotate(Math.sin((0.34 - player.rollT) / 0.34 * Math.PI) * 0.5 * (player.rdx >= 0 ? 1 : -1)); atDraw(a, anim, f, 0, h * 0.4 + 3, k, player.flip); ctx.restore(); }
  else atDraw(a, anim, f, player.x, player.y + 3, k, player.flip);
  ctx.globalAlpha = 1;
  if (has('headlamp') && phase() >= 0.7 && sc().def.outdoor) { ctx.save(); ctx.fillStyle = '#fff6b0'; ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(player.x + (player.flip ? 6 : -6) * (face === 'side' ? 1 : 0), player.y - h + 22 * A, 5, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
}
function drawGirlOld() {
  const A = AS(), img = player.face === 'front' ? IM.girlFront : player.face === 'back' ? IM.girlBack : IM.girlSide, h = 112 * A, w = img.width / img.height * h;
  const rolling = player.rollT > 0, bob = player.moving ? -Math.abs(Math.sin(player.t * 11)) * 2 * A : 0, sq = rolling ? 0.22 : 0;
  shadow(player.x, player.y + 1, 25 * A, 8.5 * A, 0.32);
  if (player.inv > 0 && !rolling && Math.floor(R.time * 18) % 2) ctx.globalAlpha = 0.45;
  const atk = player.throwT > 0, k = atk ? 1 - player.throwT / THROW_T : 0;
  ctx.save(); ctx.translate(player.x, player.y + 3 + bob); if (rolling) ctx.rotate(Math.sin((0.34 - player.rollT) / 0.34 * Math.PI) * 0.5 * (player.rdx >= 0 ? 1 : -1));
  else ctx.rotate(atk ? Math.sin(k * Math.PI) * 0.08 * (player.flip ? 1 : -1) : 0);
  ctx.scale((player.flip ? -1 : 1) * (1 + sq * 0.6), 1 - sq); ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore();
  ctx.globalAlpha = 1;
  if (has('headlamp') && phase() >= 0.7 && sc().def.outdoor) { ctx.save(); ctx.fillStyle = '#fff6b0'; ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(player.x + (player.flip ? 6 : -6) * (player.face === 'side' ? 1 : 0), player.y - h + 22 * A + bob, 5, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
}
function drawCrit(o, kind, mode, ph, flip, extra) {
  const sp = CRIT[kind], A = AS(), img = IM[mode === 'sleep' ? sp.sleep : mode === 'walk' ? sp.walk : sp.sit], w = sp.w * A * (mode === 'walk' ? 1.1 : 1), h = img.height / img.width * w;
  let hy = 0, sq = Math.sin(ph * 3) * 0.025;
  if (mode === 'walk') { hy = -Math.abs(Math.sin(ph * 11)) * 10; sq = Math.sin(ph * 22) * 0.05; } else if (extra && extra.hop > 0) { const k = 1 - extra.hop / 0.45; hy = -Math.sin(k * Math.PI) * 18; sq = k < 0.15 || k > 0.85 ? 0.08 : -0.05; }
  if (extra && extra.wake > 0) hy -= Math.sin(extra.wake / 0.5 * Math.PI) * 14;
  shadow(o.x, o.y + 1, w * 0.36 + hy * 0.3, 6.5, 0.3);
  const mirror = mode === 'walk' ? (sp.walkFacesRight ? (flip ? -1 : 1) : (flip ? 1 : -1)) : 1;
  ctx.save(); ctx.translate(o.x, o.y + 3 + hy); ctx.scale(mirror * (1 - sq), 1 + sq); ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore();
  if (mode === 'sleep') zzz(o.x + 14, o.y - h);
  return h;
}
function drawMonImg(img, x, y, h, o) {
  if (!img) return; const w = img.width / img.height * h, mv = o.moving, ph = o.ph || 0;
  const bob = mv ? -Math.abs(Math.sin(ph * 10)) * h * 0.06 : Math.sin(ph * 2.6) * h * 0.012, sq = mv ? Math.sin(ph * 20) * 0.04 : Math.sin(ph * 2.6) * 0.02;
  ctx.save(); ctx.translate(x, y + 3 + bob); if (mv) ctx.rotate(Math.sin(ph * 10) * 0.05); ctx.scale((o.flip ? -1 : 1) * (1 - sq), 1 + sq);
  if (o.flash > 0) ctx.filter = 'brightness(2.4) saturate(0.3)'; ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore(); return w;
}
function zzz(x, y) { const t = R.time * 1.4; for (let i = 0; i < 2; i++) { const k = (t + i * 0.5) % 1; ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = '#fff'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.font = '900 ' + (14 + k * 8) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.strokeText('Z', x + k * 14, y - 4 - k * 22); ctx.fillText('Z', x + k * 14, y - 4 - k * 22); ctx.restore(); } }
function drawPet() {
  if (G.party >= 0 && G.pets[G.party]) { const id = G.pets[G.party].id, A = AS(), h = Math.min(90, MON[id].h * 0.75) * A; shadow(pet.x, pet.y + 1, h * 0.32, 6, 0.3);
    const po = { moving: pet.moving, ph: pet.ph / 13, flip: !pet.flip, flash: 0, atk: pet.atkT > 0 ? { t: 0.5 - pet.atkT, rel: 0.25, rf: 3, dur: 0.5 } : null }; if (drawMonAnim(po, id, 0, h, pet.x, pet.y)) return; drawMonImg(MIMG[id][0], pet.x, pet.y, h, { moving: pet.moving, ph: pet.ph / 5, flip: !pet.flip, flash: 0 }); return; }
  const a = ANIM_ON && AT.pet;
  if (a && !pet.sleeping) { const sp = CRIT.moss, A = AS(); let anim, f; const fr = (fl) => sp.walkFacesRight ? fl : !fl;
    if (pet.atkT > 0) { anim = 'attack_side'; f = Math.floor((PET_ATK - pet.atkT) * a.anims[anim].fps); }
    else if (pet.moving) { anim = 'run_side'; f = Math.floor(pet.ph / 13 * a.anims[anim].fps) % a.anims[anim].n; }
    else { anim = 'idle_front'; f = idleFrame(a.anims[anim], R.time, 1.3); }
    const k = sp.w * A * (anim === 'idle_front' ? 1 : 1.1) / a.refW[anim], flip = anim === 'idle_front' ? false : fr(pet.flip);
    shadow(pet.x, pet.y + 1, sp.w * A * 0.38, 6.5, 0.3);
    atDraw(a, anim, f, pet.x, pet.y + 3 - (pet.wake > 0 ? Math.sin(pet.wake / 0.5 * Math.PI) * 10 : 0), k, flip);
    if (anim === 'attack_side' && a.anims.attack_fx_side) atDraw(a, 'attack_fx_side', f, pet.x, pet.y + 3, k, flip); return; }
  const mode = pet.sleeping ? 'sleep' : pet.moving ? 'walk' : 'sit'; drawCrit(pet, 'moss', mode, pet.ph / 11 * (pet.moving ? 1 : 0) + (pet.moving ? 0 : pet.ph), pet.flip, { wake: pet.wake });
}
function drawMon(m) {
  if (m.dead) return; const A = AS(), h = m.d.h * A; shadow(m.x, m.y + 1, h * 0.33, h * 0.09 + 3, 0.3);
  const w = m.img ? m.img.width / m.img.height * h : h * 0.9; if (!drawMonAnim(m, m.id, m.vi, h, m.x, m.y)) drawMonImg(m.img, m.x, m.y, h, m);
  if (m.shield > 0) { ctx.save(); ctx.globalAlpha = 0.4 + 0.2 * Math.sin(R.time * 12); ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(m.x, m.y - h * 0.45, w * 0.6, h * 0.6, 0, 0, 7); ctx.stroke(); ctx.restore(); }
  if (m.tele > 0 || m.wind > 0) txt('！', m.x, m.y - h - 14, 30, '#ff6b5a');
  if (m.stun > 0 && m.boss) for (let i = 0; i < 3; i++) { const a = R.time * 5 + i * 2.1; txt('★', m.x + Math.cos(a) * 40 * A, m.y - h - 8 + Math.sin(a) * 10, 20, '#ffe27a'); }
  if (m.boss) { const act = m.act; if (act && (act.k === 'charge' || act.k === 'rage') && act.tele > 0) { ctx.save(); ctx.globalAlpha = 0.35 + 0.25 * Math.sin(R.time * 20); ctx.strokeStyle = '#ff3a2a'; ctx.lineWidth = h * 0.35; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(m.x, m.y - 10); ctx.lineTo(m.x + act.dx * 520 * A, m.y - 10 + act.dy * 520 * A); ctx.stroke(); ctx.restore(); } return; }
  if (m.st === 'disguise') return;
  if (m.hp < m.max) { const bw = Math.max(54, w * 0.6), y = m.y - h - 12, cap = capturable(m); ctx.save(); ctx.fillStyle = OUT; roundRect(ctx, m.x - bw / 2 - 3, y - 3, bw + 6, 12, 5); ctx.fill(); ctx.fillStyle = '#5a3a2a'; ctx.fillRect(m.x - bw / 2, y, bw, 6);
    ctx.fillStyle = cap ? '#5ad06a' : '#e5483a'; ctx.fillRect(m.x - bw / 2, y, bw * m.hp / m.max, 6); ctx.restore();
    if (cap) { const near = Math.hypot(m.x - player.x, m.y - player.y) < 160 * A; bubble(m.x, y - 26 + Math.sin(R.time * 5) * 3, near ? '可捕捉 · 按 E' : '可捕捉', '#d8f5b8'); } }
}
function drawPenCrit(c) { const m = MON[c.id], h = Math.min(80, m.h * 0.7); shadow(c.x, c.y + 1, h * 0.3, 6, 0.3); { const cy = c.y - (c.hop > 0 ? Math.sin((1 - c.hop / 0.45) * Math.PI) * 16 : 0); if (!drawMonAnim(c, c.id, 0, h, c.x, cy)) drawMonImg(MIMG[c.id][0], c.x, cy, h, c); }
  if (c.heart > 0) { const k = 1 - c.heart / 2.2; ctx.save(); ctx.globalAlpha = 1 - k * 0.8; txt('♥', c.x + 10, c.y - h - 10 - k * 30, 26, '#ff6b8a'); ctx.restore(); } }
function npcMark(n) { const q = G.q, qc = G.qc || {};
  if (n.id === 'girl') return q.q1 === 'none' ? '!' : (q.q1 === 'active' && (qc.q1k || 0) >= 5 && (qc.q1c || 0) >= 1) ? '?' : '';
  if (n.id === 'chief') return q.q1 === 'done' && q.q2 === 'none' ? '!' : (q.q2 === 'active' && bigDone() >= 3) ? '?' : '';
  if (n.id === 'explorer') return q.qj === 'none' ? '!' : q.qj === 'active' && has('m_jungle_1', 3) ? '?' : '';
  if (n.id === 'granny') return q.qs === 'none' ? '!' : q.qs === 'active' && has('m_snow_1', 3) ? '?' : '';
  if (n.id === 'smith') return q.ql === 'none' ? '!' : q.ql === 'active' && has('m_lava_3', 2) ? '?' : '';
  if (n.id === 'merchant') return '$'; if (n.id === 'blacksmith') return '⚒'; if (n.id === 'innkeeper') return '♨'; return ''; }
function drawNpc(n) {
  const A = AS(), h = n.h * A, a = ANIM_ON && AT[NPCAT[n.img]], flipN = (n.x > player.x) !== (n.img === 'merchant');
  if (a) { const anim = n.moving && a.anims.walk ? 'walk' : a.anims.idle ? 'idle' : 'walk', an = a.anims[anim], f = n.moving ? Math.floor(n.ph * an.fps) % an.n : idleFrame(an, R.time + (n.x % 7), n.x % 3);
    shadow(n.x, n.y + 1, h * 0.2, 9, 0.3); atDraw(a, anim, f, n.x, n.y + 3, h / a.refH, flipN); }
  else { const img = IM[n.img], w = img.width / img.height * h; shadow(n.x, n.y + 1, w * 0.36, 9, 0.3);
    ctx.save(); ctx.translate(n.x, n.y + 3); ctx.scale(flipN ? -1 : 1, 1); ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore(); }
  const mark = npcMark(n);
  if (mark) { const y = n.y - h - 22 + Math.sin(R.time * 5) * 4; ctx.save(); ctx.lineJoin = 'round'; ctx.fillStyle = mark === '$' || mark === '♨' ? '#bfe8ff' : '#ffd23a'; ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(n.x, y, 15, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = OUT; ctx.font = '900 20px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(mark, n.x, y + 1); ctx.restore(); }
  if (Math.hypot(n.x - player.x, n.y - player.y) < 180 * A) txt(n.name, n.x, n.y - h - (mark ? 46 : 10), 15);
}
function drawGather(g) {
  const bob = Math.sin(R.time * 3 + g.x) * 3, near = Math.hypot(g.x - player.x, g.y - player.y) < 90;
  shadow(g.x, g.y + 4, 15, 5, 0.28);
  ctx.save(); ctx.globalAlpha = 0.3 + 0.25 * Math.sin(R.time * 4 + g.x); ctx.fillStyle = { warmherb: '#fff0a0', coolmoss: '#c8fbff', herb: '#d8ffc0' }[g.item] || '#fff'; ctx.beginPath(); ctx.arc(g.x, g.y - 20 + bob, near ? 34 : 26, 0, 7); ctx.fill(); ctx.restore();
  drawIcon(ctx, g.item, g.x, g.y - 22 + bob, near ? 54 : 46);
}
function drawSign(x, y, text) {
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.font = '900 18px ' + FONT; const tw = Math.max(80, ctx.measureText(text).width + 24);
  shadow(0, 2, 22, 7, 0.28); ctx.fillStyle = '#9a6234'; ctx.fillRect(-5, -46, 10, 46); ctx.strokeRect(-5, -46, 10, 46);
  ctx.fillStyle = '#f2b45a'; roundRect(ctx, -tw / 2, -82, tw, 36, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = OUT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, -63); ctx.restore();
}
function drawArch(x, y, label) {
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 4;
  for (const px of [-66, 66]) { shadow(px, 3, 16, 6, 0.3); ctx.fillStyle = '#8a5530'; roundRect(ctx, px - 8, -128, 16, 130, 4); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#a86a3a'; roundRect(ctx, -86, -138, 172, 20, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5aa83a'; for (const [lx, ly] of [[-80, -140], [-58, -146], [60, -146], [82, -140], [-20, -144], [22, -144]]) { ctx.beginPath(); ctx.ellipse(lx, ly, 11, 8, 0.4, 0, 7); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#f2b45a'; roundRect(ctx, -52, -122, 104, 34, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = OUT; ctx.font = '900 18px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label || '出发 ↓', 0, -104); ctx.restore();
}
// waystone: a carved stele + rune pad; sized from portalBox so it also covers the old reference figure in the art
function drawPortal(e) {
  const s = sc(), b = e.box ? e.box.map(v => v * s.k) : [e.x - 60, e.y - 200, e.x + 60, e.y], bw = b[2] - b[0], bh = b[3] - b[1], cx = (b[0] + b[2]) / 2, base = b[3];
  ctx.save(); ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 5;
  ctx.fillStyle = '#b8b0a0'; ctx.beginPath(); ctx.ellipse(cx, base - bh * 0.06, bw * 0.62, bw * 0.24, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,220,255,' + (0.55 + 0.35 * Math.sin(R.time * 3)) + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(cx, base - bh * 0.06, bw * 0.48, bw * 0.17, 0, 0, 7); ctx.stroke();
  const sw = bw * 0.56, sh = bh * 0.9, top = base - bh * 0.06 - sh; ctx.strokeStyle = OUT; ctx.lineWidth = 5;
  ctx.fillStyle = '#9a9488'; ctx.beginPath(); ctx.moveTo(cx - sw / 2, base - bh * 0.08); ctx.lineTo(cx - sw / 2, top + sw * 0.35); ctx.quadraticCurveTo(cx, top - sw * 0.15, cx + sw / 2, top + sw * 0.35); ctx.lineTo(cx + sw / 2, base - bh * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b8b0a0'; ctx.fillRect(cx - sw / 2 + 6, top + sw * 0.4, sw * 0.18, sh * 0.6);
  const gy = top + sh * 0.32, g = sw * 0.22; ctx.fillStyle = '#5ad0ff'; ctx.beginPath(); ctx.moveTo(cx, gy - g); ctx.lineTo(cx + g * 0.8, gy); ctx.lineTo(cx, gy + g); ctx.lineTo(cx - g * 0.8, gy); ctx.closePath(); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
  ctx.globalAlpha = 0.35 + 0.3 * Math.sin(R.time * 3); ctx.fillStyle = '#c8f4ff'; ctx.beginPath(); ctx.arc(cx, gy, g * 1.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = OUT; ctx.font = '900 ' + Math.round(sw * 0.16) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('启程', cx, top + sh * 0.66); ctx.restore();
  if (Math.hypot(cx - player.x, base - player.y) < 220 * AS()) bubble(cx, top - 24, '启程石台 · E 打开地图', '#e8f6ff');
}
function drawArenaFloor(e) {
  const s = sc(), a = e.a, x = a.c[0] * s.k, y = a.c[1] * s.k, rx = a.r[0] * s.k, ry = a.r[1] * s.k, done = G.bossDone[a.id], live = R.fight && R.fight.a === a, L = live ? LOCK : 1;
  ctx.save(); ctx.lineWidth = live ? 8 : 4; ctx.setLineDash(live ? [] : [16, 12]);
  ctx.strokeStyle = live ? 'rgba(255,90,60,' + (0.6 + 0.3 * Math.sin(R.time * 6)) + ')' : done ? 'rgba(120,220,120,.5)' : 'rgba(255,200,80,' + (0.45 + 0.2 * Math.sin(R.time * 3)) + ')';
  ctx.beginPath(); ctx.ellipse(x, y, rx * L, ry * L, 0, 0, 7); ctx.stroke(); ctx.restore();
}
function drawArenaLabel(e) { const s = sc(), a = e.a, x = a.c[0] * s.k, y = a.c[1] * s.k; if (R.fight) return; if (Math.hypot(x - player.x, y - player.y) > 900) return;
  bubble(x, y - a.r[1] * s.k - 20, G.bossDone[a.id] ? '✓ 已击败 ' + MON[a.boss].n : '⚔ ' + (a.kind === 'big' ? '大BOSS' : '小BOSS') + ' · 进入圈内开战', G.bossDone[a.id] ? '#d8f5b8' : '#ffd6c2'); }
function drawBarrier() { const f = R.fight; if (!f) return; const s = sc(), a = f.a, x = a.c[0] * s.k, y = a.c[1] * s.k, rx = a.r[0] * s.k * LOCK, ry = a.r[1] * s.k * LOCK;
  ctx.save(); ctx.globalAlpha = 0.18 + 0.08 * Math.sin(R.time * 4); ctx.fillStyle = '#ff7a5a'; for (let i = 0; i < 28; i++) { const an = i / 28 * 6.283 + R.time * 0.3; const px = x + Math.cos(an) * rx, py = y + Math.sin(an) * ry; ctx.fillRect(px - 3, py - 60, 6, 60); } ctx.restore(); }
function drawAoes() { for (const e of R.aoes) { if (e.t < 0) continue; const k = clamp(e.t / e.max, 0, 1); ctx.save();
  if (!e.done) { ctx.fillStyle = 'rgba(255,60,40,' + (0.12 + 0.2 * k) + ')'; ctx.strokeStyle = 'rgba(255,60,40,.85)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r, e.r * 0.55, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,60,40,.35)'; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * k, e.r * 0.55 * k, 0, 0, 7); ctx.fill(); }
  else { ctx.globalAlpha = 1 - (e.t - e.max) / 0.25; ctx.fillStyle = '#fff0c0'; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * 1.05, e.r * 0.6, 0, 0, 7); ctx.fill(); }
  ctx.restore(); } }
function drawShots() { for (const p of R.shots) { ctx.save(); ctx.fillStyle = p.col; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.35, 0, 7); ctx.fill(); ctx.restore(); } }
function drawIcePath(s) { for (const p of s.def.planks || []) { const ice = p.style === 'ice'; ctx.save(); ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(p.a[0] * s.k, p.a[1] * s.k); ctx.lineTo(p.b[0] * s.k, p.b[1] * s.k);
  ctx.strokeStyle = OUT; ctx.lineWidth = p.w * s.k + 8; ctx.stroke(); ctx.strokeStyle = ice ? '#e6f8ff' : '#8a7d6a'; ctx.lineWidth = p.w * s.k; ctx.stroke();
  ctx.strokeStyle = ice ? 'rgba(140,200,230,.8)' : 'rgba(43,26,16,.55)'; ctx.lineWidth = 3; ctx.setLineDash([p.w * s.k * 0.3, p.w * s.k * 0.12]); ctx.lineWidth = p.w * s.k * 0.92; ctx.globalAlpha = 0.35; ctx.stroke(); ctx.restore(); } }
function drawPlot(e) {
  const p = G.plots[e.i], near = Math.hypot(e.x - player.x, e.y - player.y) < 150; ctx.save(); ctx.translate(e.x, e.y); ctx.lineJoin = 'round';
  const dia = (sx, sy) => { ctx.beginPath(); ctx.moveTo(-sx, 0); ctx.lineTo(0, -sy); ctx.lineTo(sx, 0); ctx.lineTo(0, sy); ctx.closePath(); };
  dia(126, 63); ctx.fillStyle = '#6e4326'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = OUT; ctx.stroke();
  dia(112, 55); ctx.fillStyle = p ? '#5a3418' : '#7a4c2a'; ctx.fill();
  if (near && !p) { ctx.setLineDash([10, 8]); ctx.lineWidth = 4; ctx.strokeStyle = '#ffe27a'; dia(118, 59); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
}
function drawCrop(e) {
  const p = G.plots[e.i]; if (!p) return; const k = clamp((Date.now() - p.t0) / 1000 / GROW, 0, 1);
  ctx.save(); ctx.translate(e.x, e.y + 4); ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
  if (k < 1) { const s = 0.5 + k * 0.7; for (const [dx, dy] of [[-48, 0], [0, -22], [0, 22], [48, 0]]) { ctx.save(); ctx.translate(dx, dy); ctx.scale(s, s); ctx.fillStyle = p.crop === 'rice' ? '#9ccf4a' : '#4fae3a';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-16, -14, -12, -26); ctx.quadraticCurveTo(-2, -16, 0, 0); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(16, -16, 12, -30); ctx.quadraticCurveTo(2, -18, 0, 0); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.restore(); const bw = 60; ctx.save(); ctx.fillStyle = '#fff3cf'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; roundRect(ctx, e.x - bw / 2, e.y - 62, bw, 10, 5); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#7ccf5a'; ctx.fillRect(e.x - bw / 2 + 2, e.y - 60, (bw - 4) * k, 6); ctx.restore(); return; }
  ctx.restore(); const bob = Math.sin(R.time * 4 + e.i) * 3; for (const [dx, dy] of [[-46, 0], [0, -20], [46, 0], [0, 22]]) drawIcon(ctx, p.crop, e.x + dx, e.y - 22 + dy + bob, 50); txt('可收获！', e.x, e.y - 62 + bob, 14, '#ffe27a');
}
function drawParticles() {
  for (const p of particles) { const k = p.life / p.max; ctx.save();
    if (p.k === 'dust' || p.k === 'snowp') { ctx.globalAlpha = 0.9 * (1 - k); ctx.fillStyle = p.k === 'snowp' ? '#ffffff' : '#fff4d4'; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.7 + k * 1.2), 0, 7); ctx.fill(); ctx.stroke(); }
    else if (p.k === 'star') { ctx.globalAlpha = 1 - k; ctx.fillStyle = p.col || '#ffe27a'; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? p.r * 0.45 : p.r, a = i * Math.PI / 4; ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (p.k === 'spark') { ctx.globalAlpha = 1 - k; ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, 7); ctx.fill(); }
    else if (p.k === 'zap') { ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#9af0ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo((p.x + p.tx) / 2 + rnd(-10, 10), (p.y + p.ty) / 2 - 20); ctx.lineTo(p.tx, p.ty); ctx.stroke(); }
    else if (p.k === 'puff') { const a = ANIM_ON && AT.proj, s2 = 112 * AS() / 250 * 1.25; if (a && a.puff) { const r = a.puff[Math.min(a.puff.length - 1, Math.floor(k * a.puff.length))]; ctx.drawImage(a.img, r[0], r[1], r[2], r[3], p.x - r[2] * s2 / 2, p.y - r[3] * s2 / 2, r[2] * s2, r[3] * s2); }
      else { ctx.globalAlpha = 1 - k; ctx.fillStyle = '#efe6d2'; ctx.beginPath(); ctx.arc(p.x, p.y, (8 + k * 14) * AS(), 0, 7); ctx.fill(); } }
    else if (p.k === 'stone') { const x = p.x + (p.tx - p.x) * k, y = p.y + (p.ty - p.y) * k - Math.sin(k * Math.PI) * 90; stoneShape(ctx, x, y, 34, p.gem); }
    else if (p.k === 'ring') { ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#fff'; ctx.lineWidth = 6 * (1 - k) + 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + k * 60, 0, 7); ctx.stroke(); }
    ctx.restore(); }
  for (const f of floaters) { const k = f.life / f.max; ctx.save(); ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; txt(f.text, f.x, f.y, f.big ? 30 : f.dmg ? 24 : 20, f.col || '#fff3a0'); ctx.restore(); }
}
function drawBubbles() {
  bubbleRects = []; const s = sc();
  for (const l of s.def.landmarks || []) { const c = P(s, l.c), b = P(s, l.b), d = Math.hypot(c.x - player.x, c.y - player.y); if (d >= l.r * s.k || R.ui) continue;
    const y = b.y + Math.sin(R.time * 4) * 4; bubble(b.x, y, l.title, '#fffdf0'); const sx = (b.x - cam.x) * zoom, sy = (y - 20 - cam.y) * zoom; bubbleRects.push({ lm: l, x: sx - 60 * zoom, y: sy, w: 120 * zoom, h: 50 * zoom }); }
}
let dk = null;
function drawLighting() {
  const s = sc(), p = phase(), cw = canvas.width, ch = canvas.height, out = s.def.outdoor, A = s.A;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (p > 0.5 && p < 0.8) { const k = p < 0.66 ? (p - 0.5) / 0.16 : 1 - (p - 0.66) / 0.14 * 0.4; ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.45 * clamp(k, 0, 1); ctx.fillStyle = 'rgb(255,170,110)'; ctx.fillRect(0, 0, cw, ch); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  if (s.def.biome === 'lava') { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.1; ctx.fillStyle = '#ff7040'; ctx.fillRect(0, 0, cw, ch); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  if (p >= 0.7) {
    const k = clamp((p - 0.7) / 0.07, 0, 1), alpha = (out ? (s.def.safe ? 0.7 : 0.9) : 0.62) * k;
    if (!dk || dk.width !== cw || dk.height !== ch) { dk = document.createElement('canvas'); dk.width = cw; dk.height = ch; }
    const g = dk.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cw, ch); g.fillStyle = 'rgba(6,8,28,' + alpha + ')'; g.fillRect(0, 0, cw, ch);
    g.globalCompositeOperation = 'destination-out'; const z = zoom * DPR, toS = (x, y) => [(x - cam.x) * z, (y - cam.y) * z];
    const hole = (x, y, r) => { const [sx, sy] = toS(x, y), gr = g.createRadialGradient(sx, sy, r * z * 0.35, sx, sy, r * z); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, r * z, 0, 7); g.fill(); };
    const lamp = has('headlamp') && out;
    hole(player.x, player.y - 50 * A, (lamp ? 200 : 130) * A);
    if (lamp) { const [sx, sy] = toS(player.x, player.y - 60 * A), a = Math.atan2(player.diry || 1, player.dirx || 0), L = 540 * z * A, sp = 0.5;
      const gr = g.createRadialGradient(sx, sy, 20 * z, sx, sy, L); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.7, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(sx, sy); g.arc(sx, sy, L, a - sp, a + sp); g.closePath(); g.fill(); }
    for (const e of R.extras) if (e.kind === 'portal') hole(e.x, e.y - 100, 220);
    if (R.scene === 'home') { hole(537 * s.k, 375 * s.k, 210); hole(330 * s.k, 300 * s.k, 260); }
    ctx.drawImage(dk, 0, 0);
  }
  if (R.flash > 0) { ctx.globalAlpha = R.flash * 1.4; ctx.fillStyle = 'rgba(255,60,30,.5)'; ctx.fillRect(0, 0, cw, ch); }
  ctx.restore();
}
function drawBgMissing(s) { // never silently blank: show a notice + retry
  const el = document.getElementById('bgload'); if (el && R.scene === s.key) { const st = bgState[s.key]; if (!st || st.status !== 'loading') { el.classList.remove('hidden'); if (!st || st.status === 'fail') { el.innerHTML = '地图背景加载失败 <button id="bgRetry">点此重试</button>'; const b = document.getElementById('bgRetry'); if (b && !b._on) { b._on = 1; b.onclick = () => { bgState[s.key] = null; if (s.bg && s.bg.failed) s.bg = null; ensureBg(s.key).catch(() => {}); }; } } } }
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#9fc8c0'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!R.started || !sc()) { const hb = SCN.home && SCN.home.bg; if (hb) { const hw = hb.tiled ? hb.w : hb.width, hh = hb.tiled ? hb.h : hb.height; const s2 = Math.max(canvas.width / hw, canvas.height / hh); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate((canvas.width - hw * s2) / 2, (canvas.height - hh * s2) / 2); ctx.scale(s2, s2);
      if (!hb.tiled) ctx.drawImage(hb, 0, 0); else { if (hb.low && !(hb.complete && hb.tiles.length)) ctx.drawImage(hb.low, 0, 0, hw, hh); const list = hb.complete && hb.tiles.length ? hb.tiles : hb.tiles; for (const t of list) ctx.drawImage(t.im, t.x, t.y, t.w + 0.6, t.h + 0.6); if (!hb.low && !hb.tiles.length && hb.single) ctx.drawImage(hb.single, 0, 0); }
      ctx.restore(); } return; }
  const s = sc(), k = DPR * zoom, shx = R.shake ? rnd(-R.shake, R.shake) : 0, shy = R.shake ? rnd(-R.shake, R.shake) : 0;
  ctx.setTransform(k, 0, 0, k, (-cam.x + shx) * k, (-cam.y + shy) * k); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (!drawBg(s)) drawBgMissing(s);
  if (Q.get('debug') === '1') { if (!s.dbg) { const c = document.createElement('canvas'); c.width = s.mask.w; c.height = s.mask.h; const g = c.getContext('2d'), id = g.createImageData(c.width, c.height); for (let i = 0; i < s.mask.d.length; i++) { if (!s.mask.d[i]) { id.data[i * 4] = 255; id.data[i * 4 + 3] = 110; } } g.putImageData(id, 0, 0); s.dbg = c; } ctx.drawImage(s.dbg, 0, 0, s.ww, s.wh);
    ctx.save(); ctx.strokeStyle = '#00f'; ctx.lineWidth = 3; for (const z of s.def.zones || []) { ctx.beginPath(); ctx.ellipse(z.x * s.k, z.y * s.k, z.r * s.k, z.r * s.k * 0.6, 0, 0, 7); ctx.stroke(); } ctx.restore(); }
  drawIcePath(s);
  for (const e of R.extras) { if (e.kind === 'plot') drawPlot(e); }
  drawAoes();
  const ents = [];
  for (const g of R.gath) if (gathVisible(g)) ents.push({ y: g.y, f: () => drawGather(g) });
  for (const m of R.mons) if (!m.dead) ents.push({ y: m.y, f: () => drawMon(m) });
  for (const c of R.penCrits) ents.push({ y: c.y, f: () => drawPenCrit(c) });
  for (const n of R.npcs) ents.push({ y: n.y, f: () => drawNpc(n) });
  for (const e of R.extras) { if (e.kind === 'portal') ents.push({ y: e.y, f: () => drawPortal(e) }); else if (e.kind === 'plot') ents.push({ y: e.y + 10, f: () => drawCrop(e) }); else if (e.kind === 'arena') ents.push({ y: e.y - 1e4, f: () => drawArenaLabel(e) }); }
  for (const g of s.def.signs || []) ents.push({ y: g.y * s.k, f: () => drawSign(g.x * s.k, g.y * s.k, g.text) });
  if (s.def.arch) ents.push({ y: s.def.arch[1] * s.k, f: () => drawArch(s.def.arch[0] * s.k, s.def.arch[1] * s.k, s.def.archText) });
  ents.push({ y: player.y, f: drawGirl }); ents.push({ y: pet.y, f: drawPet });
  for (const f of s.fg) ents.push({ y: f.base, f: () => { const behind = player.y < f.base && player.x > f.x - 20 && player.x < f.x + f.w + 20 && player.y > f.y; ctx.globalAlpha = behind ? 0.55 : 1; ctx.drawImage(f.im, f.x, f.y, f.w, f.h); ctx.globalAlpha = 1; } });
  ents.sort((a, b) => a.y - b.y); for (const e of ents) e.f();
  drawShots(); drawPebbles(); drawParticles(); drawLighting(); ctx.setTransform(k, 0, 0, k, -cam.x * k, -cam.y * k); drawBubbles();
}

/* ================= loop & boot ================= */
const STEP = 1 / 60; let last = 0, acc = 0;
function frame(t) { let dt = (t - last) / 1000; last = t; if (!(dt > 0)) dt = STEP; dt = Math.min(dt, 0.25); acc += dt; let n = 0; try { while (acc >= STEP && n < 8) { if (R.started) update(STEP); acc -= STEP; n++; } if (n >= 8) acc = 0; render(); } catch (e) { acc = 0; frameErr(e); } requestAnimationFrame(frame); }
async function start(fresh) {
  if (R.started || R.booting || !Object.keys(SCN).length) return; R.booting = true;
  try {
  audioInit(); document.body.classList.add('playing'); G = fresh ? newGame() : (loadSave() || newGame()); G.qc = G.qc || {}; R.started = true; $('title').classList.add('hidden'); closeSettings();
  if (!SCN[G.scene]) G.scene = 'home'; const s = SCN[G.scene]; await Promise.all([ensureBg(G.scene), monsReady(s.def.region)]);
  setScene(G.scene, 'start', spawnSavedPos()); R.duskShown = phase() >= 0.66;
  setTimeout(homeHD, 1500); monsReady('grass').catch(() => {}); if (fresh) { saveGame(true); setTimeout(() => toast('欢迎回家！走出南边的拱门，去草原找小花吧', 3000), 500); } else toast('继续冒险 · 第 ' + G.day + ' 天', 2000);
  } catch (e) { console.error(e); R.started = false; document.body.classList.remove('playing'); $('title').classList.remove('hidden'); const el = $('loadMsg'); el.textContent = '进入游戏失败：' + e.message + ' '; const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = '点此重试'; b.onclick = () => { el.textContent = ''; start(fresh); }; el.appendChild(b); }
  finally { R.booting = false; }
}
on('contBtn', 'click', () => start(false)); on('newBtn', 'click', () => start(true)); $('newBtn').disabled = true; $('contBtn').disabled = true;
loadAll().then(() => {
  $('coinIc').src = iconCanvas('coin', 22).toDataURL(); $('loadMsg').textContent = ''; $('newBtn').disabled = false;
  $('contBtn').disabled = !loadSave(); if (!loadSave()) $('contBtn').textContent = '继续（无存档）';
  if (Q.get('autostart') === '1') start(Q.get('continue') !== '1');
  requestAnimationFrame(frame);
  window.game = { get G() { return G; }, get anim() { return { on: ANIM_ON, at: Object.keys(AT) }; }, R, player, pet, cam, SCN, ITEMS, MON, setScene, go, ensureBg, interact, candidates, talk, collect, catchStart, catchTry, catchEnd, catchSelect, eat, quickEat, quickPotion, cycleStone, faint, saveGame, loadSave, start,
    phase, advanceDlg, endDlg, openPanel, closePanel, renderPanel, toggleMap, cottageMenu, penMenu, plotAct, closeMenu, closeCard, chapterDone, chapterShow, chapterTick, give, attack, roll, damageMon, killMon, startFight, endFight, gainXp, update, render,
    walkable: (x, y) => walkable(sc(), x, y), openShop, closeShop, SH, WD, SA, watchdog, unstick, antiStuck, reachReport, slideTest: (dx, dy) => slideMove(sc(), player, dx, dy), eqSum, critC, spdMul, rangeMul, wType, bounties, loadShopArt, equipItem, atkPow: () => atkPow(), defPow: () => defPow(), maxHp: () => maxHp(), canStand: (x, y) => canStand(sc(), x, y, FOOT), objective, questList };
}).catch(e => { BOOT.on = false; const el = $('loadMsg'); el.textContent = '加载失败：' + e.message + ' '; const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = '点此重试'; b.onclick = () => location.reload(); el.appendChild(b); console.error(e); });
})();
