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
  settings: { players: 2, rounds: 8, speed: 'normal', cam: 'user', mode: 'dodge', flip: 'no' },
  names: ['', '', '', ''],
  players: [], round: 0, phase: 'setup', paused: false,
  boxes: [], boxesAt: 0, mirror: true,
  live: [],                        // أجسام الكاميرا الحالية (مرتبة حسب اللاعب)
  handsSince: 0, winner: -1, confetti: [],
  floaters: [], balloons: [], pops: [], wall: null, sign: null,
  hist: [], bal: null, simon: null, freeze: null, m: null, curMode: null,
};
window.__DODGE = S;
window.__dodgeTest = () => ({ trackBodies, liveFromTrack, crossed });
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
  keepup: { icon: '🎈', name: 'خلّيها بالهوا', rule: 'ضربوا بالونكم لفوگ ولا تخلوه يوگع' },
  airdraw: { icon: '✍️', name: 'ارسم بالهوا', rule: 'ارسموا الشكل بإصبعكم بالهوا، والأدق يفوز' },
  catch: { icon: '🧺', name: 'الصيّاد', rule: 'الزموا الحلويات بإيديكم وابتعدوا عن الخايسة' },
  rhythm: { icon: '💃', name: 'رقصة الإيقاع', rule: 'سوّوا الحركة بوقتها ويا الموسيقى بالضبط' },
  volley: { icon: '🏐', name: 'الكرة الطائرة', rule: 'يسار ضد يمين — ضربوا الكرة لصفحة الثانية' },
  bomb: { icon: '💣', name: 'القنبلة الموقوتة', rule: 'القنبلة فوق راسك؟ المس 👋 بسرعة حتى تمررها لغيرك قبل ما تنفجر!' },
  spell: { icon: '🔤', name: 'ركّب الكلمة', rule: 'شوفوا الصورة، والمسوا الحروف بالترتيب الصح' },
  count: { icon: '🔢', name: 'عدّ بسرعة', rule: 'عدّوا الأشياء المطلوبة، وبعدين المسوا الرقم الصح' },
  mirror: { icon: '🪞', name: 'المراية المجنونة', rule: 'قبعات ونظارات وروس چبيرة — ارفع إيد وحدة فوق راسك حتى يتغير شكلك. للضحك، بدون نقاط' },
  ski: { icon: '🏂', name: 'المتزلج', rule: 'تحركوا يمين ويسار، اجمعوا الذهب وتفادوا الصخور' },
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
$('.seg[data-key="cam"]').addEventListener('click', () => { if (stream) openCamera().catch(camError); });
$('.seg[data-key="flip"]').addEventListener('click', applyMirror);

