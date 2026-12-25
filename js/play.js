// «سهرة الموبايلات»: الموبايل كيد تحكم. التلفزيون يرسل «شاشة» (view) وإحنا نرسمها.
(function () {
  const { sfx } = ST;
  const $ = s => document.querySelector(s);
  const room = (ST.params.get('room') || '').toLowerCase();
  const AVS = ['😎', '🤠', '👻', '🐱', '🐶', '🦁', '🐸', '🐼', '🦊', '🐵', '🤖', '👽', '🦄', '🐯', '🐙', '🦖', '🧕', '🧔', '👳', '👸', '🥷', '🧙', '🍉', '🔥'];
  const SHAPES = ['▲', '◆', '●', '■'];
  const KEY = 'st-party-me';
  let me = {};
  try { me = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { me = {}; }
  if (!me.pid) me.pid = ST.randomCode(10);
  if (!me.av) me.av = AVS[Math.floor(Math.random() * AVS.length)];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) { /* ignore */ } };
  save();
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* ignore */ } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function btn(cls, text, on) {
    const b = el('button', 'pl-btn ' + cls, text);
    b.addEventListener('click', e => { sfx.unlock(); buzz(15); on(e); });
    return b;
  }

  // ---------- الدخول ----------
  $('#pl-name').value = me.name || '';
  $('#pl-room').textContent = room ? `الغرفة: ${room.toUpperCase()}` : 'ماكو رمز غرفة — صوّر الـQR من التلفزيون';
  function renderAvs() {
    const box = $('#pl-avs');
    box.innerHTML = '';
    AVS.forEach(a => {
      const b = el('button', 'pl-av' + (a === me.av ? ' on' : ''), a);
      b.addEventListener('click', () => { me.av = a; renderAvs(); });
      box.appendChild(b);
    });
  }
  renderAvs();
  let net = null, joined = false;
  $('#pl-enter').addEventListener('click', () => {
    sfx.unlock();
    const name = $('#pl-name').value.trim().slice(0, 12);
    if (!name) { $('#pl-name').focus(); $('#pl-name').classList.add('bad'); return; }
    if (!room) return;
    me.name = name; save();
    joined = true;
    $('#pl-join').classList.add('hidden');
    $('#pl-view').classList.remove('hidden');
    setMe();
    waitScreen('جاري الاتصال بالتلفزيون… 📺');
    if (net) net.rehello();
    else connect();
  });

  function setMe(color) {
    $('#pl-me').textContent = `${me.av} ${me.name || ''}`;
    if (color) document.body.style.setProperty('--pc', color);
  }

  function connect() {
    net = ST.partyJoin({
      room,
      hello: () => ({ pid: me.pid, name: me.name, av: me.av }),
      onStatus: (t, ok) => {
        const s = $('#pl-status');
        s.textContent = t; s.classList.toggle('ok', !!ok);
        if (ok) sessionStorage.setItem('st-party-joined', room);
      },
      onMsg: m => {
        if (m.t === 'view') show(m.view);
        else if (m.t === 'full') waitScreen('الغرفة مليانة (12 لاعب) 😅');
      },
    });
  }
  const act = (a, extra) => net && net.send(Object.assign({ cmd: 'act', a }, extra || {}));
  const cmd = (c, extra) => net && net.send(Object.assign({ cmd: c }, extra || {}));

  // ---------- رسم الشاشات ----------
  // إذا نفس الشاشة (نفس key) نحدّثها بدون ما نمسح (حتى الرسم والكتابة ما تضيع)
  let cur = null;
  const box = () => $('#pl-view');
  function show(v) {
    if (!joined) return;
    setMe(v.color);
    const r = R[v.v] || R.wait;
    const key = v.v + ':' + (v.ph || '') + ':' + (r.key ? r.key(v) : '');
    if (cur && cur.key === key && cur.update) { cur.update(v); return; }
    if (cur && cur.destroy) cur.destroy();
    box().innerHTML = '';
    box().className = 'pl-main v-' + v.v + (v.ph ? ' ph-' + v.v + '-' + v.ph : '');
    cur = Object.assign({ key }, r.build(v, box()) || {});
    if (cur.update) cur.update(v);
  }
  function waitScreen(text) { show({ v: 'wait', text }); }

  const R = {};
  R.wait = {
    key: v => v.text,
    build(v, b) {
      b.append(el('div', 'pl-big-emoji', '⏳'), el('p', 'pl-title', v.text || 'انتظر…'));
      if (v.g != null) b.appendChild(el('p', 'pl-score', `نقاطك: ${v.g}`));
    },
  };
  R.watch = {
    build(v, b) { b.append(el('div', 'pl-big-emoji', '👀'), el('p', 'pl-title', `يلعبون «${v.name}» هسه`), el('p', 'muted', 'تلعب وياهم بالجولة الجاية')); },
  };

  // الصالة
  R.lobby = {
    key: v => (v.host ? 'h' : 'g'),
    build(v, b) {
      const hello = el('p', 'pl-title');
      const note = el('p', 'muted');
      b.append(el('div', 'pl-big-emoji', me.av), hello, note);
      if (!v.host) return { update(v2) { hello.textContent = `أهلاً ${v2.name}! ✓ دخلت`; note.textContent = `المضيف 👑 ديختار اللعبة… (${v2.count} لاعبين)`; } };
      const list = el('div', 'pl-games');
      const start = btn('go', 'ابدأ اللعبة ▶', () => cmd('start'));
      const quit = el('p', 'muted small', 'إنت المضيف 👑 — اختار اللعبة وابدأ');
      b.append(list, start, quit);
      return {
        update(v2) {
          hello.textContent = `أهلاً ${v2.name}! ✓ دخلت`;
          note.textContent = `${v2.count} لاعبين بالغرفة`;
          list.innerHTML = '';
          (v2.games || []).forEach(g => {
            const x = btn('game' + (g.id === v2.game ? ' on' : ''), '', () => cmd('pick', { game: g.id }));
            x.append(el('span', 'ic', g.icon), el('span', 'nm', g.name), el('span', 'mn', g.min > 1 ? `${g.min}+` : ''));
            list.appendChild(x);
          });
          const ok = v2.count >= v2.min;
          start.disabled = !ok;
          start.textContent = ok ? 'ابدأ اللعبة ▶' : `تحتاج ${v2.min} لاعبين على الأقل`;
        },
      };
    },
  };
  R.end = {
    key: v => (v.host ? 'h' : 'g'),
    build(v, b) {
      const medal = ['🥇', '🥈', '🥉'][v.rank - 1] || '🎖️';
      b.append(el('div', 'pl-big-emoji', medal), el('p', 'pl-title', v.rank === 1 ? 'إنت الفايز! 👑' : `طلعت رقم ${v.rank} من ${v.of}`), el('p', 'pl-score', `نقاطك: ${v.g}`));
      if (v.rank === 1) sfx.applause && sfx.applause(1.5);
      if (v.host) b.append(btn('go', 'نعيدها 🔁', () => cmd('again')), btn('ghost', 'لعبة ثانية 🎮', () => cmd('lobby')));
      else b.appendChild(el('p', 'muted', 'المضيف 👑 يختار شنو بعدها'));
    },
  };

  // ⚡ أسرع جواب
  R.quiz = {
    key: v => (v.ph === 'q' ? v.n : ''),
    build(v, b) {
      if (v.ph === 'q') {
        const head = el('p', 'pl-sub', `سؤال ${v.n} من ${v.total} — شوف التلفزيون 📺`);
        const grid = el('div', 'pc-grid');
        const btns = v.opts.map((o, i) => {
          const x = btn('pc-btn o' + i, '', () => { if (x.parentNode.classList.contains('done')) return; act('ans', { i }); grid.classList.add('done'); x.classList.add('picked'); });
          x.append(el('i', '', SHAPES[i]), el('span', '', o));
          grid.appendChild(x);
          return x;
        });
        b.append(head, grid);
        return { update(v2) { if (v2.pick != null) { grid.classList.add('done'); btns[v2.pick].classList.add('picked'); } } };
      }
      b.className += v.ok ? ' good' : ' badbg';
      b.append(el('div', 'pl-big-emoji', v.ok ? '✅' : '❌'), el('p', 'pl-title', v.ok ? `صح! +${v.pts}` : (v.pick == null ? 'ما لحگت 😅' : 'غلط 😬')),
        el('p', 'muted', `الجواب: ${v.ans}`), el('p', 'pl-score', `نقاطك: ${v.g}`));
      if (v.ok) { sfx.correct(); buzz(60); } else buzz([40, 60, 40]);
    },
  };

  // 🕵️ الدخيل
  function secretCard(v, small) {
    const card = el('div', 'pl-secret' + (small ? ' small' : ''));
    const face = el('div', 'face', '👆 اضغط وخلّي إصبعك حتى تشوف');
    const inner = el('div', 'inner');
    if (v.role === 'imp') inner.append(el('div', 'big', '🕵️ إنت الدخيل!'), el('div', '', `التصنيف: ${v.cat} — حاول تعرف الكلمة من كلامهم ولا تنكشف`));
    else inner.append(el('div', 'muted', `التصنيف: ${v.cat}`), el('div', 'big', v.word));
    card.append(face, inner);
    const on = e => { e.preventDefault(); card.classList.add('open'); buzz(20); };
    const off = () => card.classList.remove('open');
    card.addEventListener('pointerdown', on);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => card.addEventListener(t, off));
    card.addEventListener('contextmenu', e => e.preventDefault());
    return card;
  }
  R.imp = {
    key: v => (v.ph === 'talk' ? String(v.myTurn) + v.cur : ''),
    build(v, b) {
      if (v.ph === 'role') {
        const ok = btn('go', 'شفتها ✓', () => { act('seen'); ok.disabled = true; ok.textContent = 'ننتظر الباقين… ⏳'; });
        b.append(el('p', 'pl-sub', 'خبّي الشاشة عن اللي يمك 🤫'), secretCard(v), ok);
        return { update(v2) { if (v2.seen) { ok.disabled = true; ok.textContent = 'ننتظر الباقين… ⏳'; } } };
      }
      if (v.ph === 'talk') {
        if (v.myTurn) { b.append(el('div', 'pl-big-emoji', '🗣️'), el('p', 'pl-title', 'دورك! گول كلمة وحدة توصفها'), btn('go', 'خلصت ✓', () => act('done'))); buzz(80); }
        else b.append(el('div', 'pl-big-emoji', '👂'), el('p', 'pl-title', `دور ${v.cur} — اسمع زين`));
        b.appendChild(secretCard(v, true));
        if (v.host) b.appendChild(btn('ghost', 'خلّصنا كلام — للتصويت 🗳️', () => cmd('skip')));
        return;
      }
      if (v.ph === 'vote') {
        b.appendChild(el('p', 'pl-title', 'منو الدخيل؟ 🕵️'));
        const list = el('div', 'pl-list');
        const items = v.cands.map(c => {
          const x = btn('cand', '', () => { if (list.classList.contains('done')) return; act('vote', { pid: c.pid }); list.classList.add('done'); x.classList.add('picked'); });
          x.style.setProperty('--pc', c.color);
          x.append(el('span', 'av', c.av), el('span', '', c.name));
          x.dataset.pid = c.pid;
          list.appendChild(x);
          return x;
        });
        b.appendChild(list);
        return { update(v2) { if (v2.voted) { list.classList.add('done'); items.forEach(x => x.classList.toggle('picked', x.dataset.pid === v2.voted)); } } };
      }
      if (v.ph === 'guess') {
        b.append(el('p', 'pl-title', 'انكشفت! 😬 بس عندك فرصة'), el('p', 'muted', 'خمّن الكلمة الصح وتاخذ 150 نقطة'));
        const list = el('div', 'pl-list');
        v.opts.forEach(w => {
          const x = btn('cand', w, () => { if (list.classList.contains('done')) return; act('guess', { w }); list.classList.add('done'); x.classList.add('picked'); });
          list.appendChild(x);
        });
        b.appendChild(list);
        return;
      }
      if (v.ph === 'reveal') {
        const won = v.me ? !v.caught : v.caught;
        b.append(el('div', 'pl-big-emoji', v.me ? '🕵️' : won ? '🎉' : '😈'), el('p', 'pl-title', v.me ? (v.caught ? 'انكشفت!' : 'نجيت! 😎') : `الدخيل: ${v.imp}`),
          el('p', 'muted', `الكلمة: ${v.word}`), el('p', 'pl-score', `نقاطك: ${v.g}`));
      }
    },
  };

  // 🎨 ارسم وخمّن
  const PEN_COLORS = ['#111111', '#ef4444', '#3b82f6', '#22c55e', '#eab308', '#f97316', '#a855f7', '#92400e', '#ffffff'];
  R.draw = {
    build(v, b) {
      if (v.ph === 'choose') {
        b.append(el('p', 'pl-title', 'دورك ترسم! ✏️'), el('p', 'muted', 'اختار كلمة (محد يشوفها غيرك)'));
        v.choices.forEach(w => b.appendChild(btn('cand big', w, () => act('choose', { w }))));
        buzz(80);
        return;
      }
      if (v.ph === 'guess') {
        const st = el('p', 'pl-title');
        const near = el('p', 'pl-near');
        const form = el('form', 'pl-guess');
        const inp = el('input', 'pl-input');
        inp.placeholder = 'اكتب تخمينك…'; inp.maxLength = 30; inp.autocomplete = 'off';
        const send = el('button', 'pl-btn go', 'أرسل');
        send.type = 'submit';
        form.append(inp, send);
        form.addEventListener('submit', e => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; act('guess', { text: t }); inp.value = ''; inp.focus(); buzz(10); });
        b.append(el('div', 'pl-big-emoji', '🤔'), st, form, near);
        let lastNear = 0;
        return {
          update(v2) {
            st.textContent = v2.ok ? `✅ صح! الكلمة: ${v2.word}` : `${v2.drawer} يرسم — شنو هاي؟`;
            form.classList.toggle('hidden', !!v2.ok);
            if (v2.ok && !b.classList.contains('good')) { b.classList.add('good'); sfx.correct(); buzz(60); }
            if (v2.near && v2.near !== lastNear) { lastNear = v2.near; near.textContent = 'قريب كلش! 🔥'; setTimeout(() => { near.textContent = ''; }, 2500); }
          },
        };
      }
      if (v.ph === 'pen') return penPad(v, b);
    },
  };
  function penPad(v, b) {
    const top = el('div', 'pl-pen-top');
    const word = el('b', '', `ارسم: ${v.word}`);
    const got = el('span', 'muted small');
    top.append(word, got);
    const cv = el('canvas', 'pl-pad');
    const tools = el('div', 'pl-tools');
    let color = PEN_COLORS[0], width = 0.012;
    PEN_COLORS.forEach((c, i) => {
      const x = el('button', 'sw' + (i === 0 ? ' on' : ''));
      x.style.background = c;
      x.addEventListener('click', () => { color = c; width = c === '#ffffff' ? 0.05 : width === 0.05 ? 0.012 : width; tools.querySelectorAll('.sw').forEach(s => s.classList.toggle('on', s === x)); });
      tools.appendChild(x);
    });
    const thick = btn('tool', '✏️ رفيع', () => { width = width < 0.02 ? 0.03 : 0.012; thick.textContent = width < 0.02 ? '✏️ رفيع' : '🖌️ عريض'; });
    const undo = btn('tool', '↩️ تراجع', () => { strokes.pop(); redraw(); act('undo'); });
    const clr = btn('tool', '🗑️ مسح', () => { strokes = []; redraw(); act('clear'); });
    const row = el('div', 'pl-tool-row');
    row.append(thick, undo, clr);
    b.append(top, cv, tools, row);
    const g = cv.getContext('2d');
    let strokes = [], curS = null, sentUpTo = 0, flushT = 0;
    function size() {
      const w = Math.min(b.clientWidth, (window.innerHeight - 230) * 4 / 3);
      cv.style.width = w + 'px'; cv.style.height = (w * 3 / 4) + 'px';
      cv.width = Math.round(w * devicePixelRatio); cv.height = Math.round(w * 3 / 4 * devicePixelRatio);
      redraw();
    }
    function line(s, from) {
      const p = s.p;
      g.strokeStyle = s.c; g.lineWidth = s.w * cv.width; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      const st = Math.max(0, from - 2);
      g.moveTo(p[st] * cv.width, p[st + 1] * cv.height);
      if (p.length === 2) g.lineTo(p[0] * cv.width + 0.1, p[1] * cv.height);
      for (let i = st + 2; i < p.length; i += 2) g.lineTo(p[i] * cv.width, p[i + 1] * cv.height);
      g.stroke();
    }
    function redraw() { g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); strokes.forEach(s => line(s, 0)); }
    function pt(e) {
      const r = cv.getBoundingClientRect();
      return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
    }
    function flush() {
      flushT = 0;
      if (!curS || curS.p.length <= sentUpTo) return;
      act('st', { id: curS.id, c: curS.c, w: curS.w, p: curS.p.slice(sentUpTo).map(n => Math.round(n * 1000) / 1000) });
      sentUpTo = curS.p.length;
    }
    cv.addEventListener('pointerdown', e => {
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      curS = { id: Math.random().toString(36).slice(2, 8), c: color, w: width, p: pt(e) };
      strokes.push(curS); sentUpTo = 0;
      line(curS, 0);
      flush();
    });
    cv.addEventListener('pointermove', e => {
      if (!curS) return;
      e.preventDefault();
      const from = curS.p.length;
      const [x, y] = pt(e);
      const lx = curS.p[from - 2], ly = curS.p[from - 1];
      if (Math.abs(x - lx) + Math.abs(y - ly) < 0.004) return;
      curS.p.push(x, y);
      line(curS, from);
      if (!flushT) flushT = setTimeout(flush, 60);
    });
    const up = () => { if (!curS) return; clearTimeout(flushT); flush(); curS = null; };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    window.addEventListener('resize', size);
    requestAnimationFrame(size);
    buzz(80);
    return {
      update(v2) { got.textContent = `خمّنها ${v2.got} من ${v2.of}`; },
      destroy() { window.removeEventListener('resize', size); clearTimeout(flushT); },
    };
  }

  // 🐎 سباق
  R.race = {
    build(v, b) {
      if (v.ph === 'ready') { b.append(el('div', 'pl-big-emoji', v.animal), el('p', 'pl-title', 'استعد! 👀'), el('p', 'muted', 'من يبدي: دوس على الزر بأسرع ما تگدر، أو هز الموبايل')); return; }
      if (v.ph === 'done') { b.append(el('div', 'pl-big-emoji', '🏁'), el('p', 'pl-title', `وصلت! رقم ${v.place}`)); buzz(120); return; }
      let n = 0;
      const tap = el('button', 'pl-tap', v.animal);
      const hit = e => { if (e) e.preventDefault(); n++; tap.classList.remove('hit'); void tap.offsetWidth; tap.classList.add('hit'); buzz(8); };
      tap.addEventListener('pointerdown', hit);
      tap.addEventListener('contextmenu', e => e.preventDefault());
      const shakeBtn = btn('ghost', '📳 شغّل الهز', async () => {
        try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) { /* ignore */ }
        window.addEventListener('devicemotion', motion);
        shakeBtn.textContent = '📳 الهز شغّال — هز!';
        shakeBtn.disabled = true;
      });
      let lastShake = 0;
      function motion(e) {
        const a = e.accelerationIncludingGravity || e.acceleration;
        if (!a) return;
        const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
        const now = performance.now();
        if (Math.abs(mag - 9.8) > 7 && now - lastShake > 110) { lastShake = now; hit(); }
      }
      const timer = setInterval(() => { if (n > 0) { const k = Math.min(4, n); n -= k; act('tap', { n: k }); } }, 100);
      b.append(el('p', 'pl-title', 'دوس دوس دوس! 🔥'), tap, shakeBtn);
      return { destroy() { clearInterval(timer); window.removeEventListener('devicemotion', motion); } };
    },
  };

  // 🚗 سيارات التصادم
  R.cars = {
    key: v => String(v.alive),
    build(v, b) {
      if (!v.alive) { b.append(el('div', 'pl-big-emoji', '💥'), el('p', 'pl-title', 'طلعت برا! 😵'), el('p', 'muted', 'تفرّج على الباقين')); buzz([80, 50, 80]); return; }
      b.appendChild(el('p', 'pl-sub', v.ph === 'ready' ? 'استعد… 🚦' : 'سوق! ادفعهم برا الحلبة 💪'));
      return joyPad(b);
    },
  };

  // ✅❌ صح لو خطأ
  R.tf = {
    key: v => String(v.n),
    build(v, b) {
      if (v.ph === 'q') {
        const q = el('p', 'pl-q', v.q);
        const row = el('div', 'pl-tf');
        const yes = btn('tf-yes', '✅ صح', () => pickIt(true, yes));
        const no = btn('tf-no', '❌ خطأ', () => pickIt(false, no));
        function pickIt(val, x) { if (row.classList.contains('done')) return; act('ans', { v: val }); row.classList.add('done'); x.classList.add('picked'); }
        row.append(yes, no);
        b.append(el('p', 'pl-sub', `${v.n} — صح لو خطأ؟`), q, row);
        return { update(v2) { if (v2.pick != null) { row.classList.add('done'); (v2.pick ? yes : no).classList.add('picked'); } } };
      }
      b.className += v.ok ? ' good' : ' badbg';
      b.append(el('div', 'pl-big-emoji', v.ok ? '✅' : '❌'), el('p', 'pl-title', v.ok ? `صح! +${v.pts}` : (v.none ? 'ما لحگت 😅' : 'غلط 😬')),
        el('p', 'muted', `الجواب: ${v.truth ? 'صح ✅' : 'خطأ ❌'}`));
      if (v.streak >= 3) b.appendChild(el('p', 'pl-title', `🔥 ${v.streak} ورا بعض!`));
      b.appendChild(el('p', 'pl-score', `نقاطك: ${v.g}`));
      if (v.ok) { sfx.correct(); buzz(60); } else buzz([40, 60, 40]);
    },
  };

  // 👉 منو بيناتنا
  R.who = {
    key: v => String(v.n),
    build(v, b) {
      if (v.ph === 'q') {
        b.append(el('p', 'pl-q', v.q));
        const list = el('div', 'pl-list');
        const items = v.cands.map(c => {
          const x = btn('cand', '', () => { if (list.classList.contains('done')) return; act('vote', { pid: c.pid }); list.classList.add('done'); x.classList.add('picked'); });
          x.style.setProperty('--pc', c.color);
          x.append(el('span', 'av', c.av), el('span', '', c.name));
          x.dataset.pid = c.pid;
          list.appendChild(x);
          return x;
        });
        b.appendChild(list);
        return { update(v2) { if (v2.voted) { list.classList.add('done'); items.forEach(x => x.classList.toggle('picked', x.dataset.pid === v2.voted)); } } };
      }
      b.className += v.ok ? ' good' : '';
      b.append(el('div', 'pl-big-emoji', v.ok ? '🎯' : '🤷'), el('p', 'pl-title', v.ok ? `ويا الأغلبية! +${v.pts}` : 'رأيك غير عن الأغلبية'),
        el('p', 'muted', v.got ? `إنت أخذت ${v.got} صوت 😄` : 'محد صوّت عليك'), el('p', 'pl-score', `نقاطك: ${v.g}`));
      if (v.ok) { sfx.correct(); buzz(60); }
    },
  };

  // 🔢 خمّن الرقم
  R.num = {
    key: v => String(v.n),
    build(v, b) {
      const fmt = n => Number(n).toLocaleString('en-US');
      if (v.ph === 'q') {
        const form = el('form', 'pl-guess');
        const inp = el('input', 'pl-input num');
        inp.type = 'number'; inp.inputMode = 'numeric'; inp.placeholder = 'رقمك…'; inp.autocomplete = 'off';
        const send = el('button', 'pl-btn go', 'أرسل');
        send.type = 'submit';
        form.append(inp, send);
        const sent = el('p', 'pl-title hidden');
        form.addEventListener('submit', e => {
          e.preventDefault();
          const t = String(inp.value).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,\s]/g, '');
          if (t === '' || !isFinite(+t)) { inp.classList.add('bad'); return; }
          act('num', { v: +t }); buzz(20);
        });
        b.append(el('p', 'pl-q', v.q), form, sent);
        if (v.unit) b.appendChild(el('p', 'muted', `الجواب بالـ: ${v.unit}`));
        setTimeout(() => inp.focus(), 100);
        return { update(v2) { if (v2.sent != null) { form.classList.add('hidden'); sent.classList.remove('hidden'); sent.textContent = `تخمينك: ${fmt(v2.sent)} ✓`; } } };
      }
      b.className += v.pts ? ' good' : '';
      b.append(el('div', 'pl-big-emoji', v.pts >= 100 ? '🎯' : v.pts ? '👍' : '😅'), el('p', 'pl-title', `الجواب: ${fmt(v.truth)} ${v.unit}`),
        el('p', 'muted', v.mine != null ? `إنت گلت: ${fmt(v.mine)}` : 'ما جاوبت'), el('p', 'pl-title', v.pts ? `+${v.pts}` : ''), el('p', 'pl-score', `نقاطك: ${v.g}`));
      if (v.pts) { sfx.correct(); buzz(60); }
    },
  };

  // 🔠 اسم حيوان نبات جماد
  R.letters = {
    key: v => String(v.r),
    build(v, b) {
      if (v.ph === 'fill') {
        const head = el('div', 'pl-lt-head');
        head.append(el('span', 'pl-lt-letter', v.letter), el('span', 'muted', 'اكتب كلمات تبدي بهالحرف'));
        const stopMsg = el('p', 'pl-lt-stop hidden');
        const form = el('div', 'pl-lt-form');
        const inps = v.cats.map((c, i) => {
          const row = el('label', 'pl-lt-row');
          const inp = el('input', 'pl-input');
          inp.maxLength = 30; inp.autocomplete = 'off'; inp.placeholder = c + '…';
          inp.value = (v.mine && v.mine[i]) || '';
          inp.addEventListener('input', () => { sendT && clearTimeout(sendT); sendT = setTimeout(sendAll, 250); });
          inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const n = inps[i + 1]; if (n) n.focus(); else inp.blur(); } });
          row.append(el('span', 'c', c), inp);
          form.appendChild(row);
          return inp;
        });
        let sendT = 0;
        const vals = () => inps.map(x => x.value.trim());
        function sendAll() { sendT = 0; act('fill', { ans: vals() }); }
        const stop = btn('go', '✋ ستوب! خلصت', () => {
          if (vals().some(x => !x)) { sfx.skip(); stop.textContent = 'عبّي الخمسة أول 😅'; setTimeout(() => { stop.textContent = '✋ ستوب! خلصت'; }, 1500); return; }
          act('stop', { ans: vals() });
        });
        b.append(head, stopMsg, form, stop);
        return {
          update(v2) {
            if (v2.stopBy) { stopMsg.classList.remove('hidden'); stopMsg.textContent = `✋ ${v2.stopBy} داس ستوب — عندك 10 ثواني!`; stop.classList.add('hidden'); buzz(100); }
          },
          destroy() { if (sendT) { clearTimeout(sendT); sendAll(); } },
        };
      }
      if (v.ph === 'review') {
        b.append(el('p', 'pl-title', `راجع أجوبتهم 🧐 (حرف ${v.letter})`), el('p', 'muted', 'دوس على أي جواب غلط حتى تعلّمه ❌'));
        const list = el('div', 'pl-lt-review');
        const map = new Map();
        v.items.forEach(it => {
          const x = btn('lt-item', '', () => act('flag', { k: it.k }));
          x.append(el('span', 'w', it.who), el('span', 'c', it.cat), el('b', '', it.a));
          map.set(it.k, x);
          list.appendChild(x);
        });
        if (!v.items.length) list.appendChild(el('p', 'muted', 'ماكو أجوبة تراجعها'));
        const done = btn('go', 'تمام ✓', () => act('done'));
        b.append(list, done);
        return {
          update(v2) {
            v2.items.forEach(it => { const x = map.get(it.k); if (x) x.classList.toggle('flag', it.f); });
            if (v2.done) { done.disabled = true; done.textContent = 'ننتظر الباقين… ⏳'; }
          },
        };
      }
      // النتيجة
      const t = el('div', 'pl-lt-res');
      v.cats.forEach((c, i) => {
        const p = v.pts[i] || 0;
        const r = el('div', 'row ' + (p === 10 ? 'u' : p === 5 ? 'd' : 'x'));
        r.append(el('span', 'c', c), el('span', 'a', (v.mine[i] || '').trim() || '—'), el('b', '', p ? '+' + p : '0'));
        t.appendChild(r);
      });
      const sum = v.pts.reduce((s, x) => s + x, 0);
      b.append(el('p', 'pl-title', `حرف ${v.letter}: +${sum}`), t, el('p', 'pl-score', `نقاطك: ${v.g}`));
      if (sum) sfx.correct();
    },
  };

  function joyPad(b) {
    const pad = el('div', 'pl-joy');
    const knob = el('div', 'knob');
    pad.appendChild(knob);
    const boost = btn('boost', '🚀 تيربو', () => {
      if (boost.disabled) return;
      act('boost'); buzz(40);
      boost.disabled = true;
      setTimeout(() => { boost.disabled = false; }, 2600);
    });
    b.append(pad, boost);
    let jx = 0, jy = 0, sx = 0, sy = 0, dirty = false, active = null;
    function setFrom(e) {
      const r = pad.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const d = Math.hypot(x, y);
      if (d > 1) { x /= d; y /= d; }
      jx = x; jy = y; dirty = true;
      knob.style.transform = `translate(${x * r.width * 0.36}px, ${y * r.height * 0.36}px)`;
    }
    pad.addEventListener('pointerdown', e => { e.preventDefault(); active = e.pointerId; pad.setPointerCapture(e.pointerId); setFrom(e); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === active) setFrom(e); });
    const rel = e => { if (e.pointerId !== active) return; active = null; jx = 0; jy = 0; dirty = true; knob.style.transform = ''; };
    pad.addEventListener('pointerup', rel);
    pad.addEventListener('pointercancel', rel);
    const timer = setInterval(() => {
      if (!dirty && !(jx || jy)) return;
      if (dirty || Math.abs(jx - sx) + Math.abs(jy - sy) > 0.02 || jx || jy) {
        act('joy', { x: Math.round(jx * 100) / 100, y: Math.round(jy * 100) / 100 });
        sx = jx; sy = jy; dirty = false;
      }
    }, 66);
    return { destroy() { clearInterval(timer); act('joy', { x: 0, y: 0 }); } };
  }

  // قائمة أسماء للاختيار
  function peopleList(cands, onPick, many) {
    const list = el('div', 'pl-list'), map = new Map();
    cands.forEach(c => {
      const x = btn('cand', '', () => { if (!many && list.classList.contains('done')) return; onPick(c.pid); });
      if (c.color) x.style.setProperty('--pc', c.color);
      x.append(el('span', 'av', c.av), el('span', '', c.name));
      map.set(c.pid, x); list.appendChild(x);
    });
    return { list, mark(id) { if (!id) return; if (!many) list.classList.add('done'); map.forEach((x, k) => x.classList.toggle('picked', k === id)); } };
  }

  // 🎨 حرب المناطق
  R.zones = {
    build(v, b) { b.appendChild(el('p', 'pl-sub', v.ph === 'ready' ? 'هذا لونك — استعد 🚦' : 'لوّن أكبر مساحة! 🎨')); return joyPad(b); },
  };

  // 🤥 الچذّاب
  R.bluff = {
    key: v => String(v.n),
    build(v, b) {
      if (v.ph === 'write') {
        const form = el('form', 'pl-guess'), inp = el('input', 'pl-input'), send = el('button', 'pl-btn go', 'أرسل'), note = el('p', 'pl-title hidden');
        inp.maxLength = 40; inp.autocomplete = 'off'; inp.placeholder = 'چذبتك المقنعة…'; send.type = 'submit';
        form.append(inp, send);
        form.addEventListener('submit', e => { e.preventDefault(); const t = inp.value.trim(); if (t) { act('lie', { t }); buzz(20); } });
        b.append(el('p', 'pl-q', v.q), el('p', 'muted', 'اكتب جواب چذب بس يبين حقيقي 🤥'), form, note);
        let bad = 0;
        return { update(v2) {
          if (v2.sent) { form.classList.add('hidden'); note.classList.remove('hidden'); note.textContent = `چذبتك: ${v2.sent} ✓`; }
          else if (v2.bad > bad) { bad = v2.bad; note.classList.remove('hidden'); note.textContent = '😮 هذا الجواب الصح! اكتب چذبة غيره'; inp.value = ''; buzz([60, 40, 60]); }
        } };
      }
      if (v.ph === 'vote') {
        const list = el('div', 'pl-list');
        const xs = v.opts.map((o, i) => { const x = btn('cand', o.mine ? `${o.t} (چذبتك)` : o.t, () => { if (!list.classList.contains('done')) act('vote', { i }); }); x.disabled = o.mine; list.appendChild(x); return x; });
        b.append(el('p', 'pl-q', v.q), el('p', 'muted', 'يا جواب هو الصح؟ 🤔'), list);
        return { update(v2) { if (v2.pick != null) { list.classList.add('done'); xs[v2.pick].classList.add('picked'); } } };
      }
      b.className += v.ok ? ' good' : ' badbg';
      b.append(el('div', 'pl-big-emoji', v.ok ? '🕵️' : v.none ? '😴' : '🤦'), el('p', 'pl-title', v.ok ? 'عرفت الصح!' : v.none ? 'ما اخترت' : 'انخدعت! 😂'), el('p', 'muted', `الصح: ${v.truth}`));
      if (v.fooled) b.appendChild(el('p', 'pl-title', `😈 خدعت ${v.fooled}!`));
      b.append(el('p', 'pl-title', v.pts ? `+${v.pts}` : ''), el('p', 'pl-score', `نقاطك: ${v.g}`));
      if (v.pts) { sfx.correct(); buzz(60); }
    },
  };

  // 🌙 المافيا
  function roleCard(v) {
    const card = el('div', 'pl-secret'), inner = el('div', 'inner');
    inner.append(el('div', 'big', `${v.ic} ${v.rn}`), el('div', '', v.tip));
    if (v.mates && v.mates.length) inner.appendChild(el('div', '', `ربعك: ${v.mates.join('، ')}`));
    if (v.known) inner.appendChild(el('div', '', `كشفت: ${v.known}`));
    card.append(el('div', 'face', '👆 اضغط وخلّي إصبعك حتى تشوف دورك'), inner);
    card.addEventListener('pointerdown', e => { e.preventDefault(); card.classList.add('open'); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => card.addEventListener(t, () => card.classList.remove('open')));
    card.addEventListener('contextmenu', e => e.preventDefault());
    return card;
  }
  R.mafia = {
    key: v => `${v.day || ''}:${v.news || ''}`,
    build(v, b) {
      if (v.ph === 'dead') { b.append(el('div', 'pl-big-emoji', '👻'), el('p', 'pl-title', 'طلعت من اللعبة'), el('p', 'muted', 'تفرّج، بس لا تحچي ولا تكشف أحد 🤫')); return; }
      if (v.ph === 'role') {
        const ok = btn('go', 'شفتها ✓', () => act('seen'));
        b.append(el('p', 'pl-sub', 'خبّي الشاشة عن اللي يمك 🤫'), roleCard(v), ok);
        return { update(v2) { if (v2.seen) { ok.disabled = true; ok.textContent = 'ننتظر الباقين… ⏳'; } } };
      }
      if (v.ph === 'night') {
        // كل الشاشات تتشابه حتى محد ينكشف من شاشته
        const p = peopleList(v.cands, pid => act('pick', { pid }), v.role === 'mafia'), info = el('p', 'pl-title');
        b.append(el('p', 'pl-sub', '🌙 خبّي شاشتك'), el('p', 'pl-q', v.ask), p.list, info);
        buzz(60);
        return { update(v2) { p.mark(v2.pick); info.textContent = v2.found || v2.team.join(' • ') || (v2.pick ? 'تم ✓' : ''); } };
      }
      if (v.ph === 'vote') {
        const p = peopleList(v.cands.concat([{ pid: 'skip', name: 'محد (تخطي)', av: '🤷' }]), pid => act('pick', { pid }));
        b.append(el('p', 'pl-title', '🗳️ منو يطلع؟'), p.list);
        buzz(80);
        return { update(v2) { p.mark(v2.pick); } };
      }
      if (v.ph === 'over') {
        b.className += v.won ? ' good' : ' badbg';
        b.append(el('div', 'pl-big-emoji', v.won ? '🎉' : '😔'), el('p', 'pl-title', v.won ? 'فريقك فاز!' : 'فريقك خسر'), el('p', 'muted', `چنت ${v.rn} ${v.ic}`), el('p', 'pl-score', `نقاطك: ${v.g}`));
        return;
      }
      b.append(el('p', 'pl-title', v.ph === 'talk' ? '🗣️ ناقشوا: منو المافيا؟' : v.news), roleCard(v));
      if (v.ph !== 'talk') return;
      const go = btn('ghost', 'خلّصت نقاش — للتصويت 🗳️', () => act('ready'));
      b.appendChild(go);
      return { update(v2) { if (v2.ready) { go.disabled = true; go.textContent = 'ننتظر الباقين… ⏳'; } } };
    },
  };

  // ⚡ ردة الفعل (الوقت ينحسب هنا بالموبايل)
  R.react = {
    key: v => String(v.n),
    build(v, b) {
      if (v.ph === 'pre') { b.append(el('div', 'pl-big-emoji', '⚡'), el('p', 'pl-title', v.title), el('p', 'muted', v.hint)); return; }
      if (v.ph === 'r') {
        b.className += v.ok ? ' good' : ' badbg';
        b.append(el('div', 'pl-big-emoji', v.ok ? '✅' : '❌'), el('p', 'pl-title', v.pts ? `+${v.pts}` : v.none ? 'ما لحگت 😅' : 'راحت عليك 😬'));
        if (v.ms) b.appendChild(el('p', 'muted', `${(v.ms / 1000).toFixed(2)} ثانية`));
        b.appendChild(el('p', 'pl-score', `نقاطك: ${v.g}`));
        return;
      }
      let t0 = performance.now(), sent = false, timer = 0;
      requestAnimationFrame(() => { t0 = performance.now(); });
      const hit = extra => { if (sent) return; sent = true; act('hit', Object.assign({ n: v.n, ms: Math.round(performance.now() - t0) }, extra)); };
      const st = el('p', 'pl-title');
      const tap = (cls, text, on) => { const x = el('button', 'pl-btn rx-btn ' + cls, text); x.addEventListener('pointerdown', e => { e.preventDefault(); sfx.unlock(); buzz(15); on(x); }); return x; };
      b.appendChild(el('p', 'pl-sub', v.title));
      if (v.k === 'green') b.appendChild(tap(v.ph === 'go' ? 'on' : 'off', v.ph === 'go' ? 'اضغط!' : 'انتظر…', () => hit(v.ph === 'red' ? { early: true } : {})));
      else if (v.k === 'dont') b.appendChild(tap('off', 'اضغطني 😈', () => hit()));
      else if (v.k === 'taps') {
        let c = 0, lastT = 0;
        const send = () => { if (!sent) { sent = true; act('hit', { n: v.n, c, ms: Math.round(lastT - t0) }); } };
        // نرسل بعد ما يوگف ضغط، أو قبل ما يخلص الوقت
        b.appendChild(tap('tap', '0', x => { if (sent) return; c++; lastT = performance.now(); x.textContent = c; clearTimeout(timer); timer = setTimeout(send, Math.max(0, Math.min(700, 5700 - (lastT - t0)))); }));
      } else {
        if (v.word) { const w = el('div', 'rx-word', v.word); if (v.ink) w.style.color = v.ink; if (v.style === 'num') w.dir = 'ltr'; b.appendChild(w); }
        const grid = el('div', 'rx-grid ' + v.style);
        v.opts.forEach((o, i) => { const x = tap('opt', o.t, y => { if (sent) return; y.classList.add('picked'); grid.classList.add('done'); hit({ i }); }); if (o.c) x.style.background = o.c; grid.appendChild(x); });
        b.appendChild(grid);
      }
      b.appendChild(st);
      return {
        update(v2) { if (v2.done) { sent = true; b.classList.add('rx-done'); st.textContent = v2.ok ? 'تم ✓' : v2.why || 'غلط 😬'; } },
        destroy() { clearTimeout(timer); },
      };
    },
  };

  // إذا داخل من قبل بنفس الغرفة، ندخل مباشرة
  if (me.name && room && sessionStorage.getItem('st-party-joined') === room) $('#pl-enter').click();

  // الشاشة تبقى شاعلة
  async function keepAwake() { try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
  document.addEventListener('click', keepAwake, { once: true });
})();
