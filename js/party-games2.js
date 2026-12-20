// ألعاب أسئلة إضافية لـ«سهرة الموبايلات»: صح لو خطأ، منو بيناتنا، خمّن الرقم، اسم حيوان نبات جماد
(function () {
  const { el, board, countdown, norm, shuffle, pick } = window.PARTY_UTIL;
  const Q = window.PARTY_QUIZ || { tf: [], who: [], num: [], letters: [] };
  const G = window.PARTY_GAMES;
  // نختار عناصر بدون تكرار بنفس السهرة
  function deck(list) {
    let left = [];
    return n => {
      const out = [];
      while (out.length < n && list.length) {
        if (!left.length) left = shuffle(list.slice());
        out.push(left.pop());
      }
      return out;
    };
  }
  const tfDeck = deck(Q.tf), whoDeck = deck(Q.who), numDeck = deck(Q.num);
  const fmt = n => Number(n).toLocaleString('en-US');
  const barHtml = () => { const b = el('div', 'pq-bar'); b.appendChild(el('div')); return b; };
  function setBar(ctx, left, total) {
    const b = ctx.stage.querySelector('.pq-bar div');
    if (b) b.style.width = Math.max(0, left / total * 100) + '%';
  }
  const chips = (players, has) => players.filter(has).map(p => p.av).join(' ');

  // ======================= ✅❌ صح لو خطأ =======================
  G.tf = {
    id: 'tf', name: 'صح لو خطأ', icon: '✅', min: 1,
    rules: 'جملة عالتلفزيون — صح لو خطأ؟ الصح ياخذ 50 والأسرع لحد 50 زيادة، و3 صح ورا بعض بونص 🔥',
    create(ctx) {
      const TOTAL = 12, LIMIT = 8000;
      const S = { n: 0, ph: 'intro', q: null, ans: new Map(), t0: 0 };
      let ui = null;
      const run = {
        get _S() { return S; },
        async start() {
          ctx.info('جاوبوا من موبايلاتكم');
          if (!await countdown(ctx)) return;
          run.players.forEach(p => { p.streak = 0; });
          ui = setInterval(() => {
            if (S.ph !== 'q') return;
            setBar(ctx, LIMIT - (performance.now() - S.t0), LIMIT);
            const a = ctx.stage.querySelector('.pq-ans');
            if (a) a.textContent = chips(run.players, p => S.ans.has(p.pid)) || 'محد جاوب بعد…';
          }, 100);
          const qs = tfDeck(TOTAL);
          for (S.n = 1; S.n <= qs.length && ctx.alive(); S.n++) {
            S.q = qs[S.n - 1]; S.ans = new Map(); S.ph = 'q'; S.t0 = performance.now();
            ctx.info(`${S.n} من ${qs.length}`);
            const box = el('div', 'pt');
            const yes = el('div', 'pt-side yes'), no = el('div', 'pt-side no');
            yes.append(el('b', '', '✅ صح'), el('em', 'who')); no.append(el('b', '', '❌ خطأ'), el('em', 'who'));
            const sides = el('div', 'pt-sides'); sides.append(yes, no);
            box.append(el('div', 'pt-q', S.q[0]), sides, barHtml(), el('div', 'pq-ans'));
            ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
            ctx.push(); ctx.sfx.pass();
            await ctx.wait(LIMIT, () => run.players.filter(p => p.online).every(p => S.ans.has(p.pid)));
            if (!ctx.alive()) return;
            S.ph = 'r';
            const truth = S.q[1];
            run.players.forEach(p => {
              const a = S.ans.get(p.pid);
              if (a && a.v === truth) {
                p.streak++;
                p.qpts = 50 + Math.round(50 * Math.max(0, 1 - a.t / LIMIT)) + (p.streak >= 3 ? 25 : 0);
              } else { p.streak = 0; p.qpts = 0; }
              p.g += p.qpts;
            });
            (truth ? yes : no).classList.add('right'); (truth ? no : yes).classList.add('dim');
            yes.querySelector('.who').textContent = chips(run.players, p => S.ans.get(p.pid) && S.ans.get(p.pid).v === true);
            no.querySelector('.who').textContent = chips(run.players, p => S.ans.get(p.pid) && S.ans.get(p.pid).v === false);
            const hot = run.players.filter(p => p.streak >= 3);
            if (hot.length) ctx.stage.querySelector('.pq-ans').textContent = hot.map(p => `${p.av} 🔥${p.streak}`).join('  ');
            if (run.players.some(p => p.qpts)) ctx.sfx.correct(); else ctx.sfx.skip();
            ctx.push();
            await ctx.sleep(2600);
            if (!ctx.alive()) return;
            if (S.n % 4 === 0 && S.n < qs.length && run.players.length > 1) { S.ph = 'board'; board(ctx, run.players); ctx.push(); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { clearInterval(ui); },
        view(p) {
          const a = S.ans.get(p.pid);
          if (S.ph === 'q') return { v: 'tf', ph: 'q', n: S.n, q: S.q[0], pick: a ? a.v : null };
          if (S.ph === 'r') return { v: 'tf', ph: 'r', n: S.n, ok: !!p.qpts, pts: p.qpts || 0, truth: S.q[1], none: !a, streak: p.streak, g: p.g };
          return { v: 'wait', text: S.ph === 'board' ? 'شوف الترتيب عالتلفزيون 🏆' : 'استعدوا… ✅❌', g: p.g };
        },
        onMsg(p, m) {
          if (m.a !== 'ans' || S.ph !== 'q' || S.ans.has(p.pid)) return;
          S.ans.set(p.pid, { v: !!m.v, t: performance.now() - S.t0 });
          ctx.sfx.click(); ctx.push();
        },
      };
      return run;
    },
  };

  // ======================= 👉 منو بيناتنا؟ =======================
  G.who = {
    id: 'who', name: 'منو بيناتنا؟', icon: '👉', min: 3,
    rules: 'سؤال مثل «منو أكثر واحد ينام؟» — كل واحد يصوّت على واحد ثاني. اللي يصوّت ويا الأغلبية ياخذ 50 نقطة',
    create(ctx) {
      const ROUNDS = 8, LIMIT = 20000;
      const S = { n: 0, ph: 'intro', q: '', votes: new Map(), t0: 0 };
      let ui = null;
      const run = {
        get _S() { return S; },
        async start() {
          ctx.info('صوّتوا من موبايلاتكم — بصراحة! 😄');
          if (!await countdown(ctx)) return;
          ui = setInterval(() => {
            if (S.ph !== 'q') return;
            setBar(ctx, LIMIT - (performance.now() - S.t0), LIMIT);
            const a = ctx.stage.querySelector('.pq-ans');
            if (a) a.textContent = 'صوّتوا: ' + (chips(run.players, p => S.votes.has(p.pid)) || '…');
          }, 150);
          const qs = whoDeck(ROUNDS);
          for (S.n = 1; S.n <= qs.length && ctx.alive(); S.n++) {
            S.q = qs[S.n - 1]; S.votes = new Map(); S.ph = 'q'; S.t0 = performance.now();
            ctx.info(`${S.n} من ${qs.length}`);
            const box = el('div', 'pt');
            box.append(el('div', 'pw-emoji', '👉'), el('div', 'pt-q', S.q), barHtml(), el('div', 'pq-ans'));
            ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
            ctx.push(); ctx.sfx.pass();
            await ctx.wait(LIMIT, () => run.players.filter(p => p.online).every(p => S.votes.has(p.pid)));
            if (!ctx.alive()) return;
            S.ph = 'r';
            const cnt = new Map();
            S.votes.forEach(t => cnt.set(t, (cnt.get(t) || 0) + 1));
            const top = Math.max(0, ...cnt.values());
            const winners = run.players.filter(p => top > 0 && cnt.get(p.pid) === top);
            run.players.forEach(p => {
              const t = S.votes.get(p.pid);
              p.qpts = t && winners.some(w => w.pid === t) ? 50 : 0;
              p.g += p.qpts;
            });
            // النتيجة
            const res = el('div', 'pt');
            res.append(el('div', 'pt-q small', S.q));
            if (winners.length) res.appendChild(el('div', 'pw-win', `${winners.map(w => w.av + ' ' + w.name).join(' و ')} 🏆`));
            else res.appendChild(el('div', 'pw-win', 'محد صوّت 😅'));
            const bars = el('div', 'pw-bars');
            run.players.slice().sort((a, b) => (cnt.get(b.pid) || 0) - (cnt.get(a.pid) || 0)).forEach(p => {
              const c = cnt.get(p.pid) || 0;
              const r = el('div', 'pw-row'); r.style.setProperty('--pc', p.color);
              const fill = el('div', 'fill'); fill.style.width = (top ? c / top * 100 : 0) + '%';
              const voters = run.players.filter(v => S.votes.get(v.pid) === p.pid).map(v => v.av).join('');
              r.append(el('span', 'av', p.av), el('span', 'nm', p.name), el('div', 'track'), el('b', '', String(c)), el('span', 'vs', voters));
              r.querySelector('.track').appendChild(fill);
              bars.appendChild(r);
            });
            res.appendChild(bars);
            ctx.stage.innerHTML = ''; ctx.stage.appendChild(res);
            ctx.sfx.correct(); ctx.push();
            await ctx.sleep(4500);
            if (!ctx.alive()) return;
            if (S.n % 3 === 0 && S.n < qs.length) { S.ph = 'board'; board(ctx, run.players); ctx.push(); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { clearInterval(ui); },
        view(p) {
          if (S.ph === 'q') {
            const cands = run.players.filter(x => x !== p).map(x => ({ pid: x.pid, name: x.name, av: x.av, color: x.color }));
            return { v: 'who', ph: 'q', n: S.n, q: S.q, cands, voted: S.votes.get(p.pid) || null };
          }
          if (S.ph === 'r') {
            const got = [...S.votes.values()].filter(t => t === p.pid).length;
            return { v: 'who', ph: 'r', n: S.n, ok: !!p.qpts, pts: p.qpts || 0, got, g: p.g };
          }
          return { v: 'wait', text: S.ph === 'board' ? 'شوف الترتيب عالتلفزيون 🏆' : 'استعدوا… 👉', g: p.g };
        },
        onMsg(p, m) {
          if (m.a !== 'vote' || S.ph !== 'q' || S.votes.has(p.pid)) return;
          if (m.pid === p.pid || !run.players.some(x => x.pid === m.pid)) return;
          S.votes.set(p.pid, m.pid);
          ctx.sfx.click(); ctx.push();
        },
      };
      return run;
    },
  };

  // ======================= 🔢 خمّن الرقم =======================
  G.num = {
    id: 'num', name: 'خمّن الرقم', icon: '🔢', min: 1,
    rules: 'سؤال جوابه رقم — اكتب تخمينك. الأقرب ياخذ 100 والثاني 60 والثالث 30، واللي يجيبه بالضبط +50 بونص',
    create(ctx) {
      const ROUNDS = 8, LIMIT = 25000;
      const S = { n: 0, ph: 'intro', q: null, ans: new Map(), t0: 0 };
      let ui = null;
      const run = {
        get _S() { return S; },
        async start() {
          ctx.info('اكتبوا الرقم من موبايلاتكم');
          if (!await countdown(ctx)) return;
          ui = setInterval(() => {
            if (S.ph !== 'q') return;
            setBar(ctx, LIMIT - (performance.now() - S.t0), LIMIT);
            const a = ctx.stage.querySelector('.pq-ans');
            if (a) a.textContent = chips(run.players, p => S.ans.has(p.pid)) || 'محد جاوب بعد…';
          }, 150);
          const qs = numDeck(ROUNDS);
          for (S.n = 1; S.n <= qs.length && ctx.alive(); S.n++) {
            S.q = qs[S.n - 1]; S.ans = new Map(); S.ph = 'q'; S.t0 = performance.now();
            ctx.info(`${S.n} من ${qs.length}`);
            const box = el('div', 'pt');
            box.append(el('div', 'pw-emoji', '🔢'), el('div', 'pt-q', S.q[0]), barHtml(), el('div', 'pq-ans'));
            ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
            ctx.push(); ctx.sfx.pass();
            await ctx.wait(LIMIT, () => run.players.filter(p => p.online).every(p => S.ans.has(p.pid)));
            if (!ctx.alive()) return;
            S.ph = 'r';
            const truth = S.q[1];
            const list = run.players.filter(p => S.ans.has(p.pid)).map(p => ({ p, v: S.ans.get(p.pid), d: Math.abs(S.ans.get(p.pid) - truth) }))
              .sort((a, b) => a.d - b.d);
            const PTS = [100, 60, 30];
            run.players.forEach(p => { p.qpts = 0; });
            let rank = 0;
            list.forEach((x, i) => {
              if (i > 0 && x.d > list[i - 1].d) rank = i;     // التعادل ياخذ نفس المرتبة
              x.p.qpts = (PTS[rank] || 0) + (x.d === 0 ? 50 : 0);
            });
            run.players.forEach(p => { p.g += p.qpts; });
            const res = el('div', 'pt');
            res.append(el('div', 'pt-q small', S.q[0]), el('div', 'pn-truth', `${fmt(truth)} ${S.q[2] || ''}`));
            const rows = el('div', 'pw-bars');
            list.forEach(x => {
              const r = el('div', 'pw-row'); r.style.setProperty('--pc', x.p.color);
              r.append(el('span', 'av', x.p.av), el('span', 'nm', x.p.name), el('span', 'guess', fmt(x.v)), el('b', '', x.p.qpts ? '+' + x.p.qpts : ''));
              if (x.d === 0) r.classList.add('exact');
              rows.appendChild(r);
            });
            res.appendChild(rows);
            ctx.stage.innerHTML = ''; ctx.stage.appendChild(res);
            if (list.length) ctx.sfx.correct(); else ctx.sfx.skip();
            ctx.push();
            await ctx.sleep(4500);
            if (!ctx.alive()) return;
            if (S.n % 3 === 0 && S.n < qs.length && run.players.length > 1) { S.ph = 'board'; board(ctx, run.players); ctx.push(); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { clearInterval(ui); },
        view(p) {
          const a = S.ans.get(p.pid);
          if (S.ph === 'q') return { v: 'num', ph: 'q', n: S.n, q: S.q[0], unit: S.q[2] || '', sent: a != null ? a : null };
          if (S.ph === 'r') return { v: 'num', ph: 'r', n: S.n, truth: S.q[1], unit: S.q[2] || '', mine: a != null ? a : null, pts: p.qpts || 0, g: p.g };
          return { v: 'wait', text: S.ph === 'board' ? 'شوف الترتيب عالتلفزيون 🏆' : 'استعدوا… 🔢', g: p.g };
        },
        onMsg(p, m) {
          if (m.a !== 'num' || S.ph !== 'q' || S.ans.has(p.pid)) return;
          const v = Math.round(Number(m.v));
          if (!isFinite(v) || Math.abs(v) > 1e9) return;
          S.ans.set(p.pid, v);
          ctx.sfx.click(); ctx.push();
        },
      };
      return run;
    },
  };

  // ======================= 🔠 اسم حيوان نبات جماد =======================
  const CATS = ['اسم', 'حيوان', 'نبات', 'جماد', 'بلاد'];
  // نفس التوحيد بس بدون ما نشيل «ال» من البداية
  const normKeep = s => String(s || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/گ/g, 'ك').replace(/چ/g, 'ج').replace(/پ/g, 'ب').replace(/ڤ/g, 'ف')
    .replace(/[^\p{L}\p{N}]/gu, '');
  function startsOk(ans, letter) {
    const L = normKeep(letter);
    const a = normKeep(ans), b = norm(ans);
    return a.length >= 2 && (a.startsWith(L) || b.startsWith(L));
  }
  G.letters = {
    id: 'letters', name: 'اسم حيوان نبات جماد', icon: '🔠', min: 1,
    rules: 'يطلع حرف — اكتبوا اسم وحيوان ونبات وجماد وبلاد تبدي بيه. الجواب اللي محد كتبه 10، المتكرر 5. أول واحد يخلص يدوس «ستوب» والباقين عدهم 10 ثواني!',
    create(ctx) {
      const ROUNDS = 3, LIMIT = 90000, STOP_GRACE = 10000, REVIEW = 25000;
      const S = { r: 0, ph: 'intro', letter: '', ans: new Map(), stopBy: null, deadline: 0, flags: new Map(), pts: new Map(), used: [] };
      let ui = null;
      const ansOf = p => S.ans.get(p.pid) || [];
      function table(showPts) {
        const box = el('div', 'pl-tbl');
        const t = el('table');
        const head = el('tr');
        head.append(el('th', '', ''), ...CATS.map(c => el('th', '', c)));
        if (showPts) head.appendChild(el('th', '', '✚'));
        t.appendChild(head);
        run.players.forEach(p => {
          const tr = el('tr'); tr.style.setProperty('--pc', p.color);
          tr.appendChild(el('td', 'who', `${p.av} ${p.name}`));
          CATS.forEach((c, ci) => {
            const a = (ansOf(p)[ci] || '').trim();
            const td = el('td', '', a || '—');
            if (showPts) {
              const v = (S.pts.get(p.pid) || [])[ci] || 0;
              td.classList.add(v === 10 ? 'u' : v === 5 ? 'd' : 'x');
            } else if (a && !startsOk(a, S.letter)) td.classList.add('x');
            tr.appendChild(td);
          });
          if (showPts) tr.appendChild(el('td', 'sum', '+' + (S.pts.get(p.pid) || []).reduce((s, v) => s + v, 0)));
          t.appendChild(tr);
        });
        box.appendChild(t);
        return box;
      }
      function renderFill() {
        const box = el('div', 'pt');
        box.append(el('div', 'pl-letter', S.letter), el('div', 'pl-cats', CATS.join(' • ')), barHtml(), el('div', 'pq-ans'));
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
      }
      function score() {
        const valid = run.players.map(p => CATS.map((c, ci) => {
          const a = (ansOf(p)[ci] || '').trim();
          if (!a || !startsOk(a, S.letter)) return null;
          const fl = S.flags.get(p.pid + '|' + ci);
          const voters = run.players.length - 1;
          if (fl && voters > 0 && fl.size > voters / 2) return null;
          return norm(a) || normKeep(a);
        }));
        run.players.forEach((p, i) => {
          const pts = CATS.map((c, ci) => {
            const v = valid[i][ci];
            if (!v) return 0;
            const dup = valid.some((row, j) => j !== i && row[ci] === v);
            return dup ? 5 : 10;
          });
          S.pts.set(p.pid, pts);
          p.qpts = pts.reduce((s, v) => s + v, 0);
          p.g += p.qpts;
        });
      }
      const run = {
        get _S() { return S; },
        async start() {
          ctx.info('اكتبوا من موبايلاتكم ✍️');
          if (!await countdown(ctx)) return;
          ui = setInterval(() => {
            if (S.ph !== 'fill' && S.ph !== 'review') return;
            const total = S.ph === 'review' ? REVIEW : (S.stopBy ? STOP_GRACE : LIMIT);
            setBar(ctx, S.deadline - performance.now(), total);
            const a = ctx.stage.querySelector('.pq-ans');
            if (a && S.ph === 'fill') {
              const sb = S.stopBy ? `✋ ${S.stopBy.av} ${S.stopBy.name} داس ستوب! ${Math.ceil((S.deadline - performance.now()) / 1000)}` : '';
              a.textContent = sb || run.players.map(p => `${p.av}${ansOf(p).filter(x => x && x.trim()).length}/5`).join('   ');
            }
          }, 150);
          const pool = shuffle(Q.letters.slice());
          for (S.r = 1; S.r <= ROUNDS && ctx.alive(); S.r++) {
            S.letter = pool[(S.r - 1) % pool.length];
            S.ans = new Map(); S.flags = new Map(); S.pts = new Map(); S.stopBy = null;
            S.ph = 'fill'; S.deadline = performance.now() + LIMIT;
            ctx.info(`الجولة ${S.r} من ${ROUNDS}`);
            renderFill(); ctx.push(); ctx.sfx.bonus();
            await ctx.wait(LIMIT + STOP_GRACE, () => performance.now() >= S.deadline);
            if (!ctx.alive()) return;
            ctx.sfx.buzzer();
            S.fillEnd = performance.now();
            // المراجعة: الكل يشوف أجوبة الباقين ويعلّم الغلط
            const anyAns = run.players.some(p => ansOf(p).some(a => a && startsOk(a, S.letter)));
            if (run.players.length > 1 && anyAns) {
              S.ph = 'review'; S.deadline = performance.now() + REVIEW;
              const box = el('div', 'pt');
              box.append(el('div', 'pt-q small', `حرف «${S.letter}» — راجعوا أجوبة بعض 🧐 علّموا الغلط من موبايلاتكم`), table(false), barHtml());
              ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
              S.done = new Set();
              ctx.push();
              await ctx.wait(REVIEW, () => run.players.filter(p => p.online).every(p => S.done.has(p.pid)));
              if (!ctx.alive()) return;
            }
            score();
            S.ph = 'res';
            const box = el('div', 'pt');
            box.append(el('div', 'pt-q small', `نتيجة حرف «${S.letter}»`), table(true), el('div', 'pl-legend', '🟩 محد كتبه = 10   🟨 متكرر = 5   ⬜ غلط أو فارغ = 0'));
            ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
            ctx.sfx.correct(); ctx.push();
            await ctx.sleep(6500);
            if (!ctx.alive()) return;
            if (S.r < ROUNDS && run.players.length > 1) { S.ph = 'board'; board(ctx, run.players); ctx.push(); await ctx.sleep(2500); }
          }
          ctx.end();
        },
        stop() { clearInterval(ui); },
        skip() { if (S.ph === 'fill' || S.ph === 'review') S.deadline = performance.now(); },
        view(p) {
          if (S.ph === 'fill') return { v: 'letters', ph: 'fill', r: S.r, letter: S.letter, cats: CATS, mine: ansOf(p), stopBy: S.stopBy ? S.stopBy.name : null };
          if (S.ph === 'review') {
            const items = [];
            run.players.forEach(o => {
              if (o === p) return;
              CATS.forEach((c, ci) => {
                const a = (ansOf(o)[ci] || '').trim();
                if (a && startsOk(a, S.letter)) items.push({ k: o.pid + '|' + ci, who: o.av + ' ' + o.name, cat: c, a, f: !!(S.flags.get(o.pid + '|' + ci) || new Set()).has(p.pid) });
              });
            });
            return { v: 'letters', ph: 'review', r: S.r, letter: S.letter, items, done: !!(S.done && S.done.has(p.pid)) };
          }
          if (S.ph === 'res') return { v: 'letters', ph: 'res', r: S.r, letter: S.letter, cats: CATS, mine: ansOf(p), pts: S.pts.get(p.pid) || [], g: p.g };
          return { v: 'wait', text: S.ph === 'board' ? 'شوف الترتيب عالتلفزيون 🏆' : 'استعدوا… 🔠', g: p.g };
        },
        onMsg(p, m) {
          const late = S.ph === 'review' && performance.now() - S.fillEnd < 1500;   // آخر حروف وصلت متأخرة شوية
          if (m.a === 'fill' && (S.ph === 'fill' || late) && Array.isArray(m.ans)) {
            S.ans.set(p.pid, CATS.map((c, i) => String(m.ans[i] || '').slice(0, 30)));
            return;     // ما نسوي push لكل حرف
          }
          if (m.a === 'stop' && S.ph === 'fill' && !S.stopBy) {
            if (Array.isArray(m.ans)) S.ans.set(p.pid, CATS.map((c, i) => String(m.ans[i] || '').slice(0, 30)));
            const filled = ansOf(p).filter(a => a && a.trim()).length;
            if (filled < CATS.length) return;
            S.stopBy = p;
            S.deadline = Math.min(S.deadline, performance.now() + STOP_GRACE);
            ctx.sfx.buzzer();
            ctx.push();
            return;
          }
          if (m.a === 'flag' && S.ph === 'review' && typeof m.k === 'string') {
            const owner = m.k.split('|')[0];
            if (owner === p.pid || !run.players.some(x => x.pid === owner)) return;
            const set = S.flags.get(m.k) || new Set();
            if (set.has(p.pid)) set.delete(p.pid); else set.add(p.pid);
            S.flags.set(m.k, set);
            ctx.push();
            return;
          }
          if (m.a === 'done' && S.ph === 'review') { S.done.add(p.pid); ctx.push(); }
        },
      };
      return run;
    },
  };
})();
