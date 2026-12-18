// «تفاداها»: لعبة حركة بكاميرا الموبايل. تطلع مربعات ✖ وبالصفر تنلقط صورة:
// اللي جسمه ما لمس ولا ✖ ياخذ 100 نقطة. كشف الجسم بـMediaPipe ويشتغل بس بالجهاز.
import { FilesetResolver, PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';

const { sfx, shuffle } = window.ST;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308'];
const COLOR_RGB = [[239, 68, 68], [59, 130, 246], [34, 197, 94], [234, 179, 8]];
const SPEED = { slow: 1400, normal: 1000, fast: 700 };
const HIT_PENALTY = 35;            // كل ✖ يلمسه اللاعب ينقص هلگد من الـ100
const COVER_HIT = 0.06;            // إذا الجسم غطى 6% من المربع يحسب لمسة
const KEY_POINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

const S = {
  settings: { players: 2, rounds: 8, speed: 'normal', cam: 'user' },
  names: ['', '', '', ''],
  players: [], round: 0, phase: 'setup', paused: false,
  boxes: [], boxesAt: 0, mirror: true,
  live: [],                        // أجسام الكاميرا الحالية (مرتبة حسب اللاعب)
  handsSince: 0, winner: -1, confetti: [],
};
window.__DODGE = S;
try { Object.assign(S.settings, JSON.parse(localStorage.getItem('st-dodge') || '{}').settings || {}); } catch (e) { /* ignore */ }
try { S.names = JSON.parse(localStorage.getItem('st-dodge') || '{}').names || S.names; } catch (e) { /* ignore */ }
const save = () => { try { localStorage.setItem('st-dodge', JSON.stringify({ settings: S.settings, names: S.names })); } catch (e) { /* ignore */ } };
const nameOf = i => (S.names[i] || '').trim() || 'اللاعب ' + (i + 1);

// ---------- التنقل ----------
function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
$$('[data-go]').forEach(b => b.addEventListener('click', () => { sfx.click(); show(b.dataset.go); }));
$('#btn-start').addEventListener('click', () => { sfx.unlock(); sfx.click(); renderSetup(); show('d-setup'); loadModel().catch(() => {}); });

let toastTimer;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
function setMuteIcon() { $('#btn-mute').textContent = sfx.muted ? '🔇' : '🔊'; }
setMuteIcon();
$('#btn-mute').addEventListener('click', () => { sfx.unlock(); sfx.setMuted(!sfx.muted); setMuteIcon(); });

// ---------- الإعدادات ----------
function markSeg(seg, v) { seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(v))); }
function renderSetup() {
  markSeg($('#seg-players'), S.settings.players);
  $$('.seg[data-key]').forEach(seg => markSeg(seg, S.settings[seg.dataset.key]));
  const box = $('#d-names');
  box.innerHTML = '';
  for (let i = 0; i < S.settings.players; i++) {
    const l = document.createElement('label');
    l.className = 'team-input';
    const chip = document.createElement('span');
    chip.className = 'chip d-chip';
    chip.style.setProperty('--pc', COLORS[i]);
    chip.textContent = ['🔴', '🔵', '🟢', '🟡'][i] + ' ' + (S.settings.players > 1 ? posLabel(i) : 'اللاعب');
    const inp = document.createElement('input');
    inp.maxLength = 14; inp.placeholder = 'اللاعب ' + (i + 1); inp.value = S.names[i] || '';
    inp.addEventListener('input', () => { S.names[i] = inp.value; });
    l.append(chip, inp);
    box.appendChild(l);
  }
}
// مكان كل لاعب بالشاشة (من يسار الشاشة لليمين)
function posLabel(i) {
  const n = S.settings.players;
  if (n === 2) return ['عاليسار', 'عاليمين'][i];
  if (n === 3) return ['عاليسار', 'بالنص', 'عاليمين'][i];
  return ['أقصى اليسار', 'يسار النص', 'يمين النص', 'أقصى اليمين'][i];
}
$('#seg-players').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  sfx.click(); S.settings.players = +b.dataset.v; renderSetup();
}));
$$('.seg[data-key]').forEach(seg => seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  sfx.click(); S.settings[seg.dataset.key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; markSeg(seg, b.dataset.v);
})));
$('#btn-setup-next').addEventListener('click', startCamera);

