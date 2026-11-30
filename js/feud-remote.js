// «خمّنها»: موبايل الحكم
(function () {
  const $ = s => document.querySelector(s);
  const room = (ST.params.get('room') || '').toLowerCase();
  let state = null;
  let link = null;

  function status(text, ok) {
    $('#r-status').textContent = text;
    $('#r-status').classList.toggle('ok', !!ok);
  }
  function render() {
    FeudRef.render($('#panel'), state, cmd => link && link.send(cmd));
    $('#r-mute').textContent = state && state.muted ? '🔇 صوت التلفزيون (طافي)' : '🔊 صوت التلفزيون';
    document.body.dataset.phase = state ? state.phase : 'none';
  }

  if (!room) {
    status('ما اكو غرفة');
    $('#r-hint').textContent = 'صوّر الـQR اللي على شاشة التلفزيون.';
    render();
    return;
  }
  let lastPhase = null;
  link = ST.joinRoom({
    room,
    onStatus: status,
    onState: st => {
      if (st.phase === 'intro' && lastPhase !== 'intro' && navigator.vibrate) navigator.vibrate([120, 60, 120]);
      lastPhase = st.phase;
      state = st;
      render();
    },
  });
  $('#r-mute').addEventListener('click', () => link.send('mute'));
  $('#r-cancel').addEventListener('click', () => { if (confirm('متأكد تريد تلغي اللعبة؟')) link.send('cancel'); });
  render();
})();
