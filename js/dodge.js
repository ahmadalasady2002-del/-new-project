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
  settings: { players: 2, rounds: 8, speed: 'normal', cam: 'user', mode: 'dodge' },
  names: ['', '', '', ''],
  players: [], round: 0, phase: 'setup', paused: false,
  boxes: [], boxesAt: 0, mirror: true,
  live: [],                        // أجسام الكاميرا الحالية (مرتبة حسب اللاعب)
  handsSince: 0, winner: -1, confetti: [],
  floaters: [], balloons: [], pops: [], wall: null, sign: null,
  hist: [], bal: null, simon: null, freeze: null, m: null, curMode: null,
};
window.__DODGE = S;
try { Object.assign(S.settings, JSON.parse(localStorage.getItem('st-dodge') || '{}').settings || {}); } catch (e) { /* ignore */ }
try { S.names = JSON.parse(localStorage.getItem('st-dodge') || '{}').names || S.names; } catch (e) { /* ignore */ }
const save = () => { try { localStorage.setItem('st-dodge', JSON.stringify({ settings: S.settings, names: S.names })); } catch (e) { /* ignore */ } };
const nameOf = i => (S.names[i] || '').trim() || 'اللاعب ' + (i + 1);

// ---------- التنقل ----------
function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
$$('[data-go]').forEach(b => b.addEventListener('click', () => { sfx.click(); show(b.dataset.go); }));
const MODE_INFO = {
  mix: { icon: '🎲', name: 'خلطة عشوائية', rule: 'كل جولة لعبة حركة عشوائية من كل الألعاب — ما تعرفون شنو الجاية!' },
  dodge: { icon: '✖', name: 'تفاداها', rule: 'بالصفر تنلقط صورة — بعّدوا أجسامكم عن مربعات الـ✖' },
  balloons: { icon: '🎈', name: 'فقّع البالونات', rule: 'فقّعوا البالونات بإيديكم — الذهبي +30 والقنبلة 💣 −20' },
  wall: { icon: '🧱', name: 'الجدار', rule: 'سوّوا نفس الشكل اللي بالجدار قبل ما يوصلكم' },
  freeze: { icon: '🥶', name: 'تجمّد', rule: 'ارقصوا، ولما توگف الأغنية تجمّدوا! اللي يتحرك يخسر' },
  simon: { icon: '🙋', name: 'سوّي مثلي', rule: 'تطلع حركة، وأسرع واحد يسويها ياخذ نقاط أكثر' },
  fruit: { icon: '🍉', name: 'قطّع الفواكه', rule: 'قطّعوا الفواكه بضربة إيد سريعة — 💣 القنبلة −20' },
  boxing: { icon: '🥊', name: 'الملاكمة', rule: 'اضربوا الأهداف اللي بلونكم قبل ما تختفي' },
  keeper: { icon: '🧤', name: 'الصدّاد', rule: 'كرات جاية عليكم، صدّوها بإيديكم أو رجليكم' },
  laser: { icon: '🔴', name: 'الليزر', rule: 'اقفزوا، انحنوا، أو ابتعدوا قبل ما ينطلق الليزر' },
  exercise: { icon: '💪', name: 'تحدي التمارين', rule: 'منو يسوي أكثر قرفصاء أو قفز خلال 20 ثانية' },
  run: { icon: '🏃', name: 'اركض بمكانك', rule: 'ارفعوا ركبكم بسرعة وشخصيتكم تركض للنهاية' },
  keepup: { icon: '🎈', name: 'خلّيها بالهوا', rule: 'ضربوا بالونكم لفوگ ولا تخلوه يوگع' },
  airdraw: { icon: '✍️', name: 'ارسم بالهوا', rule: 'ارسموا الشكل بإصبعكم بالهوا، والأدق يفوز' },
};
(function renderModes() {
  const grid = $('#d-modes');
  Object.entries(MODE_INFO).forEach(([id, m]) => {
    const b = document.createElement('button');
    b.className = 'cat-tile d-mode' + (id === 'mix' ? ' mix' : '');
    b.dataset.mode = id;
    b.innerHTML = '<span class="ic"></span><span class="nm"></span><span class="ct"></span>';
    b.querySelector('.ic').textContent = m.icon;
    b.querySelector('.nm').textContent = m.name;
    b.querySelector('.ct').textContent = m.rule;
    b.addEventListener('click', () => {
      sfx.unlock(); sfx.click();
      S.settings.mode = id;
      renderSetup(); show('d-setup');
      loadModel().catch(() => {});
    });
    grid.appendChild(b);
  });
})();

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
  const mi = MODE_INFO[S.settings.mode] || MODE_INFO.dodge;
  $('#d-setup-title').textContent = `${mi.icon} ${mi.name} — منو يلعب؟`;
  $('#d-mode-rule').textContent = mi.rule;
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