// ---------- كاشف الجسم ----------
let landmarker = null, loading = null, lastTs = 0;
function loadModel() {
  if (landmarker) return Promise.resolve(landmarker);
  if (loading) return loading;
  $('#d-load-note').textContent = 'جاري تجهيز كاشف الجسم… (أول مرة ياخذ كم ثانية)';
  loading = (async () => {
    const base = new URL('vendor/mediapipe/', location.href).href;
    const fs = await FilesetResolver.forVisionTasks(base + 'wasm');
    const opts = delegate => ({
      baseOptions: { modelAssetPath: base + 'pose_landmarker_lite.task', delegate },
      runningMode: 'VIDEO', numPoses: 4, outputSegmentationMasks: true,
      minPoseDetectionConfidence: 0.35, minPosePresenceConfidence: 0.35, minTrackingConfidence: 0.35,
    });
    try { landmarker = await PoseLandmarker.createFromOptions(fs, opts('GPU')); }
    catch (e) { landmarker = await PoseLandmarker.createFromOptions(fs, opts('CPU')); }
    $('#d-load-note').textContent = 'كاشف الجسم جاهز ✓';
    return landmarker;
  })().catch(e => {
    loading = null;
    $('#d-load-note').textContent = 'ما گدرت أحمّل كاشف الجسم 😕 جرّب تحدّث الصفحة';
    throw e;
  });
  return loading;
}
function detect(cb) {
  const v = $('#cam');
  if (!landmarker || v.readyState < 2) return false;
  let ts = performance.now();
  if (ts <= lastTs) ts = lastTs + 1;
  lastTs = ts;
  landmarker.detectForVideo(v, ts, cb);
  return true;
}

// ---------- الكاميرا ----------
let stream = null, wakeLock = null;
async function startCamera() {
  sfx.unlock(); sfx.click(); save();
  const btn = $('#btn-setup-next');
  btn.disabled = true; btn.textContent = 'لحظة…';
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
    if (stream) stream.getTracks().forEach(t => t.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: S.settings.cam, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      if (e && e.name === 'NotAllowedError') throw e;
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });   // أي كاميرا موجودة
    }
    const v = $('#cam');
    v.srcObject = stream;
    await v.play();
    await new Promise(r => (v.videoWidth ? r() : v.addEventListener('loadedmetadata', r, { once: true })));
    await loadModel();
    S.mirror = S.settings.cam === 'user';
    try { await document.documentElement.requestFullscreen(); } catch (e) { /* ignore */ }
    try { await screen.orientation.lock('landscape'); } catch (e) { /* ignore */ }
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
    show('d-game');
    resize();
    newGame();
    loop();
  } catch (e) {
    console.warn(e);
    toast(e && e.name === 'NotAllowedError' ? 'لازم تسمح للكاميرا حتى نلعب 📷' : 'ما گدرت أشغّل الكاميرا 😕', 3500);
  } finally {
    btn.disabled = false; btn.textContent = 'شغّل الكاميرا';
  }
}
function stopCamera() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* ignore */ }
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && stream && !wakeLock) {
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
  }
});

// ---------- الرسم ----------
const view = $('#view'), ctx = view.getContext('2d');
const shotCv = $('#shot-cv'), shotCtx = shotCv.getContext('2d');
let W = 1280, H = 720;
function resize() {
  const v = $('#cam');
  W = v.videoWidth || 1280; H = v.videoHeight || 720;
  view.width = shotCv.width = W; view.height = shotCv.height = H;
  const st = $('#stage').getBoundingClientRect();
  const scale = Math.min(st.width / W, st.height / H);
  const cw = Math.round(W * scale), ch = Math.round(H * scale);
  for (const el of [view, $('#shot')]) { el.style.width = cw + 'px'; el.style.height = ch + 'px'; }
}
window.addEventListener('resize', () => { if (S.phase !== 'setup') resize(); });

