// ألعاب «سهرة الموبايلات» (جهة التلفزيون). كل لعبة:
//   { id, name, icon, min, rules, create(ctx) → { start(), view(p), onMsg(p, m), stop?, skip?, onLeave?, onRejoin? } }
// ctx: stage, alive(), push(), toast(), sfx, info(text), count(n), sleep(ms), wait(ms, until), end(), players
(function () {
  const shuffle = a => ST.shuffle(a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SHAPES = ['▲', '◆', '●', '■'];
  // نوحّد الكتابة العربية حتى نقارن التخمين: بدون همزات وتشكيل ومسافات
  const norm = s => String(s || '').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/گ/g, 'ك').replace(/چ/g, 'ج').replace(/پ/g, 'ب').replace(/ڤ/g, 'ف')
    .replace(/^ال/, '').replace(/\s+ال/g, ' ')
    .replace(/[^\p{L}\p{N}]/gu, '');
  function lev(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function board(ctx, players, title) {
    const box = el('div', 'pg-board');
    box.appendChild(el('h2', '', title || 'الترتيب 🏆'));
    players.slice().sort((a, b) => b.g - a.g).forEach((p, i) => {
      const r = el('div', 'pg-row');
      r.style.setProperty('--pc', p.color);
      r.append(el('span', 'n', ['🥇', '🥈', '🥉'][i] || String(i + 1)), el('span', 'av', p.av), el('span', 'nm', p.name), el('b', '', String(p.g)));
      box.appendChild(r);
    });
    ctx.stage.innerHTML = '';
    ctx.stage.appendChild(box);
  }
  async function countdown(ctx, step = 800) {
    for (let n = 3; n >= 1; n--) { if (!ctx.alive()) return false; ctx.count(n); ctx.sfx.tick(); await ctx.sleep(step); }
    ctx.count('يلا!'); ctx.sfx.bonus();
    await ctx.sleep(500);
    ctx.count('');
    return ctx.alive();
  }

  // ======================= ⚡ أسرع جواب =======================
  function quizPool() {
    const out = [];
    (window.CATEGORIES || []).forEach(cat => {
      if (!['flag', 'logo', 'capital', 'wiki', 'text'].includes(cat.type)) return;
      let items = cat.items;
      if (cat.type === 'wiki') {
        const W = window.WIKI_IMAGES || {};
        items = items.filter(it => W[it.t]).map(it => Object.assign({}, it, { img: W[it.t] }));
      }
      if (items.length >= 6) out.push({ cat, items });
    });
    return out;
  }
  const usedText = new Set();
  function textQ() {
    const M = (window.PARTY_QUIZ || {}).mcq || {};
    let all = [];
    Object.keys(M).forEach(c => M[c].forEach(q => all.push({ c, q })));
    if (!all.length) return null;
    let fresh = all.filter(x => !usedText.has(x.q[0]));
    if (!fresh.length) { usedText.clear(); fresh = all; }
    const { c, q } = pick(fresh);
    usedText.add(q[0]);
    const opts = shuffle(q.slice(1, 5));
    const ic = c.split(' ').pop();
    return { text: q[0], cat: { icon: ic, short: c.replace(' ' + ic, ''), prompt: '' }, opts, correct: opts.indexOf(q[1]) };
  }
  const quiz = {
    id: 'quiz', name: 'أسرع جواب', icon: '⚡', min: 1,
    rules: 'سؤال عالتلفزيون و4 أجوبة بموبايلك — الجواب الصح ياخذ 100 نقطة، والأسرع ياخذ لحد 100 زيادة',
    create(ctx) {
      const TOTAL = 10, LIMIT = 15000;
      const S = { n: 0, ph: 'intro', q: null, ans: new Map(), t0: 0 };
      function makeQ(pool) {
        // نص الأسئلة من بنك الاختيارات الجديد (بدون تكرار بنفس السهرة)
        const T = textQ();
        if (T && (Math.random() < 0.55 || !pool.length)) return T;
        const { cat, items } = pick(pool);
        const item = pick(items);
        const wrong = shuffle(items.filter(x => x.a !== item.a)).map(x => x.a).filter((a, i, arr) => arr.indexOf(a) === i).slice(0, 3);
        const opts = shuffle([item.a, ...wrong]);
        return { cat, item, opts, correct: opts.indexOf(item.a) };
      }
      function renderQ() {
        const { cat, item, opts } = S.q;
        const box = el('div', 'pq');
        const top = el('div', 'pq-top');
        top.append(el('span', 'chip', `${cat.icon} ${cat.short || cat.name}`), el('span', 'pq-prompt', cat.prompt));
        const media = el('div', 'pq-media');
        if (S.q.text) media.appendChild(el('div', 'text-q' + (S.q.text.length > 40 ? ' long' : ''), S.q.text));
        else try { media.appendChild(window.Media.render(cat, item)); } catch (e) { /* ignore */ }
        const grid = el('div', 'pq-opts');
        opts.forEach((o, i) => {
          const d = el('div', 'pq-o o' + i);
          d.append(el('i', '', SHAPES[i]), el('span', '', o), el('em', 'who'));
          grid.appendChild(d);
        });
        const bar = el('div', 'pq-bar'); bar.appendChild(el('div'));
        box.append(top, media, grid, bar, el('div', 'pq-ans'));
        ctx.stage.innerHTML = '';
        ctx.stage.appendChild(box);
      }
      function tickUi() {
        if (S.ph !== 'q') return;
        const left = Math.max(0, LIMIT - (performance.now() - S.t0));
        const b = ctx.stage.querySelector('.pq-bar div');
        if (b) b.style.width = (left / LIMIT * 100) + '%';
        const a = ctx.stage.querySelector('.pq-ans');
        if (a) a.textContent = run.players.filter(p => S.ans.has(p.pid)).map(p => p.av).join(' ') || 'محد جاوب بعد…';
      }
      let uiTimer = null;
      const run = {
        get _S() { return S; },     // للفحص
        async start() {
          const pool = quizPool();
          if (!pool.length && !window.PARTY_QUIZ) { ctx.toast('ما لگيت أسئلة 😕'); ctx.end(); return; }
          ctx.info('جاوبوا من موبايلاتكم');
          if (!await countdown(ctx)) return;
          uiTimer = setInterval(tickUi, 100);
          for (S.n = 1; S.n <= TOTAL && ctx.alive(); S.n++) {
            S.q = makeQ(pool); S.ans = new Map(); S.ph = 'q'; S.t0 = performance.now();
            ctx.info(`سؤال ${S.n} من ${TOTAL}`);
            renderQ(); ctx.push(); ctx.sfx.pass();
            await ctx.wait(LIMIT, () => run.players.filter(p => p.online).every(p => S.ans.has(p.pid)));
            if (!ctx.alive()) return;
            // نكشف الجواب
            S.ph = 'r';
            run.players.forEach(p => {
              const a = S.ans.get(p.pid);
              p.qpts = a && a.i === S.q.correct ? 100 + Math.round(100 * Math.max(0, 1 - a.t / LIMIT)) : 0;
              p.g += p.qpts;
            });
            const opts = ctx.stage.querySelectorAll('.pq-o');
            opts.forEach((o, i) => {
              o.classList.add(i === S.q.correct ? 'right' : 'dim');
              o.querySelector('.who').textContent = run.players.filter(p => S.ans.get(p.pid) && S.ans.get(p.pid).i === i).map(p => p.av).join('');
            });
            if (run.players.some(p => p.qpts)) ctx.sfx.correct(); else ctx.sfx.skip();
            ctx.push();
            await ctx.sleep(3000);
            if (!ctx.alive()) return;
            if (S.n < TOTAL && run.players.length > 1) { S.ph = 'board'; board(ctx, run.players); ctx.push(); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { clearInterval(uiTimer); },
        view(p) {
          if (S.ph === 'q') {
            const a = S.ans.get(p.pid);
            return { v: 'quiz', ph: 'q', n: S.n, total: TOTAL, opts: S.q.opts, pick: a ? a.i : null };
          }
          if (S.ph === 'r') {
            const a = S.ans.get(p.pid);
            return { v: 'quiz', ph: 'r', ok: !!p.qpts, pts: p.qpts || 0, ans: S.q.opts[S.q.correct], pick: a ? a.i : null, g: p.g };
          }
          return { v: 'wait', text: S.ph === 'board' ? 'شوف الترتيب عالتلفزيون 🏆' : 'استعدوا… ⚡', g: p.g };
        },
        onMsg(p, m) {
          if (m.a !== 'ans' || S.ph !== 'q' || S.ans.has(p.pid)) return;
          const i = m.i | 0;
          if (i < 0 || i > 3) return;
          S.ans.set(p.pid, { i, t: performance.now() - S.t0 });
          ctx.sfx.click();
          ctx.push();
        },
      };
      return run;
    },
  };

  // ======================= 🕵️ الدخيل =======================
  const impostor = {
    id: 'impostor', name: 'الدخيل', icon: '🕵️', min: 3,
    rules: 'الكل يعرف الكلمة إلا واحد (الدخيل) — كل واحد يوصفها بكلمة، وبعدين تصوّتون منو الدخيل',
    create(ctx) {
      const ROUNDS = 3;
      const S = { r: 0, ph: 'intro', cat: null, word: null, imp: null, seen: new Set(), order: [], turn: 0, votes: new Map(), guess: null, opts: [], turnEnd: 0 };
      let skipFlag = false;
      function renderRole() {
        const box = el('div', 'pi');
        box.append(el('h2', '', `الجولة ${S.r} — التصنيف: ${S.cat.cat}`), el('p', 'pi-big', '🤫 كل واحد يشوف كلمته بموبايله بالسر'));
        const list = el('div', 'pi-list');
        run.players.forEach(p => {
          const d = el('div', 'pi-p' + (S.seen.has(p.pid) ? ' ok' : ''));
          d.style.setProperty('--pc', p.color);
          d.append(el('span', 'av', p.av), el('span', 'nm', p.name), el('span', 'st', S.seen.has(p.pid) ? '✓ شافها' : '…'));
          list.appendChild(d);
        });
        box.appendChild(list);
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
      }
      function renderTalk() {
        const box = el('div', 'pi');
        const cur = S.order[S.turn % S.order.length];
        box.append(el('h2', '', `التصنيف: ${S.cat.cat}`), el('p', 'pi-big', `🗣️ دور ${cur.av} ${cur.name} — گول كلمة وحدة توصف الكلمة`));
        const list = el('div', 'pi-list');
        S.order.forEach((p, i) => {
          const d = el('div', 'pi-p' + (p === cur ? ' now' : i < S.turn % S.order.length ? ' done' : ''));
          d.style.setProperty('--pc', p.color);
          d.append(el('span', 'av', p.av), el('span', 'nm', p.name));
          list.appendChild(d);
        });
        const bar = el('div', 'pq-bar'); bar.appendChild(el('div'));
        box.append(list, bar, el('p', 'muted', `اللفة ${Math.floor(S.turn / S.order.length) + 1} من 2 — اللي خلص يدوس «خلصت» بموبايله`));
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
      }
      function renderVote() {
        const box = el('div', 'pi');
        box.append(el('h2', '', 'صوّتوا! منو الدخيل؟ 🕵️'), el('p', 'pi-big', 'كل واحد يختار من موبايله'));
        const list = el('div', 'pi-list');
        run.players.forEach(p => {
          const d = el('div', 'pi-p' + (S.votes.has(p.pid) ? ' ok' : ''));
          d.style.setProperty('--pc', p.color);
          d.append(el('span', 'av', p.av), el('span', 'nm', p.name), el('span', 'st', S.votes.has(p.pid) ? '✓ صوّت' : '…'));
          list.appendChild(d);
        });
        box.appendChild(list);
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
      }
      let barTimer = null;
      const run = {
        get _S() { return S; },     // للفحص
        async start() {
          for (S.r = 1; S.r <= ROUNDS && ctx.alive(); S.r++) {
            S.cat = pick(window.PARTY_WORDS.impostor);
            S.word = pick(S.cat.words);
            S.imp = pick(run.players.filter(p => p.online).length ? run.players.filter(p => p.online) : run.players);
            S.seen = new Set(); S.votes = new Map(); S.guess = null; S.caught = false;
            S.order = shuffle(run.players.slice());
            S.ph = 'role';
            ctx.info(`الجولة ${S.r} من ${ROUNDS}`);
            renderRole(); ctx.push(); ctx.sfx.pass();
            await ctx.wait(30000, () => run.players.filter(p => p.online).every(p => S.seen.has(p.pid)));
            if (!ctx.alive()) return;
            // الكلام: لفتين، كل واحد 20 ثانية
            S.ph = 'talk';
            skipFlag = false;
            const turns = S.order.length * 2;
            for (S.turn = 0; S.turn < turns && ctx.alive() && !skipFlag; S.turn++) {
              const cur = S.order[S.turn % S.order.length];
              if (!cur.online) continue;
              S.turnDone = false; S.turnEnd = performance.now() + 20000;
              renderTalk(); ctx.push(); ctx.sfx.tick();
              clearInterval(barTimer);
              barTimer = setInterval(() => {
                const b = ctx.stage.querySelector('.pq-bar div');
                if (b) b.style.width = Math.max(0, (S.turnEnd - performance.now()) / 200) + '%';
              }, 100);
              await ctx.wait(20000, () => S.turnDone || skipFlag);
            }
            clearInterval(barTimer);
            if (!ctx.alive()) return;
            // التصويت
            S.ph = 'vote';
            renderVote(); ctx.push(); ctx.sfx.pass();
            await ctx.wait(40000, () => run.players.filter(p => p.online).every(p => S.votes.has(p.pid)));
            if (!ctx.alive()) return;
            // النتيجة
            const tally = new Map();
            S.votes.forEach(pid => tally.set(pid, (tally.get(pid) || 0) + 1));
            const sorted = [...tally.entries()].sort((a, b) => b[1] - a[1]);
            S.caught = sorted.length > 0 && sorted[0][0] === S.imp.pid && !(sorted[1] && sorted[1][1] === sorted[0][1]);
            S.ph = 'reveal';
            const box = el('div', 'pi');
            box.append(el('h2', '', 'الأصوات 🗳️'));
            const list = el('div', 'pi-list');
            run.players.forEach(p => {
              const d = el('div', 'pi-p' + (p === S.imp ? ' imp' : ''));
              d.style.setProperty('--pc', p.color);
              d.append(el('span', 'av', p.av), el('span', 'nm', p.name), el('span', 'st', '🗳️ ' + (tally.get(p.pid) || 0)));
              list.appendChild(d);
            });
            box.append(list, el('p', 'pi-big', `الدخيل كان: ${S.imp.av} ${S.imp.name}!`), el('p', 'pi-word', `الكلمة: ${S.word}`));
            ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
            ctx.push();
            if (S.caught) ctx.sfx.correct(); else ctx.sfx.buzzer();
            await ctx.sleep(3500);
            if (!ctx.alive()) return;
            // إذا انكشف: الدخيل عنده فرصة يخمّن الكلمة
            let guessed = false;
            if (S.caught) {
              S.ph = 'guess';
              S.opts = shuffle([S.word, ...shuffle(S.cat.words.filter(w => w !== S.word)).slice(0, 5)]);
              ctx.stage.querySelector('.pi-word').textContent = `🤔 ${S.imp.name} عنده فرصة أخيرة: يخمّن الكلمة من موبايله…`;
              ctx.push();
              await ctx.wait(20000, () => S.guess != null || !S.imp.online);
              if (!ctx.alive()) return;
              guessed = S.guess === S.word;
            }
            // النقاط
            let text;
            if (!S.caught) { S.imp.g += 200; text = `الدخيل نجا! 😈 +200 لـ${S.imp.name}`; }
            else if (guessed) { S.imp.g += 150; text = `انكشف بس خمّن الكلمة! 🧠 +150 لـ${S.imp.name}`; }
            else { run.players.forEach(p => { if (p !== S.imp) p.g += 100; }); text = 'مسكتوا الدخيل! 🎉 +100 لكل واحد'; }
            S.votes.forEach((target, voter) => { if (target === S.imp.pid) { const v = run.players.find(p => p.pid === voter); if (v && v !== S.imp) v.g += 50; } });
            S.ph = 'score';
            const w = ctx.stage.querySelector('.pi-word');
            if (w) w.textContent = text;
            ctx.push();
            await ctx.sleep(3500);
            if (!ctx.alive()) return;
            if (S.r < ROUNDS) { board(ctx, run.players); await ctx.sleep(2500); }
          }
          ctx.end();
        },
        stop() { clearInterval(barTimer); },
        skip() { skipFlag = true; },
        view(p) {
          const isImp = p === S.imp;
          const secret = isImp ? { role: 'imp', cat: S.cat.cat } : { role: 'civ', cat: S.cat && S.cat.cat, word: S.word };
          if (S.ph === 'role') return Object.assign({ v: 'imp', ph: 'role', seen: S.seen.has(p.pid) }, secret);
          if (S.ph === 'talk') {
            const cur = S.order[S.turn % S.order.length];
            return Object.assign({ v: 'imp', ph: 'talk', myTurn: cur === p, cur: cur && cur.name }, secret);
          }
          if (S.ph === 'vote') {
            return { v: 'imp', ph: 'vote', voted: S.votes.get(p.pid) || null,
              cands: run.players.filter(x => x !== p).map(x => ({ pid: x.pid, name: x.name, av: x.av, color: x.color })) };
          }
          if (S.ph === 'guess' && isImp) return { v: 'imp', ph: 'guess', opts: S.opts, picked: S.guess };
          if (S.ph === 'guess') return { v: 'wait', text: `${S.imp.name} ديخمّن الكلمة… 🤔` };
          if (S.ph === 'reveal' || S.ph === 'score') return { v: 'imp', ph: 'reveal', imp: S.imp.name, word: S.word, me: isImp, caught: S.caught, g: p.g };
          return { v: 'wait', text: 'استعدوا… 🕵️', g: p.g };
        },
        onMsg(p, m) {
          if (m.a === 'seen' && S.ph === 'role') { S.seen.add(p.pid); renderRole(); ctx.push(); }
          else if (m.a === 'done' && S.ph === 'talk' && S.order[S.turn % S.order.length] === p) { S.turnDone = true; }
          else if (m.a === 'vote' && S.ph === 'vote' && !S.votes.has(p.pid) && m.pid !== p.pid && run.players.some(x => x.pid === m.pid)) {
            S.votes.set(p.pid, m.pid); ctx.sfx.click(); renderVote(); ctx.push();
          } else if (m.a === 'guess' && S.ph === 'guess' && p === S.imp && S.guess == null && S.opts.includes(m.w)) { S.guess = m.w; ctx.push(); }
        },
      };
      return run;
    },
  };

  // ======================= 🎨 ارسم وخمّن =======================
  const draw = {
    id: 'draw', name: 'ارسم وخمّن', icon: '🎨', min: 2,
    rules: 'واحد يرسم بموبايله والرسمة تطلع عالتلفزيون، والباقين يكتبون تخمينهم — الأسرع ياخذ نقاط أكثر',
    create(ctx) {
      const LIMIT = 80000;
      const words = [...new Set(window.PARTY_WORDS.draw)];
      const S = { r: 0, rounds: 0, ph: 'intro', drawer: null, choices: [], word: null, got: new Map(), t0: 0, strokes: [], chat: [], shown: new Set() };
      let cv = null, g = null, uiTimer = null;
      function renderBoard() {
        const box = el('div', 'pd');
        const left = el('div', 'pd-left');
        cv = el('canvas', 'pd-canvas'); cv.width = 1200; cv.height = 900;
        g = cv.getContext('2d');
        left.appendChild(cv);
        const side = el('div', 'pd-side');
        side.append(el('div', 'pd-who', `${S.drawer.av} ${S.drawer.name} يرسم ✏️`), el('div', 'pd-hint'), el('div', 'pq-bar'), el('div', 'pd-chat'));
        side.querySelector('.pq-bar').appendChild(el('div'));
        box.append(left, side);
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
        redraw();
      }
      function redraw() {
        if (!g) return;
        g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        S.strokes.forEach(st => paint(st, 0));
      }
      function paint(st, from) {
        const p = st.p;
        if (p.length < 2) return;
        g.strokeStyle = st.c; g.lineWidth = st.w * cv.width; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath();
        const s = Math.max(0, from - 2);
        g.moveTo(p[s] * cv.width, p[s + 1] * cv.height);
        if (p.length === 2) g.lineTo(p[0] * cv.width + 0.1, p[1] * cv.height);
        for (let i = s + 2; i < p.length; i += 2) g.lineTo(p[i] * cv.width, p[i + 1] * cv.height);
        g.stroke();
      }
      function hint() {
        const el2 = ctx.stage.querySelector('.pd-hint');
        if (!el2 || !S.word) return;
        const frac = (performance.now() - S.t0) / LIMIT;
        const letters = [...S.word];
        const reveal = frac > 0.75 ? 2 : frac > 0.5 ? 1 : 0;
        if (!S.revealIdx) S.revealIdx = shuffle(letters.map((c, i) => i).filter(i => letters[i] !== ' '));
        const show = new Set(S.revealIdx.slice(0, reveal));
        el2.textContent = letters.map((c, i) => (c === ' ' ? '  ' : show.has(i) ? c : '_')).join(' ') + `   (${letters.filter(c => c !== ' ').length} حروف)`;
      }
      function renderChat() {
        const c = ctx.stage.querySelector('.pd-chat');
        if (!c) return;
        c.innerHTML = '';
        S.chat.slice(-8).forEach(m => {
          const d = el('div', 'pd-msg' + (m.ok ? ' ok' : ''));
          d.style.setProperty('--pc', m.color);
          d.textContent = m.text;
          c.appendChild(d);
        });
      }
      const guessers = () => run.players.filter(p => p !== S.drawer && p.online);
      const run = {
        get _S() { return S; },     // للفحص
        async start() {
          const order = shuffle(run.players.slice());
          S.rounds = Math.min(order.length, 6);
          for (S.r = 1; S.r <= S.rounds && ctx.alive(); S.r++) {
            S.drawer = order[S.r - 1];
            if (!S.drawer.online) continue;
            S.choices = shuffle(words.slice()).slice(0, 3);
            S.word = null; S.got = new Map(); S.strokes = []; S.chat = []; S.revealIdx = null;
            S.ph = 'choose';
            ctx.info(`الرسمة ${S.r} من ${S.rounds}`);
            ctx.stage.innerHTML = '';
            ctx.stage.appendChild(el('div', 'pi-big pd-wait', `${S.drawer.av} ${S.drawer.name} ديختار شنو يرسم… 🤔`));
            ctx.push(); ctx.sfx.pass();
            await ctx.wait(15000, () => S.word);
            if (!ctx.alive()) return;
            if (!S.word) S.word = S.choices[0];
            S.ph = 'draw'; S.t0 = performance.now();
            renderBoard(); hint(); ctx.push();
            clearInterval(uiTimer);
            uiTimer = setInterval(() => {
              const b = ctx.stage.querySelector('.pq-bar div');
              if (b) b.style.width = Math.max(0, 100 - (performance.now() - S.t0) / LIMIT * 100) + '%';
              hint();
            }, 250);
            await ctx.wait(LIMIT, () => guessers().length > 0 && guessers().every(p => S.got.has(p.pid)));
            clearInterval(uiTimer);
            if (!ctx.alive()) return;
            S.ph = 'reveal';
            const h = ctx.stage.querySelector('.pd-hint');
            if (h) h.textContent = `الكلمة: ${S.word}`;
            S.chat.push({ text: S.got.size ? `✓ ${S.got.size} خمّنوها!` : '😅 محد خمّنها', ok: true, color: '#22c55e' });
            renderChat();
            if (S.got.size) ctx.sfx.correct(); else ctx.sfx.skip();
            ctx.push();
            await ctx.sleep(3500);
            if (!ctx.alive()) return;
            if (S.r < S.rounds) { board(ctx, run.players); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { clearInterval(uiTimer); },
        skip() { S.t0 -= LIMIT; },
        view(p) {
          if (S.ph === 'choose') return p === S.drawer ? { v: 'draw', ph: 'choose', choices: S.choices } : { v: 'wait', text: `${S.drawer.name} ديختار كلمة… 🤔` };
          if (S.ph === 'draw') {
            if (p === S.drawer) return { v: 'draw', ph: 'pen', word: S.word, got: S.got.size, of: guessers().length };
            return { v: 'draw', ph: 'guess', ok: S.got.has(p.pid), word: S.got.has(p.pid) ? S.word : null, drawer: S.drawer.name, near: S.near === p.pid ? S.nearN : 0 };
          }
          if (S.ph === 'reveal') return { v: 'wait', text: `الكلمة كانت: ${S.word}`, g: p.g };
          return { v: 'wait', text: 'استعدوا… 🎨', g: p.g };
        },
        onMsg(p, m) {
          if (m.a === 'choose' && S.ph === 'choose' && p === S.drawer && S.choices.includes(m.w)) { S.word = m.w; return; }
          if (S.ph !== 'draw') return;
          if (p === S.drawer) {
            if (m.a === 'st' && Array.isArray(m.p)) {
              let st = S.strokes.find(s => s.id === m.id);
              if (!st) { st = { id: m.id, c: /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : '#111', w: Math.min(0.06, Math.max(0.003, +m.w || 0.01)), p: [] }; S.strokes.push(st); }
              const from = st.p.length;
              m.p.slice(0, 400).forEach(v => st.p.push(Math.min(1, Math.max(0, +v || 0))));
              if (g) paint(st, from);
            } else if (m.a === 'undo') { S.strokes.pop(); redraw(); }
            else if (m.a === 'clear') { S.strokes = []; redraw(); }
            return;
          }
          if (m.a === 'guess' && !S.got.has(p.pid)) {
            const t = String(m.text || '').slice(0, 30).trim();
            if (!t) return;
            const a = norm(t), b = norm(S.word);
            if (a && a === b) {
              const left = Math.max(0, 1 - (performance.now() - S.t0) / LIMIT);
              const pts = 50 + Math.round(100 * left) + (S.got.size === 0 ? 30 : 0);
              S.got.set(p.pid, pts);
              p.g += pts; S.drawer.g += 40;
              S.chat.push({ text: `✓ ${p.av} ${p.name} خمّنها! +${pts}`, ok: true, color: p.color });
              ctx.sfx.correct();
            } else {
              S.chat.push({ text: `${p.av} ${p.name}: ${t}`, color: p.color });
              if (b.length > 3 && lev(a, b) === 1) { S.near = p.pid; S.nearN = (S.nearN || 0) + 1; }
            }
            renderChat(); ctx.push();
          }
        },
      };
      return run;
    },
  };

  // ======================= 🐎 سباق =======================
  const ANIMALS = ['🐎', '🐪', '🐆', '🐕', '🐇', '🐢', '🦓', '🐄', '🐐', '🦘', '🐖', '🦒'];
  const race = {
    id: 'race', name: 'سباق الهز', icon: '🐎', min: 1,
    rules: 'دوسوا على موبايلاتكم بأسرع ما تگدرون (أو هزّوها) حتى حيوانكم يركض — اللي يوصل أول يفوز',
    create(ctx) {
      const RACES = 3, LEN = 70;
      const S = { r: 0, ph: 'intro', pos: new Map(), done: [], start: 0 };
      let raf = 0;
      function render() {
        const box = el('div', 'pr');
        run.players.forEach((p, i) => {
          const lane = el('div', 'pr-lane');
          lane.style.setProperty('--pc', p.color);
          const nm = el('span', 'pr-nm', `${p.av} ${p.name}`);
          const track = el('div', 'pr-track');
          const runner = el('span', 'pr-run', ANIMALS[i % ANIMALS.length]);
          runner.dataset.pid = p.pid;
          track.append(runner, el('span', 'pr-flag', '🏁'));
          lane.append(nm, track, el('span', 'pr-place'));
          box.appendChild(lane);
        });
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
      }
      function frame() {
        raf = requestAnimationFrame(frame);
        ctx.stage.querySelectorAll('.pr-run').forEach(r => {
          const v = Math.min(1, (S.pos.get(r.dataset.pid) || 0) / LEN);
          r.style.insetInlineStart = `calc(${v * 100}% - ${v * 3}em)`;
        });
        ctx.stage.querySelectorAll('.pr-lane').forEach((lane, i) => {
          const p = run.players[i], k = S.done.indexOf(p);
          lane.querySelector('.pr-place').textContent = k >= 0 ? ['🥇', '🥈', '🥉'][k] || String(k + 1) : '';
        });
      }
      const run = {
        get _S() { return S; },     // للفحص
        async start() {
          raf = requestAnimationFrame(frame);
          for (S.r = 1; S.r <= RACES && ctx.alive(); S.r++) {
            S.pos = new Map(); S.done = []; S.ph = 'ready';
            ctx.info(`السباق ${S.r} من ${RACES}`);
            render(); ctx.push();
            await ctx.sleep(1200);
            if (!await countdown(ctx, 750)) return;
            S.ph = 'go'; S.start = performance.now();
            ctx.push();
            let firstAt = 0;
            await ctx.wait(60000, () => {
              if (S.done.length && !firstAt) firstAt = performance.now();
              const live = run.players.filter(p => p.online);
              return live.every(p => S.done.includes(p)) || (firstAt && performance.now() - firstAt > 8000);
            });
            if (!ctx.alive()) return;
            S.ph = 'over';
            const rest = run.players.filter(p => !S.done.includes(p)).sort((a, b) => (S.pos.get(b.pid) || 0) - (S.pos.get(a.pid) || 0));
            const order = S.done.concat(rest);
            const PTS = [100, 70, 50, 35, 25, 15];
            order.forEach((p, i) => { p.g += S.done.includes(p) ? (PTS[i] || 10) : 0; });
            ctx.sfx.end();
            ctx.push();
            await ctx.sleep(2500);
            if (!ctx.alive()) return;
            if (S.r < RACES && run.players.length > 1) { board(ctx, run.players); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { cancelAnimationFrame(raf); },
        view(p) {
          if (S.ph === 'go') {
            const k = S.done.indexOf(p);
            return k >= 0 ? { v: 'race', ph: 'done', place: k + 1 } : { v: 'race', ph: 'go', animal: ANIMALS[run.players.indexOf(p) % ANIMALS.length] };
          }
          if (S.ph === 'ready') return { v: 'race', ph: 'ready', animal: ANIMALS[run.players.indexOf(p) % ANIMALS.length] };
          if (S.ph === 'over') { const k = S.done.indexOf(p); return { v: 'wait', text: k >= 0 ? `وصلت ${['الأول 🥇', 'الثاني 🥈', 'الثالث 🥉'][k] || 'رقم ' + (k + 1)}` : 'ما لحگت 😅', g: p.g }; }
          return { v: 'wait', text: 'استعدوا… 🐎', g: p.g };
        },
        onMsg(p, m) {
          if (m.a !== 'tap' || S.ph !== 'go' || S.done.includes(p)) return;
          const n = Math.min(4, Math.max(0, m.n | 0));     // ما نقبل أكثر من 4 دوسات بالرسالة
          const v = (S.pos.get(p.pid) || 0) + n;
          S.pos.set(p.pid, v);
          if (v >= LEN) { S.done.push(p); ctx.sfx.correct(); ctx.push(); }
        },
      };
      return run;
    },
  };

  // ======================= 🚗 سيارات التصادم =======================
  const cars = {
    id: 'cars', name: 'سيارات التصادم', icon: '🚗', min: 2,
    rules: 'سوقوا سيارتكم بالجويستك بموبايلكم وادفعوا الباقين برا الحلبة — آخر واحد يبقى يفوز',
    create(ctx) {
      const ROUNDS = 3;
      const S = { r: 0, ph: 'intro', cars: [], out: [], t0: 0 };
      let cv, g, raf = 0, last = 0;
      function setup() {
        const box = el('div', 'pc');
        cv = el('canvas', 'pc-canvas'); cv.width = 1600; cv.height = 900;
        g = cv.getContext('2d');
        box.appendChild(cv);
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
        const n = run.players.length;
        S.cars = run.players.map((p, i) => {
          const a = i / n * Math.PI * 2 - Math.PI / 2;
          return { p, x: Math.cos(a) * 0.55, y: Math.sin(a) * 0.55, vx: 0, vy: 0, jx: 0, jy: 0, ang: a + Math.PI, alive: true, boostAt: -9999, fall: 0 };
        });
        S.out = []; S.R = 1;
      }
      const RAD = 0.075;
      function step(dt) {
        const t = (performance.now() - S.t0) / 1000;
        S.R = t < 15 ? 1 : Math.max(0.55, 1 - (t - 15) * 0.015);       // الحلبة تصغر بعد 15 ثانية
        S.cars.forEach(c => {
          if (!c.alive) { c.fall += dt; return; }
          if (S.ph === 'go') { c.vx += c.jx * 1.9 * dt; c.vy += c.jy * 1.9 * dt; }
          c.vx *= Math.pow(0.35, dt); c.vy *= Math.pow(0.35, dt);
          const sp = Math.hypot(c.vx, c.vy), MAX = 0.8;
          if (sp > MAX && performance.now() - c.boostAt > 400) { c.vx *= MAX / sp; c.vy *= MAX / sp; }
          c.x += c.vx * dt; c.y += c.vy * dt;
          if (sp > 0.05) c.ang = Math.atan2(c.vy, c.vx);
        });
        // تصادم
        for (let i = 0; i < S.cars.length; i++) for (let j = i + 1; j < S.cars.length; j++) {
          const a = S.cars[i], b = S.cars[j];
          if (!a.alive || !b.alive) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
          if (d > 0 && d < RAD * 2) {
            const nx = dx / d, ny = dy / d, over = RAD * 2 - d;
            a.x -= nx * over / 2; a.y -= ny * over / 2; b.x += nx * over / 2; b.y += ny * over / 2;
            const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
            if (rel > 0) {
              const k = rel * 1.35;
              a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny;
              if (rel > 0.35) ctx.sfx.click();
            }
          }
        }
        // اللي يطلع برا الحلبة
        S.cars.forEach(c => {
          if (c.alive && Math.hypot(c.x, c.y) > S.R + RAD * 0.3) {
            c.alive = false; S.out.push(c.p); ctx.sfx.skip(); ctx.push();
          }
        });
      }
      function paint() {
        const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, U = H * 0.45;
        g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H);
        // الحلبة
        g.beginPath(); g.arc(cx, cy, S.R * U, 0, Math.PI * 2);
        const grd = g.createRadialGradient(cx, cy, 0, cx, cy, S.R * U);
        grd.addColorStop(0, '#334155'); grd.addColorStop(1, '#1e293b');
        g.fillStyle = grd; g.fill();
        g.lineWidth = 14; g.strokeStyle = '#facc15'; g.setLineDash([30, 22]); g.stroke(); g.setLineDash([]);
        S.cars.forEach(c => {
          const sc = c.alive ? 1 : Math.max(0, 1 - c.fall * 1.5);
          if (sc <= 0) return;
          g.save();
          g.translate(cx + c.x * U, cy + c.y * U); g.scale(sc, sc);
          g.save(); g.rotate(c.ang);
          const r = RAD * U;
          g.fillStyle = c.p.color; g.strokeStyle = '#fff'; g.lineWidth = 5;
          g.beginPath(); g.roundRect ? g.roundRect(-r * 1.15, -r * 0.85, r * 2.3, r * 1.7, r * 0.45) : g.rect(-r * 1.15, -r * 0.85, r * 2.3, r * 1.7);
          g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(r * 0.45, -r * 0.6, r * 0.35, r * 1.2);
          if (performance.now() - c.boostAt < 500) { g.fillStyle = '#f97316'; g.beginPath(); g.moveTo(-r * 1.15, -r * 0.4); g.lineTo(-r * 2, 0); g.lineTo(-r * 1.15, r * 0.4); g.fill(); }
          g.restore();
          g.font = `${r * 1.1}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(c.p.av, 0, 0);
          g.font = `800 ${r * 0.62}px Cairo, sans-serif`; g.fillStyle = '#fff';
          g.fillText(c.p.name, 0, -r * 1.55);
          g.restore();
        });
      }
      function loop(now) {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - (last || now)) / 1000);
        last = now;
        if (S.ph === 'go' || S.ph === 'ready') step(dt);
        if (g) paint();
      }
      const run = {
        get _S() { return S; },     // للفحص
        async start() {
          raf = requestAnimationFrame(loop);
          for (S.r = 1; S.r <= ROUNDS && ctx.alive(); S.r++) {
            S.ph = 'ready';
            setup();
            ctx.info(`الجولة ${S.r} من ${ROUNDS}`);
            ctx.push();
            await ctx.sleep(1000);
            if (!await countdown(ctx, 750)) return;
            S.ph = 'go'; S.t0 = performance.now();
            ctx.push();
            await ctx.wait(75000, () => S.cars.filter(c => c.alive).length <= 1);
            if (!ctx.alive()) return;
            S.ph = 'over';
            const alive = S.cars.filter(c => c.alive).map(c => c.p);
            const order = alive.concat(S.out.slice().reverse());      // الفايز، وبعدين اللي طلع آخر شي
            const PTS = [100, 60, 40, 25, 15, 10];
            order.forEach((p, i) => { p.g += PTS[i] || 5; });
            ctx.count(alive.length === 1 ? `${alive[0].av} فاز!` : 'خلص الوقت!');
            ctx.sfx.end();
            ctx.push();
            await ctx.sleep(2600);
            ctx.count('');
            if (!ctx.alive()) return;
            if (S.r < ROUNDS) { board(ctx, run.players); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { cancelAnimationFrame(raf); },
        view(p) {
          const c = S.cars.find(x => x.p === p);
          if (S.ph === 'go' || S.ph === 'ready') return { v: 'cars', ph: S.ph, alive: !!(c && c.alive) };
          return { v: 'wait', text: 'استعدوا… 🚗', g: p.g };
        },
        onMsg(p, m) {
          const c = S.cars.find(x => x.p === p);
          if (!c || !c.alive) return;
          if (m.a === 'joy') {
            let x = +m.x || 0, y = +m.y || 0;
            const d = Math.hypot(x, y);
            if (d > 1) { x /= d; y /= d; }
            c.jx = x; c.jy = y;
          } else if (m.a === 'boost' && S.ph === 'go' && performance.now() - c.boostAt > 2500) {
            c.boostAt = performance.now();
            const a = Math.hypot(c.jx, c.jy) > 0.2 ? Math.atan2(c.jy, c.jx) : c.ang;
            c.vx += Math.cos(a) * 1.1; c.vy += Math.sin(a) * 1.1;
            ctx.sfx.pass();
          }
        },
      };
      return run;
    },
  };

  window.PARTY_GAMES = { quiz, impostor, draw, race, cars };
  window.PARTY_UTIL = { el, board, countdown, norm, shuffle, pick, SHAPES };
})();
