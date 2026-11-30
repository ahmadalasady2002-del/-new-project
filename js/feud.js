// «خمّنها»: شاشة التلفزيون. سؤال بيه 10 أجوبة مخفية (النادر نقاطه أكثر) و3 فخاخ.
(function () {
  const { sfx, shuffle } = ST;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  const pts = i => 10 + i * 5;      // الجواب رقم 1 = 10 نقاط … رقم 10 = 55
  const TRAP = 15;                  // خصم الفخ
  const EXTRA = 5;                  // «صح بس مو باللستة»
  const MAX_STRIKES = 3;
  const FEEDBACK_MS = 1100;         // نوگف شوية بعد كل جواب حتى الكل يشوف النتيجة
  const PLACEHOLDERS = ['الصقور', 'النجوم', 'الأسود', 'النسور'];

  const S = {
    settings: { teams: 2, count: 3, limit: 15, punish: 'on' },
    names: ['', '', '', ''],
    selected: new Set(FEUD_CATEGORIES.map(c => c.id)),
    teams: [], questions: [], qNum: 0, q: null,
    revealed: [], trapsHit: [], turn: 0, starter: -1,
    phase: 'setup', paused: false, busy: false, left: 0,
    punish: null, winners: null,
  };

  // ---------- التنقل ----------
  function show(id) {
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    if (id === 'f-cats') renderCats();
  }
  $$('[data-go]').forEach(b => b.addEventListener('click', () => { sfx.click(); show(b.dataset.go); }));
  $('#btn-start').addEventListener('click', () => { sfx.unlock(); sfx.click(); show('f-cats'); });

  // ---------- التصنيفات ----------
  function renderCats() {
    const grid = $('#f-cat-grid');
    grid.innerHTML = '';
    FEUD_CATEGORIES.forEach(c => {
      const b = document.createElement('button');
      b.className = 'cat-tile' + (S.selected.has(c.id) ? ' on' : '');
      b.innerHTML = '<span class="ic"></span><span class="nm"></span><span class="ct"></span>';
      b.querySelector('.ic').textContent = c.icon;
      b.querySelector('.nm').textContent = c.name;
      b.querySelector('.ct').textContent = c.items.length + ' سؤال';
      b.addEventListener('click', () => {
        sfx.click();
        S.selected.has(c.id) ? S.selected.delete(c.id) : S.selected.add(c.id);
        b.classList.toggle('on');
        $('#btn-cats-next').disabled = !S.selected.size;
      });
      grid.appendChild(b);
    });
    $('#btn-cats-next').disabled = !S.selected.size;
  }
  $('#btn-cats-next').addEventListener('click', () => { sfx.click(); show('f-teams'); });

  // ---------- الفرق والإعدادات ----------
  $$('.seg').forEach(seg => {
    const key = seg.dataset.key;
    const sync = () => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(S.settings[key])));
    seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      sfx.click();
      S.settings[key] = key === 'punish' ? b.dataset.v : Number(b.dataset.v);
      sync();
      if (key === 'teams') renderTeamInputs();
    }));
    sync();
  });
  function renderTeamInputs() {
    const box = $('#team-inputs');
    box.innerHTML = '';
    for (let i = 0; i < S.settings.teams; i++) {
      const l = document.createElement('label');
      l.className = 'team-input';
      const chip = document.createElement('span');
      chip.className = 'chip c' + i;
      chip.textContent = 'الفريق ' + (i + 1);
      const inp = document.createElement('input');
      inp.maxLength = 18;
      inp.id = 'team' + (i + 1);
      inp.placeholder = PLACEHOLDERS[i];
      inp.value = S.names[i];
      inp.addEventListener('input', () => { S.names[i] = inp.value; });
      l.append(chip, inp);
      box.appendChild(l);
    }
  }
  renderTeamInputs();

  $('#btn-teams-next').addEventListener('click', () => {
    sfx.click();
    S.teams = Array.from({ length: S.settings.teams }, (_, i) => ({
      name: S.names[i].trim() || 'الفريق ' + (i + 1), score: 0, strikes: 0, out: false,
    }));
    show('f-join');
    if (room && room.count()) { startGame(); return; }
    initRoom();
  });
  $('#btn-no-ref').addEventListener('click', () => { sfx.click(); startGame(); });

  // ---------- الحكم ----------
  let room = null;
  function initRoom() {
    if (room) { renderQr(); return; }
    room = ST.hostRoom({
      storageKey: 'st-feud-room',
      onCommand,
      onStatus: s => {
        if (s === 'ready') renderQr();
        else if (s === 'offline') $('#join-status').textContent = 'ما اكو اتصال. تگدرون تلعبون بلوحة الحكم بالشاشة.';
        else if (s === 'error') $('#join-status').textContent = 'مشكلة بالاتصال، دنعيد المحاولة…';
      },
      onJoin: () => {
        sfx.join();
        toast('تم دخول الحكم ✓');
        document.body.classList.add('has-ref');
        broadcast();
        if ($('#f-join').classList.contains('active')) setTimeout(startGame, 800);
      },
      onLeave: n => {
        document.body.classList.toggle('has-ref', n > 0);
        if (!n && S.phase !== 'setup') toast('الحكم انقطع — يگدر يرجع يصوّر الـQR');
      },
    });
  }
  function qrSvg(text, cell) {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  }
  function renderQr() {
    if (!room || !room.code) return;
    const url = room.url('feud-remote.html');
    $('#qr').innerHTML = qrSvg(url, 8);
    $('#qr').title = url;
    $('#join-status').textContent = 'رمز الغرفة: ' + room.code.toUpperCase();
  }
  $('#ref-mini').addEventListener('click', () => {
    initRoom();
    const pop = document.createElement('div');
    pop.className = 'qr-pop';
    pop.innerHTML = '<div class="qr"></div><p>الحكم يصوّره من جواله · اضغط للإغلاق</p>';
    if (room && room.code) pop.querySelector('.qr').innerHTML = qrSvg(room.url('feud-remote.html'), 6);
    else pop.querySelector('p').textContent = 'جاري تجهيز الاتصال… جرّب بعد ثواني';
    pop.addEventListener('click', () => pop.remove());
    document.body.appendChild(pop);
  });

  function onCommand(msg) {
    switch (msg.cmd) {
      case 'start': startQuestion(); break;
      case 'hit': hit(msg.i); break;
      case 'trap': trap(msg.i); break;
      case 'wrong': wrong(false); break;
      case 'extra': extra(); break;
      case 'next': next(); break;
      case 'pause': togglePause(); break;
      case 'newGame': startGame(); break;
      case 'punish': choosePunish(msg.i); break;
      case 'punishReroll': rollPunish(); break;
      case 'cancel': cancelGame(); break;
      case 'mute': toggleMute(); break;
    }
  }

  function stateObj() {
    return {
      type: 'state', game: 'feud', phase: S.phase, paused: S.paused, busy: S.busy,
      qNum: S.qNum, qTotal: S.questions.length,
      cat: S.q ? S.q.cat : '', q: S.q ? S.q.q : '',
      answers: S.q ? S.q.a.map((a, i) => ({ a, pts: pts(i), rev: !!S.revealed[i], by: S.revealed[i] ? S.revealed[i].by : null })) : [],
      traps: S.q ? S.q.t.map((a, i) => ({ a, hit: !!S.trapsHit[i] })) : [],
      turn: S.turn, left: S.phase === 'answer' && S.settings.limit ? Math.max(0, Math.ceil(S.left)) : null,
      teams: S.teams.map(t => ({ name: t.name, score: t.score, strikes: t.strikes, out: t.out })),
      maxStrikes: MAX_STRIKES, extraPts: EXTRA,
      winners: S.winners, punish: S.punish, muted: sfx.muted,
    };
  }
  function broadcast() {
    const st = stateObj();
    if (room) room.broadcast(st);
    if ($('#host-drawer').classList.contains('open')) FeudRef.render($('#host-panel'), st, localSend);
  }
  function localSend(cmd) { onCommand(typeof cmd === 'string' ? { cmd } : cmd); }

  // ---------- الأسئلة ما تتكرر ----------
  const SEEN_KEY = 'st-feud-seen';
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch (e) { seen = []; }
  function pickQuestions(n) {
    const pool = [];
    FEUD_CATEGORIES.filter(c => S.selected.has(c.id)).forEach(c => c.items.forEach(it => pool.push(Object.assign({ cat: c.name, icon: c.icon }, it))));
    let fresh = pool.filter(it => seen.indexOf(it.q) === -1);
    if (fresh.length < n) {          // خلصت تقريباً: نبدي دورة جديدة لهالتصنيفات
      const qs = new Set(pool.map(p => p.q));
      seen = seen.filter(x => !qs.has(x));
      fresh = pool.slice();
    }
    // نوزّع على التصنيفات: كل سؤال من تصنيف غير اللي قبله إذا نگدر
    const out = [];
    const byCat = {};
    shuffle(fresh).forEach(it => (byCat[it.cat] = byCat[it.cat] || []).push(it));
    const cats = shuffle(Object.keys(byCat));
    let k = 0;
    while (out.length < Math.min(n, fresh.length)) {
      const c = cats[k++ % cats.length];
      if (byCat[c].length) out.push(byCat[c].pop());
    }
    return out;
  }
  function markSeen(q) {
    if (seen.indexOf(q) === -1) seen.push(q);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) { /* ignore */ }
  }

  // ---------- اللعبة ----------
  function startGame() {
    S.teams.forEach(t => { t.score = 0; });
    S.questions = pickQuestions(S.settings.count);
    S.qNum = 0;
    S.starter = -1;
    S.punish = null;
    S.winners = null;
    $('#overlay').classList.remove('show');
    buildHud();
    show('f-game');
    nextQuestion();
  }

  function nextQuestion() {
    S.q = S.questions[S.qNum];
    S.qNum++;
    markSeen(S.q.q);
    S.revealed = [];
    S.trapsHit = [];
    S.teams.forEach(t => { t.strikes = 0; t.out = false; });
    S.starter = (S.starter + 1) % S.teams.length;
    S.turn = S.starter;
    S.paused = false;
    S.busy = false;
    $('#overlay').classList.remove('show');
    setPhase('intro');
    sfx.bonus();
  }

  function startQuestion() {
    if (S.phase !== 'intro') return;
    sfx.click();
    S.left = S.settings.limit;
    setPhase('answer');
  }

  function setPhase(p) {
    S.phase = p;
    $('#f-game').dataset.phase = p;
    render();
    broadcast();
  }

  const team = () => S.teams[S.turn];
  const canAct = () => S.phase === 'answer' && !S.paused && !S.busy;

  function hit(i) {
    if (!canAct() || !S.q || S.revealed[i] || i < 0 || i > 9) return;
    S.revealed[i] = { by: S.turn };
    team().score += pts(i);
    sfx.correct();
    fx('good', `+${pts(i)}`);
    flash(S.turn, `+${pts(i)}`, 'gain');
    if (S.revealed.filter(Boolean).length === 10) { afterFeedback(endQuestion); return; }
    afterFeedback(passTurn);
  }

  function trap(i) {
    if (!canAct() || !S.q || S.trapsHit[i] || i < 0 || i > 2) return;
    S.trapsHit[i] = true;
    team().score -= TRAP;
    team().strikes++;
    sfx.buzzer();
    fx('trap', `💣 فخ! «${S.q.t[i]}» −${TRAP}`);
    flash(S.turn, `−${TRAP}`);
    afterFeedback(passTurn);
  }

  function wrong(timeout) {
    if (!canAct()) return;
    team().strikes++;
    sfx.skip();
    fx('bad', timeout ? '⏰ خلص الوقت ❌' : '❌');
    afterFeedback(passTurn);
  }

  function extra() {
    if (!canAct()) return;
    team().score += EXTRA;
    sfx.correct();
    fx('good', `✓ صح! +${EXTRA}`);
    flash(S.turn, `+${EXTRA}`, 'gain');
    afterFeedback(passTurn);
  }

  // نعرض النتيجة ثانية وبعدها نكمل (الحكم ما يگدر يدوس مرتين بالغلط)
  function afterFeedback(fn) {
    S.busy = true;
    render();
    broadcast();
    setTimeout(() => {
      if (S.phase !== 'answer') return;
      S.busy = false;
      fn();
    }, FEEDBACK_MS);
  }

  function passTurn() {
    if (team().strikes >= MAX_STRIKES && !team().out) {
      team().out = true;
      toast(`${team().name} خلّص أغلاطه الثلاث وطلع من هالسؤال`, 2200);
    }
    const n = S.teams.length;
    for (let k = 1; k <= n; k++) {
      const i = (S.turn + k) % n;
      if (!S.teams[i].out) {
        S.turn = i;
        S.left = S.settings.limit;
        render();
        broadcast();
        return;
      }
    }
    endQuestion();     // كل الفرق طلعت
  }

  function endQuestion() {
    S.busy = false;
    sfx.end();
    setPhase('qEnd');
    const leader = S.teams.slice().sort((a, b) => b.score - a.score)[0];
    toast(S.qNum >= S.questions.length ? 'خلصت الأسئلة! الحكم يدوس «النتيجة»' : `المتصدر: ${leader.name} (${leader.score})`, 3000);
  }

  function next() {
    if (S.phase === 'qEnd') {
      if (S.qNum >= S.questions.length) endGame(); else nextQuestion();
    }
  }

  function endGame() {
    const max = Math.max(...S.teams.map(t => t.score));
    S.winners = S.teams.map((t, i) => i).filter(i => S.teams[i].score === max);
    S.punish = null;
    if (S.settings.punish === 'on' && S.winners.length < S.teams.length) {
      const min = Math.min(...S.teams.map(t => t.score));
      const loser = S.teams.findIndex(t => t.score === min);
      S.punish = { team: loser, name: S.teams[loser].name, options: [], chosen: null };
      S.punish.options = shuffle(PUNISHMENTS.slice()).slice(0, 3);
    }
    setPhase('gameEnd');
    sfx.end();
    setTimeout(() => sfx.applause(3.5), 500);
    confetti();
    renderGameEnd();
  }

  function renderGameEnd() {
    const names = S.winners.map(i => S.teams[i].name).join(' و ');
    $('#ov-title').textContent = S.winners.length > 1 ? '🤝 تعادل!' : '🏆 مبروك!';
    $('#ov-winner').textContent = S.winners.length > 1 ? `${names} متعادلين` : `${names} فاز باللعبة`;
    $('#ov-points').textContent = 'النقاط: ' + S.teams.map(t => `${t.name} ${t.score}`).join(' · ');
    renderPunish();
    const acts = $('#ov-actions');
    acts.innerHTML = '';
    const b1 = document.createElement('button');
    b1.className = 'btn primary';
    b1.textContent = 'لعبة جديدة';
    b1.addEventListener('click', startGame);
    const b2 = document.createElement('button');
    b2.className = 'btn ghost';
    b2.textContent = 'القائمة الرئيسية';
    b2.addEventListener('click', cancelGame);
    acts.append(b1, b2);
    $('#overlay').classList.add('show');
  }

  function rollPunish() {
    if (!S.punish || S.punish.chosen != null) return;
    S.punish.options = shuffle(PUNISHMENTS.slice()).slice(0, 3);
    renderPunish();
    broadcast();
  }
  function choosePunish(i) {
    if (!S.punish || !S.punish.options[i]) return;
    S.punish.chosen = i;
    sfx.bonus();
    renderPunish();
    broadcast();
  }
  function renderPunish() {
    const box = $('#ov-punish');
    box.innerHTML = '';
    if (!S.punish) return;
    const h = document.createElement('div');
    h.className = 'pun-title';
    h.textContent = S.punish.chosen == null ? `😈 عقوبة لـ ${S.punish.name} — اختاروا وحدة:` : `😈 عقوبة ${S.punish.name}:`;
    box.appendChild(h);
    S.punish.options.forEach((o, i) => {
      if (S.punish.chosen != null && S.punish.chosen !== i) return;
      const b = document.createElement('button');
      b.className = 'pun-opt' + (S.punish.chosen === i ? ' chosen' : '');
      b.textContent = o;
      b.addEventListener('click', () => choosePunish(i));
      box.appendChild(b);
    });
    if (S.punish.chosen == null) {
      const r = document.createElement('button');
      r.className = 'btn ghost small-btn';
      r.textContent = '🔄 غيّرهن';
      r.addEventListener('click', rollPunish);
      box.appendChild(r);
    }
  }

  function togglePause() {
    if (S.phase !== 'answer' && S.phase !== 'intro') return;
    S.paused = !S.paused;
    lastTick = performance.now();
    render();
    broadcast();
  }

  function cancelGame() {
    S.phase = 'setup';
    S.q = null;
    S.paused = S.busy = false;
    $('#overlay').classList.remove('show');
    closeHost();
    broadcast();
    show('f-title');
  }
  $('#btn-cancel').addEventListener('click', () => { if (confirm('تريدون تلغون اللعبة وترجعون للبداية؟')) cancelGame(); });

  // ---------- الوقت ----------
  let lastTick = performance.now();
  setInterval(() => {
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    if (!canAct() || !S.settings.limit) return;
    const b = Math.ceil(S.left);
    S.left -= dt;
    const a = Math.ceil(S.left);
    if (a !== b) {
      if (a <= 3 && a > 0) sfx.tick();
      renderTimer();
      broadcast();
    }
    if (S.left <= 0) wrong(true);
  }, 100);

  // ---------- الرسم ----------
  function buildHud() {
    const hud = $('#hud');
    hud.innerHTML = '';
    hud.classList.toggle('many', S.teams.length > 2);
    S.teams.forEach((t, i) => {
      const b = document.createElement('div');
      b.className = 'team-box c' + i;
      b.id = 'tb' + i;
      b.innerHTML = '<span class="t-name"></span><span class="t-time"></span><span class="t-strikes"></span><span class="turn">الدور</span>';
      hud.appendChild(b);
    });
  }

  function render() {
    S.teams.forEach((t, i) => {
      const box = $('#tb' + i);
      if (!box) return;
      box.querySelector('.t-name').textContent = t.name;
      box.querySelector('.t-time').textContent = t.score;
      box.querySelector('.t-strikes').textContent = '❌'.repeat(t.strikes) + '▫️'.repeat(Math.max(0, MAX_STRIKES - t.strikes));
      box.classList.toggle('active', S.phase === 'answer' && S.turn === i);
      box.classList.toggle('out', !!t.out && S.phase === 'answer');
    });
    if (!S.q) return;
    $('#fc-cat').textContent = S.q.icon + ' ' + S.q.cat;
    $('#fc-num').textContent = `سؤال ${S.qNum} من ${S.questions.length}`;
    $('#fc-q').textContent = S.q.q;
    const board = $('#board');
    if (board.children.length !== 10) {
      board.innerHTML = '';
      for (let i = 0; i < 10; i++) {
        const s = document.createElement('div');
        s.className = 'slot';
        s.innerHTML = '<span class="n"></span><span class="t"></span><span class="p"></span>';
        board.appendChild(s);
      }
    }
    [...board.children].forEach((s, i) => {
      const r = S.revealed[i];
      const showAll = S.phase === 'qEnd' || S.phase === 'gameEnd';
      const open = !!r || showAll;
      const was = s.classList.contains('open');
      s.className = 'slot' + (open ? ' open' : '') + (r ? ' by c' + r.by : (showAll ? ' missed' : ''));
      if (open && !was && r) { s.classList.add('flip'); }
      s.querySelector('.n').textContent = i + 1;
      s.querySelector('.t').textContent = open ? S.q.a[i] : '؟';
      s.querySelector('.p').textContent = pts(i);
    });
    $('#f-game').classList.toggle('paused', S.paused);
    $('#f-game').classList.toggle('busy', S.busy);
    renderTimer();
  }

  function renderTimer() {
    const t = $('#fc-timer');
    const on = S.phase === 'answer' && S.settings.limit;
    t.classList.toggle('hidden', !on);
    if (!on) return;
    const sec = Math.max(0, Math.ceil(S.left));
    t.textContent = (S.paused ? '⏸ ' : '⏱️ ') + sec;
    t.classList.toggle('low', sec <= 3);
  }

  function fx(kind, text) {
    const f = $('#fx');
    f.className = 'fx ' + kind;
    f.textContent = text;
    void f.offsetWidth;
    f.classList.add('show');
    setTimeout(() => f.classList.remove('show'), FEEDBACK_MS);
  }

  function flash(i, text, cls) {
    const box = $('#tb' + i);
    if (!box) return;
    const f = document.createElement('span');
    f.className = 'penalty' + (cls ? ' ' + cls : '');
    f.dir = 'ltr';
    f.textContent = text;
    box.appendChild(f);
    setTimeout(() => f.remove(), 1200);
  }

  // ---------- لوحة الحكم بالشاشة ----------
  function openHost() {
    $('#host-drawer').classList.add('open');
    FeudRef.render($('#host-panel'), stateObj(), localSend);
  }
  function closeHost() { $('#host-drawer').classList.remove('open'); }
  $('#btn-host').addEventListener('click', () => ($('#host-drawer').classList.contains('open') ? closeHost() : openHost()));
  $('#btn-host-close').addEventListener('click', closeHost);

  // ---------- أدوات ----------
  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }
  function confetti() {
    const box = document.createElement('div');
    box.className = 'confetti';
    const cols = ['#f59e0b', '#fbbf24', '#f97316', '#fde68a', '#a78bfa'];
    for (let i = 0; i < 80; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = cols[i % cols.length];
      p.style.animationDelay = Math.random() * 0.8 + 's';
      p.style.animationDuration = 2 + Math.random() * 1.5 + 's';
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4500);
  }
  function toggleMute() {
    sfx.setMuted(!sfx.muted);
    $('#btn-mute').textContent = sfx.muted ? '🔇' : '🔊';
    broadcast();
  }
  $('#btn-mute').textContent = sfx.muted ? '🔇' : '🔊';
  $('#btn-mute').addEventListener('click', () => { sfx.unlock(); toggleMute(); });

  window.__FEUD = S; // للتجربة
})();