function drawVideo(c, g) {
  const v = $('#cam');
  g.save();
  if (S.mirror) { g.translate(W, 0); g.scale(-1, 1); }
  g.drawImage(v, 0, 0, W, H);
  g.restore();
  void c;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
// مربع ✖ (hit: لمسه أحد، safe: محد لمسه)
function drawBox(g, b, k = 1, state = '') {
  const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
  g.save();
  g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2);
  const r = Math.min(w, h) * 0.12;
  roundRect(g, 0, 0, w, h, r);
  g.fillStyle = state === 'hit' ? 'rgba(239,68,68,.78)' : state === 'safe' ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.32)';
  g.fill();
  const lw = Math.max(4, Math.min(w, h) * 0.07);
  g.lineWidth = lw; g.strokeStyle = state === 'hit' ? '#fff' : '#facc15';
  g.stroke();
  if (state !== 'hit') { g.setLineDash([lw * 1.4, lw * 1.4]); g.strokeStyle = '#111827'; g.stroke(); g.setLineDash([]); }
  const p = Math.min(w, h) * 0.24;
  g.lineCap = 'round'; g.lineWidth = Math.min(w, h) * 0.13;
  g.strokeStyle = state === 'hit' ? '#fff' : state === 'safe' ? 'rgba(236,72,153,.45)' : '#ec4899';
  g.beginPath(); g.moveTo(p, p); g.lineTo(w - p, h - p); g.moveTo(w - p, p); g.lineTo(p, h - p); g.stroke();
  g.restore();
}
function label(g, text, x, y, color, size = H * 0.045) {
  g.save();
  g.font = `800 ${size}px Cairo, system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + size * 0.9, h = size * 1.45;
  roundRect(g, x - w / 2, y - h / 2, w, h, h / 2);
  g.fillStyle = color; g.fill();
  g.lineWidth = size * 0.12; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.fillText(text, x, y + size * 0.05);
  g.restore();
}

// نقاط الجسم بإحداثيات الشاشة (بعد المراية)
const toScreen = p => ({ x: S.mirror ? 1 - p.x : p.x, y: p.y, v: p.visibility == null ? 1 : p.visibility });
function bodyInfo(lms) {
  const pts = lms.map(toScreen);
  const seen = pts.filter(p => p.v > 0.4);
  const xs = (seen.length ? seen : pts).map(p => p.x), ys = (seen.length ? seen : pts).map(p => p.y);
  const hips = [pts[23], pts[24]].filter(p => p.v > 0.3);
  const cx = hips.length ? hips.reduce((s, p) => s + p.x, 0) / hips.length : (Math.min(...xs) + Math.max(...xs)) / 2;
  const head = pts.slice(0, 11).filter(p => p.v > 0.3);
  return {
    pts, cx,
    top: head.length ? Math.min(...head.map(p => p.y)) : Math.min(...ys),
    headX: head.length ? head.reduce((s, p) => s + p.x, 0) / head.length : cx,
    bottom: Math.max(...ys), size: Math.max(...ys) - Math.min(...ys),
  };
}
// نوزع الأجسام على اللاعبين: كل لاعب إله مكان (من اليسار لليمين)
function assign(bodies) {
  const n = S.settings.players;
  let list = bodies.map((b, i) => ({ b, i }));
  if (list.length > n) list = list.sort((a, c) => c.b.size - a.b.size).slice(0, n);
  list.sort((a, c) => a.b.cx - c.b.cx);
  const out = new Array(n).fill(null);
  if (list.length === n) { list.forEach((it, k) => { out[k] = it; }); return out; }
  // أقل من العدد: كل جسم ياخذ أقرب مكان إله بالترتيب
  const slots = [...Array(n).keys()].map(k => (k + 0.5) / n);
  let best = null, bestCost = Infinity;
  (function pick(k, used, acc, cost) {
    if (cost >= bestCost) return;
    if (k === list.length) { best = acc.slice(); bestCost = cost; return; }
    for (let s = 0; s < n; s++) {
      if (used & (1 << s)) continue;
      if (acc.length && s < acc[acc.length - 1]) continue;   // نحافظ على الترتيب
      acc.push(s); pick(k + 1, used | (1 << s), acc, cost + Math.abs(list[k].b.cx - slots[s])); acc.pop();
    }
  })(0, 0, [], 0);
  (best || []).forEach((s, k) => { out[s] = list[k]; });
  return out;
}

// ---------- الحلقة ----------
let lastDetect = 0, raf = 0;
function loop() {
  cancelAnimationFrame(raf);
  const tick = now => {
    raf = requestAnimationFrame(tick);
    if (!stream) return;
    if (S.phase !== 'shot' && now - lastDetect > 110) {
      lastDetect = now;
      detect(res => {
        const bodies = (res.landmarks || []).map(bodyInfo);
        S.live = assign(bodies).map(a => (a ? a.b : null));
      });
      checkHands(now);
    }
    render(now);
  };
  raf = requestAnimationFrame(tick);
}
function render(now) {
  drawVideo(view, ctx);
  // المربعات تطلع وحدة ورا الثانية
  S.boxes.forEach((b, i) => {
    const t = (now - S.boxesAt - i * 90) / 260;
    if (t <= 0) return;
    const k = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3) * (1 - 0.25 * Math.sin(t * Math.PI));
    drawBox(ctx, b, k);
  });
  // أسامي اللاعبين فوق روسهم
  S.live.forEach((b, i) => {
    if (!b) return;
    const x = b.headX * W, y = Math.max(0.05, b.top - 0.08) * H;
    if (S.phase === 'end' && i === S.winner) {
      ctx.save(); ctx.font = `${H * 0.16}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText('👑', x, Math.max(H * 0.17, (b.top - 0.02) * H)); ctx.restore();
    } else {
      label(ctx, nameOf(i), x, y, COLORS[i], H * 0.04);
    }
  });
  if (S.confetti.length) drawConfetti();
}

