// «سهرة الموبايلات»: شاشة التلفزيون. اللاعبين يدخلون بالـQR وموبايلاتهم تصير يد تحكم.
(function () {
  const { sfx } = ST;
  const $ = s => document.querySelector(s);
  const GAMES = window.PARTY_GAMES;
  const COLORS = ['#f43f5e', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#06b6d4', '#ec4899', '#84cc16', '#14b8a6', '#e11d48', '#6366f1'];
  const MAX = 12;

  const P = {
    players: [],              // {pid, name, av, color, score (السهرة), g (نقاط اللعبة), online}
    game: 'quiz',
    run: null,                // اللعبة الشغالة
    phase: 'lobby',           // lobby | game | end
    lastView: new Map(),
  };
  window.__PARTY = P;

  // ---------- الاتصال ----------
  const net = ST.partyHost({
    storageKey: 'st-party-room',
    onStatus: s => {
      if (s === 'ready') { renderQr(); $('#join-status').textContent = 'جاهز ✓ — صوّروا الـQR'; }
      else if (s === 'offline') $('#join-status').textContent = 'ما گدرنا نحمّل الاتصال — تأكد من الإنترنت';
      else if (s === 'error') $('#join-status').textContent = 'مشكلة بالاتصال… نحاول مرة ثانية';
    },
    onHello(pid, info) {
      let p = P.players.find(x => x.pid === pid);
      if (!p) {
        if (P.players.length >= MAX) { net.send(pid, { t: 'full' }); return; }
        p = { pid, name: '', av: '🙂', color: COLORS[P.players.length % COLORS.length], score: 0, g: 0, online: true, at: Date.now() };
        P.players.push(p);
        sfx.join();
        toast(`${info.name || 'لاعب'} دخل ${info.av || ''}`);
      }
      p.name = info.name || p.name || 'لاعب ' + (P.players.indexOf(p) + 1);
      p.av = info.av || p.av;
      p.online = true;
      P.lastView.delete(pid);
      renderPlayers();
      if (P.run && P.run.onRejoin) P.run.onRejoin(p);
      push();
    },
    onLeave(pid) {
      const p = P.players.find(x => x.pid === pid);
      if (!p) return;
      p.online = false;
      P.lastView.delete(pid);
      // بالصالة اللي يطلع ينشال من القائمة؛ باللعب يبقى حتى يرجع
      if (P.phase === 'lobby') P.players = P.players.filter(x => x !== p);
      renderPlayers();
      if (P.run && P.run.onLeave) P.run.onLeave(p);
      push();
    },
    onMsg(pid, m) {
      const p = P.players.find(x => x.pid === pid);
      if (!p) return;
      if (m.cmd === 'pick' && isHost(p) && GAMES[m.game] && P.phase === 'lobby') { P.game = m.game; renderGames(); push(); return; }
      if (m.cmd === 'start' && isHost(p)) { startGame(); return; }
      if (m.cmd === 'again' && isHost(p) && P.phase === 'end') { startGame(); return; }
      if (m.cmd === 'lobby' && isHost(p)) { toLobby(); return; }
      if (m.cmd === 'skip' && isHost(p) && P.run && P.run.skip) { P.run.skip(); return; }
      if (m.cmd === 'act' && P.run && P.phase === 'game' && P.run.players.includes(p)) P.run.onMsg(p, m);
    },
  });
  const online = () => P.players.filter(p => p.online);
  const host = () => online()[0] || null;
  const isHost = p => host() === p;

  // كل موبايل ياخذ «شاشته» الخاصة. ما نرسل إلا إذا تغيّرت
  function viewFor(p) {
    if (P.phase === 'lobby' || !P.run) {
      const g = GAMES[P.game];
      return {
        v: 'lobby', host: isHost(p), game: P.game, count: online().length, min: g.min,
        games: isHost(p) ? Object.values(GAMES).map(x => ({ id: x.id, name: x.name, icon: x.icon, min: x.min })) : null,
        color: p.color, name: p.name, av: p.av, score: p.score,
      };
    }
    if (P.phase === 'end') {
      const rank = ranking().indexOf(p) + 1;
      return { v: 'end', host: isHost(p), rank, of: P.run.players.length, g: p.g, color: p.color, name: p.name, av: p.av };
    }
    if (!P.run.players.includes(p)) return { v: 'watch', name: P.run.def.name, color: p.color, av: p.av };
    return Object.assign({ color: p.color, av: p.av, name: p.name, host: isHost(p), title: P.run.def.name }, P.run.view(p));
  }
  function push() {
    P.players.forEach(p => {
      if (!p.online) return;
      const v = viewFor(p);
      const s = JSON.stringify(v);
      if (P.lastView.get(p.pid) === s) return;
      P.lastView.set(p.pid, s);
      net.send(p.pid, { t: 'view', view: v });
    });
  }

  // ---------- الصالة ----------
  function qrSvg(text, cell) {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  }
  function renderQr() {
    if (!net.code) return;
    $('#qr').innerHTML = qrSvg(net.url('play.html'), 8);
    $('#room-code').textContent = net.code.toUpperCase();
  }
  function renderPlayers() {
    const box = $('#p-players');
    const list = P.players;
    $('#p-count').textContent = list.length ? `(${online().length})` : '';
    if (!list.length) { box.innerHTML = '<p class="muted">محد دخل بعد… 👀</p>'; return; }
    box.innerHTML = '';
    list.forEach((p, i) => {
      const d = document.createElement('div');
      d.className = 'p-pl' + (p.online ? '' : ' off');
      d.style.setProperty('--pc', p.color);
      d.innerHTML = '<span class="av"></span><span class="nm"></span><span class="sc"></span>';
      d.querySelector('.av').textContent = p.av;
      d.querySelector('.nm').textContent = p.name + (i === P.players.indexOf(host()) ? ' 👑' : '');
      d.querySelector('.sc').textContent = p.score ? p.score : '';
      box.appendChild(d);
    });
  }
  function renderGames() {
    const box = $('#p-games');
    box.innerHTML = '';
    Object.values(GAMES).forEach(g => {
      const b = document.createElement('button');
      b.className = 'p-game' + (g.id === P.game ? ' on' : '');
      b.innerHTML = '<span class="ic"></span><span class="nm"></span><span class="mn"></span>';
      b.querySelector('.ic').textContent = g.icon;
      b.querySelector('.nm').textContent = g.name;
      b.querySelector('.mn').textContent = g.min > 1 ? `${g.min}+ لاعبين` : 'من لاعب واحد';
      b.addEventListener('click', () => { sfx.click(); P.game = g.id; renderGames(); push(); });
      box.appendChild(b);
    });
    $('#p-rule').textContent = GAMES[P.game].rules;
  }
  $('#btn-play').addEventListener('click', () => { sfx.unlock(); startGame(); });

  // ---------- اللعب ----------
  let runToken = 0;
  function startGame() {
    const g = GAMES[P.game];
    const players = online();
    if (players.length < g.min) { toast(`«${g.name}» تحتاج ${g.min} لاعبين على الأقل`); return; }
    sfx.unlock(); sfx.click();
    const tok = ++runToken;
    P.players.forEach(p => { p.g = 0; });
    $('#overlay').classList.remove('show');
    $('#p-stage').innerHTML = '';
    $('#p-stage').className = 'p-stage g-' + g.id;
    $('#p-title').textContent = `${g.icon} ${g.name}`;
    $('#p-info').textContent = '';
    show('p-game');
    P.phase = 'game';
    const ctx = {
      stage: $('#p-stage'),
      alive: () => tok === runToken && P.phase === 'game',
      push, toast, sfx,
      info: t => { $('#p-info').textContent = t; },
      count: n => countdownText(n),
      sleep: ms => new Promise(r => setTimeout(r, ms)),
      wait: async (ms, until) => {        // ننتظر لحد ما يخلص الوقت أو يتحقق شرط
        const end = performance.now() + ms;
        while (tok === runToken && P.phase === 'game' && performance.now() < end) {
          if (until && until()) return true;
          await new Promise(r => setTimeout(r, 100));
        }
        return !!(until && until());
      },
      end: () => { if (tok === runToken) endGame(); },
      players,
      host,
    };
    P.run = Object.assign(g.create(ctx), { def: g, players });   // نفس الكائن حتى اللعبة تشوف run.players
    P.lastView.clear();
    push();
    P.run.start().catch(e => { console.error(e); if (tok === runToken) endGame(); });
  }
  function ranking() { return P.run ? P.run.players.slice().sort((a, b) => b.g - a.g) : []; }
  function endGame() {
    if (P.phase !== 'game') return;
    if (P.run && P.run.stop) P.run.stop();
    P.phase = 'end';
    const r = ranking();
    r.forEach(p => { p.score += p.g; });
    $('#ov-title').textContent = r.length > 1 && r[0].g === r[1].g ? 'تعادل! 🤝' : `${r[0] ? r[0].av + ' ' + r[0].name : ''} فاز! 👑`;
    const pod = $('#ov-podium');
    pod.innerHTML = '';
    r.forEach((p, i) => {
      const d = document.createElement('div');
      d.className = 'p-rank';
      d.style.setProperty('--pc', p.color);
      d.innerHTML = '<span class="n"></span><span class="av"></span><span class="nm"></span><b></b>';
      d.querySelector('.n').textContent = ['🥇', '🥈', '🥉'][i] || i + 1;
      d.querySelector('.av').textContent = p.av;
      d.querySelector('.nm').textContent = p.name;
      d.querySelector('b').textContent = p.g;
      pod.appendChild(d);
    });
    $('#ov-note').textContent = 'المضيف 👑 يگدر يعيدها أو يختار لعبة ثانية من موبايله';
    const acts = $('#ov-actions');
    acts.innerHTML = '';
    const again = Object.assign(document.createElement('button'), { className: 'btn primary', textContent: 'نعيدها 🔁' });
    again.addEventListener('click', startGame);
    const lobby = Object.assign(document.createElement('button'), { className: 'btn ghost', textContent: 'لعبة ثانية' });
    lobby.addEventListener('click', toLobby);
    acts.append(again, lobby);
    $('#overlay').classList.add('show');
    sfx.end(); sfx.applause && sfx.applause(2.5);
    renderPlayers();
    push();
  }
  function toLobby() {
    runToken++;
    if (P.run && P.run.stop) P.run.stop();
    P.run = null;
    P.phase = 'lobby';
    P.players = P.players.filter(p => p.online);
    $('#overlay').classList.remove('show');
    countdownText('');
    show('p-lobby');
    renderPlayers(); renderGames();
    push();
  }
  $('#btn-stop').addEventListener('click', () => { if (confirm('ننهي هاللعبة ونرجع للصالة؟')) { sfx.click(); toLobby(); } });

  function countdownText(n) {
    const c = $('#p-countdown');
    c.textContent = n;
    c.classList.remove('pop'); void c.offsetWidth; if (n !== '') c.classList.add('pop');
  }
  function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }
  function setMuteIcon() { $('#btn-mute').textContent = sfx.muted ? '🔇' : '🔊'; }
  setMuteIcon();
  $('#btn-mute').addEventListener('click', () => { sfx.unlock(); sfx.setMuted(!sfx.muted); setMuteIcon(); });

  renderGames();
  renderPlayers();
})();