// اللعبة الحالية (بالخلطة تتغير كل جولة)
const curMode = () => MODES[S.curMode] || MODES[S.settings.mode] || MODES.dodge;
// ---------- الحلقة ----------
let lastDetect = 0, raf = 0;
function loop() {
  cancelAnimationFrame(raf);
  const tick = now => {
    raf = requestAnimationFrame(tick);
    if (!stream) return;
    const mode = curMode();
    if (S.phase !== 'shot' && now - lastDetect > (S.phase === 'play' && mode.detectMs || 110)) {
      lastDetect = now;
      detect(res => {
        const bodies = (res.landmarks || []).map(bodyInfo);
        S.live = assign(bodies).map(a => (a ? a.b : null));
      });
      S.hist.push({ t: now, live: S.live });
      while (S.hist.length && now - S.hist[0].t > 1500) S.hist.shift();
      checkHands(now);
      if (S.phase === 'play' && mode.onPose) mode.onPose(now);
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
  const mode = curMode();
  if (mode.draw) mode.draw(now);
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
  drawFloaters(now);
  if (S.confetti.length) drawConfetti();
}
// كتابة تطلع فوق راس اللاعب وتصعد شوية وتختفي
function floater(text, x, y, color, dur = 1600, size = 0.06) {
  S.floaters.push({ text, x, y, color, t0: performance.now(), dur, size });
}
function floaterOver(i, text, dur) {
  const b = S.live[i];
  if (b) floater(text, b.headX, Math.max(0.12, b.top - 0.14), COLORS[i], dur);
}
function drawFloaters(now) {
  S.floaters = S.floaters.filter(f => now - f.t0 < f.dur);
  S.floaters.forEach(f => {
    const t = (now - f.t0) / f.dur;
    ctx.save(); ctx.globalAlpha = t > 0.75 ? (1 - t) / 0.25 : 1;
    label(ctx, f.text, f.x * W, (f.y - t * 0.06) * H, f.color, H * f.size);
    ctx.restore();
  });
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
  S.floaters = []; S.balloons = []; S.pops = []; S.wall = null; S.sign = null; S.lastType = null;
  S.bal = null; S.simon = null; S.freeze = null; S.m = null; S.curMode = null;
  dance.stop();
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
      dl.textContent = (deltas[i] >= 0 ? '+' : '') + deltas[i]; dl.classList.remove('pop'); void dl.offsetWidth; dl.classList.add('pop');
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
  setPhase('count');
  if (S.settings.mode === 'mix') {
    const keys = Object.keys(MODES).filter(k => k !== S.curMode);
    S.curMode = keys[Math.floor(Math.random() * keys.length)];
    const mi = MODE_INFO[S.curMode];
    msg(`🎲 الجاية: ${mi.icon} ${mi.name}<small>${mi.rule}</small>`);
    sfx.bonus();
    await pausableSleep(tok, 2200);
    msg('');
    if (tok !== gameToken) return;
  } else S.curMode = null;
  await curMode().round(tok);
  if (tok !== gameToken) return;
  if (S.round >= S.settings.rounds) { endGame(); return; }
  S.phase = 'count';
  await sleep(900);
  await waitPause(tok);
  if (tok !== gameToken) return;
  nextRound();
}
// عد تنازلي 3، 2، 1 (يرجع false إذا انلغت اللعبة)
async function countdown(tok, step = SPEED[S.settings.speed] || 1000) {
  for (let n = 3; n >= 1; n--) {
    await waitPause(tok); if (tok !== gameToken) return false;
    count(n); sfx.tick();
    await sleep(step);
  }
  count('');
  await waitPause(tok);
  return tok === gameToken;
}
async function dodgeRound(tok) {
  const pattern = makePattern(S.round);
  if (pattern.hint) { msg(pattern.hint); sfx.pass(); await sleep(1300); msg(''); }
  await waitPause(tok); if (tok !== gameToken) return;
  S.boxes = pattern.boxes; S.boxesAt = performance.now();
  if (!await countdown(tok)) return;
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
  dance.stop();
  S.balloons = []; S.wall = null; S.sign = null; S.m = null; S.pops = [];
  S.phase = 'end';
  setPhase('end');
  const ranked = S.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const tie = ranked.length > 1 && ranked[1].score === top.score;
  S.winner = tie ? -1 : top.i;
  const ov = $('#overlay');
  if (S.players.length === 1) {
    $('#ov-title').textContent = 'خلصت! 🎉';
    $('#ov-winner').textContent = `${top.name}: ${top.score} نقطة`;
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
  if (S.paused) { dance.pause(); S.pausedAt = performance.now(); }
  else { dance.resume(); if (S.wall && S.pausedAt) S.wall.t0 += performance.now() - S.pausedAt; }
  $('#btn-pause').textContent = S.paused ? '▶' : '⏸';
  msg(S.paused ? 'موقفة ⏸<small>ارفعوا إيديكم فوق راسكم حتى نكمل</small>' : '');
}
$('#btn-pause').addEventListener('click', () => { sfx.click(); togglePause(); });
function exitGame() {
  sfx.click();
  gameToken++;
  S.phase = 'setup'; S.paused = false; S.boxes = []; S.balloons = []; S.wall = null; S.sign = null; S.m = null;
  dance.stop();
  cancelAnimationFrame(raf);
  $('#overlay').classList.remove('show');
  msg(''); count('');
  stopCamera();
  renderSetup();
  show('d-setup');
}
$('#btn-exit').addEventListener('click', () => { if (confirm('تطلعون من اللعبة؟')) exitGame(); });

// ======================= باقي ألعاب الحركة =======================

// ---------- موسيقى الرقص (لعبة تجمّد) ----------
const dance = (() => {
  let ac = null, timer = null, step = 0, paused = false;
  const NOTES = [262, 330, 392, 330, 294, 349, 440, 392];
  function a() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function hit(freq, dur, type, vol, slide) {
    const c = a(); if (!c || sfx.muted) return;
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol) {
    const c = a(); if (!c || sfx.muted) return;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; f.type = 'highpass'; f.frequency.value = 5000; g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination); src.start();
  }
  function tick() {
    if (paused) return;
    const i = step % 16;
    if (i % 4 === 0) hit(150, 0.25, 'sine', 0.7, 45);               // طبل
    if (i % 4 === 2) noise(0.05, 0.25);                               // هاي هات
    if (i === 4 || i === 12) noise(0.14, 0.4);                        // تصفيقة
    if (i % 4 === 0) hit(NOTES[(step >> 3) % 8] / 2, 0.3, 'triangle', 0.16);
    if (i % 2 === 0) hit(NOTES[((step >> 1) + (step >> 4)) % 8], 0.16, 'square', 0.045);
    step++;
  }
  return {
    get playing() { return !!timer; },
    start() { if (timer) return; step = 0; paused = false; a(); timer = setInterval(tick, 121); },
    stop(scratch) { if (timer && scratch) hit(900, 0.4, 'sawtooth', 0.18, 70); clearInterval(timer); timer = null; },
    pause() { paused = true; },
    resume() { paused = false; },
  };
})();

// ---------- وضعيات الجسم (للجدار وسوّي مثلي) ----------
const J = (b, k) => ({ x: b.pts[k].x * W, y: b.pts[k].y * H, v: b.pts[k].v });
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const vis = (b, ks, t = 0.45) => ks.every(k => b.pts[k].v > t);
function frame(b) {
  const P = k => J(b, k);
  const s11 = P(11), s12 = P(12), h23 = P(23), h24 = P(24);
  const sh = Math.max(20, dist(s11, s12));
  const ok = h23.v > 0.4 && h24.v > 0.4 && s11.v > 0.4 && s12.v > 0.4;
  const torso = ok ? Math.max(sh * 0.8, (h23.y + h24.y) / 2 - (s11.y + s12.y) / 2) : sh * 1.5;
  return { P, sh, torso };
}
// كم مايل الجسم لصفحة اللاعب اليمين (موجب) أو اليسار (سالب)
function lean(b) {
  const { P, torso } = frame(b);
  const l = P(23), r = P(24), dx = r.x - l.x, dy = r.y - l.y, len = Math.hypot(dx, dy) || 1;
  const sx = (P(11).x + P(12).x) / 2 - (l.x + r.x) / 2, sy = (P(11).y + P(12).y) / 2 - (l.y + r.y) / 2;
  return (sx * dx + sy * dy) / len / torso;
}
const DEF_FIG = { head: [50, 15], neck: [50, 28], hip: [50, 60], lE: [40, 44], lH: [38, 58], rE: [60, 44], rH: [62, 58], lK: [44, 78], lF: [42, 96], rK: [56, 78], rF: [58, 96] };
const fig = o => Object.assign({}, DEF_FIG, o);
const POSES = {
  handsUp: { name: 'الإيدين الثنتين فوگ 🙌', fig: fig({ lE: [38, 16], lH: [36, 2], rE: [62, 16], rH: [64, 2] }),
    test: b => vis(b, [0, 15, 16]) && b.pts[15].y < b.pts[0].y && b.pts[16].y < b.pts[0].y },
  rightUp: { name: 'إيدك اليمين فوگ ☝️', fig: fig({ rE: [62, 16], rH: [64, 2] }),
    test: b => vis(b, [0, 15, 16, 11]) && b.pts[16].y < b.pts[0].y && b.pts[15].y > b.pts[11].y },
  leftUp: { name: 'إيدك اليسار فوگ ☝️', fig: fig({ lE: [38, 16], lH: [36, 2] }),
    test: b => vis(b, [0, 15, 16, 12]) && b.pts[15].y < b.pts[0].y && b.pts[16].y > b.pts[12].y },
  tPose: { name: 'افتح إيديك مثل الطيارة ✈️', fig: fig({ lE: [30, 29], lH: [12, 29], rE: [70, 29], rH: [88, 29] }),
    test: b => {
      if (!vis(b, [11, 12, 15, 16])) return false;
      const { P, sh, torso } = frame(b);
      return Math.abs(P(15).y - P(11).y) < 0.4 * torso && Math.abs(P(16).y - P(12).y) < 0.4 * torso && dist(P(15), P(11)) > 0.85 * sh && dist(P(16), P(12)) > 0.85 * sh;
    } },
  squat: { name: 'اقعد (قرفصاء) 🏋️', fig: fig({ head: [50, 30], neck: [50, 42], hip: [50, 68], lE: [38, 52], lH: [28, 50], rE: [62, 52], rH: [72, 50], lK: [34, 70], lF: [38, 94], rK: [66, 70], rF: [62, 94] }),
    test: b => {
      if (!vis(b, [23, 24, 25, 26])) return false;
      const { P, torso } = frame(b);
      return (P(25).y + P(26).y) / 2 - (P(23).y + P(24).y) / 2 < 0.5 * torso;
    } },
  oneLeg: { name: 'ارفع رجل وحدة 🦩', fig: fig({ rK: [64, 68], rF: [56, 78] }),
    test: b => {
      if (!vis(b, [27, 28], 0.4)) return false;
      const { P, torso } = frame(b);
      return Math.abs(P(27).y - P(28).y) > 0.3 * torso;
    } },
  handsOnHead: { name: 'إيديك على راسك 🙆', fig: fig({ lE: [32, 20], lH: [43, 7], rE: [68, 20], rH: [57, 7] }),
    test: b => {
      if (!vis(b, [0, 11, 12, 15, 16])) return false;
      const { P, sh } = frame(b);
      return dist(P(15), P(0)) < 1.1 * sh && dist(P(16), P(0)) < 1.1 * sh && P(15).y < P(11).y && P(16).y < P(12).y;
    } },
  handsOnHips: { name: 'إيديك على خصرك 💁', fig: fig({ lE: [32, 46], lH: [43, 58], rE: [68, 46], rH: [57, 58] }),
    test: b => {
      if (!vis(b, [11, 12, 15, 16, 23, 24])) return false;
      const { P, sh } = frame(b);
      return dist(P(15), P(23)) < 0.75 * sh && dist(P(16), P(24)) < 0.75 * sh && P(15).y > P(11).y + 0.3 * sh && P(16).y > P(12).y + 0.3 * sh;
    } },
  leanRight: { name: 'ميل لصفحتك اليمين ↗️', fig: fig({ head: [66, 17], neck: [61, 30], lE: [52, 44], lH: [50, 58], rE: [70, 44], rH: [74, 57] }),
    test: b => vis(b, [11, 12, 23, 24]) && lean(b) > 0.28 },
  leanLeft: { name: 'ميل لصفحتك اليسار ↖️', fig: fig({ head: [34, 17], neck: [39, 30], lE: [30, 44], lH: [26, 57], rE: [48, 44], rH: [50, 58] }),
    test: b => vis(b, [11, 12, 23, 24]) && lean(b) < -0.28 },
};
const EASY_POSES = ['handsUp', 'tPose', 'handsOnHead', 'squat', 'rightUp', 'leftUp'];
function pickPose() {
  const pool = (S.round <= 2 ? EASY_POSES : Object.keys(POSES)).filter(k => k !== S.lastType);
  const k = pool[Math.floor(Math.random() * pool.length)];
  S.lastType = k;
  return POSES[k];
}
// رسمة الشكل (عصا). بالكاميرا الخلفية نقلبها حتى يمين اللاعب يبقى يمين
function drawFigure(g, f, cx, cy, size, style, lw) {
  const flip = !S.mirror;
  const pt = k => [cx + ((flip ? 100 - f[k][0] : f[k][0]) - 50) / 100 * size, cy + (f[k][1] - 50) / 100 * size];
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = style; g.fillStyle = style; g.lineWidth = lw;
  const path = ks => { g.beginPath(); ks.forEach((k, i) => { const [x, y] = pt(k); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); };
  path(['neck', 'hip']); path(['lH', 'lE', 'neck', 'rE', 'rH']); path(['lF', 'lK', 'hip', 'rK', 'rF']);
  const [hx, hy] = pt('head');
  g.beginPath(); g.arc(hx, hy, size * 0.095, 0, Math.PI * 2); g.fill();
  g.restore();
}
// هل اللاعب سوّى الوضعية بآخر لحظات؟
function heldRecently(i, pose, ms = 400) {
  const now = performance.now();
  if (S.live[i] && pose.test(S.live[i])) return true;
  return S.hist.some(h => now - h.t < ms && h.live[i] && pose.test(h.live[i]));
}
// انتظار بالوقت الحقيقي (والإيقاف المؤقت ما ينحسب)
async function pausableSleep(tok, ms) {
  let end = performance.now() + ms;
  while (tok === gameToken && performance.now() < end) {
    if (S.paused) { const p0 = performance.now(); await waitPause(tok); end += performance.now() - p0; continue; }
    await sleep(Math.min(100, end - performance.now()));
  }
}
function finishRound(deltas, texts) {
  S.players.forEach((p, i) => { p.score = Math.max(0, p.score + deltas[i]); p.last = deltas[i]; });
  texts.forEach((t, i) => { if (t) floaterOver(i, t, 2200); });
  updateHud(deltas);
}

// ---------- 🧱 الجدار ----------
const wallCv = document.createElement('canvas');
function buildWall(pose) {
  wallCv.width = W; wallCv.height = H;
  const g = wallCv.getContext('2d');
  g.fillStyle = '#9a3412'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#7c2d12'; g.lineWidth = Math.max(3, H * 0.008);
  const rh = H / 9, bw = rh * 2.2;
  for (let r = 0; r <= 9; r++) {
    g.beginPath(); g.moveTo(0, r * rh); g.lineTo(W, r * rh); g.stroke();
    for (let x = (r % 2) * bw / 2; x < W; x += bw) { g.beginPath(); g.moveTo(x, r * rh); g.lineTo(x, (r + 1) * rh); g.stroke(); }
  }
  // الفتحة على شكل الوضعية
  g.globalCompositeOperation = 'destination-out';
  drawFigure(g, pose.fig, W / 2, H * 0.5, H * 0.86, '#000', H * 0.1);
  g.globalCompositeOperation = 'source-over';
}
function drawWall(now) {
  const w = S.wall;
  if (!w) return;
  if (S.paused) return void drawWallAt(w, w.lastT || 0, 1);
  const t = Math.min(1, (now - w.t0) / w.dur);
  w.lastT = t;
  const fade = w.hitAt ? Math.max(0, 1 - (now - w.hitAt) / 500) : 1;
  drawWallAt(w, t, fade);
}
function drawWallAt(w, t, fade) {
  const k = 0.2 + 0.8 * t * t;
  ctx.save();
  ctx.globalAlpha = (0.45 + 0.4 * t) * fade;
  ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.translate(-W / 2, -H / 2);
  ctx.drawImage(wallCv, 0, 0);
  ctx.lineWidth = H * 0.012; ctx.strokeStyle = '#fde047';
  ctx.strokeRect(0, 0, W, H);
  ctx.restore();
}
async function wallRound(tok) {
  const pose = pickPose();
  buildWall(pose);
  const step = SPEED[S.settings.speed] || 1000;
  msg(`🧱 جاي الجدار! <small>${pose.name}</small>`); sfx.pass();
  S.wall = { pose, t0: performance.now(), dur: 1300 + step * 3 };
  await pausableSleep(tok, 1300);
  if (tok !== gameToken) return;
  if (!await countdown(tok, step)) return;
  // وصل الجدار
  const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  const deltas = [], texts = [];
  S.players.forEach((p, i) => {
    if (!S.live[i]) { deltas.push(0); texts.push('👀 ما بيّنت'); return; }
    const ok = heldRecently(i, pose);
    deltas.push(ok ? 100 : 0); texts.push(ok ? '✓ عبرت! 100' : '💥 0');
  });
  S.wall.hitAt = performance.now();
  msg('');
  if (deltas.some(d => d > 0)) sfx.correct(); else sfx.buzzer();
  finishRound(deltas, texts);
  await pausableSleep(tok, 2000);
  S.wall = null;
}

// ---------- 🙋 سوّي مثلي ----------
function drawSign() {
  const sg = S.sign;
  if (!sg) return;
  const s = H * 0.34, x = W - s - W * 0.03, y = H * 0.14;
  ctx.save();
  roundRect(ctx, x, y, s, s, s * 0.12);
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
  ctx.lineWidth = H * 0.008; ctx.strokeStyle = '#ec4899'; ctx.stroke();
  drawFigure(ctx, sg.pose.fig, x + s / 2, y + s / 2, s * 0.82, '#db2777', s * 0.07);
  ctx.restore();
}
function simonTrack() {
  const sm = S.simon;
  if (!sm) return;
  S.players.forEach((p, i) => {
    if (sm.done[i]) return;
    const b = S.live[i];
    sm.streak[i] = b && sm.pose.test(b) ? sm.streak[i] + 1 : 0;
    if (sm.streak[i] >= 2) {
      sm.done[i] = true; sm.order.push(i);
      floaterOver(i, ['🥇', '🥈', '🥉', '4️⃣'][sm.order.length - 1], 1400);
      sfx.correct();
    }
  });
}
async function simonRound(tok) {
  const pose = pickPose();
  if (!await countdown(tok, 650)) return;
  const limit = { slow: 6000, normal: 4500, fast: 3200 }[S.settings.speed] || 4500;
  S.sign = { pose };
  msg(`سوّوا: ${pose.name}`); sfx.pass();
  S.simon = { pose, done: S.players.map(() => false), order: [], streak: S.players.map(() => 0) };
  S.phase = 'play';
  const end = performance.now() + limit;
  while (tok === gameToken && performance.now() < end && !S.simon.done.every(Boolean)) {
    if (S.paused) { await waitPause(tok); continue; }
    await sleep(100);
  }
  if (tok !== gameToken) return;
  S.phase = 'count';
  const PTS = [100, 70, 50, 30];
  const deltas = S.players.map((p, i) => (S.simon.done[i] ? PTS[S.simon.order.indexOf(i)] : 0));
  const texts = deltas.map((d, i) => (S.simon.done[i] ? '+' + d : S.live[i] ? '⌛ 0' : '👀 ما بيّنت'));
  if (!S.simon.done.some(Boolean)) sfx.buzzer();
  msg('');
  finishRound(deltas, texts);
  S.simon = null;
  await pausableSleep(tok, 1800);
  S.sign = null;
}

// ---------- 🥶 تجمّد ----------
const FREEZE_PTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
function freezeTrack() {
  const fz = S.freeze;
  if (!fz) return;
  S.players.forEach((p, i) => {
    const b = S.live[i];
    if (!b) return;
    const { sh } = frame(b);
    const now = FREEZE_PTS.map(k => J(b, k));
    if (!fz.base[i]) { fz.base[i] = now; return; }
    const ds = now.map((q, j) => (q.v > 0.5 && fz.base[i][j].v > 0.5 ? dist(q, fz.base[i][j]) / sh : null)).filter(d => d != null).sort((a, c) => a - c);
    if (ds.length < 4) return;
    const med = ds[Math.floor(ds.length / 2)];
    fz.moved[i] = Math.max(fz.moved[i], med);
  });
}
async function freezeRound(tok) {
  msg('ارقصوا! 💃🕺<small>ولما توگف الأغنية… تجمّدوا!</small>');
  dance.start();
  const base = { slow: 7000, normal: 5500, fast: 4000 }[S.settings.speed] || 5500;
  await pausableSleep(tok, base * (0.55 + Math.random() * 0.8));
  if (tok !== gameToken) { dance.stop(); return; }
  dance.stop(true);
  msg('🥶 تجمّدوا!');
  sfx.buzzer();
  await sleep(700);                       // نعطيهم لحظة يوگفون
  if (tok !== gameToken) return;
  S.freeze = { base: [], moved: S.players.map(() => 0) };
  S.phase = 'play';
  await pausableSleep(tok, 2400);
  if (tok !== gameToken) return;
  S.phase = 'count';
  const LIMIT = 0.2;
  const deltas = [], texts = [];
  S.players.forEach((p, i) => {
    if (!S.freeze.base[i]) { deltas.push(0); texts.push('👀 ما بيّنت'); return; }
    const still = S.freeze.moved[i] < LIMIT;
    deltas.push(still ? 100 : 0); texts.push(still ? '❄️ 100' : 'تحرّكت! 😅');
  });
  S.freeze = null;
  msg('');
  if (deltas.some(d => d > 0)) sfx.correct(); else sfx.skip();
  finishRound(deltas, texts);
  await pausableSleep(tok, 1800);
}

// ---------- 🎈 فقّع البالونات ----------
const BAL_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#06b6d4'];
function drawBalloons(now) {
  const bl = S.bal;
  const dt = bl ? Math.min(80, now - (bl.last || now)) : 0;
  if (bl) bl.last = now;
  const run = bl && S.phase === 'play' && !S.paused;
  if (run && now >= bl.next) {
    const d = (S.round - 1) / Math.max(1, S.settings.rounds - 1);
    bl.next = now + (760 - d * 320) * (0.7 + Math.random() * 0.6) / Math.max(1, S.players.length * 0.7);
    const r = Math.random();
    S.balloons.push({
      x: 0.07 + Math.random() * 0.86, y: 1.12, vy: 0.17 + Math.random() * 0.12 + d * 0.08, r: 0.055 + Math.random() * 0.02,
      type: r < 0.08 ? 'gold' : r < 0.21 ? 'bomb' : 'n', color: BAL_COLORS[Math.floor(Math.random() * BAL_COLORS.length)], wob: Math.random() * 6,
    });
  }
  S.balloons.forEach(b => {
    if (run) b.y -= b.vy * dt / 1000;
    const x = (b.x + Math.sin(now / 600 + b.wob) * 0.008) * W, y = b.y * H, R = b.r * H;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y + R); ctx.quadraticCurveTo(x + R * 0.3, y + R * 1.6, x, y + R * 2.3); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y, R * 0.86, R, 0, 0, Math.PI * 2);
    ctx.fillStyle = b.type === 'gold' ? '#facc15' : b.type === 'bomb' ? '#111827' : b.color;
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = b.type === 'bomb' ? '#ef4444' : 'rgba(255,255,255,.55)'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - R * 0.3, y - R * 0.35, R * 0.18, R * 0.28, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
    if (b.type !== 'n') {
      ctx.font = `${R * 0.95}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b.type === 'bomb' ? '💣' : '⭐', x, y + R * 0.05);
    }
    ctx.restore();
  });
  S.balloons = S.balloons.filter(b => b.y > -0.2);
  // فرقعة
  S.pops = S.pops.filter(p => now - p.t0 < 380);
  S.pops.forEach(p => {
    const t = (now - p.t0) / 380;
    ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = p.color; ctx.lineWidth = H * 0.01;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, r1 = p.r * H * (0.6 + t), r2 = p.r * H * (0.9 + t * 1.4);
      ctx.beginPath(); ctx.moveTo(p.x * W + Math.cos(a) * r1, p.y * H + Math.sin(a) * r1); ctx.lineTo(p.x * W + Math.cos(a) * r2, p.y * H + Math.sin(a) * r2); ctx.stroke();
    }
    ctx.restore();
  });
  // دوائر على الإيدين حتى اللاعب يعرف وين إيده
  if (S.phase === 'play' && bl) {
    S.live.forEach((b, i) => {
      if (!b) return;
      [15, 16].forEach(k => {
        const p = b.pts[k];
        if (p.v < 0.3) return;
        ctx.save(); ctx.beginPath(); ctx.arc(p.x * W, p.y * H, H * 0.03, 0, Math.PI * 2);
        ctx.lineWidth = H * 0.008; ctx.strokeStyle = '#fff'; ctx.fillStyle = COLORS[i]; ctx.fill(); ctx.stroke(); ctx.restore();
      });
    });
  }
}
function balloonHits() {
  const bl = S.bal;
  if (!bl) return;
  S.live.forEach((b, i) => {
    if (!b || i >= S.players.length) return;
    const hands = [15, 16, 17, 18, 19, 20].map(k => b.pts[k]).filter(p => p && p.v > 0.3);
    S.balloons = S.balloons.filter(bal => {
      const hit = hands.some(h => Math.hypot((h.x - bal.x) * W, (h.y - bal.y) * H) < bal.r * H * 1.25);
      if (!hit) return true;
      const pts = bal.type === 'gold' ? 30 : bal.type === 'bomb' ? -20 : 10;
      bl.gain[i] += pts;
      S.players[i].score = Math.max(0, S.players[i].score + pts);
      S.pops.push({ x: bal.x, y: bal.y, r: bal.r, color: bal.type === 'bomb' ? '#ef4444' : bal.type === 'gold' ? '#facc15' : bal.color, t0: performance.now() });
      floater((pts > 0 ? '+' : '') + pts, bal.x, bal.y, bal.type === 'bomb' ? '#111827' : COLORS[i], 900, 0.05);
      if (bal.type === 'bomb') sfx.buzzer(); else if (bal.type === 'gold') sfx.bonus(); else sfx.click();
      updateHud();
      return false;
    });
  });
}
async function balloonRound(tok) {
  msg('فقّعوا البالونات بإيديكم! 🎈<small>⭐ الذهبي +30 — 💣 القنبلة −20 لا تلمسوها!</small>');
  await pausableSleep(tok, 1800);
  msg('');
  if (tok !== gameToken) return;
  if (!await countdown(tok, 600)) return;
  S.balloons = []; S.pops = [];
  const dur = 15000;
  S.bal = { gain: S.players.map(() => 0), next: 0, last: performance.now() };
  S.phase = 'play';
  let end = performance.now() + dur;
  while (tok === gameToken && performance.now() < end) {
    if (S.paused) { const p0 = performance.now(); await waitPause(tok); end += performance.now() - p0; S.bal.last = performance.now(); continue; }
    $('#round').textContent = `جولة ${S.round} من ${S.settings.rounds} — ⏱ ${Math.ceil((end - performance.now()) / 1000)}`;
    await sleep(200);
  }
  if (tok !== gameToken) return;
  S.phase = 'count';
  S.balloons = [];
  const deltas = S.bal.gain.slice();
  S.bal = null;
  sfx.bonus();
  S.players.forEach((p, i) => { p.last = deltas[i]; });
  deltas.forEach((d, i) => floaterOver(i, `🎈 ${d >= 0 ? '+' : ''}${d}`, 2200));
  updateHud(deltas);
  $('#round').textContent = `جولة ${S.round} من ${S.settings.rounds}`;
  await pausableSleep(tok, 1800);
}

// ======================= الدفعة الثانية من ألعاب الحركة =======================
const HANDS = [15, 16, 19, 20];
const FEET = [27, 28, 31, 32];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const diff = () => (S.round - 1) / Math.max(1, S.settings.rounds - 1);
const pxDist = (ax, ay, bx, by) => Math.hypot((ax - bx) * W, (ay - by) * H);
const ptsOf = (b, ks, t = 0.3) => ks.map(k => b.pts[k]).filter(p => p && p.v > t);
// مسافة نقطة عن خط (بالبكسل)
function segDist(px, py, ax, ay, bx, by) {
  const X = px * W, Y = py * H, A = ax * W, B = ay * H, C = bx * W, D = by * H;
  const dx = C - A, dy = D - B, L = dx * dx + dy * dy;
  const t = L ? clamp(((X - A) * dx + (Y - B) * dy) / L, 0, 1) : 0;
  return Math.hypot(X - (A + t * dx), Y - (B + t * dy));
}
// مقدمة كل لعبة: رسالة + عد تنازلي سريع
async function intro(tok, html, ms = 1800) {
  msg(html); sfx.pass();
  await pausableSleep(tok, ms);
  msg('');
  if (tok !== gameToken) return false;
  return countdown(tok, 600);
}
// نلعب لمدة معينة (والإيقاف ما ينحسب). until: يخلص قبل الوقت
async function playFor(tok, dur, until) {
  S.phase = 'play';
  let end = performance.now() + dur;
  while (tok === gameToken && performance.now() < end) {
    if (S.paused) { const p0 = performance.now(); await waitPause(tok); end += performance.now() - p0; if (S.m) S.m.last = performance.now(); continue; }
    if (until && until()) break;
    $('#round').textContent = `جولة ${S.round} من ${S.settings.rounds} — ⏱ ${Math.ceil((end - performance.now()) / 1000)}`;
    await sleep(150);
  }
  $('#round').textContent = `جولة ${S.round} من ${S.settings.rounds}`;
  if (tok !== gameToken) return false;
  S.phase = 'count';
  return true;
}
// وقت الرسم بين فريمين (يوگف إذا اللعبة موقفة)
function tickDt(now) {
  const m = S.m;
  if (!m) return 0;
  const dt = Math.min(80, now - (m.last || now)) / 1000;
  m.last = now;
  return S.phase === 'play' && !S.paused ? dt : 0;
}
function handDots(icon) {
  if (S.phase !== 'play') return;
  S.live.forEach((b, i) => {
    if (!b) return;
    [15, 16].forEach(k => {
      const p = b.pts[k];
      if (p.v < 0.3) return;
      ctx.save();
      if (icon) { ctx.font = `${H * 0.07}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(icon, p.x * W, p.y * H); }
      else { ctx.beginPath(); ctx.arc(p.x * W, p.y * H, H * 0.03, 0, Math.PI * 2); ctx.lineWidth = H * 0.008; ctx.strokeStyle = '#fff'; ctx.fillStyle = COLORS[i]; ctx.fill(); ctx.stroke(); }
      ctx.restore();
    });
  });
}
function emoji(e, x, y, size, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.font = `${size}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, 0, 0);
  ctx.restore();
}
function addScore(i, pts, x, y, color) {
  S.m.gain[i] += pts;
  S.players[i].score = Math.max(0, S.players[i].score + pts);
  if (x != null) floater((pts > 0 ? '+' : '') + pts, x, y, color || COLORS[i], 900, 0.05);
  updateHud();
}
function endTimed(icon) {
  const deltas = S.m.gain.slice();
  S.players.forEach((p, i) => { p.last = deltas[i]; });
  deltas.forEach((d, i) => floaterOver(i, `${icon} ${d >= 0 ? '+' : ''}${d}`, 2200));
  updateHud(deltas);
  sfx.bonus();
}
const newM = extra => (S.m = Object.assign({ gain: S.players.map(() => 0), last: performance.now() }, extra));

// ---------- 🍉 قطّع الفواكه ----------
const FRUITS = ['🍉', '🍎', '🍊', '🍌', '🍍', '🍇', '🥝', '🍑', '🍓', '🥭', '🍋'];
function fruitDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'fruit') return;
  const dt = tickDt(now);
  if (dt && now >= m.next) {
    const d = diff();
    m.next = now + (900 - d * 350) * rnd(0.6, 1.3) / Math.max(1, S.players.length * 0.6);
    const x = rnd(0.12, 0.88);
    m.items.push({ x, y: 1.1, vx: (0.5 - x) * rnd(0.2, 0.45), vy: -rnd(1.05, 1.3), r: 0.065, rot: 0, spin: rnd(-3, 3),
      bomb: Math.random() < 0.13 + d * 0.06, e: FRUITS[Math.floor(Math.random() * FRUITS.length)] });
  }
  const G = 1.1;
  m.items.forEach(f => { f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.spin * dt; emoji(f.bomb ? '💣' : f.e, f.x * W, f.y * H, f.r * 2 * H, f.rot); });
  m.items = m.items.filter(f => f.y < 1.25);
  // الأنصاص المقطوعة
  m.halves.forEach(h => {
    h.vy += G * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.spin * dt;
    ctx.save(); ctx.translate(h.x * W, h.y * H); ctx.rotate(h.rot);
    const R = h.r * H;
    ctx.beginPath(); ctx.rect(h.side < 0 ? -R * 1.2 : 0, -R * 1.2, R * 1.2, R * 2.4); ctx.clip();
    ctx.font = `${R * 2}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(h.e, 0, 0);
    ctx.restore();
  });
  m.halves = m.halves.filter(h => h.y < 1.25);
  // أثر الإيد (مثل السيف)
  m.trails.forEach((tr, i) => {
    const pts = tr.filter(p => now - p.t < 220);
    m.trails[i] = pts;
    if (pts.length < 2) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = COLORS[i]; ctx.shadowBlur = H * 0.03;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = H * 0.018;
    ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(p.x * W, p.y * H) : ctx.moveTo(p.x * W, p.y * H))); ctx.stroke();
    ctx.restore();
  });
}
function fruitPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'fruit') return;
  S.live.forEach((b, i) => {
    if (!b || i >= S.players.length) return;
    [15, 16].forEach(k => {
      const p = b.pts[k], key = i * 100 + k, prev = m.prev[key];
      if (p.v < 0.3) { delete m.prev[key]; return; }
      m.prev[key] = { x: p.x, y: p.y, t: now };
      if (k === 16 || !m.trails[i].length || now - m.trails[i][m.trails[i].length - 1].t > 30) m.trails[i].push({ x: p.x, y: p.y, t: now });
      if (!prev || now - prev.t > 300) return;
      const speed = pxDist(p.x, p.y, prev.x, prev.y) / H / ((now - prev.t) / 1000);
      if (speed < 1.1) return;               // لازم ضربة سريعة
      m.items = m.items.filter(f => {
        if (segDist(f.x, f.y, prev.x, prev.y, p.x, p.y) > f.r * H * 1.2) return true;
        if (f.bomb) { addScore(i, -20, f.x, f.y, '#111827'); sfx.buzzer(); S.pops.push({ x: f.x, y: f.y, r: f.r * 1.5, color: '#ef4444', t0: now }); return false; }
        addScore(i, 10, f.x, f.y);
        sfx.click();
        [-1, 1].forEach(side => m.halves.push({ x: f.x, y: f.y, vx: f.vx + side * 0.25, vy: f.vy * 0.3 - 0.2, rot: f.rot, spin: side * 4, r: f.r, e: f.e, side }));
        return false;
      });
    });
  });
}
async function fruitRound(tok) {
  if (!await intro(tok, 'قطّعوا الفواكه! 🍉🔪<small>اضربوا بإيديكم ضربة سريعة — 💣 القنبلة −20 لا تلمسوها!</small>')) return;
  newM({ kind: 'fruit', items: [], halves: [], next: 0, prev: {}, trails: S.players.map(() => []) });
  S.pops = [];
  if (!await playFor(tok, 15000)) return;
  endTimed('🍉');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ---------- 🥊 الملاكمة ----------
function boxDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'box') return;
  const dt = tickDt(now);
  if (dt) {
    m.age += dt * 1000;
    S.players.forEach((p, i) => {
      const b = S.live[i];
      if (!b || m.targets.filter(t => t.i === i).length >= 2 || m.age < m.next[i]) return;
      m.next[i] = m.age + rnd(500, 1000);
      const reach = b.size * 0.6 * H / W;
      m.targets.push({ i, x: clamp(b.cx + rnd(-reach, reach), 0.06, 0.94), y: clamp(b.top + rnd(-0.02, b.size * 0.45), 0.1, 0.85),
        r: 0.058, born: m.age, life: 1900 - diff() * 700 });
    });
  }
  m.targets = m.targets.filter(t => {
    const k = (m.age - t.born) / t.life;
    if (k >= 1) { m.miss.push({ x: t.x, y: t.y, t0: now }); return false; }
    const x = t.x * W, y = t.y * H, R = t.r * H * Math.min(1, (m.age - t.born) / 150);
    ctx.save();
    [1, 0.66, 0.33].forEach((f, j) => { ctx.beginPath(); ctx.arc(x, y, R * f, 0, Math.PI * 2); ctx.fillStyle = j % 2 ? '#fff' : COLORS[t.i]; ctx.fill(); });
    ctx.beginPath(); ctx.arc(x, y, R * 1.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k));
    ctx.lineWidth = H * 0.009; ctx.strokeStyle = '#fde047'; ctx.stroke();
    ctx.restore();
    return true;
  });
  m.miss = m.miss.filter(o => now - o.t0 < 500);
  m.miss.forEach(o => { ctx.save(); ctx.globalAlpha = 1 - (now - o.t0) / 500; emoji('💨', o.x * W, o.y * H, H * 0.07); ctx.restore(); });
  handDots('🥊');
}
function boxPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'box') return;
  S.live.forEach((b, i) => {
    if (!b || i >= S.players.length) return;
    const hands = ptsOf(b, HANDS);
    m.targets = m.targets.filter(t => {
      if (t.i !== i || !hands.some(h => pxDist(h.x, h.y, t.x, t.y) < t.r * H * 1.35)) return true;
      const pts = 10 + Math.round(10 * (1 - (m.age - t.born) / t.life));
      addScore(i, pts, t.x, t.y);
      S.pops.push({ x: t.x, y: t.y, r: t.r, color: COLORS[i], t0: now });
      sfx.click();
      return false;
    });
  });
}
async function boxRound(tok) {
  if (!await intro(tok, 'ملاكمة! 🥊<small>اضربوا الأهداف اللي بلونكم بسرعة قبل ما تختفي</small>')) return;
  newM({ kind: 'box', targets: [], miss: [], age: 0, next: S.players.map(() => 300) });
  S.pops = [];
  if (!await playFor(tok, 15000)) return;
  endTimed('🥊');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ---------- 🧤 الصدّاد ----------
function keeperDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'keep') return;
  const dt = tickDt(now);
  if (dt) {
    m.age += dt * 1000;
    S.players.forEach((p, i) => {
      const b = S.live[i];
      if (!b || m.balls.some(o => o.i === i && !o.done) || m.age < m.next[i]) return;
      m.next[i] = m.age + rnd(700, 1300);
      const reach = b.size * 0.5 * H / W;
      m.balls.push({ i, sx: rnd(0.3, 0.7), sy: rnd(0.2, 0.35), x: clamp(b.cx + rnd(-reach, reach), 0.06, 0.94),
        y: clamp(b.top + rnd(0, b.size * 0.85), 0.1, 0.92), born: m.age, dur: 1250 - diff() * 450, done: false });
    });
    m.balls.forEach(o => {
      if (o.done || m.age - o.born < o.dur) return;
      o.done = true; o.doneAt = m.age;
      const b = S.live[o.i], pts = b ? ptsOf(b, HANDS.concat(FEET)) : [];
      const r = 0.075 * H;
      const near = q => pxDist(q.x, q.y, o.x, o.y) < r * 1.5;
      o.saved = pts.some(near) || S.hist.some(h => m.age && performance.now() - h.t < 250 && h.live[o.i] && ptsOf(h.live[o.i], HANDS.concat(FEET)).some(near));
      if (o.saved) { addScore(o.i, 15, o.x, o.y); sfx.correct(); o.vx = (o.x - 0.5) * 2 || 0.5; o.vy = -1.2; }
      else { floater('گول! 😬', o.x, o.y, '#111827', 900, 0.045); sfx.skip(); }
    });
  }
  m.balls = m.balls.filter(o => {
    if (!o.done) {
      const k = Math.min(1, (m.age - o.born) / o.dur), e = k * k;
      const x = o.sx + (o.x - o.sx) * e, y = o.sy + (o.y - o.sy) * e;
      ctx.save(); ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.arc(o.x * W, o.y * H, 0.075 * H, 0, Math.PI * 2); ctx.lineWidth = H * 0.006; ctx.setLineDash([H * 0.015, H * 0.012]); ctx.strokeStyle = COLORS[o.i]; ctx.stroke();
      ctx.restore();
      emoji('⚽', x * W, y * H, (0.03 + 0.12 * e) * H, k * 8);
      return true;
    }
    const t = (m.age - o.doneAt) / 1000;
    if (t > 0.6) return false;
    if (o.saved) emoji('⚽', (o.x + o.vx * t) * W, (o.y + o.vy * t + 1.5 * t * t) * H, 0.15 * H, t * 10);
    else { ctx.save(); ctx.globalAlpha = 1 - t / 0.6; emoji('⚽', o.x * W, o.y * H, (0.15 + t * 0.3) * H); ctx.restore(); }
    return true;
  });
  handDots('🧤');
}
async function keeperRound(tok) {
  if (!await intro(tok, 'الصدّاد! 🧤<small>كرات جاية عليكم — صدّوها بإيديكم أو رجليكم</small>')) return;
  newM({ kind: 'keep', balls: [], age: 0, next: S.players.map((p, i) => 400 + i * 300) });
  if (!await playFor(tok, 15000)) return;
  endTimed('🧤');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ---------- 🔴 الليزر ----------
const ankY = b => { const a = ptsOf(b, [27, 28, 29, 30], 0.35); return a.length ? Math.max(...a.map(p => p.y)) : null; };
function laserDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'laser' || !m.wave) return;
  const w = m.wave;
  const firing = w.state === 'fire';
  const blink = firing || Math.floor(now / 140) % 2 === 0;
  ctx.save();
  ctx.lineCap = 'round';
  const line = (x1, y1, x2, y2) => {
    if (firing) {
      ctx.shadowColor = '#ef4444'; ctx.shadowBlur = H * 0.05;
      ctx.strokeStyle = '#fecaca'; ctx.lineWidth = H * 0.022; ctx.setLineDash([]);
    } else {
      ctx.shadowBlur = 0; ctx.strokeStyle = blink ? 'rgba(239,68,68,.95)' : 'rgba(239,68,68,.35)'; ctx.lineWidth = H * 0.008; ctx.setLineDash([H * 0.03, H * 0.02]);
    }
    ctx.beginPath(); ctx.moveTo(x1 * W, y1 * H); ctx.lineTo(x2 * W, y2 * H); ctx.stroke();
    if (firing) { ctx.shadowBlur = 0; ctx.strokeStyle = '#ef4444'; ctx.lineWidth = H * 0.008; ctx.stroke(); }
  };
  if (w.type === 'vert') w.xs.forEach(x => line(x, 0, x, 1));
  else line(0, w.y, 1, w.y);
  if (!firing) {
    const t = w.type === 'low' ? '🦘 اقفزوا!' : w.type === 'high' ? '🙇 انحنوا!' : '↔️ ابتعدوا عن الخط!';
    if (w.type === 'vert') w.xs.forEach(x => label(ctx, '⚠️', x * W, H * 0.08, '#ef4444', H * 0.045));
    else label(ctx, t, W / 2, (w.type === 'low' ? w.y - 0.08 : w.y - 0.07) * H, '#ef4444', H * 0.05);
  }
  ctx.restore();
}
function laserPose() {
  const m = S.m;
  if (!m || m.kind !== 'laser' || !m.wave || m.wave.state !== 'fire') return;
  const w = m.wave;
  S.players.forEach((p, i) => {
    const b = S.live[i], base = w.base[i];
    if (!b || !base) return;
    if (w.type === 'low') { const a = ankY(b); if (a != null && base.ank - a > 0.045 * base.size) w.ok[i] = true; }
    else if (w.type === 'high') { if (b.pts[0].v > 0.4 && b.pts[0].y > base.sh) w.ok[i] = true; }
    else if (w.xs.some(x => skeletonHits(b.pts, { x: x - 0.004, y: 0, w: 0.008, h: 1 }))) w.hit[i] = true;
  });
}
async function laserRound(tok) {
  if (!await intro(tok, 'الليزر! 🔴<small>اقفزوا، انحنوا، أو ابتعدوا قبل ما ينطلق الليزر</small>', 1600)) return;
  newM({ kind: 'laser', wave: null });
  const WAVES = 4, warn = (SPEED[S.settings.speed] || 1000) * 1.5;
  let lastType = '';
  for (let k = 0; k < WAVES && tok === gameToken; k++) {
    const pool = ['low', 'high', 'vert'].filter(t => t !== lastType && (S.round > 1 || t !== 'low'));
    const type = pool[Math.floor(Math.random() * pool.length)];
    lastType = type;
    const base = S.players.map((p, i) => {
      const b = S.live[i];
      if (!b) return null;
      const sh = vis(b, [11, 12], 0.4) ? (b.pts[11].y + b.pts[12].y) / 2 : b.top + b.size * 0.18;
      return { ank: ankY(b) ?? b.bottom, sh, nose: b.pts[0].y, size: b.size };
    });
    const got = base.filter(Boolean);
    const avg = f => (got.length ? got.reduce((s, x) => s + f(x), 0) / got.length : 0.5);
    const w = { type, state: 'warn', base, ok: S.players.map(() => false), hit: S.players.map(() => false) };
    if (type === 'low') w.y = clamp(avg(x => x.ank) - 0.03, 0.6, 0.97);
    else if (type === 'high') w.y = clamp(avg(x => (x.nose + x.sh) / 2), 0.08, 0.6);
    else {
      const live = S.players.map((p, i) => S.live[i]).filter(Boolean);
      const xs = shuffle(live.map(b => b.cx)).slice(0, Math.max(1, Math.ceil(live.length / 2)));
      w.xs = xs.length ? xs : [0.5];
    }
    m_set(w);
    sfx.tick();
    await pausableSleep(tok, warn);
    if (tok !== gameToken) return;
    w.state = 'fire'; S.phase = 'play';
    sfx.buzzer();
    await pausableSleep(tok, 650);
    if (tok !== gameToken) return;
    S.phase = 'count';
    S.players.forEach((p, i) => {
      if (!base[i] && !S.live[i]) return;
      const safe = type === 'vert' ? !w.hit[i] : w.ok[i];
      if (safe) { S.m.gain[i] += 25; S.players[i].score += 25; floaterOver(i, '✓ +25', 1000); }
      else floaterOver(i, '⚡ انضربت!', 1000);
    });
    updateHud();
    if (w.ok.some(Boolean) || type === 'vert') sfx.correct();
    S.m.wave = null;
    await pausableSleep(tok, 800);
  }
  if (tok !== gameToken) return;
  const deltas = S.m.gain.slice();
  S.players.forEach((p, i) => { p.last = deltas[i]; });
  updateHud(deltas);
  S.m = null;
  await pausableSleep(tok, 1000);
}
function m_set(w) { if (S.m) S.m.wave = w; }