// ---------- كاشف الجسم ----------
let landmarker = null, loading = null, lastTs = 0, tuning = false;
// قناع الجسم ثقيل ونحتاجه بس بـ«تفاداها»، فنشغّله وقت الحاجة. ولاعب زيادة حتى المتفرج ما ياخذ مكان لاعب
let tuned = { numPoses: 3, outputSegmentationMasks: false };
async function tune(masks, poses) {
  if (!landmarker || (tuned.numPoses === poses && tuned.outputSegmentationMasks === masks)) return;
  tuning = true;
  try { tuned = { numPoses: poses, outputSegmentationMasks: masks }; await landmarker.setOptions(tuned); }
  catch (e) { console.warn(e); }
  finally { tuning = false; }
}
function loadModel() {
  if (landmarker) return Promise.resolve(landmarker);
  if (loading) return loading;
  $('#d-load-note').textContent = 'جاري تجهيز كاشف الجسم… (أول مرة ياخذ كم ثانية)';
  loading = (async () => {
    const base = new URL('vendor/mediapipe/', location.href).href;
    const fs = await FilesetResolver.forVisionTasks(base + 'wasm');
    const opts = delegate => ({
      baseOptions: { modelAssetPath: base + 'pose_landmarker_lite.task', delegate },
      runningMode: 'VIDEO', numPoses: tuned.numPoses, outputSegmentationMasks: tuned.outputSegmentationMasks,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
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
  if (!landmarker || tuning || v.readyState < 2) return false;
  if (window.__dodgeFake) { cb(window.__dodgeFake()); return true; }      // للفحص
  let ts = performance.now();
  if (ts <= lastTs) ts = lastTs + 1;
  lastTs = ts;
  landmarker.detectForVideo(v, ts, cb);
  return true;
}

// ---------- الكاميرا ----------
let stream = null, wakeLock = null;
let opening = null;
// يفتح الكاميرا والكاشف ويخليهم شغالين (بالقائمة وباللعب)
function openCamera() {
  if (opening) return opening.then(() => openCamera());
  opening = (async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
    save();
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    let st;
    try {
      st = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: S.settings.cam, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      });
    } catch (e) {
      if (e && e.name === 'NotAllowedError') throw e;
      st = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });   // أي كاميرا موجودة
    }
    const v = $('#cam');
    v.srcObject = st;
    await v.play();
    if (!v.videoWidth) await new Promise(r => v.addEventListener('loadedmetadata', r, { once: true }));
    stream = st;
    st.camKind = S.settings.cam;
    applyMirror();
    await loadModel();
    try { if (!wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
    document.body.classList.add('cam-on');
    loop();
  })().finally(() => { opening = null; setCamBtn(); });
  return opening;
}
function camError(e) {
  console.warn(e);
  if (stream) stopCamera();
  setCamBtn();
  toast(e && e.name === 'NotAllowedError' ? 'لازم تسمح للكاميرا حتى نلعب 📷' : 'ما گدرت أشغّل الكاميرا 😕', 3500);
}
// الشاشة لازم تكون مراية بالكاميرتين: اللاعب يباوع عالتلفزيون، فإذا راح يمين لازم صورته تروح يمين
function applyMirror() {
  S.mirror = S.settings.flip !== 'yes';
  S.track = null; S.live = []; S.hist = []; disp = [];
  hand.lock = null;
}
async function wideScreen() {      // تحتاج لمسة حقيقية، فإذا اختار بإيده ما يصير شي
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); } catch (e) { /* ignore */ }
  try { await screen.orientation.lock('landscape'); } catch (e) { /* ignore */ }
}
function setCamBtn() { $('#btn-cam').textContent = stream ? '📷 طفّي الكاميرا' : '🖐️ شغّل الكاميرا واختار بإيدك'; $('#btn-cam').classList.toggle('primary', !stream); $('#btn-cam').classList.toggle('ghost', !!stream); }
$('#btn-cam').addEventListener('click', async () => {
  sfx.unlock(); sfx.click();
  if (stream) { stopCamera(); setCamBtn(); return; }
  const btn = $('#btn-cam');
  btn.disabled = true; btn.textContent = 'لحظة، ديجهز…';
  wideScreen();
  try { await openCamera(); toast('ارفع إيدك وأشّر على اللعبة، وثبّتها حتى تنختار 🖐️', 5000); }
  catch (e) { camError(e); }
  finally { btn.disabled = false; setCamBtn(); }
});
async function startCamera() {
  sfx.unlock(); sfx.click(); save();
  const btn = $('#btn-setup-next');
  btn.disabled = true; btn.textContent = 'لحظة…';
  wideScreen();
  try {
    if (opening) await opening;
    if (!stream || !landmarker) await openCamera();
    show('d-game');
    resize();
    newGame();
  } catch (e) { camError(e); }
  finally { btn.disabled = false; btn.textContent = 'يلا نلعب ▶'; }
}
function stopCamera() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  cancelAnimationFrame(raf);
  document.body.classList.remove('cam-on');
  hideHand();
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* ignore */ }
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  // بعض الموبايلات تطفي الكاميرا لما نطلع من الصفحة، فنرجع نفتحها
  if (stream && !stream.getVideoTracks().some(t => t.readyState === 'live')) { openCamera().catch(camError); return; }
  if (stream) $('#cam').play().catch(() => {});
  if (stream && (!wakeLock || wakeLock.released)) {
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
    pts, cx, nVis: pts.filter(p => p.v > 0.5).length,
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
// ---------- تتبّع اللاعبين ----------
// كل لاعب يبقى نفس الشخص حتى لو تحرك أو راح لصفحة غيره: نطابق كل جسم بآخر مكان شفنا بيه اللاعب.
// بالانتظار (قبل ما تبدي اللعبة) الترتيب من اليسار لليمين حتى كل واحد ياخذ مكانه.
const HOLD_MS = 450;               // إذا الجسم غاب لحظة نخليه بمكانه حتى ما يختفي الاسم
function cleanBodies(bodies) {
  const ok = bodies.filter(b => b.nVis >= 7 && b.size > 0.1);
  ok.sort((a, c) => c.nVis - a.nVis);
  const out = [];
  ok.forEach(b => {     // نشيل الأجسام المكررة (نفس الشخص انكشف مرتين)
    if (!out.some(o => Math.abs(o.cx - b.cx) < 0.05 && Math.abs(o.top - b.top) < 0.08)) out.push(b);
  });
  return out;
}
const euro = (speed, dt, min, beta) => 1 / (1 + 1 / (2 * Math.PI * (min + beta * speed) * dt));
function smooth(prev, b, now) {
  if (!prev || now - prev.seen > 300) return b;
  // تنعيم حسب السرعة: إذا الإيد ثابتة نشيل الرجفة، وإذا سريعة نلحگها بدون تأخير
  const dt = Math.max(0.01, (now - prev.seen) / 1000);
  b.pts = b.pts.map((p, k) => {
    const q = prev.b.pts[k];
    if (!q || q.v < 0.3 || p.v < 0.3) return p;
    const a = euro(Math.hypot(p.x - q.x, p.y - q.y) / dt, dt, 2.5, 12);
    return { x: q.x + (p.x - q.x) * a, y: q.y + (p.y - q.y) * a, v: p.v };
  });
  return Object.assign(b, bodyInfoFromPts(b.pts));
}
function bodyInfoFromPts(pts) {
  const seen = pts.filter(p => p.v > 0.4);
  const xs = (seen.length ? seen : pts).map(p => p.x), ys = (seen.length ? seen : pts).map(p => p.y);
  const hips = [pts[23], pts[24]].filter(p => p.v > 0.3);
  const cx = hips.length ? hips.reduce((s, p) => s + p.x, 0) / hips.length : (Math.min(...xs) + Math.max(...xs)) / 2;
  const head = pts.slice(0, 11).filter(p => p.v > 0.3);
  return { cx, top: head.length ? Math.min(...head.map(p => p.y)) : Math.min(...ys), headX: head.length ? head.reduce((s, p) => s + p.x, 0) / head.length : cx,
    bottom: Math.max(...ys), size: Math.max(...ys) - Math.min(...ys) };
}
// يرجع لكل لاعب: {b, i} (i رقم الجسم بنتيجة الكاشف) أو null
function trackBodies(raw, now, update = true) {
  const n = S.settings.players;
  if (!S.track || S.track.length !== n) S.track = new Array(n).fill(null);
  const T = S.track;
  const bodies = cleanBodies(raw.map((b, i) => Object.assign(b, { ri: i })));
  let out = new Array(n).fill(null);
  const fresh = S.phase === 'ready' || S.phase === 'setup' || T.every(t => !t);
  if (fresh) {
    assign(bodies).forEach((a, k) => { out[k] = a ? { b: a.b, i: a.b.ri } : null; });
  } else {
    // نجرب كل التوزيعات (أقصى 4 لاعبين و5 أجسام) وناخذ الأرخص
    const cost = (k, b) => {
      const t = T[k];
      if (!t) return 0.55 + Math.abs(b.cx - (k + 0.5) / n) * 0.3;      // لاعب ما انشاف بعد
      const age = now - t.seen;
      const gate = 0.22 + 0.5 * Math.min(1, age / 1500);
      const d = Math.abs(b.cx - t.cx) + 0.5 * Math.abs(b.top - t.top) + 0.4 * Math.abs(b.size - t.size);
      return d > gate ? Infinity : d;
    };
    const MISS = 0.5;
    let best = null, bestC = Infinity;
    (function go(j, used, acc, c) {
      if (c >= bestC) return;
      if (j === bodies.length) { bestC = c; best = acc.slice(); return; }
      for (let k = 0; k < n; k++) {
        if (used & (1 << k)) continue;
        const cc = cost(k, bodies[j]);
        if (cc === Infinity) continue;
        acc.push(k); go(j + 1, used | (1 << k), acc, c + cc); acc.pop();
      }
      acc.push(-1); go(j + 1, used, acc, c + MISS); acc.pop();     // هذا الجسم مو لاعب (متفرج)
    })(0, 0, [], 0);
    (best || []).forEach((k, j) => { if (k >= 0) out[k] = { b: bodies[j], i: bodies[j].ri }; });
  }
  if (update) {
    out.forEach((o, k) => {
      if (!o) return;
      o.b = smooth(T[k], o.b, now);
      T[k] = { cx: o.b.cx, top: o.b.top, size: o.b.size, seen: now, b: o.b };
    });
  }
  return out;
}
// الأجسام الحالية مع «مسكة» قصيرة إذا الكاشف ضيّع واحد لحظة
function liveFromTrack(now) {
  return (S.track || []).map(t => (t && now - t.seen < HOLD_MS ? t.b : null));
}

// ---------- الحلقة ----------
let lastDetect = 0, raf = 0, cost = 20, lastFrame = -1, disp = [], lastRender = 0;
function loop() {
  cancelAnimationFrame(raf);
  const tick = now => {
    raf = requestAnimationFrame(tick);
    if (!stream) return;
    const menu = S.phase === 'setup';
    const mode = curMode(), vt = $('#cam').currentTime;
    // نفحص كل فريم جديد من الكاميرا، وإذا الجهاز ضعيف نترك وقت للرسم
    const every = Math.max(S.phase === 'play' ? mode.detectMs || 90 : 40, cost * 1.7);
    if (S.phase !== 'shot' && vt !== lastFrame && now - lastDetect > every - 6) {
      lastDetect = now; lastFrame = vt;
      const c0 = performance.now();
      const did = detect(res => {
        const bodies = (res.landmarks || []).map(bodyInfo);
        handPose(bodies, now);
        if (menu) return;
        trackBodies(bodies, now);
        S.live = liveFromTrack(now);
      });
      if (did) {
        cost += (Math.min(400, performance.now() - c0) - cost) * 0.15;
        if (!menu) {
          S.hist.push({ t: now, live: S.live });
          while (S.hist.length && now - S.hist[0].t > 1500) S.hist.shift();
          checkHands(now);
          checkStop(now);
          if (S.phase === 'play' && !S.paused && mode.onPose) mode.onPose(now);
        }
      }
    }
    handFrame(now);
    if (S.phase === 'setup') { drawMenuCam(); return; }
    // نرسم أجسام تتحرك بنعومة بين قراءة وقراءة
    const real = S.live;
    S.live = glide(real, now);
    try { render(now); } finally { S.live = real; }
  };
  raf = requestAnimationFrame(tick);
}
function glide(live, now) {
  const k = 1 - Math.exp(-Math.min(100, now - lastRender) / 28);
  lastRender = now;
  const mix = (a, b) => a + (b - a) * k;
  disp = live.map((b, i) => {
    const d = disp[i];
    if (!b || !d) return b && Object.assign({}, b);
    const o = Object.assign({}, b, { pts: b.pts.map((p, j) => ({ x: mix(d.pts[j].x, p.x), y: mix(d.pts[j].y, p.y), v: p.v })) });
    ['cx', 'top', 'headX', 'bottom', 'size'].forEach(f => { o[f] = mix(d[f], b[f]); });
    return o;
  });
  return disp;
}
const menuCv = $('#menu-cam'), menuG = menuCv.getContext('2d');
function drawMenuCam() {
  const v = $('#cam');
  const w = 640, h = Math.round(640 * (v.videoHeight || 9) / (v.videoWidth || 16));
  if (menuCv.width !== w || menuCv.height !== h) { menuCv.width = w; menuCv.height = h; }
  menuG.setTransform(S.mirror ? -1 : 1, 0, 0, 1, S.mirror ? w : 0, 0);
  menuG.drawImage(v, 0, 0, w, h);
}

// ---------- 🖐️ الإيد كماوس ----------
// أول واحد يرفع إيده يمسك المؤشر ويبقى إله لحد ما ينزلها، حتى لو أكو ناس وياه.
// المؤشر يغطي الشاشة كلها بحركة مريحة حوالين الكتف، مو لازم يوصل للزاوية بجسمه.
const DWELL = 950;
const hand = { lock: null, x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, on: false, target: null, since: 0, armed: true, cool: 0, last: 0 };
window.__dodgeHand = hand;
const handEl = $('#hand');
function hideHand() { hand.on = false; hand.lock = null; setTarget(null); handEl.classList.remove('on'); }
const handAllowed = () => S.phase === 'setup' || S.phase === 'ready' || S.phase === 'end' || S.paused;
function handAim(b, side) {
  const w = b.pts[side ? 16 : 15], f = b.pts[side ? 20 : 19], sh = b.pts[side ? 12 : 11], s2 = b.pts[side ? 11 : 12];
  if (w.v < 0.4 || sh.v < 0.4) return null;
  const vw = $('#cam').videoWidth || 1280, vh = $('#cam').videoHeight || 720;
  const hips = [b.pts[23], b.pts[24]].filter(p => p.v > 0.3);
  const torso = hips.length ? Math.abs(hips.reduce((a, p) => a + p.y, 0) / hips.length - sh.y) * vh : 0;
  const u = Math.max(Math.hypot((sh.x - s2.x) * vw, (sh.y - s2.y) * vh), torso * 0.62, 12);
  const h = f.v > 0.4 ? { x: (w.x + f.x) / 2, y: (w.y + f.y) / 2 } : w;
  const out = Math.sign(sh.x - s2.x) || 1;
  const dx = (h.x - sh.x) * vw / u, dy = (h.y - sh.y) * vh / u;
  return { up: dy < 0.75, x: 0.5 + (dx - out * 0.35) / 2.3, y: 0.5 + (dy + 0.35) / 1.7, lift: -dy };
}
function handPose(bodies, now) {
  if (!handAllowed()) { if (hand.on) hideHand(); return; }
  const inside = v => Math.max(0.01, Math.min(0.99, v));
  let L = hand.lock, aim = null;
  if (L) {
    let b = null, d = 0.22;
    bodies.forEach(o => { const q = Math.abs(o.cx - L.cx) + 0.5 * Math.abs(o.top - L.top); if (q < d) { d = q; b = o; } });
    if (b) {
      L.cx = b.cx; L.top = b.top;
      const a = handAim(b, L.side);
      if (a && a.up && !handsUp(b)) aim = a;
    }
    if (aim) L.seen = now;
    else if (now - L.seen > 600 + cost * 3) { hideHand(); L = null; }
  }
  if (!L) {
    let best = null;
    bodies.forEach(b => { if (b.nVis < 7 || handsUp(b)) return; [0, 1].forEach(side => { const a = handAim(b, side); if (a && a.up && (!best || a.lift > best.a.lift)) best = { a, b, side }; }); });
    if (!best) return;
    aim = best.a;
    hand.lock = { cx: best.b.cx, top: best.b.top, side: best.side, seen: now };
    hand.on = true; hand.armed = true;
    hand.x = hand.tx = inside(aim.x); hand.y = hand.ty = inside(aim.y); hand.last = now;
    handEl.classList.add('on');
  }
  if (!aim) return;
  const dt = Math.max(0.01, (now - hand.last) / 1000);
  hand.last = now;
  const x = inside(aim.x), y = inside(aim.y);
  const a = euro(Math.hypot(x - hand.tx, y - hand.ty) / dt, dt, 1.1, 3.5);
  hand.tx += (x - hand.tx) * a; hand.ty += (y - hand.ty) * a;
}
function setTarget(el, now = 0) {
  if (hand.target === el) return;
  if (hand.target) hand.target.classList.remove('hand-hover');
  hand.target = el; hand.since = now; hand.armed = true;
  if (el) el.classList.add('hand-hover');
}
// أقرب زر للمؤشر (وإذا طلع شوية برّه الزر يبقى ماسكه)
function handPick(px, py) {
  const root = $('#overlay').classList.contains('show') ? $('#overlay') : $('.screen.active');
  let best = null, bd = Infinity;
  root.querySelectorAll('button').forEach(b => {
    if (b.disabled || b.id === 'btn-cam') return;
    const r = b.getBoundingClientRect();
    if (!r.width) return;
    const d = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
    if (d <= (b === hand.target ? 34 : 14) && d - (b === hand.target ? 20 : 0) < bd) { bd = d - (b === hand.target ? 20 : 0); best = b; }
  });
  return best;
}
let handT = 0;
function handFrame(now) {
  const dt = Math.min(100, now - handT); handT = now;
  if (!hand.on) return;
  if (!handAllowed()) { hideHand(); return; }
  const k = 1 - Math.exp(-dt / 32);
  hand.x += (hand.tx - hand.x) * k; hand.y += (hand.ty - hand.y) * k;
  const px = hand.x * innerWidth, py = hand.y * innerHeight;
  handEl.style.transform = `translate(${px}px, ${py}px)`;
  setTarget(handPick(px, py), now);
  let p = 0;
  if (hand.target && hand.armed && now > hand.cool && hand.lock && now - hand.lock.seen < 250 + cost * 2.5) {
    hand.since = Math.max(hand.since, hand.cool);
    p = Math.min(1, (now - hand.since) / DWELL);
  } else if (hand.target) hand.since = now;
  handEl.style.setProperty('--p', p);
  if (p >= 1) {
    const el = hand.target;
    hand.armed = false; hand.cool = now + 650;       // نفس الزر ما ينداس مرة ثانية إلا إذا طلع منه ورجع
    handEl.style.setProperty('--p', 0);
    el.click();
  }
}
// تقاطع الإيدين ✖ گدام الصدر = إيقاف
let crossSince = 0;
function crossed(b) {
  if (!b || !vis(b, [0, 11, 12, 15, 16, 23, 24], 0.5)) return false;
  const { P, sh } = frame(b);
  const dir = Math.sign(P(11).x - P(12).x) || 1;
  return (P(16).x - P(15).x) * dir > 0.25 * sh && [15, 16].every(k => P(k).y > P(0).y && P(k).y < P(23).y - 0.15 * sh);
}
function checkStop(now) {
  const can = !S.paused && (S.phase === 'play' || S.phase === 'count') && !S.freeze;
  if (!can || !S.live.some(crossed)) { crossSince = 0; return; }
  if (!crossSince) crossSince = now;
  if (now - crossSince > 1300) { crossSince = 0; togglePause(); }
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
  if (!(S.m && S.m.kind === 'mirror')) S.live.forEach((b, i) => {
    if (!b) {
      // اللاعب غاب: نخلي اسمه باهت بآخر مكان شوية
      const t = S.track && S.track[i];
      if (t && now - t.seen < 2500 && S.phase !== 'end') {
        ctx.save(); ctx.globalAlpha = 0.45;
        label(ctx, nameOf(i) + ' 👀', t.b.headX * W, Math.max(0.05, t.top - 0.08) * H, COLORS[i], H * 0.035);
        ctx.restore();
      }
      return;
    }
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
  S.bal = null; S.simon = null; S.freeze = null; S.m = null; S.curMode = null; S.track = null;
  dance.stop();
  $('#overlay').classList.remove('show');
  $('#shot').classList.remove('show');
  buildHud();
  setPhase('ready');
}
function setPhase(p) {
  S.phase = p;
  $('#btn-go').classList.toggle('hidden', !(p === 'ready'));
  ['#btn-flip', '#btn-exit'].forEach(q => $(q).classList.toggle('hidden', !(p === 'ready' || p === 'end')));
  $('#btn-pause').classList.toggle('hidden', p === 'ready' || p === 'end');
  if (p === 'ready') {
    msg(S.round ? '' : `وگفوا بأماكنكم 👀<small>ارفعوا إيديكم الثنتين فوق راسكم حتى نبدي 🙌<br>وقت اللعب: صلّبوا إيديكم ✖ گدام صدركم حتى توگف</small>`);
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
    const keys = Object.keys(MODES).filter(k => k !== S.curMode && k !== 'mirror');
    S.curMode = keys[Math.floor(Math.random() * keys.length)];
    const mi = MODE_INFO[S.curMode];
    msg(`🎲 الجاية: ${mi.icon} ${mi.name}<small>${mi.rule}</small>`);
    sfx.bonus();
    await pausableSleep(tok, 2200);
    msg('');
    if (tok !== gameToken) return;
  } else S.curMode = null;
  await tune(curMode() === MODES.dodge, Math.min(5, S.settings.players + 1));
  if (tok !== gameToken) return;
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
  const types = r <= 2 ? ['random', 'frame', 'center'] : ['random', 'random', 'floor', 'head', 'side', 'columns', 'frame', 'center', 'diag', 'holes', 'corners', 'halfHead'];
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
  } else if (type === 'frame') {
    // الأطراف كلها مسكرة: تجمعوا بالنص
    const s = 0.17, w = s * A, k = Math.ceil(1 / w);
    for (let i = 0; i < k; i++) boxes.push(sq(i * (1 / k) + (1 / k - w) / 2, 0.02, s));
    for (let i = 1; i < Math.floor(0.96 / s); i++) { boxes.push(sq(0.005, 0.02 + i * s * 1.03, s)); boxes.push(sq(1 - w - 0.005, 0.02 + i * s * 1.03, s)); }
    hint = 'كلشي مسكّر إلا النص! تجمّعوا بالنص 🤝';
  } else if (type === 'center') {
    const s = 0.2, w = s * A, rows = Math.floor(0.96 / s);
    const cols = n > 2 ? 1 : 2;
    for (let c = 0; c < cols; c++) for (let i = 0; i < rows; i++) boxes.push(sq(0.5 - cols * w / 2 + c * w, 0.02 + i * (0.96 / rows), s * 0.95));
    hint = 'النص مسكّر! تفرّقوا يمين ويسار ↔️';
  } else if (type === 'diag') {
    const s = 0.19, w = s * A, down = Math.random() < 0.5;
    const k = Math.floor(1 / (w * 1.05));
    for (let i = 0; i < k; i++) {
      const y = 0.02 + (down ? i : k - 1 - i) / Math.max(1, k - 1) * (0.96 - s);
      boxes.push(sq(i * (1 / k) + (1 / k - w) / 2, y, s));
    }
    hint = down ? 'خط مايل ↘️ — شوفوا وين الفراغ!' : 'خط مايل ↗️ — شوفوا وين الفراغ!';
  } else if (type === 'holes') {
    // جدار كامل بيه فتحات بعدد اللاعبين: كل واحد يلگى فتحة
    const s = 0.2, w = s * A, k = Math.floor(1 / (w * 1.02)), rows = Math.floor(0.96 / s);
    const gaps = new Set(shuffle([...Array(k).keys()]).slice(0, Math.min(k - 1, n + (d < 0.5 ? 1 : 0))));
    for (let c = 0; c < k; c++) if (!gaps.has(c)) for (let i = 0; i < rows; i++) boxes.push(sq(c * (1 / k) + (1 / k - w) / 2, 0.02 + i * (0.96 / rows), s * 0.95));
    hint = 'كل واحد يلگى فتحة! 🕳️';
  } else if (type === 'corners') {
    const s = 0.22, w = s * A;
    [[0.01, 0.02], [1 - w - 0.01, 0.02], [0.01, 0.98 - s], [1 - w - 0.01, 0.98 - s], [0.5 - w / 2, 0.02], [0.5 - w / 2, 0.98 - s]].forEach(([x, y]) => boxes.push(sq(x, y, s)));
    for (let i = 0; i < 2 + Math.round(d * 3); i++) {
      const b = sq(rnd(0.1, 0.9 - w), rnd(0.25, 0.6), s * 0.8);
      if (boxes.every(o => b.x + b.w < o.x || o.x + o.w < b.x || b.y + b.h < o.y || o.y + o.h < b.y)) boxes.push(b);
    }
    hint = 'الزوايا مسكّرة 📦 انتبهوا!';
  } else if (type === 'halfHead') {
    // نص الشاشة الراس مسكّر، والنص الثاني الرجلين مسكّرة
    const s = 0.18, w = s * A, k = Math.ceil(1 / w), left = Math.random() < 0.5;
    for (let i = 0; i < k; i++) {
      const x = i * (1 / k) + (1 / k - w) / 2, isLeft = x + w / 2 < 0.5;
      boxes.push(sq(x, isLeft === left ? 0.2 : 1 - s - 0.015, s));
    }
    hint = left ? 'يسار: انحنوا 🙇 — يمين: اقفزوا 🦘' : 'يسار: اقفزوا 🦘 — يمين: انحنوا 🙇';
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
  const owners = trackBodies(bodies, performance.now(), false);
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
  const back = Object.assign(document.createElement('button'), { className: 'btn ghost', textContent: 'لعبة ثانية 🎮' });
  back.addEventListener('click', exitGame);
  if (S.settings.mode === 'mirror') { $('#ov-title').textContent = 'حلوين! 📸'; $('#ov-winner').textContent = 'خلص العرض'; S.winner = -1; }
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
  const ov = $('#overlay');
  ov.classList.toggle('show', S.paused);
  if (!S.paused) return;
  sfx.tick();
  $('#ov-title').textContent = 'موقفة ⏸';
  $('#ov-winner').textContent = S.players.map(p => `${p.name} ${p.score}`).join('  •  ');
  $('#ov-points').textContent = 'أشّر بإيدك على الزر، أو ارفعوا إيديكم الثنتين حتى تكملون 🙌';
  const mk = (cls, text, on) => { const b = Object.assign(document.createElement('button'), { className: 'btn ' + cls, textContent: text }); b.addEventListener('click', () => { sfx.click(); on(); }); return b; };
  $('#ov-actions').replaceChildren(mk('primary', 'نكمل ▶', () => { if (S.paused) togglePause(); }), mk('ghost', 'لعبة ثانية 🎮', exitGame));
}
$('#btn-pause').addEventListener('click', () => { sfx.click(); togglePause(); });
function exitGame() {
  sfx.click();
  gameToken++;
  S.phase = 'setup'; S.paused = false; S.boxes = []; S.balloons = []; S.wall = null; S.sign = null; S.m = null;
  dance.stop();
  $('#overlay').classList.remove('show');
  msg(''); count('');
  $('#btn-pause').textContent = '⏸';
  tune(false, 3);
  show('d-title');
}
$('#btn-exit').addEventListener('click', () => {
  if (S.phase === 'ready' || S.phase === 'end') exitGame();
  else if (!S.paused) { sfx.click(); togglePause(); }        // تطلع قائمة: نكمل لو لعبة ثانية
});
$('#btn-flip').addEventListener('click', () => {
  sfx.click();
  S.settings.flip = S.settings.flip === 'yes' ? 'no' : 'yes';
  save(); applyMirror(); renderSetup();
});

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
      if (speed < 0.9) return;               // لازم ضربة سريعة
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
// القلم = نص الكف (بين الرسغ والسبابة)، وكل لاعب يبقى على نفس الإيد حتى ما يقفز الخط
function handPt(b, side) {
  const w = b.pts[side ? 16 : 15], f = b.pts[side ? 20 : 19];
  if (w.v < 0.35) return null;
  return f.v > 0.35 ? { x: (w.x + f.x * 2) / 3, y: (w.y + f.y * 2) / 3 } : { x: w.x, y: w.y };
}
function airPen(b, i, now) {
  const m = S.m;
  const hipY = Math.min(...ptsOf(b, [23, 24]).map(q => q.y).concat([1]));
  const up = side => { const p = handPt(b, side); return p && p.y < hipY ? p : null; };
  let side = m.hand[i];
  if (side == null || (!up(side) && now - (m.handSeen[i] || 0) > 700)) {
    const c = [0, 1].map(sd => ({ sd, p: up(sd) })).filter(o => o.p);
    if (!c.length) return null;
    side = c.reduce((a2, o) => (o.p.y < a2.p.y ? o : a2)).sd;
    if (side !== m.hand[i]) { m.hand[i] = side; m.pen[i] = null; m.lift[i] = true; }
  }
  const p = up(side);
  if (!p) return null;
  m.handSeen[i] = now;
  // تنعيم: نمشي نص الطريق لكل فريم
  const q = m.pen[i];
  const sm = q ? { x: q.x + (p.x - q.x) * 0.5, y: q.y + (p.y - q.y) * 0.5 } : p;
  m.pen[i] = sm;
  return sm;
}
function airPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'air') return;
  S.players.forEach((pl, i) => {
    const b = S.live[i];
    const p = b && airPen(b, i, now);
    if (!p) { m.lift[i] = true; m.pen[i] = null; return; }
    const tr = m.trails[i], last = tr[tr.length - 1];
    const x = p.x * W, y = p.y * H;
    // قفزة كبيرة بفريم واحد = غلط بالكشف، نقطع الخط بدل ما نرسم خط طويل
    if (last && !m.lift[i] && Math.hypot(x - last.x, y - last.y) > H * 0.16) m.lift[i] = true;
    tr.push({ x, y, br: m.lift[i] });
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
  if (S.phase === 'play') m.pen.forEach(p => { if (p) emoji('☝️', p.x * W, p.y * H - H * 0.03, H * 0.07); });
}
function airScore(i) {
  const m = S.m, { cx, cy, size } = shapePlace(i);
  const tr = m.trails[i];
  if (tr.length < 5) return 0;
  const sp = resample(m.shape.pts, 80).map(([x, y]) => [cx + x * size, cy + y * size]);
  const tol = size * 0.25;
  const covered = sp.filter(([x, y]) => tr.some(p => Math.hypot(p.x - x, p.y - y) < tol)).length / sp.length;
  const precise = tr.filter(p => sp.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < tol * 1.4)).length / tr.length;
  return Math.round(100 * covered * (0.35 + 0.65 * precise));
}
async function airRound(tok) {
  const keys = Object.keys(SHAPES).filter(k => k !== S.lastShape);
  const key = keys[Math.floor(Math.random() * keys.length)];
  S.lastShape = key;
  newM({ kind: 'air', shape: SHAPES[key], trails: S.players.map(() => []), lift: S.players.map(() => true), score: null, hand: S.players.map(() => null), handSeen: [], pen: S.players.map(() => null) });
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

// ---------- 🧺 الصيّاد ----------
const GOODIES = ['🍬', '🍫', '🍩', '🍪', '🍭', '🧁', '🍓', '🍒'];
const BADDIES = ['🪳', '🧦', '🦂', '💣'];
function catchDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'catch') return;
  const dt = tickDt(now);
  if (dt && now >= m.next) {
    const d = diff();
    m.next = now + (750 - d * 300) * rnd(0.6, 1.3) / Math.max(1, S.players.length * 0.7);
    const r = Math.random();
    const type = r < 0.07 ? 'gem' : r < 0.25 + d * 0.08 ? 'bad' : 'good';
    m.items.push({ x: rnd(0.07, 0.93), y: -0.08, vy: rnd(0.25, 0.4) + d * 0.15, r: 0.055, type, rot: rnd(-0.4, 0.4),
      e: type === 'gem' ? '💎' : type === 'bad' ? BADDIES[Math.floor(Math.random() * BADDIES.length)] : GOODIES[Math.floor(Math.random() * GOODIES.length)] });
  }
  m.items.forEach(o => { o.y += o.vy * dt; emoji(o.e, o.x * W, o.y * H, o.r * 2 * H, o.rot); });
  m.items = m.items.filter(o => o.y < 1.1);
  handDots();
}
function catchPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'catch') return;
  S.live.forEach((b, i) => {
    if (!b || i >= S.players.length) return;
    const hands = ptsOf(b, HANDS);
    m.items = m.items.filter(o => {
      if (!hands.some(h => pxDist(h.x, h.y, o.x, o.y) < o.r * H * 1.4)) return true;
      const pts = o.type === 'gem' ? 30 : o.type === 'bad' ? -20 : 10;
      addScore(i, pts, o.x, o.y, o.type === 'bad' ? '#111827' : null);
      S.pops.push({ x: o.x, y: o.y, r: o.r, color: o.type === 'bad' ? '#ef4444' : COLORS[i], t0: now });
      if (o.type === 'bad') sfx.buzzer(); else if (o.type === 'gem') sfx.bonus(); else sfx.click();
      return false;
    });
  });
}
async function catchRound(tok) {
  if (!await intro(tok, 'الصيّاد! 🧺<small>الزموا الحلويات بإيديكم 🍬 — 💎 +30 — وابتعدوا عن 🪳🧦🦂💣 (−20)</small>')) return;
  newM({ kind: 'catch', items: [], next: 0 });
  S.pops = [];
  if (!await playFor(tok, 15000)) return;
  endTimed('🧺');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ---------- 💃 رقصة الإيقاع ----------
const BEAT = 484;                       // نفس سرعة موسيقى الرقص
const RHYTHM_LEAD = 3200;               // الكرت يمشي هلگد قبل ما يوصل الدائرة
function rhythmDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'rhythm') return;
  // ساعة حقيقية (مو محدودة مثل الفيزياء) حتى تبقى ويا الموسيقى حتى لو الجهاز بطيء
  const raw = Math.min(400, now - (m.last || now));
  m.last = now;
  if (S.phase === 'play' && !S.paused) m.clock += raw;
  const y = H * 0.2, tx = W * 0.14, s = H * 0.2;
  ctx.save();
  // الشريط
  roundRect(ctx, W * 0.03, y - s * 0.62, W * 0.94, s * 1.24, s * 0.2);
  ctx.fillStyle = 'rgba(17,24,39,.55)'; ctx.fill();
  // الدائرة اللي لازم الكرت يوصلها
  const pulse = 1 + 0.06 * Math.max(0, 1 - ((m.clock % BEAT) / BEAT) * 3);
  ctx.beginPath(); ctx.arc(tx, y, s * 0.6 * pulse, 0, Math.PI * 2);
  ctx.lineWidth = H * 0.012; ctx.strokeStyle = '#fde047'; ctx.stroke();
  m.notes.forEach(nt => {
    const k = (nt.t - m.clock) / RHYTHM_LEAD;
    if (k > 1.05 || nt.gone) return;
    const x = tx + k * (W * 0.92 - tx);
    if (k < -0.25) { nt.gone = true; return; }
    ctx.save();
    ctx.globalAlpha = k < 0 ? Math.max(0, 1 + k * 4) : 1;
    roundRect(ctx, x - s / 2, y - s / 2, s, s, s * 0.14);
    ctx.fillStyle = nt.judged ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.95)'; ctx.fill();
    ctx.lineWidth = H * 0.006; ctx.strokeStyle = '#ec4899'; ctx.stroke();
    drawFigure(ctx, nt.pose.fig, x, y, s * 0.82, '#db2777', s * 0.07);
    ctx.restore();
  });
  ctx.restore();
  // اسم الحركة الجاية
  const nx = m.notes.find(nt => !nt.judged && nt.t - m.clock < RHYTHM_LEAD);
  if (nx && S.phase === 'play') label(ctx, nx.pose.name, W / 2, y + s * 0.85, '#db2777', H * 0.045);
}
function rhythmPose() {
  const m = S.m;
  if (!m || m.kind !== 'rhythm') return;
  m.notes.forEach(nt => {
    if (nt.judged) return;
    const off = m.clock - nt.t;
    if (off < -520) return;
    S.players.forEach((p, i) => {
      if (nt.res[i] != null) return;
      const b = S.live[i];
      if (b && nt.pose.test(b)) {
        const a = Math.abs(off);
        nt.res[i] = a < 260 ? 30 : a < 520 ? 20 : 0;
        if (nt.res[i]) { addScore(i, nt.res[i]); floaterOver(i, nt.res[i] === 30 ? 'ممتاز! ⭐' : 'زين 👍', 800); sfx.click(); }
      }
    });
    if (off > 520) {
      nt.judged = true;
      S.players.forEach((p, i) => { if (nt.res[i] == null && S.live[i]) floaterOver(i, 'فاتتك 😅', 700); });
    }
  });
}
async function rhythmRound(tok) {
  if (!await intro(tok, 'رقصة الإيقاع! 💃<small>سوّوا الحركة لما الكرت يوصل الدائرة الصفرة — بالضبط ممتاز ⭐ +30</small>', 2400)) return;
  const pool = S.round <= 2 ? EASY_POSES : Object.keys(POSES);
  const N = 7, gap = (S.settings.speed === 'fast' ? 5 : S.settings.speed === 'slow' ? 8 : 6) * BEAT;
  let last = '';
  const notes = [];
  for (let k = 0; k < N; k++) {
    const keys = pool.filter(x => x !== last);
    last = keys[Math.floor(Math.random() * keys.length)];
    notes.push({ pose: POSES[last], t: RHYTHM_LEAD + 400 + k * gap, res: S.players.map(() => null), judged: false });
  }
  newM({ kind: 'rhythm', clock: 0, notes });
  dance.start();
  const total = notes[N - 1].t + 900;
  S.phase = 'play';
  while (tok === gameToken && S.m && S.m.clock < total) {
    if (S.paused) { await waitPause(tok); S.m.last = performance.now(); continue; }
    await sleep(120);
  }
  dance.stop();
  if (tok !== gameToken) return;
  S.phase = 'count';
  endTimed('💃');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ---------- 🏐 الكرة الطائرة ----------
const NET_TOP = 0.5;
const teamOf = i => (S.players.length === 1 ? 0 : i < S.players.length / 2 ? 0 : 1);   // 0 = يسار، 1 = يمين
function volleyServe(side) {
  const m = S.m;
  m.ball = { x: side === 0 ? 0.25 : 0.75, y: 0.15, vx: 0, vy: 0, cool: 0, last: -1, hits: 0 };
  m.wait = performance.now() + 900;
}
function volleyDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'volley') return;
  const dt = tickDt(now);
  const solo = S.players.length === 1;
  // الشبكة
  if (!solo) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(W * 0.495, NET_TOP * H, W * 0.01, H * (1 - NET_TOP));
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    for (let y = NET_TOP; y < 1; y += 0.04) { ctx.beginPath(); ctx.moveTo(W * 0.485, y * H); ctx.lineTo(W * 0.515, y * H); ctx.stroke(); }
    ctx.fillStyle = '#fde047'; ctx.fillRect(W * 0.48, NET_TOP * H - 4, W * 0.04, 8);
    ctx.restore();
    label(ctx, String(m.pts[0]), W * 0.25, H * 0.12, '#334155', H * 0.07);
    label(ctx, String(m.pts[1]), W * 0.75, H * 0.12, '#334155', H * 0.07);
  }
  const o = m.ball;
  if (o && dt && now > m.wait) {
    o.vy += 0.55 * dt;
    o.x += o.vx * dt; o.y += o.vy * dt;
    if (o.x < 0.04) { o.x = 0.04; o.vx = Math.abs(o.vx); }
    if (o.x > 0.96) { o.x = 0.96; o.vx = -Math.abs(o.vx); }
    if (o.y < 0.04) { o.y = 0.04; o.vy = Math.abs(o.vy) * 0.4; }
    // الشبكة ترجّع الكرة
    if (!solo && o.y > NET_TOP && Math.abs(o.x - 0.5) < 0.02) { o.vx = -o.vx * 0.6; o.x = o.x < 0.5 ? 0.478 : 0.522; }
    if (o.y > 1.0) {
      const side = solo ? 0 : o.x < 0.5 ? 0 : 1;
      if (solo) { floater('💥 وگعت!', o.x, 0.9, '#111827', 1000, 0.05); sfx.buzzer(); }
      else {
        const win = 1 - side;
        m.pts[win]++;
        S.players.forEach((p, i) => { if (teamOf(i) === win) addScore(i, 20); });
        floater(win === 0 ? '⬅️ نقطة!' : 'نقطة! ➡️', win === 0 ? 0.25 : 0.75, 0.3, '#16a34a', 1200, 0.07);
        sfx.correct();
      }
      volleyServe(side);
    }
  }
  if (o) {
    const R = 0.065 * H;
    emoji('🏐', o.x * W, o.y * H, R * 2, (o.x * 20) % 6.28);
    if (now < m.wait) { ctx.save(); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(o.x * W, o.y * H, R * 1.3, 0, Math.PI * 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore(); }
  }
  handDots();
}
function volleyPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'volley' || !m.ball || now < m.wait) return;
  const o = m.ball, solo = S.players.length === 1;
  if (now < o.cool) return;
  S.live.forEach((b, i) => {
    if (!b || i >= S.players.length || now < o.cool) return;
    const h = ptsOf(b, [0].concat(HANDS)).find(q => pxDist(q.x, q.y, o.x, o.y) < 0.065 * H * 1.5);
    if (!h) return;
    o.cool = now + 350;
    if (solo) { o.vx = clamp((o.x - h.x) * 3 + rnd(-0.15, 0.15), -0.4, 0.4); o.vy = -rnd(0.75, 0.9); addScore(i, 10); }
    else {
      const dir = teamOf(i) === 0 ? 1 : -1;
      o.vx = dir * rnd(0.3, 0.45); o.vy = -rnd(0.75, 0.9);
    }
    sfx.click();
  });
}
async function volleyRound(tok) {
  const solo = S.players.length === 1;
  const txt = solo ? 'ضربوا الكرة لفوگ ولا تخلوها توگع — كل ضربة +10' : 'فريق يسار ضد فريق يمين — ضربوا الكرة لصفحة الثانية، اللي توگع عنده يخسر';
  if (!await intro(tok, `الكرة الطائرة! 🏐<small>${txt}</small>`, 2400)) return;
  newM({ kind: 'volley', pts: [0, 0], ball: null, wait: 0 });
  volleyServe(Math.random() < 0.5 ? 0 : 1);
  if (!await playFor(tok, 30000)) return;
  endTimed('🏐');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ---------- 🏂 المتزلج ----------
const SKI_Y = 0.84;
function skiDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'ski') return;
  const dt = tickDt(now);
  // الثلج
  ctx.save(); ctx.fillStyle = 'rgba(224,242,254,.28)'; ctx.fillRect(0, 0, W, H); ctx.restore();
  if (dt) {
    m.speed = 0.35 + diff() * 0.15 + (m.age || 0) / 1000 * 0.008;
    m.age = (m.age || 0) + dt * 1000;
    if (now >= m.next) {
      m.next = now + rnd(380, 700) / Math.max(1, S.players.length * 0.6);
      const r = Math.random();
      m.items.push({ x: rnd(0.05, 0.95), y: -0.06, type: r < 0.5 ? 'coin' : 'rock', e: r < 0.5 ? '🪙' : ['🪨', '🌲', '⛄'][Math.floor(Math.random() * 3)] });
    }
    m.items.forEach(o => { o.y += m.speed * dt; });
  }
  m.items.forEach(o => emoji(o.e, o.x * W, o.y * H, H * 0.09));
  // المتزلجين: كل واحد يمشي ويا جسمه
  S.players.forEach((p, i) => {
    const b = S.live[i];
    if (b) m.x[i] = m.x[i] == null ? b.cx : m.x[i] + (b.cx - m.x[i]) * 0.35;
    if (m.x[i] == null) return;
    const x = m.x[i] * W, y = SKI_Y * H, hurt = now - (m.hurt[i] || 0) < 600;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, H * 0.065, 0, Math.PI * 2); ctx.fillStyle = hurt ? 'rgba(239,68,68,.8)' : COLORS[i]; ctx.fill();
    ctx.lineWidth = H * 0.008; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.restore();
    emoji(hurt ? '😵' : '🏂', x, y, H * 0.09);
  });
  if (dt) {
    m.items = m.items.filter(o => {
      if (o.y > 1.08) return false;
      for (let i = 0; i < S.players.length; i++) {
        if (m.x[i] == null || Math.abs(o.y - SKI_Y) > 0.06 || Math.abs(o.x - m.x[i]) * W > H * 0.08) continue;
        if (o.type === 'coin') { addScore(i, 10, o.x, o.y - 0.05); sfx.click(); }
        else { addScore(i, -15, o.x, o.y - 0.05, '#111827'); m.hurt[i] = now; sfx.buzzer(); }
        return false;
      }
      return true;
    });
  }
}
async function skiRound(tok) {
  if (!await intro(tok, 'المتزلج! 🏂<small>تحركوا يمين ويسار بجسمكم — اجمعوا 🪙 وتفادوا 🪨🌲⛄</small>')) return;
  newM({ kind: 'ski', items: [], next: 0, x: S.players.map(() => null), hurt: [] });
  if (!await playFor(tok, 20000)) return;
  endTimed('🏂');
  S.m = null;
  await pausableSleep(tok, 1800);
}

