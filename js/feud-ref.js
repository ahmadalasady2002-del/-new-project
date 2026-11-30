// لوحة الحكم بـ«خمّنها»: تنعرض بموبايل الحكم، أو بالشاشة نفسها إذا ماكو حكم.
// FeudRef.render(box, state, send, { compact })
(function () {
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(cls, text, fn) {
    const b = el('button', 'fr-btn ' + cls, text);
    b.addEventListener('click', fn);
    return b;
  }

  function render(box, st, send) {
    box.innerHTML = '';
    if (!st || st.phase === 'setup') {
      box.appendChild(el('p', 'fr-muted', 'الشاشة دتتجهز… اختاروا التصنيفات والفرق بالتلفزيون.'));
      return;
    }
    const team = st.teams[st.turn];
    const head = el('div', 'fr-head');
    head.appendChild(el('span', 'fr-chip', `سؤال ${st.qNum} من ${st.qTotal} · ${st.cat || ''}`));
    if (st.phase === 'answer' && team) {
      head.appendChild(el('span', 'fr-turn', `دور: ${team.name}` + (st.left != null ? ` · ⏱️ ${st.left}` : '')));
    }
    box.appendChild(head);
    if (st.q) box.appendChild(el('div', 'fr-q', st.q));
    if (st.phase === 'qEnd') box.appendChild(btn('go', st.qNum >= st.qTotal ? '🏆 النتيجة' : '▶ السؤال الجاي', () => send('next')));

    if (st.phase === 'intro') {
      box.appendChild(el('p', 'fr-muted', 'إقرا السؤال للفرق، وبعدها دوس ابدأ.'));
      box.appendChild(btn('go', '▶ ابدأ السؤال', () => send('start')));
    }

    if (st.phase === 'answer' || st.phase === 'qEnd') {
      const live = st.phase === 'answer' && !st.paused && !st.busy;
      // أكثر زر ينداس (غلط) فوگ، قبل الأجوبة
      if (st.phase === 'answer') {
        const row = el('div', 'fr-row');
        const w = btn('wrong', '❌ غلط', () => send('wrong'));
        const x = btn('extra', `✓ صح بس مو باللستة +${st.extraPts}`, () => send('extra'));
        w.disabled = x.disabled = !live;
        row.append(w, x);
        box.appendChild(row);
      }
      const list = el('div', 'fr-list');
      st.answers.forEach((a, i) => {
        const b = btn('ans' + (a.rev ? ' done' : ''), '', () => send({ cmd: 'hit', i }));
        b.appendChild(el('span', 'n', i + 1));
        b.appendChild(el('span', 't', a.a));
        b.appendChild(el('span', 'p', a.pts));
        if (a.by != null && st.teams[a.by]) b.appendChild(el('span', 'by', st.teams[a.by].name));
        b.disabled = a.rev || !live;
        list.appendChild(b);
      });
      box.appendChild(list);
      box.appendChild(el('div', 'fr-sub', '💣 فخاخ (تخصم نقاط):'));
      const traps = el('div', 'fr-traps');
      st.traps.forEach((t, i) => {
        const b = btn('trap' + (t.hit ? ' done' : ''), '💣 ' + t.a, () => send({ cmd: 'trap', i }));
        b.disabled = t.hit || !live;
        traps.appendChild(b);
      });
      box.appendChild(traps);

    }

    if (st.phase === 'gameEnd') {
      const w = st.winners && st.winners.map(i => st.teams[i].name).join(' و ');
      box.appendChild(el('div', 'fr-q', w ? `🏆 الفايز: ${w}` : 'انتهت اللعبة'));
      if (st.punish) {
        box.appendChild(el('div', 'fr-sub', st.punish.chosen == null ? `😈 عقوبة ${st.punish.name} — خلّيهم يختارون:` : `😈 عقوبة ${st.punish.name}:`));
        st.punish.options.forEach((o, i) => {
          if (st.punish.chosen != null && st.punish.chosen !== i) return;
          box.appendChild(btn('pun' + (st.punish.chosen === i ? ' chosen' : ''), o, () => send({ cmd: 'punish', i })));
        });
        if (st.punish.chosen == null) box.appendChild(btn('ghost', '🔄 غيّرهن', () => send('punishReroll')));
      }
      box.appendChild(btn('go', '🔁 لعبة جديدة', () => send('newGame')));
    }

    // نقاط الفرق
    const teams = el('div', 'fr-teams');
    st.teams.forEach((t, i) => {
      const c = el('div', 'fr-team c' + i + (i === st.turn && st.phase === 'answer' ? ' active' : '') + (t.out ? ' out' : ''));
      c.appendChild(el('span', 'nm', t.name));
      c.appendChild(el('b', 'sc', t.score));
      c.appendChild(el('span', 'st', '❌'.repeat(t.strikes) + '▫️'.repeat(Math.max(0, st.maxStrikes - t.strikes))));
      teams.appendChild(c);
    });
    box.appendChild(teams);
    if (st.phase === 'answer' || st.phase === 'intro') {
      box.appendChild(btn('ghost', st.paused ? '▶ كمّل' : '⏸ إيقاف مؤقت', () => send('pause')));
    }
  }

  window.FeudRef = { render };
})();