// ارفع الإيدين الثنتين فوق الراس = يلا
function handsUp(b) {
  if (!b) return false;
  const [nose, lw, rw] = [b.pts[0], b.pts[15], b.pts[16]];
  return nose.v > 0.4 && lw.v > 0.4 && rw.v > 0.4 && lw.y < nose.y - 0.03 && rw.y < nose.y - 0.03;
}
function checkHands(now) {
  const want = S.phase === 'ready' || S.phase === 'end' || S.paused;
  if (!want || !S.live.some(handsUp)) { S.handsSince = 0; return; }
  if (!S.handsSince) S.handsSince = now;
  if (now - S.handsSince > 900) { S.handsSince = 0; go(); }
}

// ---------- اللعبة ----------
function newGame() {
  S.players = [...Array(S.settings.players).keys()].map(i => ({ name: nameOf(i), score: 0, last: null }));
  S.round = 0; S.boxes = []; S.winner = -1; S.confetti = []; S.paused = false;
  $('#overlay').classList.remove('show');
  $('#shot').classList.remove('show');
  buildHud();
  setPhase('ready');
}
function setPhase(p) {
  S.phase = p;
  $('#btn-go').classList.toggle('hidden', !(p === 'ready'));
  $('#btn-pause').classList.toggle('hidden', p === 'ready' || p === 'end');
  if (p === 'ready') {
    msg(S.round ? '' : `وگفوا بأماكنكم 👀<small>ارفعوا إيديكم الثنتين فوق راسكم حتى نبدي 🙌</small>`);
    $('#round').textContent = `${S.settings.rounds} جولات`;
  }
}
function msg(html) { const m = $('#msg'); m.innerHTML = html; m.classList.toggle('show', !!html); }
function buildHud() {
  const hud = $('#hud');
  hud.innerHTML = '';
  S.players.forEach((p, i) => {
    const b = document.createElement('div');
    b.className = 'd-pl'; b.style.setProperty('--pc', COLORS[i]);
    b.innerHTML = '<span class="nm"></span><b class="sc">0</b><span class="dl"></span>';
    b.querySelector('.nm').textContent = p.name;
    hud.appendChild(b);
  });
}
function updateHud(deltas) {
  $$('#hud .d-pl').forEach((el, i) => {
    el.querySelector('.sc').textContent = S.players[i].score;
    const dl = el.querySelector('.dl');
    if (deltas) {
      dl.textContent = '+' + deltas[i]; dl.classList.remove('pop'); void dl.offsetWidth; dl.classList.add('pop');
    }
  });
}