// ---------- 💪 تحدي التمارين ----------
const EXERCISES = {
  squat: { name: 'قرفصاء 🏋️', fig: POSES.squat.fig,
    down: b => POSES.squat.test(b),
    up: b => { if (!vis(b, [23, 24, 25, 26])) return false; const { P, torso } = frame(b); return (P(25).y + P(26).y) / 2 - (P(23).y + P(24).y) / 2 > 0.75 * torso; } },
  jacks: { name: 'قفز وفتح الإيدين 🙌', fig: POSES.handsUp.fig,
    down: b => vis(b, [11, 12, 15, 16]) && b.pts[15].y > b.pts[11].y && b.pts[16].y > b.pts[12].y,
    up: b => POSES.handsUp.test(b) },
  touch: { name: 'إيد فوگ وإيد تلمس الركبة 🤸', fig: POSES.rightUp.fig,
    down: b => vis(b, [15, 16, 25, 26], 0.35) && (b.pts[15].y > b.pts[25].y - 0.03 || b.pts[16].y > b.pts[26].y - 0.03),
    up: b => vis(b, [0, 15, 16]) && (b.pts[15].y < b.pts[0].y || b.pts[16].y < b.pts[0].y) },
};
function exPose() {
  const m = S.m;
  if (!m || m.kind !== 'ex') return;
  S.players.forEach((p, i) => {
    const b = S.live[i];
    if (!b) return;
    if (m.st[i] !== 'down' && m.ex.down(b)) m.st[i] = 'down';
    else if (m.st[i] === 'down' && m.ex.up(b)) {
      m.st[i] = 'up'; m.n[i]++;
      S.m.gain[i] += 10; S.players[i].score += 10;
      sfx.click(); updateHud();
    }
  });
}
function exDraw() {
  const m = S.m;
  if (!m || m.kind !== 'ex') return;
  drawSign();
  S.live.forEach((b, i) => {
    if (!b || i >= S.players.length) return;
    label(ctx, `💪 ${m.n[i]}`, b.headX * W, Math.min(0.92, b.bottom + 0.02) * H - H * 0.03, COLORS[i], H * 0.07);
  });
}
async function exRound(tok) {
  const keys = Object.keys(EXERCISES).filter(k => k !== S.lastEx);
  const key = keys[Math.floor(Math.random() * keys.length)];
  S.lastEx = key;
  const ex = EXERCISES[key];
  S.sign = { pose: { fig: ex.fig } };
  if (!await intro(tok, `تحدي: ${ex.name}<small>منو يسوي أكثر عدد خلال 20 ثانية؟ كل وحدة +10</small>`, 2200)) { S.sign = null; return; }
  newM({ kind: 'ex', ex, st: S.players.map(() => ''), n: S.players.map(() => 0) });
  if (!await playFor(tok, 20000)) { S.sign = null; return; }
  const deltas = S.m.gain.slice();
  S.players.forEach((p, i) => { p.last = deltas[i]; });
  const best = Math.max(...S.m.n);
  S.m.n.forEach((n, i) => floaterOver(i, n === best && n > 0 ? `🏆 ${n}` : `${n}`, 2200));
  updateHud(deltas);
  sfx.bonus();
  await pausableSleep(tok, 2000);
  S.m = null; S.sign = null;
}

