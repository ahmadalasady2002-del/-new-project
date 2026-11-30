// اتصال الشاشة بموبايل الحكم (PeerJS). يستعمله «خمّنها».
//   ST.hostRoom({ storageKey, onCommand, onJoin, onLeave, onStatus }) → { url(page), code, broadcast(state), count() }
//   ST.joinRoom({ room, onState, onStatus }) → { send(cmd) }
(function () {
  const { PREFIX, peerOptions, peerQuery, randomCode } = ST;

  function pageUrl(page, code) {
    let base = location.origin + location.pathname;
    if (!/\/$|\.html?$/.test(base)) base += '/';
    const u = new URL(page, base);
    const q = peerQuery();
    q.set('room', code);
    u.search = q.toString();
    return u.toString();
  }

  function hostRoom(opts) {
    const refs = new Set();
    let peer = null, code = null, last = null;
    const status = t => opts.onStatus && opts.onStatus(t);

    function start() {
      if (typeof Peer === 'undefined') { status('offline'); return; }
      code = sessionStorage.getItem(opts.storageKey) || randomCode();
      peer = new Peer(PREFIX + code, peerOptions());
      peer.on('open', () => { sessionStorage.setItem(opts.storageKey, code); status('ready'); });
      peer.on('connection', conn => {
        conn.on('open', () => {
          conn.lastSeen = performance.now();
          refs.add(conn);
          if (last) try { conn.send(last); } catch (e) { /* ignore */ }
          opts.onJoin && opts.onJoin();
        });
        conn.on('data', msg => {
          conn.lastSeen = performance.now();
          if (!msg || typeof msg !== 'object') return;
          if (msg.cmd === 'hello') { if (last) conn.send(last); return; }
          if (msg.cmd === 'ping') return;
          if (msg.cmd === 'bye') { drop(); return; }
          opts.onCommand(msg);
        });
        const drop = () => {
          try { conn.close(); } catch (e) { /* ignore */ }
          if (!refs.delete(conn)) return;
          opts.onLeave && opts.onLeave(refs.size);
        };
        conn.drop = drop;
        conn.on('close', drop);
        conn.on('error', drop);
      });
      peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 2000));
      peer.on('error', err => {
        if (err.type === 'unavailable-id') {
          sessionStorage.removeItem(opts.storageKey);
          peer.destroy();
          start();
        } else if (/network|server-error|socket-error/.test(err.type)) status('error');
      });
    }
    // الموبايل يرسل نبضة كل 3 ثواني؛ 10 ثواني بدونها = الحكم طلع
    setInterval(() => {
      const now = performance.now();
      refs.forEach(c => { if (now - (c.lastSeen || 0) > 10000) c.drop(); });
    }, 2000);

    start();
    return {
      get code() { return code; },
      url: page => pageUrl(page, code),
      count: () => refs.size,
      broadcast(state) {
        last = state;
        refs.forEach(c => { try { c.open && c.send(state); } catch (e) { /* ignore */ } });
      },
    };
  }

  function joinRoom(opts) {
    let peer, conn, retry;
    const status = (t, ok) => opts.onStatus && opts.onStatus(t, ok);

    function start() {
      if (typeof Peer === 'undefined') { status('ما گدرنا نحمّل الاتصال'); return; }
      peer = new Peer(peerOptions());
      peer.on('open', connect);
      peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 1500));
      peer.on('error', err => {
        status(err.type === 'peer-unavailable' ? 'الشاشة مو موجودة' : 'مشكلة بالاتصال');
        scheduleRetry();
      });
    }
    function connect() {
      if (conn && conn.open) return;
      status('جاري الاتصال…');
      if (conn) { const old = conn; conn = null; try { old.close(); } catch (e) { /* ignore */ } }
      const c = peer.connect(PREFIX + opts.room, { reliable: true });
      conn = c;
      c.on('open', () => { if (c !== conn) return; clearTimeout(retry); status('متصل', true); c.send({ cmd: 'hello' }); });
      c.on('data', msg => { if (c === conn && msg && msg.type === 'state') opts.onState(msg); });
      c.on('close', () => { if (c !== conn) return; status('انقطع الاتصال'); scheduleRetry(); });
      c.on('error', () => { if (c === conn) scheduleRetry(); });
    }
    function scheduleRetry() {
      clearTimeout(retry);
      retry = setTimeout(() => {
        if (!peer || peer.destroyed) return start();
        if (peer.disconnected) peer.reconnect(); else connect();
      }, 2500);
    }
    setInterval(() => { if (conn && conn.open) conn.send({ cmd: 'ping' }); }, 3000);
    window.addEventListener('pagehide', () => { if (conn && conn.open) try { conn.send({ cmd: 'bye' }); } catch (e) { /* ignore */ } });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !(conn && conn.open)) scheduleRetry();
    });
    start();
    return {
      send(cmd) {
        if (!conn || !conn.open) { status('مو متصل'); scheduleRetry(); return false; }
        conn.send(typeof cmd === 'string' ? { cmd } : cmd);
        if (navigator.vibrate) navigator.vibrate(30);
        return true;
      },
    };
  }

  ST.hostRoom = hostRoom;
  ST.joinRoom = joinRoom;
})();