function go() {
  if (S.paused) { togglePause(); return; }
  if (S.phase === 'ready') { sfx.click(); msg(''); nextRound(); }
  else if (S.phase === 'end') { sfx.click(); newGame(); }
}
$('#btn-go').addEventListener('click', () => { sfx.unlock(); go(); });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let gameToken = 0;
async function waitPause(tok) { while (S.paused && tok === gameToken) await sleep(150); }

async function nextRound() {
  const tok = ++gameToken;
  S.round++;
  $('#round').textContent = `جولة ${S.round} من ${S.settings.rounds}`;
  const pattern = makePattern(S.round);
  S.phase = 'count';
  setPhase('count');
  if (pattern.hint) { msg(pattern.hint); sfx.pass(); await sleep(1300); msg(''); }
  await waitPause(tok); if (tok !== gameToken) return;
  S.boxes = pattern.boxes; S.boxesAt = performance.now();
  const step = SPEED[S.settings.speed] || 1000;
  for (let n = 3; n >= 1; n--) {
    await waitPause(tok); if (tok !== gameToken) return;
    count(n); sfx.tick();
    await sleep(step);
  }
  count('');
  await waitPause(tok); if (tok !== gameToken) return;
  await snapshot(tok);
}
function count(n) {
  const c = $('#count');
  c.textContent = n;
  c.classList.remove('pop'); void c.offsetWidth; if (n !== '') c.classList.add('pop');
}