// ======================= الدفعة الثالثة =======================
// أماكن مريحة حوالين اللاعب: يمين ويسار بثلاث صفوف
function aroundSpots(i, n) {
  const b = S.live[i], N = S.players.length;
  const cx = b ? b.cx : (i + 0.5) / N;
  const size = b ? clamp(b.size, 0.45, 1) : 0.7, top = b ? b.top : 0.2;
  const rx = clamp(size * 0.36 * H / W, 0.07, Math.max(0.08, 0.46 / N));
  const c = clamp(cx, rx + 0.05, 0.95 - rx), y0 = clamp(top + size * 0.08, 0.33, 0.44), gap = clamp(size * 0.19, 0.135, 0.17);
  const out = [];
  for (let r = 0; r < 3; r++) [-1, 1].forEach(sd => out.push({ x: c + sd * rx, y: y0 + r * gap }));
  return out.slice(0, Math.max(n, n + n % 2));
}
// هل إيد اللاعب على هالدائرة؟ لازم تبقى لحظة حتى المرور السريع ما ينحسب
function holdTouch(i, items, now, ms) {
  const b = S.live[i], R = 0.058 * H * 1.25;
  let got = null;
  const pts = b ? ptsOf(b, HANDS, 0.4) : [];
  items.forEach(o => {
    if (o.off || !pts.some(h => pxDist(h.x, h.y, o.x, o.y) < R)) { o.t = 0; return; }
    if (!o.t) o.t = now;
    if (!o.used && now - o.t > ms) { o.used = true; got = got || o; }
  });
  items.forEach(o => { if (!o.t) o.used = false; });
  return got;
}
function bubble(o, text, color, now, ms) {
  if (o.off) return;
  const x = o.x * W, y = o.y * H, R = 0.058 * H;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fillStyle = now < (o.bad || 0) ? '#ef4444' : 'rgba(255,255,255,.94)'; ctx.fill();
  ctx.lineWidth = H * 0.009; ctx.strokeStyle = color; ctx.stroke();
  if (o.t && !o.used) { ctx.beginPath(); ctx.arc(x, y, R * 1.18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, (now - o.t) / ms)); ctx.lineWidth = H * 0.012; ctx.strokeStyle = '#fde047'; ctx.stroke(); }
  ctx.font = `800 ${R * 1.15}px Cairo, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111827'; ctx.fillText(text, x, y + R * 0.06);
  ctx.restore();
}
function banner(x, y, w, h) {
  ctx.save(); roundRect(ctx, x - w / 2, y - h / 2, w, h, h * 0.2); ctx.fillStyle = 'rgba(11,16,32,.8)'; ctx.fill();
  ctx.lineWidth = H * 0.005; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
}

// ---------- 💣 القنبلة الموقوتة ----------
const BOT = -1;      // إذا لاعب وحده يلعب ضد الروبوت
const headOf = i => {
  if (i === BOT) return { x: 0.9, y: 0.35 };
  const b = S.live[i] || (S.track && S.track[i] && S.track[i].b);
  return b ? { x: b.headX, y: Math.max(0.12, b.top - 0.02) } : { x: (i + 0.5) / S.players.length, y: 0.25 };
};
function bombGive(to, now) {
  const m = S.m;
  m.from = m.holder == null ? { x: 0.5, y: 0 } : headOf(m.holder);
  m.holder = to; m.fly = now; m.spot = null; m.lost = 0; m.botAt = now + rnd(1100, 2200);
}
function bombDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'bomb') return;
  const dt = tickDt(now) * 1000;
  m.gone = m.boom && now - m.boom.t < 900;
  if (S.players.length === 1) emoji('🤖', W * 0.9, H * 0.45, H * 0.16);
  if (m.holder != null && !m.boom) {
    m.fuse -= dt;
    m.beep -= dt;
    if (dt && m.beep <= 0) { m.beep = clamp(m.fuse / 9, 130, 900); sfx.tick(); }
    const h = headOf(m.holder), k = Math.min(1, (now - m.fly) / 450);
    const x = m.from.x + (h.x - m.from.x) * k, y = m.from.y + (h.y - m.from.y) * k - Math.sin(k * Math.PI) * 0.15;
    const hot = m.fuse < 3000 && Math.floor(now / 120) % 2;
    if (hot) { ctx.save(); ctx.beginPath(); ctx.arc(x * W, y * H, H * 0.09, 0, Math.PI * 2); ctx.fillStyle = 'rgba(239,68,68,.6)'; ctx.fill(); ctx.restore(); }
    emoji('💣', x * W, y * H, H * (0.13 + 0.012 * Math.sin(now / 90)));
    if (m.spot) bubble(m.spot, '👋', COLORS[m.holder], now, 90);
    if (m.fuse <= 0) {
      m.boom = { t: now, x, y, who: m.holder };
      sfx.buzzer();
      S.players.forEach((p, i) => addScore(i, i === m.holder ? -20 : 30, headOf(i).x, headOf(i).y + 0.12, i === m.holder ? '#111827' : null));
    }
  }
  if (m.gone) emoji('💥', m.boom.x * W, m.boom.y * H, H * (0.2 + (now - m.boom.t) / 900 * 0.5));
}
function bombPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'bomb' || m.boom || m.holder == null || now - m.fly < 480) return;
  const others = S.players.map((p, i) => i).filter(i => i !== m.holder && S.live[i]);
  if (m.holder === BOT) { if (now > m.botAt) { sfx.pass(); bombGive(0, now); } return; }
  const next = () => (S.players.length === 1 ? BOT : others.length ? others[Math.floor(Math.random() * others.length)] : null);
  if (!S.live[m.holder]) {          // طلع من الكاميرا: القنبلة تروح لغيره
    m.lost = m.lost || now;
    if (now - m.lost > 1500 && next() != null) bombGive(next(), now);
    return;
  }
  m.lost = 0;
  if (!m.spot) { const sp = aroundSpots(m.holder, 4); m.spot = sp[Math.floor(Math.random() * 4)]; m.spotAt = now; return; }
  if (now - m.spotAt < 250) return;
  if (holdTouch(m.holder, [m.spot], now, 60)) {
    const to = next();
    if (to == null) { m.spot = null; return; }
    addScore(m.holder, 5, m.spot.x, m.spot.y); sfx.pass();
    bombGive(to, now);
  }
}
async function bombRound(tok) {
  if (!await intro(tok, 'القنبلة الموقوتة! 💣<small>إذا القنبلة فوق راسك، المس 👋 بسرعة حتى تمررها قبل ما تنفجر</small>', 2400)) return;
  newM({ kind: 'bomb', holder: null, boom: null, spot: null });
  for (let k = 0; k < 2; k++) {
    const m = S.m;
    m.boom = null; m.holder = null; m.beep = 0; m.fuse = rnd(8000, 15000) - diff() * 2500;
    const seen = S.players.map((p, i) => i).filter(i => S.live[i]);
    bombGive(seen.length ? seen[Math.floor(Math.random() * seen.length)] : 0, performance.now());
    if (!await playFor(tok, 40000, () => m.boom && performance.now() - m.boom.t > 1400)) return;
  }
  endTimed('💣');
  S.m = null;
  await pausableSleep(tok, 1600);
}

// ---------- 🔤 ركّب الكلمة ----------
const SPELL = [['قمر', '🌙'], ['شمس', '☀️'], ['بيت', '🏠'], ['سمك', '🐟'], ['قلب', '❤️'], ['نجمة', '⭐'], ['وردة', '🌹'], ['كتاب', '📖'], ['قلم', '✏️'], ['باب', '🚪'],
  ['موز', '🍌'], ['تفاح', '🍎'], ['عنب', '🍇'], ['بطيخ', '🍉'], ['جزر', '🥕'], ['خبز', '🍞'], ['بيضة', '🥚'], ['جمل', '🐪'], ['أسد', '🦁'], ['فيل', '🐘'], ['قرد', '🐵'],
  ['بقرة', '🐄'], ['خروف', '🐑'], ['أرنب', '🐰'], ['حصان', '🐎'], ['نحلة', '🐝'], ['بطة', '🦆'], ['قطة', '🐱'], ['كلب', '🐶'], ['نمر', '🐯'], ['ديك', '🐓'], ['عين', '👁️'],
  ['سيف', '⚔️'], ['تاج', '👑'], ['هاتف', '📱'], ['ساعة', '⌚'], ['مفتاح', '🔑'], ['كرة', '⚽'], ['طبل', '🥁'], ['قطار', '🚂'], ['دراجة', '🚲'], ['نار', '🔥'], ['ثلج', '❄️'], ['شجرة', '🌳'], ['جبل', '⛰️'], ['هدية', '🎁'], ['نظارة', '👓']];
let spellLeft = [];
const SPELL_HOLD = 220;
function spellDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'spell' || !m.word) return;
  banner(W / 2, H * 0.17, H * 0.2, H * 0.17);
  emoji(m.pic, W / 2, H * 0.175, H * 0.12);
  S.players.forEach((p, i) => {
    const me = m.me[i];
    if (!me) return;
    me.tiles.forEach(t => bubble(t, t.ch, COLORS[i], now, SPELL_HOLD));
    // خانات الكلمة (من اليمين لليسار)
    const n = m.word.length, s = Math.min(H * 0.075, W / S.players.length / (n + 1)), y = H * 0.87;
    banner(me.cx * W, y, s * (n + 0.6), s * 1.35);
    [...m.word].forEach((ch, k) => {
      const x = me.cx * W + ((n - 1) / 2 - k) * s;
      ctx.save();
      roundRect(ctx, x - s * 0.43, y - s * 0.45, s * 0.86, s * 0.9, s * 0.15);
      ctx.fillStyle = k < me.pos ? COLORS[i] : 'rgba(255,255,255,.2)'; ctx.fill();
      if (k < me.pos || m.over) { ctx.font = `800 ${s * 0.7}px Cairo, sans-serif`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch, x, y + s * 0.04); }
      ctx.restore();
    });
  });
}
function spellDeal(i) {
  const m = S.m, spots = shuffle(aroundSpots(i, m.word.length)), b = S.live[i];
  const chars = shuffle([...m.word]);
  const cx = clamp(b ? b.cx : (i + 0.5) / S.players.length, 0.14, 0.86);
  m.me[i] = { pos: 0, cx, tiles: chars.map((ch, k) => Object.assign(spots[k], { ch })) };
}
function spellPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'spell' || !m.word) return;
  S.players.forEach((p, i) => {
    if (!m.me[i]) { if (S.live[i]) spellDeal(i); return; }       // دخل متأخر
    const me = m.me[i];
    if (me.pos >= m.word.length) return;
    const t = holdTouch(i, me.tiles, now, SPELL_HOLD);
    if (!t) return;
    if (t.ch !== m.word[me.pos]) { t.bad = now + 450; sfx.skip(); return; }
    t.off = true; me.pos++;
    addScore(i, 5, t.x, t.y); sfx.click();
    if (me.pos >= m.word.length) {
      const pts = [40, 25, 15, 10][m.done++];
      addScore(i, pts, me.cx, 0.75); sfx.correct();
    }
  });
}
async function spellRound(tok) {
  if (!await intro(tok, 'ركّب الكلمة! 🔤<small>شوفوا الصورة، والمسوا الحروف بالترتيب — ثبّتوا الإيد لحظة عالحرف</small>', 2600)) return;
  newM({ kind: 'spell', me: [], word: null, done: 0 });
  for (let k = 0; k < 2; k++) {
    if (!spellLeft.length) spellLeft = shuffle(SPELL.slice());
    const m = S.m;
    [m.word, m.pic] = spellLeft.pop();
    m.done = 0; m.over = false; m.me = [];
    S.players.forEach((p, i) => { if (S.live[i]) spellDeal(i); });
    if (!await playFor(tok, 22000, () => m.done >= S.players.length)) return;
    m.over = true;
    await pausableSleep(tok, 1500);
    if (tok !== gameToken) return;
  }
  endTimed('🔤');
  S.m = null;
  await pausableSleep(tok, 1600);
}

// ---------- 🔢 عدّ بسرعة ----------
const COUNT_SETS = [['🐑', '🐐', 'خروف'], ['🍎', '🍅', 'تفاحة'], ['⭐', '🌙', 'نجمة'], ['🐟', '🐙', 'سمكة'], ['🎈', '🎁', 'بالونة'], ['🍌', '🌽', 'موزة'], ['🚗', '🚌', 'سيارة'], ['🐱', '🐶', 'قطة'], ['🌹', '🌻', 'وردة'], ['🐝', '🦋', 'نحلة']];
const COUNT_HOLD = 380;
function countDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'count') return;
  const dt = tickDt(now);
  if (m.step === 'look') {
    ctx.save(); ctx.fillStyle = 'rgba(11,16,32,.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    m.items.forEach(o => {
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.x < 0.06 || o.x > 0.94) { o.vx = -o.vx; o.x = clamp(o.x, 0.06, 0.94); }
      if (o.y < 0.3 || o.y > 0.88) { o.vy = -o.vy; o.y = clamp(o.y, 0.3, 0.88); }
      emoji(o.e, o.x * W, o.y * H, H * 0.11);
    });
  }
  if (m.step) label(ctx, m.step === 'show' ? `الجواب: ${m.n} ${m.set[0]}` : `كم ${m.set[0]} أكو؟`, W / 2, H * 0.17, '#7c3aed', H * 0.06);
  if (m.step === 'pick' || m.step === 'show') S.players.forEach((p, i) => (m.opts[i] || []).forEach(o => {
    if (m.step === 'show' && o.v !== m.n) return;
    if (m.ans[i] && m.step === 'pick' && m.ans[i] !== o) return;
    bubble(o, String(o.v), COLORS[i], now, COUNT_HOLD);
  }));
}
function countDeal(i) {
  const m = S.m, sp = aroundSpots(i, 4);
  m.opts[i] = shuffle(m.vals.slice()).map((v, k) => Object.assign(sp[k], { v }));
}
function countPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'count' || m.step !== 'pick') return;
  S.players.forEach((p, i) => {
    if (m.ans[i]) return;
    if (!m.opts[i]) { if (S.live[i]) countDeal(i); return; }
    const o = holdTouch(i, m.opts[i], now, COUNT_HOLD);
    if (!o) return;
    m.ans[i] = o; m.order.push(i); sfx.click();
  });
}
async function countRound(tok) {
  if (!await intro(tok, 'عدّ بسرعة! 🔢<small>عدّوا الأشياء المطلوبة، وبعدين ثبّتوا إيدكم على الرقم الصح — جواب واحد بس!</small>', 2600)) return;
  newM({ kind: 'count', step: null, items: [], opts: [], ans: [], order: [] });
  for (let q = 0; q < 3; q++) {
    const m = S.m, d = diff();
    m.set = COUNT_SETS[Math.floor(Math.random() * COUNT_SETS.length)];
    m.n = 3 + Math.floor(Math.random() * (5 + d * 5));
    const other = 2 + Math.floor(Math.random() * (3 + d * 5)), v = 0.04 + d * 0.12;
    m.items = [];
    for (let k = 0; k < m.n + other; k++) {
      let x, y, t = 0;       // نحاول ما يغطون بعض
      do { x = rnd(0.07, 0.93); y = rnd(0.31, 0.87); t++; } while (t < 200 && m.items.some(o => pxDist(o.x, o.y, x, y) < H * 0.125));
      m.items.push({ x, y, vx: rnd(-v, v), vy: rnd(-v, v), e: m.set[k < m.n ? 0 : 1] });
    }
    m.items = shuffle(m.items);
    const lo = Math.max(1, m.n - Math.floor(Math.random() * 4));
    m.vals = [lo, lo + 1, lo + 2, lo + 3];
    m.opts = []; m.ans = []; m.order = []; m.step = 'look';
    if (!await playFor(tok, 4200 - d * 700)) return;
    m.step = 'pick'; sfx.pass();
    S.players.forEach((p, i) => { if (S.live[i]) countDeal(i); });
    if (!await playFor(tok, 7000, () => S.players.every((p, i) => m.ans[i]))) return;
    m.step = 'show';
    let rank = 0;
    m.order.forEach(i => { if (m.ans[i].v === m.n) addScore(i, [40, 30, 25, 20][rank++], headOf(i).x, headOf(i).y); else floaterOver(i, `${m.ans[i].v} ✗`, 1400); });
    if (rank) sfx.correct(); else sfx.buzzer();
    await pausableSleep(tok, 1900);
    if (tok !== gameToken) return;
  }
  endTimed('🔢');
  S.m = null;
  await pausableSleep(tok, 1400);
}

// ---------- 🪞 المراية المجنونة ----------
// كل شكل: قطع {إيموجي، المكان بالنسبة لنص العيون بعرض الراس، الحجم} أو راس چبير/صغير
const LOOKS = [
  { bits: [['🎩', 0, -1.15, 1.7], ['🕶️', 0, 0.02, 1.15]] },
  { bits: [['👑', 0, -0.95, 1.3], ['💋', 0, 0.62, 0.4]] },
  { head: 1.75 },
  { bits: [['🐸', 0, 0.05, 2.1]] },
  { bits: [['🎓', 0, -0.85, 1.6], ['👓', 0, 0.02, 1.15]] },
  { bits: [['🐼', 0, 0.05, 2]] },
  { bits: [['🤡', 0, 0.05, 2]] },
  { bits: [['🌸', -0.6, -0.65, 0.6], ['🌻', 0, -0.8, 0.7], ['🌸', 0.6, -0.65, 0.6], ['🦋', 0.75, 0.3, 0.45]] },
  { head: 1.45, bits: [['🕶️', 0, 0.02, 1.6], ['🔥', -0.9, -1.1, 0.7], ['🔥', 0.9, -1.1, 0.7]] },
  { bits: [['🦁', 0, 0.05, 2.3]] },
  { bits: [['👀', 0, 0, 1.3], ['👄', 0, 0.6, 0.7]] },
  { bits: [['👽', 0, 0, 2.1]] },
  { bits: [['🧢', 0.1, -0.75, 1.4], ['🥽', 0, 0.02, 1.2]] },
];
const FX = ['none', 'none', 'echo', 'party', 'cool'];
const headCv = document.createElement('canvas');
function mirrorDraw(now) {
  const m = S.m;
  if (!m || m.kind !== 'mirror') return;
  tickDt(now);
  if (m.fx === 'echo') {         // أربع نسخ
    headCv.width = W / 2; headCv.height = H / 2;
    headCv.getContext('2d').drawImage(view, 0, 0, W / 2, H / 2);
    ctx.save(); ctx.globalAlpha = 0.45;
    ctx.drawImage(headCv, 0, H / 2, W / 4, H / 2); ctx.drawImage(headCv, W * 0.75, H / 2, W / 4, H / 2);
    ctx.restore();
  } else if (m.fx !== 'none') {
    ctx.save(); ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = m.fx === 'party' ? `hsla(${now / 12 % 360},90%,55%,.5)` : 'rgba(6,182,212,.5)';
    ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  S.live.forEach((b, i) => {
    if (!b) return;
    const e1 = J(b, 2), e2 = J(b, 5), a = J(b, 7), c = J(b, 8), nose = J(b, 0);
    if (nose.v < 0.4) return;
    const x = (e1.x + e2.x) / 2, y = (e1.y + e2.y) / 2;
    const R = Math.max(dist(a, c), dist(e1, e2) * 1.9, H * 0.04);
    const [l, r] = e1.x < e2.x ? [e1, e2] : [e2, e1];
    const rot = dist(l, r) > R * 0.2 ? Math.atan2(r.y - l.y, r.x - l.x) : 0;
    const look = LOOKS[m.look[i]];
    if (look.head) {
      const s = R * 1.25, S2 = Math.ceil(s * 2);
      headCv.width = headCv.height = S2;
      const g = headCv.getContext('2d');
      g.beginPath(); g.ellipse(s, s, s * 0.72, s * 0.95, 0, 0, Math.PI * 2); g.clip();
      g.drawImage(view, x - s, y + R * 0.15 - s, s * 2, s * 2, 0, 0, s * 2, s * 2);
      const q = s * 2 * look.head;
      ctx.drawImage(headCv, x - q / 2, y + R * 0.15 - q * 0.62, q, q);
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    (look.bits || []).forEach(([e, dx, dy, k]) => emoji(e, dx * R, dy * R, k * R));
    ctx.restore();
  });
}
function mirrorPose(now) {
  const m = S.m;
  if (!m || m.kind !== 'mirror') return;
  S.players.forEach((p, i) => {
    const b = S.live[i];
    const up = b && b.pts[0].v > 0.4 && [15, 16].some(k => b.pts[k].v > 0.4 && b.pts[k].y < b.top);
    if (up && !m.up[i] && now > (m.cool[i] || 0)) {
      m.look[i] = (m.look[i] + 1 + Math.floor(Math.random() * (LOOKS.length - 1))) % LOOKS.length;
      m.fx = FX[Math.floor(Math.random() * FX.length)];
      m.cool[i] = now + 700; sfx.pass();
    }
    m.up[i] = up;
  });
}
async function mirrorRound(tok) {
  if (S.round === 1 && !await intro(tok, 'المراية المجنونة! 🪞<small>ارفع إيد وحدة فوق راسك حتى يتغير شكلك — وبالآخر ناخذ صورة 📸</small>', 2600)) return;
  const first = shuffle(LOOKS.map((x, i) => i));
  newM({ kind: 'mirror', look: S.players.map((p, i) => first[i]), up: [], cool: [], fx: 'none' });
  if (!await playFor(tok, 14000)) return;
  if (!await countdown(tok, 700)) return;
  const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  shotCtx.drawImage(view, 0, 0, W, H);
  $('#shot').classList.add('show'); sfx.join();
  await pausableSleep(tok, 2600);
  if (tok !== gameToken) return;
  $('#shot').classList.remove('show');
  S.m = null;
}

const MODES = {
  dodge: { round: dodgeRound },
  balloons: { round: balloonRound, onPose: balloonHits, draw: drawBalloons, detectMs: 33 },
  wall: { round: wallRound, draw: drawWall },
  freeze: { round: freezeRound, onPose: freezeTrack, detectMs: 90 },
  simon: { round: simonRound, onPose: simonTrack, draw: drawSign, detectMs: 80 },
  fruit: { round: fruitRound, onPose: fruitPose, draw: n => { fruitDraw(n); drawBalloons(n); }, detectMs: 33 },
  boxing: { round: boxRound, onPose: boxPose, draw: n => { boxDraw(n); drawBalloons(n); }, detectMs: 33 },
  keeper: { round: keeperRound, draw: keeperDraw, detectMs: 33 },
  laser: { round: laserRound, onPose: laserPose, draw: laserDraw, detectMs: 33 },
  keepup: { round: keepupRound, onPose: keepupPose, draw: keepupDraw, detectMs: 33 },
  airdraw: { round: airRound, onPose: airPose, draw: airDraw, detectMs: 33 },
  catch: { round: catchRound, onPose: catchPose, draw: n => { catchDraw(n); drawBalloons(n); }, detectMs: 33 },
  rhythm: { round: rhythmRound, onPose: rhythmPose, draw: rhythmDraw, detectMs: 33 },
  volley: { round: volleyRound, onPose: volleyPose, draw: volleyDraw, detectMs: 33 },
  bomb: { round: bombRound, onPose: bombPose, draw: bombDraw, detectMs: 33 },
  spell: { round: spellRound, onPose: spellPose, draw: spellDraw, detectMs: 33 },
  count: { round: countRound, onPose: countPose, draw: countDraw, detectMs: 33 },
  mirror: { round: mirrorRound, onPose: mirrorPose, draw: mirrorDraw, detectMs: 33 },
  ski: { round: skiRound, draw: skiDraw, detectMs: 33 },
};