// ---------- 🏃 اركض بمكانك ----------
const RUN_GOAL = 36;
function runSide(b) {
  const { P, torso } = frame(b);
  const L = P(25), R = P(26), hl = P(23), hr = P(24);
  if (L.v > 0.4 && R.v > 0.4 && hl.v > 0.4 && hr.v > 0.4) {
    if (L.y - hl.y < 0.5 * torso) return 'L';
    if (R.y - hr.y < 0.5 * torso) return 'R';
    return '';
  }
  // الرجلين ما مبينة: نحسب حركة الإيدين (مثل الركض)
  if (vis(b, [13, 14, 15, 16], 0.4)) {
    if (P(15).y < P(13).y - 0.1 * torso && P(16).y > P(14).y) return 'L';
    if (P(16).y < P(14).y - 0.1 * torso && P(15).y > P(13).y) return 'R';
  }
  return '';
}
function runPose() {
  const m = S.m;
  if (!m || m.kind !== 'run') return;
  S.players.forEach((p, i) => {
    const b = S.live[i];
    if (!b || m.order.includes(i)) return;
    const s = runSide(b);
    if (s && s !== m.side[i]) {
      m.side[i] = s;
      m.pos[i]++;
      if (m.pos[i] >= RUN_GOAL) { m.order.push(i); floaterOver(i, ['🥇', '🥈', '🥉', '4️⃣'][m.order.length - 1], 1600); sfx.correct(); }
    }
  });
}
function runDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'run') return;
  const n = S.players.length, lh = 0.08, top = 0.87 - n * lh;
  ctx.save();
  S.players.forEach((p, i) => {
    const y = (top + i * lh) * H, h = lh * H * 0.9;
    roundRect(ctx, W * 0.03, y, W * 0.94, h, h * 0.25);
    ctx.fillStyle = 'rgba(21,128,61,.78)'; ctx.fill();
    ctx.lineWidth = H * 0.006; ctx.strokeStyle = COLORS[i]; ctx.stroke();
    emoji('🏁', W * 0.94, y + h / 2, h * 0.8);
    const k = Math.min(1, m.pos[i] / RUN_GOAL), x = W * (0.07 + 0.82 * k);
    const bob = S.phase === 'play' && !m.order.includes(i) ? Math.sin(now / 80 + i) * h * 0.06 : 0;
    ctx.save(); ctx.translate(x, y + h / 2 + bob); ctx.scale(-1, 1); emoji('🏃', 0, 0, h * 0.9); ctx.restore();
    ctx.font = `800 ${h * 0.42}px Cairo, sans-serif`; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(p.name, W * 0.045, y + h / 2);
  });
  ctx.restore();
}
async function runRound(tok) {
  if (!await intro(tok, 'اركضوا بمكانكم! 🏃<small>ارفعوا ركبكم بسرعة — يمين، يسار، يمين…</small>')) return;
  newM({ kind: 'run', pos: S.players.map(() => 0), side: S.players.map(() => ''), order: [] });
  const live = () => S.players.map((p, i) => i).filter(i => S.live[i] || S.m.pos[i] > 0);
  let firstAt = 0;
  if (!await playFor(tok, 30000, () => {
    if (S.m.order.length && !firstAt) firstAt = performance.now();
    return S.m.order.length >= S.players.length || live().every(i => S.m.order.includes(i)) && S.m.order.length > 0 || (firstAt && performance.now() - firstAt > 8000);
  })) return;
  const PTS = [100, 70, 50, 30];
  const deltas = S.players.map((p, i) => { const k = S.m.order.indexOf(i); return k >= 0 ? PTS[k] : Math.round(S.m.pos[i] / RUN_GOAL * 25); });
  finishRound(deltas, deltas.map(d => `🏃 +${d}`));
  sfx.bonus();
  await pausableSleep(tok, 2200);
  S.m = null;
}