// ---------- أشكال المربعات ----------
function makePattern(r) {
  const A = H / W;                          // حتى المربع يطلع مربع مو مستطيل
  const d = (r - 1) / Math.max(1, S.settings.rounds - 1);
  const n = S.settings.players;
  const sq = (x, y, s) => ({ x, y, w: s * A, h: s });
  const types = r <= 2 ? ['random'] : ['random', 'random', 'floor', 'head', 'side', 'columns'];
  let type = types[Math.floor(Math.random() * types.length)];
  if (type === S.lastType && type !== 'random') type = 'random';
  S.lastType = type;
  const boxes = [];
  let hint = '';
  if (type === 'random') {
    const count = Math.min(10, 2 + n + Math.round(d * 4));
    const s = 0.24 - d * 0.04;
    for (let tries = 0; boxes.length < count && tries < 400; tries++) {
      const b = sq(Math.random() * (1 - s * A), 0.04 + Math.random() * (0.92 - s), s);
      if (boxes.every(o => b.x + b.w < o.x - 0.01 || o.x + o.w < b.x - 0.01 || b.y + b.h < o.y - 0.01 || o.y + o.h < b.y - 0.01)) boxes.push(b);
    }
  } else if (type === 'floor') {
    const s = 0.17, w = s * A, k = Math.ceil(1 / w);
    for (let i = 0; i < k; i++) boxes.push(sq(i * (1 / k) + (1 / k - w) / 2, 1 - s - 0.015, s));
    hint = 'الگاع كلها ✖ … اقفزوا! 🦘';
  } else if (type === 'head') {
    const s = 0.2, w = s * A, k = Math.ceil(1 / w);
    for (let i = 0; i < k; i++) boxes.push(sq(i * (1 / k) + (1 / k - w) / 2, 0.2, s));
    hint = 'نزّلوا روسكم! اقعدوا 🙇';
  } else if (type === 'side') {
    const left = Math.random() < 0.5, s = 0.22, w = s * A;
    const cols = Math.floor(0.42 / w), rows = Math.floor(0.96 / s);
    for (let c = 0; c < cols; c++) for (let i = 0; i < rows; i++) {
      const x = left ? c * w * 1.04 : 1 - (c + 1) * w * 1.04;
      boxes.push(sq(x, 0.02 + i * (0.96 / rows), s * 0.95));
    }
    hint = left ? 'كلكم روحوا لليمين! ➡️' : '⬅️ كلكم روحوا لليسار!';
  } else {
    const s = 0.2, w = s * A, rows = Math.floor(0.96 / s);
    const xs = shuffle([0.12, 0.5, 0.88]).slice(0, 2 + (d > 0.5 ? 1 : 0));
    xs.forEach(cx => { for (let i = 0; i < rows; i++) boxes.push(sq(cx - w / 2, 0.02 + i * (0.96 / rows), s * 0.95)); });
    hint = 'وگفوا بين العواميد! 🏛️';
  }
  return { type, boxes, hint };
}

