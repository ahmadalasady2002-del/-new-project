// الدفعة الثالثة لـ«سهرة الموبايلات»: الچذّاب، حرب المناطق، المافيا، ردة الفعل
(function () {
  const { el, board, countdown, norm, shuffle, pick } = window.PARTY_UTIL;
  const G = window.PARTY_GAMES;
  const show = (ctx, ...kids) => { const b = el('div', 'pt'); b.append(...kids); ctx.stage.innerHTML = ''; ctx.stage.appendChild(b); return b; };
  const bar = () => { const b = el('div', 'pq-bar'); b.appendChild(el('div')); return b; };
  const online = ps => ps.filter(p => p.online);
  const chips = ps => ps.map(p => p.av).join(' ');
  // مؤقت لكل لعبة: يحدّث الشريط وسطر الحالة
  function clock(ctx, S, line) {
    return setInterval(() => {
      if (!S.end) return;
      const b = ctx.stage.querySelector('.pq-bar div'), a = ctx.stage.querySelector('.pq-ans');
      const left = Math.max(0, S.end - performance.now());
      if (b) b.style.width = left / S.dur * 100 + '%';
      if (a) a.textContent = line(left);
    }, 120);
  }
  const timed = (S, ms) => { S.dur = ms; S.end = performance.now() + ms; };
  function row(p, mid, end) {
    const r = el('div', 'pw-row'); r.style.setProperty('--pc', p.color);
    r.append(el('span', 'av', p.av), el('span', 'nm', p.name), el('span', 'guess txt', mid), el('b', '', end || ''));
    return r;
  }

  // ======================= 🤥 الچذّاب =======================
  let bluffLeft = [];
  G.bluff = {
    id: 'bluff', name: 'الچذّاب', icon: '🤥', min: 3,
    rules: 'سؤال غريب، وكل واحد يكتب جواب چذب مقنع. بعدين تدوّرون الصح: تعرفه +100، وكل واحد يصدّق چذبتك +50',
    create(ctx) {
      const ROUNDS = 5, WRITE = 60000, VOTE = 30000;
      const S = { n: 0, ph: 'intro', q: null, lies: new Map(), bad: new Map(), opts: [], votes: new Map(), end: 0, dur: 1 };
      let ui = null;
      // الجوابين متشابهين؟ («علكة» و«العلكة» نفس الشي)
      const same = (a, b) => norm(a) === norm(b);
      const isTruth = t => { const a = norm(t), b = norm(S.q[1]); return a === b || (b.length >= 3 && a.includes(b)) || (a.length >= 4 && b.includes(a)); };
      const run = {
        get _S() { return S; },
        async start() {
          ctx.info('اكتبوا چذبة مقنعة 🤥');
          if (!await countdown(ctx)) return;
          ui = clock(ctx, S, () => {
            if (S.ph === 'write') return 'كتبوا: ' + (chips(run.players.filter(p => S.lies.has(p.pid))) || '…');
            if (S.ph === 'vote') return 'اختاروا: ' + (chips(run.players.filter(p => S.votes.has(p.pid))) || '…');
            return '';
          });
          for (S.n = 1; S.n <= ROUNDS && ctx.alive(); S.n++) {
            if (!bluffLeft.length) bluffLeft = shuffle(window.PARTY_BLUFF.slice());
            S.q = bluffLeft.pop(); S.lies = new Map(); S.bad = new Map(); S.votes = new Map();
            S.ph = 'write'; timed(S, WRITE);
            ctx.info(`${S.n} من ${ROUNDS}`);
            show(ctx, el('div', 'pw-emoji', '🤥'), el('div', 'pt-q', S.q[0]), el('div', 'pl-legend', 'اكتبوا جواب چذب بموبايلاتكم — خلّوه يبين حقيقي!'), bar(), el('div', 'pq-ans'));
            ctx.push(); ctx.sfx.pass();
            await ctx.wait(WRITE, () => online(run.players).every(p => S.lies.has(p.pid)));
            if (!ctx.alive()) return;
            // الخيارات: الصح + الچذبات (المتشابهة تنجمع) + احتياط إذا قليلة
            const opts = [{ t: S.q[1], ok: true, by: [] }];
            run.players.forEach(p => {
              const t = S.lies.get(p.pid);
              if (!t) return;
              const o = opts.find(x => !x.ok && same(x.t, t));
              if (o) o.by.push(p); else opts.push({ t, by: [p] });
            });
            S.q.slice(2).forEach(t => { if (opts.length < 4 && !opts.some(o => same(o.t, t))) opts.push({ t, by: [] }); });
            S.opts = shuffle(opts);
            S.ph = 'vote'; timed(S, VOTE);
            const grid = el('div', 'bl-opts');
            S.opts.forEach((o, i) => { const d = el('div', 'bl-o'); d.append(el('i', '', String(i + 1)), el('span', '', o.t), el('em', '')); grid.appendChild(d); });
            show(ctx, el('div', 'pt-q small', S.q[0]), grid, bar(), el('div', 'pq-ans'));
            ctx.push(); ctx.sfx.bonus();
            await ctx.wait(VOTE, () => online(run.players).every(p => S.votes.has(p.pid)));
            if (!ctx.alive()) return;
            S.ph = 'r'; S.end = 0;
            run.players.forEach(p => { p.qpts = 0; p.fooled = 0; });
            S.votes.forEach((i, pid) => {
              const o = S.opts[i], v = run.players.find(p => p.pid === pid);
              if (o.ok) v.qpts += 100;
              else o.by.forEach(p => { p.qpts += 50; p.fooled++; });
            });
            run.players.forEach(p => { p.g += p.qpts; });
            [...grid.children].forEach((d, i) => {
              const o = S.opts[i];
              d.classList.add(o.ok ? 'right' : 'lie');
              const vs = chips(run.players.filter(p => S.votes.get(p.pid) === i));
              d.querySelector('em').textContent = (o.ok ? '✅ الصح' : o.by.length ? '🤥 ' + o.by.map(p => p.name).join(' و') : '🤖 چذبتنا') + (vs ? ` ← ${vs}` : '');
            });
            const a = ctx.stage.querySelector('.pq-ans'), top = run.players.slice().sort((x, y) => y.fooled - x.fooled)[0];
            a.textContent = top.fooled ? `أحسن چذّاب: ${top.av} ${top.name} — خدع ${top.fooled} 😈` : 'محد انخدع هالمرة 😎';
            if (run.players.some(p => p.qpts)) ctx.sfx.correct(); else ctx.sfx.skip();
            ctx.push();
            await ctx.sleep(7000);
            if (!ctx.alive()) return;
            if (S.n < ROUNDS) { S.ph = 'board'; board(ctx, run.players); ctx.push(); await ctx.sleep(2300); }
          }
          ctx.end();
        },
        stop() { clearInterval(ui); },
        view(p) {
          if (S.ph === 'write') return { v: 'bluff', ph: 'write', n: S.n, q: S.q[0], sent: S.lies.get(p.pid) || null, bad: S.bad.get(p.pid) || 0 };
          if (S.ph === 'vote') return { v: 'bluff', ph: 'vote', n: S.n, q: S.q[0], opts: S.opts.map(o => ({ t: o.t, mine: o.by.includes(p) })), pick: S.votes.has(p.pid) ? S.votes.get(p.pid) : null };
          if (S.ph === 'r') { const o = S.opts[S.votes.get(p.pid)]; return { v: 'bluff', ph: 'r', n: S.n, ok: !!(o && o.ok), none: !o, truth: S.q[1], fooled: p.fooled, pts: p.qpts, g: p.g }; }
          return { v: 'wait', text: S.ph === 'board' ? 'شوف الترتيب عالتلفزيون 🏆' : 'استعدوا… 🤥', g: p.g };
        },
        onMsg(p, m) {
          if (m.a === 'lie' && S.ph === 'write' && !S.lies.has(p.pid)) {
            const t = String(m.t || '').replace(/\s+/g, ' ').trim().slice(0, 40);
            if (!norm(t)) return;
            if (isTruth(t)) S.bad.set(p.pid, (S.bad.get(p.pid) || 0) + 1);
            else { S.lies.set(p.pid, t); ctx.sfx.click(); }
            ctx.push();
          } else if (m.a === 'vote' && S.ph === 'vote' && !S.votes.has(p.pid)) {
            const i = m.i | 0;
            if (!S.opts[i] || S.opts[i].by.includes(p)) return;
            S.votes.set(p.pid, i); ctx.sfx.click(); ctx.push();
          }
        },
      };
      return run;
    },
  };

  // ======================= 🎨 حرب المناطق =======================
  G.zones = {
    id: 'zones', name: 'حرب المناطق', icon: '🎨', min: 2,
    rules: 'سوق لونك بالموبايل ولوّن أكبر مساحة، واسرق من لون غيرك! 🪣 يفجّر لون چبير و⚡ يسرّعك. جولتين',
    create(ctx) {
      const ROUNDS = 2, TIME = 45000, GW = 80, GH = 45;
      const S = { r: 0, ph: 'intro', men: [], items: [], end: 0, dur: 1, cells: null, count: [] };
      let raf = 0, cv, g, paint, pg, last = 0, nextItem = 0, shown = -1;
      const COLS = 1280 / GW;
      function splat(i, x, y, r) {
        for (let cy = Math.max(0, Math.floor(y - r)); cy <= Math.min(GH - 1, y + r); cy++) for (let cx = Math.max(0, Math.floor(x - r)); cx <= Math.min(GW - 1, x + r); cx++) {
          if (Math.hypot(cx + 0.5 - x, cy + 0.5 - y) > r) continue;
          const k = cy * GW + cx, old = S.cells[k];
          if (old === i) continue;
          if (old >= 0) S.count[old]--;
          S.cells[k] = i; S.count[i]++;
        }
        pg.fillStyle = S.men[i].p.color; pg.beginPath(); pg.arc(x * COLS, y * COLS, r * COLS * 1.05, 0, Math.PI * 2); pg.fill();
      }
      const pct = i => Math.round(S.count[i] / (GW * GH) * 100);
      function setup() {
        S.cells = new Int8Array(GW * GH).fill(-1); S.count = run.players.map(() => 0); S.items = [];
        const n = run.players.length;
        S.men = run.players.map((p, i) => { const a = i / n * Math.PI * 2 + S.r; return { p, x: GW / 2 + Math.cos(a) * GW * 0.36, y: GH / 2 + Math.sin(a) * GH * 0.36, vx: 0, vy: 0, jx: 0, jy: 0, fast: 0, boostAt: -9999 }; });
        cv = el('canvas', 'zn-cv'); cv.width = 1280; cv.height = 720; g = cv.getContext('2d');
        paint = document.createElement('canvas'); paint.width = 1280; paint.height = 720; pg = paint.getContext('2d');
        pg.fillStyle = '#e2e8f0'; pg.fillRect(0, 0, 1280, 720);
        const legend = el('div', 'zn-top');
        run.players.forEach(p => { const d = el('span', '', ''); d.style.background = p.color; legend.appendChild(d); });
        const box = el('div', 'zn'); box.append(legend, cv, bar());
        ctx.stage.innerHTML = ''; ctx.stage.appendChild(box);
        S.men.forEach((m, i) => splat(i, m.x, m.y, 3));
      }
      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.06, (now - last) / 1000); last = now;
        if (S.ph === 'go') {
          if (now > nextItem && S.items.length < 4) { nextItem = now + 3500; S.items.push({ x: 5 + Math.random() * (GW - 10), y: 5 + Math.random() * (GH - 10), e: Math.random() < 0.6 ? '🪣' : '⚡' }); }
          S.men.forEach((m, i) => {
            const sp = (now < m.fast ? 24 : 14) * (now - m.boostAt < 600 ? 1.9 : 1), k = 1 - Math.exp(-dt * 9);
            m.vx += (m.jx * sp - m.vx) * k; m.vy += (m.jy * sp - m.vy) * k;
            const steps = Math.max(1, Math.ceil(Math.hypot(m.vx, m.vy) * dt));
            for (let s = 0; s < steps; s++) {
              m.x = Math.max(1, Math.min(GW - 1, m.x + m.vx * dt / steps)); m.y = Math.max(1, Math.min(GH - 1, m.y + m.vy * dt / steps));
              splat(i, m.x, m.y, 1.9);
            }
            S.items = S.items.filter(o => {
              if (Math.hypot(o.x - m.x, o.y - m.y) > 3) return true;
              if (o.e === '🪣') splat(i, o.x, o.y, 7.5); else m.fast = now + 5000;
              ctx.sfx.bonus(); return false;
            });
          });
          const sec = Math.ceil((S.end - now) / 1000);
          if (sec !== shown) { shown = sec; ctx.info(`الجولة ${S.r} من ${ROUNDS} — ⏱ ${Math.max(0, sec)}`); if (sec <= 5 && sec > 0) ctx.sfx.tick(); }
        }
        g.drawImage(paint, 0, 0);
        g.textAlign = 'center'; g.textBaseline = 'middle';
        S.items.forEach(o => { g.font = `${46 + Math.sin(now / 200) * 4}px serif`; g.fillText(o.e, o.x * COLS, o.y * COLS); });
        S.men.forEach(m => {
          const x = m.x * COLS, y = m.y * COLS;
          g.beginPath(); g.arc(x, y, 30, 0, Math.PI * 2); g.fillStyle = m.p.color; g.fill(); g.lineWidth = 6; g.strokeStyle = now < m.fast ? '#facc15' : '#fff'; g.stroke();
          g.font = '36px serif'; g.fillStyle = '#000'; g.fillText(m.p.av, x, y + 2);
          g.font = '800 20px Cairo, sans-serif'; g.lineWidth = 5; g.strokeStyle = '#000a'; g.fillStyle = '#fff'; g.strokeText(m.p.name, x, Math.max(14, y - 46)); g.fillText(m.p.name, x, Math.max(14, y - 46));
        });
        const spans = ctx.stage.querySelectorAll('.zn-top span');
        S.men.forEach((m, i) => { if (spans[i]) { const t = `${m.p.av} ${pct(i)}%`; if (spans[i].textContent !== t) spans[i].textContent = t; spans[i].style.flexGrow = 1 + S.count[i] / 60; } });
        const b = ctx.stage.querySelector('.pq-bar div');
        if (b && S.ph === 'go') b.style.width = Math.max(0, (S.end - now) / S.dur * 100) + '%';
      }
      const run = {
        get _S() { return S; },
        async start() {
          for (S.r = 1; S.r <= ROUNDS && ctx.alive(); S.r++) {
            setup(); S.ph = 'ready'; last = performance.now();
            cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
            ctx.info(`الجولة ${S.r} من ${ROUNDS}`); ctx.push();
            if (!await countdown(ctx)) return;
            S.ph = 'go'; timed(S, TIME); nextItem = performance.now() + 2500; ctx.push();
            await ctx.wait(TIME);
            if (!ctx.alive()) return;
            S.ph = 'r'; cancelAnimationFrame(raf); ctx.sfx.buzzer();
            run.players.forEach((p, i) => { p.qpts = pct(i) * 5; p.g += p.qpts; });
            ctx.push();
            await ctx.sleep(1200);
            if (!ctx.alive()) return;
            const rows = el('div', 'pw-bars');
            run.players.map((p, i) => ({ p, v: pct(i) })).sort((a, b) => b.v - a.v).forEach(o => rows.appendChild(row(o.p, o.v + '%', '+' + o.p.qpts)));
            show(ctx, el('div', 'pn-truth', 'منو لوّن أكثر؟ 🎨'), rows);
            ctx.sfx.correct();
            await ctx.sleep(4200);
          }
          if (ctx.alive()) ctx.end();
        },
        stop() { cancelAnimationFrame(raf); },
        view(p) {
          if (S.ph === 'go' || S.ph === 'ready') return { v: 'zones', ph: S.ph };
          if (S.ph === 'r') return { v: 'wait', text: `لوّنت ${p.qpts / 5}% من الساحة 🎨`, g: p.g };
          return { v: 'wait', text: 'استعدوا… 🎨', g: p.g };
        },
        onMsg(p, m) {
          const c = S.men.find(x => x.p === p);
          if (!c) return;
          if (m.a === 'joy') {
            let x = +m.x || 0, y = +m.y || 0; const d = Math.hypot(x, y);
            if (d > 1) { x /= d; y /= d; }
            c.jx = x; c.jy = y;
          } else if (m.a === 'boost' && S.ph === 'go' && performance.now() - c.boostAt > 2500) { c.boostAt = performance.now(); ctx.sfx.pass(); }
        },
      };
      return run;
    },
  };

  // ======================= 🌙 المافيا =======================
  const ROLES = {
    mafia: { name: 'المافيا', icon: '🔪', tip: 'كل ليلة تختار ضحية. لا تخليهم يكشفونك!' },
    doctor: { name: 'الطبيب', icon: '💉', tip: 'كل ليلة تحمي واحد (مو نفس الشخص ليلتين ورا بعض)' },
    cop: { name: 'المحقق', icon: '🔎', tip: 'كل ليلة تكشف واحد: مافيا لو لا' },
    citizen: { name: 'مواطن', icon: '🙂', tip: 'ناقش وصوّت صح حتى تطلعون المافيا' },
  };
  G.mafia = {
    id: 'mafia', name: 'المافيا', icon: '🌙', min: 5,
    rules: 'كل واحد دوره سري بموبايله. بالليل المافيا تختار ضحية، وبالنهار تتناقشون وتصوّتون منو يطلع. تفوز المدينة إذا طلّعت كل المافيا',
    create(ctx) {
      const NIGHT = 40000, TALK = 120000, VOTE = 40000;
      const S = { day: 0, ph: 'intro', role: new Map(), dead: new Set(), seen: new Set(), act: new Map(), votes: new Map(), saved: null, known: new Map(), news: '', win: null, end: 0, dur: 1 };
      let ui = null;
      const R = p => S.role.get(p.pid);
      const living = () => run.players.filter(p => !S.dead.has(p.pid));
      const byId = id => run.players.find(p => p.pid === id);
      const mafia = () => living().filter(p => R(p) === 'mafia');
      function people(state) {
        const list = el('div', 'pi-list');
        run.players.forEach(p => {
          const out = S.dead.has(p.pid), d = el('div', 'pi-p' + (out ? ' done' : ''));
          d.style.setProperty('--pc', p.color);
          d.append(el('span', 'av', out ? '👻' : p.av), el('span', 'nm', p.name), el('span', 'st', out ? 'طلع' : state ? state(p) : ''));
          list.appendChild(d);
        });
        return list;
      }
      // الأكثر أصوات. التعادل = null
      function top(votes, tieRandom) {
        const c = new Map(); votes.forEach(v => c.set(v, (c.get(v) || 0) + 1));
        const max = Math.max(0, ...c.values()), w = [...c.keys()].filter(k => c.get(k) === max);
        return !max ? null : w.length === 1 || tieRandom ? pick(w) : null;
      }
      function over() {
        const m = mafia().length, o = living().length - m;
        S.win = !m ? 'city' : m >= o ? 'mafia' : null;
        return !!S.win;
      }
      const run = {
        get _S() { return S; },
        async start() {
          const n = run.players.length, bad = n >= 11 ? 3 : n >= 7 ? 2 : 1;
          const deal = shuffle([...Array(bad).fill('mafia'), 'doctor', 'cop', ...Array(n - bad - 2).fill('citizen')]);
          run.players.forEach((p, i) => S.role.set(p.pid, deal[i]));
          ui = clock(ctx, S, left => {
            const s = Math.ceil(left / 1000);
            if (S.ph === 'night') return `🌙 الكل يختار من موبايله… ${s}`;
            if (S.ph === 'talk') return `⏱ ${s} — جاهزين للتصويت: ${chips(living().filter(p => S.ready.has(p.pid))) || '…'}`;
            if (S.ph === 'vote') return 'صوّتوا: ' + (chips(living().filter(p => S.votes.has(p.pid))) || '…');
            return '';
          });
          S.ph = 'role'; timed(S, 45000);
          ctx.info(`${n} لاعبين — ${bad} مافيا`);
          show(ctx, el('div', 'pw-emoji', '🤫'), el('div', 'pt-q', 'شوفوا دوركم بموبايلاتكم بالسر'), people(), bar());
          ctx.push();
          await ctx.wait(45000, () => online(run.players).every(p => S.seen.has(p.pid)));
          for (S.day = 1; ctx.alive() && S.day <= 12; S.day++) {
            // الليل
            S.ph = 'night'; S.act = new Map(); timed(S, NIGHT);
            ctx.stage.classList.add('night'); ctx.info(`🌙 الليلة ${S.day}`);
            show(ctx, el('div', 'pw-emoji', '🌙'), el('div', 'pt-q', 'نامت المدينة… كل واحد يباوع بموبايله وما يحچي'), people(), bar(), el('div', 'pq-ans'));
            ctx.push(); ctx.sfx.skip();
            const t0 = performance.now();
            await ctx.wait(NIGHT, () => performance.now() - t0 > 6000 && online(living()).every(p => S.act.has(p.pid)));
            if (!ctx.alive()) return;
            const hit = top(mafia().map(p => S.act.get(p.pid)).filter(Boolean), true);
            const doc = living().find(p => R(p) === 'doctor'), save = doc ? S.act.get(doc.pid) || null : null;
            S.saved = save;
            // النهار
            ctx.stage.classList.remove('night');
            const victim = hit && hit !== save ? byId(hit) : null;
            if (victim) { S.dead.add(victim.pid); S.news = `☠️ ${victim.av} ${victim.name} طلع بالليل — چان ${ROLES[R(victim)].name} ${ROLES[R(victim)].icon}`; }
            else S.news = hit ? '💉 المافيا هجمت، بس الطبيب أنقذ الضحية!' : '😴 مرّت الليلة بهدوء، محد طلع';
            S.ph = 'news'; S.end = 0; ctx.info(`☀️ اليوم ${S.day}`);
            show(ctx, el('div', 'pw-emoji', '☀️'), el('div', 'pt-q', S.news), people());
            victim ? ctx.sfx.buzzer() : ctx.sfx.correct();
            ctx.push();
            await ctx.sleep(5000);
            if (!ctx.alive()) return;
            if (over()) break;
            S.ph = 'talk'; S.ready = new Set(); timed(S, TALK);
            show(ctx, el('div', 'pt-q', '🗣️ تناقشوا: منو المافيا؟'), el('div', 'pl-legend', S.news), people(), bar(), el('div', 'pq-ans'));
            ctx.push(); ctx.sfx.pass();
            await ctx.wait(TALK, () => online(living()).filter(p => S.ready.has(p.pid)).length > online(living()).length / 2);
            if (!ctx.alive()) return;
            S.ph = 'vote'; S.votes = new Map(); timed(S, VOTE);
            show(ctx, el('div', 'pt-q', '🗳️ صوّتوا منو يطلع!'), people(), bar(), el('div', 'pq-ans'));
            ctx.push(); ctx.sfx.bonus();
            await ctx.wait(VOTE, () => online(living()).every(p => S.votes.has(p.pid)));
            if (!ctx.alive()) return;
            const id = top([...S.votes.values()]), out = id && id !== 'skip' ? byId(id) : null;
            const rows = el('div', 'pw-bars');
            living().forEach(p => {
              const vs = living().filter(v => S.votes.get(v.pid) === p.pid);
              if (vs.length) rows.appendChild(row(p, chips(vs), String(vs.length)));
            });
            if (out) S.dead.add(out.pid);
            S.news = out ? `${out.av} ${out.name} طلع — چان ${ROLES[R(out)].name} ${ROLES[R(out)].icon}` : '🤝 ماكو أغلبية، محد طلع اليوم';
            S.ph = 'news'; S.end = 0;
            show(ctx, el('div', 'pt-q', S.news), rows);
            out && R(out) === 'mafia' ? ctx.sfx.correct() : ctx.sfx.skip();
            ctx.push();
            await ctx.sleep(6000);
            if (!ctx.alive()) return;
            if (over()) break;
          }
          if (!ctx.alive()) return;
          const win = S.win || 'mafia';
          S.win = win; S.ph = 'over';
          run.players.forEach(p => { const m = R(p) === 'mafia'; p.g += (m === (win === 'mafia') ? 100 : 0) + (S.dead.has(p.pid) ? 0 : 20); });
          const rows = el('div', 'pw-bars two');
          run.players.forEach(p => rows.appendChild(row(p, `${ROLES[R(p)].icon} ${ROLES[R(p)].name}`, '+' + p.g)));
          show(ctx, el('div', 'pn-truth', win === 'city' ? '🎉 فازت المدينة!' : '🔪 فازت المافيا!'), rows);
          ctx.sfx.end(); ctx.push();
          await ctx.sleep(8000);
          if (ctx.alive()) ctx.end();
        },
        stop() { clearInterval(ui); ctx.stage.classList.remove('night'); },
        view(p) {
          const role = R(p);
          if (!role) return { v: 'wait', text: 'استعدوا… 🌙' };
          const mates = role === 'mafia' ? run.players.filter(o => o !== p && R(o) === 'mafia').map(o => o.name) : [];
          const base = { v: 'mafia', ph: S.ph, day: S.day, role, rn: ROLES[role].name, ic: ROLES[role].icon, tip: ROLES[role].tip, mates };
          if (S.ph === 'over') return Object.assign(base, { won: (role === 'mafia') === (S.win === 'mafia'), g: p.g });
          if (S.ph === 'role') return Object.assign(base, { seen: S.seen.has(p.pid) });
          if (S.dead.has(p.pid)) return { v: 'mafia', ph: 'dead' };
          const cand = o => ({ pid: o.pid, name: o.name, av: o.av, color: o.color });
          if (S.ph === 'night') {
            const mine = S.act.get(p.pid) || null;
            return Object.assign(base, {
              ask: { mafia: 'اختار الضحية', doctor: 'منو تحمي هالليلة؟', cop: 'منو تكشف؟', citizen: 'منو تشك بيه؟ (بس إلك)' }[role],
              cands: living().filter(o => (role === 'doctor' ? o.pid !== S.saved : o !== p && (role !== 'mafia' || R(o) !== 'mafia'))).map(cand), pick: mine,
              team: role === 'mafia' ? mafia().filter(o => o !== p && S.act.has(o.pid)).map(o => `${o.name} اختار ${byId(S.act.get(o.pid)).name}`) : [],
              found: role === 'cop' && mine ? `${byId(mine).name}: ${R(byId(mine)) === 'mafia' ? 'مافيا! 🔪' : 'مو مافيا ✅'}` : '',
            });
          }
          if (S.ph === 'vote') return Object.assign(base, { cands: living().filter(o => o !== p).map(cand), pick: S.votes.get(p.pid) || null });
          return Object.assign(base, { ready: S.ph === 'talk' && S.ready.has(p.pid), news: S.news, known: (S.known.get(p.pid) || []).join(' • ') });
        },
        onMsg(p, m) {
          if (m.a === 'seen' && S.ph === 'role') { S.seen.add(p.pid); ctx.push(); return; }
          if (S.dead.has(p.pid)) return;
          if (m.a === 'ready' && S.ph === 'talk') { S.ready.add(p.pid); ctx.push(); return; }     // أكثر من النص جاهزين = نبدي التصويت
          if (m.a !== 'pick') return;
          const t = byId(m.pid);
          if (S.ph === 'night') {
            const role = R(p);
            if (!t || S.dead.has(t.pid) || (role !== 'mafia' && S.act.has(p.pid))) return;
            if (role === 'doctor' ? t.pid === S.saved : t === p || (role === 'mafia' && R(t) === 'mafia')) return;
            S.act.set(p.pid, t.pid);       // المافيا تگدر تغيّر رأيها حتى تتفق
            if (role === 'cop') S.known.set(p.pid, (S.known.get(p.pid) || []).concat(`${t.name}: ${R(t) === 'mafia' ? 'مافيا 🔪' : 'مو مافيا ✅'}`));
            ctx.push();
          } else if (S.ph === 'vote' && !S.votes.has(p.pid)) {
            if (m.pid !== 'skip' && (!t || t === p || S.dead.has(t.pid))) return;
            S.votes.set(p.pid, m.pid); ctx.sfx.click(); ctx.push();
          }
        },
      };
      return run;
    },
  };

  // ======================= ⚡ ردة الفعل =======================
  const INKS = [['أحمر', '#ef4444'], ['أزرق', '#3b82f6'], ['أخضر', '#22c55e'], ['أصفر', '#eab308']];
  const ODD = [['😀', '😃'], ['🐶', '🐺'], ['🍎', '🍅'], ['🌕', '🌝'], ['🔵', '🟣'], ['🐵', '🙈'], ['🍊', '🍑'], ['🕐', '🕑'], ['👍', '👎'], ['🐭', '🐹'], ['🌲', '🌳'], ['😺', '😸']];
  const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const TESTS = {
    green: () => ({ k: 'green', title: '🚦 اضغط من يصير أخضر!', hint: 'اللي يستعجل يخسر' }),
    dont: () => ({ k: 'dont', title: '🙅 لا تضغط!', hint: 'مهما صار… لا تلمس الزر' }),
    taps: () => { const n = rint(6, 14); return { k: 'taps', n, title: `👆 دوس ${n} مرات بالضبط`, hint: 'لا أكثر ولا أقل، وبسرعة' }; },
    ink: () => {
      const [w, c] = shuffle(INKS.slice()), useInk = Math.random() < 0.5;
      const opts = shuffle(INKS.slice());
      return { k: 'pick', style: 'color', title: useInk ? '🎨 دوس لون الحبر' : '📖 دوس اللون المكتوب', word: w[0], ink: c[1], opts: opts.map(o => ({ t: o[0], c: o[1] })), right: opts.indexOf(useInk ? c : w) };
    },
    odd: () => { const [a, b] = shuffle(pick(ODD).slice()), i = rint(0, 15); return { k: 'pick', style: 'grid', title: '👀 دوس المختلف', opts: Array.from({ length: 16 }, (x, k) => ({ t: k === i ? b : a })), right: i }; },
    sum: () => {
      const a = rint(4, 19), b = rint(3, 15), r = a + b, opts = shuffle([r, r + rint(1, 3), r - rint(1, 2), r + 10]);
      return { k: 'pick', style: 'num', title: '🧮 دوس الجواب', word: `${a} + ${b}`, opts: opts.map(t => ({ t: String(t) })), right: opts.indexOf(r) };
    },
    big: () => { const s = new Set(); while (s.size < 4) s.add(rint(100, 999)); const o = [...s]; const small = Math.random() < 0.5; return { k: 'pick', style: 'num', title: small ? '🐜 دوس أصغر رقم' : '🐘 دوس أكبر رقم', opts: o.map(t => ({ t: String(t) })), right: o.indexOf(small ? Math.min(...o) : Math.max(...o)) }; },
  };
  G.react = {
    id: 'react', name: 'ردة الفعل', icon: '⚡', min: 1,
    rules: '12 تحدي سريع ورا بعض بموبايلك: اضغط بالأخضر، دوس المختلف، لا تضغط! الأسرع ياخذ أكثر',
    create(ctx) {
      const TOTAL = 12, PTS = [100, 80, 65, 50, 40, 30];
      const S = { n: 0, ph: 'intro', t: null, res: new Map(), end: 0, dur: 1 };
      let ui = null;
      const set = (p, r) => { if (S.res.has(p.pid)) return; S.res.set(p.pid, r); if (r.ok) ctx.sfx.click(); else ctx.sfx.skip(); ctx.push(); };
      const all = () => online(run.players).every(p => S.res.has(p.pid));
      function screen(cls, big) {
        const t = S.t, b = show(ctx, el('div', 'pt-q', t.title), big, bar(), el('div', 'pq-ans'));
        b.classList.add(...('rx ' + cls).trim().split(' '));
      }
      const run = {
        get _S() { return S; },
        async start() {
          ctx.info('التحديات بموبايلاتكم ⚡');
          if (!await countdown(ctx)) return;
          ui = clock(ctx, S, () => chips(run.players.filter(p => S.res.has(p.pid))));
          const kinds = shuffle(['green', 'green', 'dont', 'taps', 'taps', 'ink', 'ink', 'odd', 'odd', 'sum', 'big', pick(['odd', 'ink', 'sum'])]);
          for (S.n = 1; S.n <= TOTAL && ctx.alive(); S.n++) {
            const t = S.t = TESTS[kinds[S.n - 1]]();
            S.res = new Map(); S.ph = 'pre'; S.end = 0;
            ctx.info(`${S.n} من ${TOTAL}`);
            show(ctx, el('div', 'pt-q', t.title), el('div', 'pl-legend', t.hint || 'جاهزين؟'));
            ctx.push(); ctx.sfx.pass();
            await ctx.sleep(1700);
            if (!ctx.alive()) return;
            if (t.k === 'green') {        // أحمر، وبعدها فجأة أخضر
              S.ph = 'red'; screen('red', el('div', 'rx-big', '🛑')); ctx.push();
              await ctx.wait(rint(1500, 5000), all);
              if (!ctx.alive()) return;
            }
            const lim = { green: 2500, dont: 4000, taps: 6000, pick: 7000 }[t.k];
            S.ph = 'go'; timed(S, lim);
            const big = el('div', 'rx-big', t.k === 'green' ? '✅' : t.k === 'dont' ? '🙅' : t.k === 'taps' ? String(t.n) : t.word || '👀');
            if (t.ink) big.style.color = t.ink;
            screen(t.k === 'green' ? 'green' : '', big);
            ctx.push(); if (t.k === 'green') ctx.sfx.bonus();
            await ctx.wait(lim + (t.k === 'dont' ? 0 : 400), t.k === 'dont' ? null : all);
            if (!ctx.alive()) return;
            S.ph = 'r'; S.end = 0;
            if (t.k === 'dont') run.players.forEach(p => { if (p.online && !S.res.has(p.pid)) S.res.set(p.pid, { ok: true, ms: 0 }); });
            const good = run.players.filter(p => (S.res.get(p.pid) || {}).ok).sort((a, b) => S.res.get(a.pid).ms - S.res.get(b.pid).ms);
            run.players.forEach(p => { const i = good.indexOf(p); p.qpts = i < 0 ? 0 : t.k === 'dont' ? 60 : PTS[i] || 20; p.g += p.qpts; });
            const rows = el('div', 'pw-bars' + (run.players.length > 6 ? ' two' : ''));
            good.concat(run.players.filter(p => !good.includes(p))).forEach(p => {
              const r = S.res.get(p.pid);
              rows.appendChild(row(p, !r ? 'ما لحگ 😴' : r.ok ? (t.k === 'dont' ? 'صمد 💪' : (r.ms / 1000).toFixed(2) + ' ثانية') : r.why || 'غلط ✗', p.qpts ? '+' + p.qpts : '0'));
            });
            show(ctx, el('div', 'pt-q small', t.title), rows);
            if (good.length) ctx.sfx.correct(); else ctx.sfx.buzzer();
            ctx.push();
            await ctx.sleep(3000);
            if (!ctx.alive()) return;
            if (S.n % 4 === 0 && S.n < TOTAL && run.players.length > 1) { S.ph = 'board'; board(ctx, run.players); ctx.push(); await ctx.sleep(2200); }
          }
          ctx.end();
        },
        stop() { clearInterval(ui); },
        view(p) {
          const t = S.t, r = S.res.get(p.pid);
          if (S.ph === 'pre') return { v: 'react', ph: 'pre', n: S.n, title: t.title, hint: t.hint || '' };
          if (S.ph === 'red' || S.ph === 'go') return { v: 'react', ph: S.ph, n: S.n, k: t.k, title: t.title, need: t.n, word: t.word, ink: t.ink, style: t.style, opts: t.opts, done: !!r, ok: r ? r.ok : null, why: r ? r.why : null };
          if (S.ph === 'r') return { v: 'react', ph: 'r', n: S.n, ok: !!(r && r.ok), none: !r, pts: p.qpts, ms: r && r.ok && t.k !== 'dont' ? r.ms : 0, g: p.g };
          return { v: 'wait', text: S.ph === 'board' ? 'شوف الترتيب عالتلفزيون 🏆' : 'استعدوا… ⚡', g: p.g };
        },
        onMsg(p, m) {
          if (m.a !== 'hit' || (m.n | 0) !== S.n || S.res.has(p.pid)) return;
          const t = S.t;
          if (S.ph === 'red') { set(p, { ok: false, why: 'استعجلت 🫣' }); return; }
          if (S.ph !== 'go') return;
          // الوقت ينحسب بالموبايل نفسه حتى بطء النت ما يظلم أحد
          const ms = Math.max(60, Math.min(S.dur + 400, +m.ms || S.dur));
          if (t.k === 'green') set(p, m.early ? { ok: false, why: 'استعجلت 🫣' } : { ok: true, ms });
          else if (t.k === 'dont') set(p, { ok: false, why: 'ضغطت! 😂' });
          else if (t.k === 'taps') set(p, m.c === t.n ? { ok: true, ms } : { ok: false, why: `داس ${m.c | 0}` });
          else set(p, m.i === t.right ? { ok: true, ms } : { ok: false });
        },
      };
      return run;
    },
  };
})();