// ---------- 🎈 خلّيها بالهوا ----------
function keepupSpawn(i) {
  const b = S.live[i];
  const x = b ? b.headX : (i + 0.5) / S.players.length;
  return { i, x: clamp(x, 0.08, 0.92), y: b ? Math.max(0.08, b.top - 0.2) : 0.15, vx: 0, vy: 0, cool: 0, dropAt: 0 };
}
function keepupDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'up') return;
  const dt = tickDt(now);
  m.balls.forEach(o => {
    if (o.dropAt) {
      if (dt && now - o.dropAt > 900) Object.assign(o, keepupSpawn(o.i));
      else { ctx.save(); ctx.globalAlpha = Math.max(0, 1 - (now - o.dropAt) / 900); emoji('💥', o.x * W, 0.95 * H, H * 0.12); ctx.restore(); }
      return;
    }
    if (dt) {
      o.vy += 0.42 * dt; o.vx *= Math.pow(0.6, dt);
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.x < 0.05) { o.x = 0.05; o.vx = Math.abs(o.vx); }
      if (o.x > 0.95) { o.x = 0.95; o.vx = -Math.abs(o.vx); }
      if (o.y < 0.06) { o.y = 0.06; o.vy = Math.abs(o.vy) * 0.3; }
      if (o.y > 1.02) {
        o.dropAt = now; m.drops[o.i]++;
        if (m.gain[o.i] > 0) addScore(o.i, -Math.min(20, m.gain[o.i]), o.x, 0.9, '#111827');
        sfx.buzzer();
        return;
      }
    }
    const R = 0.075 * H, x = o.x * W, y = o.y * H;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y + R); ctx.quadraticCurveTo(x + R * 0.3, y + R * 1.6, x, y + R * 2.2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y, R * 0.86, R, 0, 0, Math.PI * 2); ctx.fillStyle = COLORS[o.i]; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.font = `800 ${R * 0.8}px Cairo, sans-serif`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(m.hits[o.i]), x, y + R * 0.05);
    ctx.restore();
  });
  handDots();
}
function keepupPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'up') return;
  m.balls.forEach(o => {
    const b = S.live[o.i];
    if (!b || o.dropAt || now < o.cool) return;
    const pts = ptsOf(b, [0].concat(HANDS));
    const h = pts.find(q => pxDist(q.x, q.y, o.x, o.y) < 0.075 * H * 1.35);
    if (!h) return;
    o.cool = now + 380;
    o.vy = -rnd(0.62, 0.78);
    o.vx = clamp(o.vx + (o.x - h.x) * 3 + rnd(-0.08, 0.08), -0.4, 0.4);
    m.hits[o.i]++;
    addScore(o.i, 10);
    sfx.click();
  });
}
async function keepupRound(tok) {
  if (!await intro(tok, 'خلّوها بالهوا! 🎈<small>كل واحد إله بالون بلونه — ضربوه لفوگ ولا تخلوه يوگع</small>')) return;
  newM({ kind: 'up', balls: S.players.map((p, i) => keepupSpawn(i)), hits: S.players.map(() => 0), drops: S.players.map(() => 0) });
  if (!await playFor(tok, 20000)) return;
  endTimed('🎈');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ---------- ✍️ ارسم بالهوا ----------
const SHAPES = {
  circle: { name: 'دائرة ⭕', pts: [...Array(48)].map((_, k) => [Math.cos(k / 48 * Math.PI * 2), Math.sin(k / 48 * Math.PI * 2)]).concat([[1, 0]]) },
  star: { name: 'نجمة ⭐', pts: [...Array(11)].map((_, k) => { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.42 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }) },
  heart: { name: 'قلب ❤️', pts: [...Array(49)].map((_, k) => { const t = k / 48 * Math.PI * 2; return [Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]; }) },
  triangle: { name: 'مثلث 🔺', pts: [[0, -1], [0.95, 0.75], [-0.95, 0.75], [0, -1]] },
  square: { name: 'مربع ⬜', pts: [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85], [-0.85, -0.85]] },
  zigzag: { name: 'زگزاگ ⚡', pts: [[-1, 0.4], [-0.5, -0.4], [0, 0.4], [0.5, -0.4], [1, 0.4]] },
};
// نقسم الشكل لنقاط متساوية
function resample(pts, n) {
  const segs = [];
  let total = 0;
  for (let k = 1; k < pts.length; k++) { const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); segs.push(l); total += l; }
  const out = [];
  for (let j = 0; j < n; j++) {
    let d = j / (n - 1) * total, k = 0;
    while (k < segs.length - 1 && d > segs[k]) { d -= segs[k]; k++; }
    const t = segs[k] ? d / segs[k] : 0;
    out.push([pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t]);
  }
  return out;
}
function shapePlace(i) {
  const n = S.players.length, colW = W / n;
  const size = Math.min(colW * 0.4, H * 0.3);
  return { cx: colW * (i + 0.5), cy: H * 0.45, size };
}
function airPen(b) {
  const c = [19, 20].map(k => b.pts[k]).filter(p => p.v > 0.35);
  if (!c.length) return null;
  const p = c.reduce((a, q) => (q.y < a.y ? q : a));
  // نرسم بس إذا الإيد فوگ الخصر
  const hip = ptsOf(b, [23, 24]);
  if (hip.length && p.y > Math.min(...hip.map(q => q.y))) return null;
  return p;
}
function airPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'air') return;
  S.players.forEach((pl, i) => {
    const b = S.live[i];
    const p = b && airPen(b);
    if (!p) { m.lift[i] = true; return; }
    m.trails[i].push({ x: p.x * W, y: p.y * H, br: m.lift[i] });
    m.lift[i] = false;
  });
}
function airDraw() {
  const m = S.m;
  if (!m || m.kind !== 'air') return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  S.players.forEach((pl, i) => {
    const { cx, cy, size } = shapePlace(i);
    ctx.beginPath();
    m.shape.pts.forEach(([x, y], k) => (k ? ctx.lineTo(cx + x * size, cy + y * size) : ctx.moveTo(cx + x * size, cy + y * size)));
    ctx.lineWidth = H * 0.05; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
    ctx.lineWidth = H * 0.008; ctx.setLineDash([H * 0.02, H * 0.015]); ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]);
    const tr = m.trails[i];
    ctx.lineWidth = H * 0.018; ctx.strokeStyle = COLORS[i]; ctx.shadowColor = COLORS[i]; ctx.shadowBlur = H * 0.02;
    ctx.beginPath();
    tr.forEach((p, k) => (k && !p.br ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke(); ctx.shadowBlur = 0;
    if (m.score) label(ctx, `${m.score[i]}%`, cx, cy + size + H * 0.08, COLORS[i], H * 0.06);
  });
  ctx.restore();
  if (S.phase === 'play') S.live.forEach((b, i) => {
    const p = b && i < S.players.length && airPen(b);
    if (p) emoji('☝️', p.x * W, p.y * H - H * 0.03, H * 0.07);
  });
}
function airScore(i) {
  const m = S.m, { cx, cy, size } = shapePlace(i);
  const tr = m.trails[i];
  if (tr.length < 5) return 0;
  const sp = resample(m.shape.pts, 80).map(([x, y]) => [cx + x * size, cy + y * size]);
  const tol = size * 0.22;
  const covered = sp.filter(([x, y]) => tr.some(p => Math.hypot(p.x - x, p.y - y) < tol)).length / sp.length;
  const precise = tr.filter(p => sp.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < tol * 1.4)).length / tr.length;
  return Math.round(100 * covered * (0.35 + 0.65 * precise));
}
async function airRound(tok) {
  const keys = Object.keys(SHAPES).filter(k => k !== S.lastShape);
  const key = keys[Math.floor(Math.random() * keys.length)];
  S.lastShape = key;
  newM({ kind: 'air', shape: SHAPES[key], trails: S.players.map(() => []), lift: S.players.map(() => true), score: null });
  if (!await intro(tok, `ارسموا ${SHAPES[key].name} بإصبعكم ☝️<small>مشّوا إصبعكم على الخط اللي بصفحتكم</small>`, 2200)) { S.m = null; return; }
  S.m.trails = S.players.map(() => []);
  if (!await playFor(tok, 11000)) return;
  S.m.score = S.players.map((p, i) => airScore(i));
  const deltas = S.m.score.slice();
  finishRound(deltas, deltas.map(d => `✍️ ${d}`));
  sfx.bonus();
  await pausableSleep(tok, 2600);
  S.m = null;
}