// ---------- الصورة والنقاط ----------
async function snapshot(tok) {
  S.phase = 'shot';
  sfx.join();
  const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  drawVideo(shotCv, shotCtx);
  // نعيد الفحص لحد 3 مرات إذا ما شاف كل اللاعبين، وناخذ أحسن نتيجة
  let result = null;
  for (let t = 0; t < 3; t++) {
    let r = null;
    detect(res => { r = judge(res, t === 2 || (res.landmarks || []).length >= S.players.length); });
    const found = r ? r.per.filter(Boolean).length : -1;
    if (r && (!result || found > result.per.filter(Boolean).length)) result = r;
    if (result && result.per.every(Boolean)) break;
    await sleep(60);
  }
  if (!result) result = { per: S.players.map(() => null), hits: new Set() };
  if (!result.tinted) result.per.forEach((r, i) => { if (r && r.mask) tint(r.mask, COLOR_RGB[i]); });
  // نرسم النتيجة فوق الصورة
  S.boxes.forEach((b, i) => drawBox(shotCtx, b, 1, result.hits.has(i) ? 'hit' : 'safe'));
  const deltas = result.per.map((r, i) => {
    if (!r) return 0;
    return Math.max(0, 100 - HIT_PENALTY * r.hits.length);
  });
  result.per.forEach((r, i) => {
    if (!r) return;
    const y = Math.min(0.93, r.body.bottom + 0.02);
    label(shotCtx, (deltas[i] === 100 ? '✓ ' : '') + deltas[i], r.body.cx * W, y * H, COLORS[i], H * 0.06);
  });
  const missing = result.per.map((r, i) => (r ? null : S.players[i].name)).filter(Boolean);
  S.players.forEach((p, i) => { p.score += deltas[i]; p.last = deltas[i]; });
  S.boxes = [];
  $('#shot').classList.add('show');
  if (deltas.some(x => x === 100)) sfx.correct(); else sfx.skip();
  if (missing.length) toast(`ما شفت ${missing.join(' و')} 👀 — لازم تبين بالكاميرا`, 2600);
  updateHud(deltas);
  await sleep(3300);
  if (tok !== gameToken) return;
  $('#shot').classList.remove('show');
  if (S.round >= S.settings.rounds) { endGame(); return; }
  S.phase = 'count';
  await sleep(900);
  await waitPause(tok);
  if (tok !== gameToken) return;
  nextRound();
}
// منو لمس شنو
function judge(res, final) {
  const lms = res.landmarks || [];
  const bodies = lms.map(bodyInfo);
  const owners = assign(bodies);
  const masks = (res.segmentationMasks || []).map(m => {
    try { return { w: m.width, h: m.height, data: new Float32Array(m.getAsFloat32Array()) }; } catch (e) { return null; }
  });
  const hits = new Set();
  const per = owners.map((o, pi) => {
    if (!o) return null;
    const mask = masks[o.i];
    const mine = [];
    S.boxes.forEach((b, bi) => {
      let hit = false;
      if (mask) hit = coverage(mask, b) >= COVER_HIT;
      if (!hit) hit = skeletonHits(o.b.pts, b);
      if (hit) { mine.push(bi); hits.add(bi); }
    });
    if (mask && final) tint(mask, COLOR_RGB[pi]);
    return { body: o.b, hits: mine, mask: final ? null : mask };
  });
  return { per, hits, tinted: !!final };
}
// فحص ثاني بالهيكل (إيدين، رجلين، جذع، راس) حتى لو صورة الجسم ما طلعت
const LIMBS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [11, 12], [23, 24], [11, 23], [12, 24], [15, 19], [16, 20], [27, 31], [28, 32]];
function skeletonHits(pts, b) {
  const px = p => ({ x: p.x * W, y: p.y * H, v: p.v });
  const P = pts.map(px);
  const sh = P[11].v > 0.4 && P[12].v > 0.4 ? Math.hypot(P[11].x - P[12].x, P[11].y - P[12].y) : H * 0.12;
  const r = Math.max(6, sh * 0.13);
  const bx = b.x * W, by = b.y * H, bw = b.w * W, bh = b.h * H;
  const inBox = (x, y, rr) => x > bx - rr && x < bx + bw + rr && y > by - rr && y < by + bh + rr;
  for (const [a, c] of LIMBS) {
    if (P[a].v < 0.5 || P[c].v < 0.5) continue;
    for (let t = 0; t <= 1.0001; t += 0.1) if (inBox(P[a].x + (P[c].x - P[a].x) * t, P[a].y + (P[c].y - P[a].y) * t, r)) return true;
  }
  // الجذع: نملي المسافة بين الكتفين والورك
  if ([11, 12, 23, 24].every(k => P[k].v > 0.5)) {
    for (let u = 0; u <= 1; u += 0.25) for (let w = 0; w <= 1; w += 0.25) {
      const tx = P[11].x + (P[12].x - P[11].x) * u, ty = P[11].y + (P[12].y - P[11].y) * u;
      const bx2 = P[23].x + (P[24].x - P[23].x) * u, by2 = P[23].y + (P[24].y - P[23].y) * u;
      if (inBox(tx + (bx2 - tx) * w, ty + (by2 - ty) * w, 0)) return true;
    }
  }
  // الراس دائرة حول الخشم
  const head = P.slice(0, 11).filter(p => p.v > 0.5);
  if (head.length) {
    const hx = head.reduce((s, p) => s + p.x, 0) / head.length, hy = head.reduce((s, p) => s + p.y, 0) / head.length;
    if (inBox(hx, hy, sh * 0.38)) return true;
  }
  return KEY_POINTS.some(k => P[k].v > 0.6 && inBox(P[k].x, P[k].y, 0));
}
function coverage(mask, b) {
  // المربع بإحداثيات الشاشة → إحداثيات الكاميرا
  const x1 = S.mirror ? 1 - (b.x + b.w) : b.x, x2 = x1 + b.w;
  const N = 22;
  let on = 0;
  for (let j = 0; j < N; j++) {
    const y = Math.min(mask.h - 1, Math.floor((b.y + (j + 0.5) / N * b.h) * mask.h));
    for (let i = 0; i < N; i++) {
      const x = Math.min(mask.w - 1, Math.floor((x1 + (i + 0.5) / N * (x2 - x1)) * mask.w));
      if (mask.data[y * mask.w + x] > 0.5) on++;
    }
  }
  return on / (N * N);
}
const tintCv = document.createElement('canvas');
function tint(mask, rgb) {
  tintCv.width = mask.w; tintCv.height = mask.h;
  const g = tintCv.getContext('2d');
  const img = g.createImageData(mask.w, mask.h);
  for (let p = 0, q = 0; p < mask.data.length; p++, q += 4) {
    if (mask.data[p] > 0.5) { img.data[q] = rgb[0]; img.data[q + 1] = rgb[1]; img.data[q + 2] = rgb[2]; img.data[q + 3] = 95; }
  }
  g.putImageData(img, 0, 0);
  shotCtx.save();
  if (S.mirror) { shotCtx.translate(W, 0); shotCtx.scale(-1, 1); }
  shotCtx.drawImage(tintCv, 0, 0, W, H);
  shotCtx.restore();
}

// ---------- النهاية ----------
function endGame() {
  S.phase = 'end';
  setPhase('end');
  const ranked = S.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const tie = ranked.length > 1 && ranked[1].score === top.score;
  S.winner = tie ? -1 : top.i;
  const ov = $('#overlay');
  if (S.players.length === 1) {
    $('#ov-title').textContent = 'خلصت! 🎉';
    $('#ov-winner').textContent = `${top.name}: ${top.score} من ${S.settings.rounds * 100}`;
  } else {
    $('#ov-title').textContent = tie ? 'تعادل! 🤝' : `${top.name} فاز! 👑`;
    $('#ov-winner').textContent = ranked.map(p => `${p.name} ${p.score}`).join('  •  ');
  }
  $('#ov-points').textContent = 'ارفعوا إيديكم فوق راسكم حتى تلعبون مرة ثانية 🙌';
  const acts = $('#ov-actions');
  acts.innerHTML = '';
  const again = Object.assign(document.createElement('button'), { className: 'btn primary', textContent: 'نلعب مرة ثانية' });
  again.addEventListener('click', () => { sfx.click(); newGame(); });
  const back = Object.assign(document.createElement('button'), { className: 'btn ghost', textContent: 'الإعدادات' });
  back.addEventListener('click', exitGame);
  acts.append(again, back);
  ov.classList.add('show');
  sfx.end(); sfx.applause && sfx.applause(3);
  startConfetti();
}
function startConfetti() {
  S.confetti = [...Array(120)].map(() => ({
    x: Math.random() * W, y: -Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4,
    r: 6 + Math.random() * 10, c: ['#f43f5e', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#fb923c'][Math.floor(Math.random() * 6)],
    a: Math.random() * 6,
  }));
}
function drawConfetti() {
  S.confetti.forEach(p => {
    p.x += p.vx; p.y += p.vy; p.a += 0.1;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore();
  });
  S.confetti = S.confetti.filter(p => p.y < H + 20);
}

// ---------- إيقاف وطلعة ----------
function togglePause() {
  S.paused = !S.paused;
  $('#btn-pause').textContent = S.paused ? '▶' : '⏸';
  msg(S.paused ? 'موقفة ⏸<small>ارفعوا إيديكم فوق راسكم حتى نكمل</small>' : '');
}
$('#btn-pause').addEventListener('click', () => { sfx.click(); togglePause(); });
function exitGame() {
  sfx.click();
  gameToken++;
  S.phase = 'setup'; S.paused = false; S.boxes = [];
  cancelAnimationFrame(raf);
  $('#overlay').classList.remove('show');
  msg(''); count('');
  stopCamera();
  renderSetup();
  show('d-setup');
}
$('#btn-exit').addEventListener('click', () => { if (confirm('تطلعون من اللعبة؟')) exitGame(); });