const MODES = {
  dodge: { round: dodgeRound },
  balloons: { round: balloonRound, onPose: balloonHits, draw: drawBalloons, detectMs: 55 },
  wall: { round: wallRound, draw: drawWall },
  freeze: { round: freezeRound, onPose: freezeTrack, detectMs: 90 },
  simon: { round: simonRound, onPose: simonTrack, draw: drawSign, detectMs: 80 },
  fruit: { round: fruitRound, onPose: fruitPose, draw: n => { fruitDraw(n); drawBalloons(n); }, detectMs: 50 },
  boxing: { round: boxRound, onPose: boxPose, draw: n => { boxDraw(n); drawBalloons(n); }, detectMs: 55 },
  keeper: { round: keeperRound, draw: keeperDraw, detectMs: 55 },
  laser: { round: laserRound, onPose: laserPose, draw: laserDraw, detectMs: 50 },
  exercise: { round: exRound, onPose: exPose, draw: exDraw, detectMs: 70 },
  run: { round: runRound, onPose: runPose, draw: runDraw, detectMs: 60 },
  keepup: { round: keepupRound, onPose: keepupPose, draw: keepupDraw, detectMs: 50 },
  airdraw: { round: airRound, onPose: airPose, draw: airDraw, detectMs: 50 },
};
