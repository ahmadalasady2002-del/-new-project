// اتصال شاشة «سهرة الموبايلات» بموبايلات اللاعبين (PeerJS).
// كل موبايل إله رقم ثابت (pid) محفوظ بالجهاز، فإذا انقطع ورجع يرجع لنفس اللاعب.
//   ST.partyHost({ storageKey, onHello(pid, info), onLeave(pid), onMsg(pid, msg), onStatus })
//     → { code, url(page), send(pid, msg), sendAll(msg), online(pid) }
//   ST.partyJoin({ room, hello(), onMsg(msg), onStatus(text, ok) }) → { send(msg) }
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

  function partyHost(opts) {
    const conns = new Map();      // pid → conn
    let peer = null, code = null;
    const status = t => opts.onStatus && opts.onStatus(t);

    function start() {
      if (typeof Peer === 'undefined') { status('offline'); return; }
      code = sessionStorage.getItem(opts.storageKey) || randomCode(4);
      peer = new Peer(PREFIX + 'p-' + code, peerOptions());
      peer.on('open', () => { sessionStorage.setItem(opts.storageKey, code); status('ready'); });
      peer.on('connection', conn => {
        conn.lastSeen = performance.now();
        conn.on('data', msg => {
          conn.lastSeen = performance.now();
          if (!msg || typeof msg !== 'object') return;
          if (msg.cmd === 'ping') return;
          if (msg.cmd === 'hello') {
            if (!msg.pid || typeof msg.pid !== 'string') return;
            const old = conns.get(msg.pid);
            if (old && old !== conn) { old.replaced = true; try { old.close(); } catch (e) { /* ignore */ } }
            conn.pid = msg.pid;
            conns.set(msg.pid, conn);
            opts.onHello(msg.pid, { name: String(msg.name || '').slice(0, 14), av: String(msg.av || '').slice(0, 4) });
            return;
          }
          if (!conn.pid || conns.get(conn.pid) !== conn) return;
          if (msg.cmd === 'bye') { drop(); return; }
          opts.onMsg(conn.pid, msg);
        });
        const drop = () => {
          try { conn.close(); } catch (e) { /* ignore */ }
          if (conn.pid && conns.get(conn.pid) === conn) {
            conns.delete(conn.pid);
            opts.onLeave && opts.onLeave(conn.pid);
          }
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
    setInterval(() => {
      const now = performance.now();
      conns.forEach(c => { if (now - (c.lastSeen || 0) > 12000) c.drop(); });
    }, 2000);

    start();
    const sendTo = (c, msg) => { try { if (c && c.open) c.send(msg); } catch (e) { /* ignore */ } };
    return {
      get code() { return code; },
      url: page => pageUrl(page, code),
      online: pid => conns.has(pid),
      send: (pid, msg) => sendTo(conns.get(pid), msg),
      sendAll: msg => conns.forEach(c => sendTo(c, msg)),
    };
  }

  function partyJoin(opts) {
    let peer, conn, retry;
    const status = (t, ok) => opts.onStatus && opts.onStatus(t, ok);

    function start() {
      if (typeof Peer === 'undefined') { status('ما گدرنا نحمّل الاتصال'); return; }
      peer = new Peer(peerOptions());
      peer.on('open', connect);
      peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 1500));
      peer.on('error', err => {
        status(err.type === 'peer-unavailable' ? 'الشاشة مو موجودة — تأكد من الرمز' : 'مشكلة بالاتصال');
        scheduleRetry();
      });
    }
    function connect() {
      if (conn && conn.open) return;
      status('جاري الاتصال…');
      if (conn) { const old = conn; conn = null; try { old.close(); } catch (e) { /* ignore */ } }
      const c = peer.connect(PREFIX + 'p-' + opts.room, { reliable: true });
      conn = c;
      c.on('open', () => {
        if (c !== conn) return;
        clearTimeout(retry);
        status('متصل', true);
        c.send(Object.assign({ cmd: 'hello' }, opts.hello()));
      });
      c.on('data', msg => { if (c === conn && msg && typeof msg === 'object') opts.onMsg(msg); });
      c.on('close', () => { if (c !== conn) return; status('انقطع الاتصال'); scheduleRetry(); });
      c.on('error', () => { if (c === conn) scheduleRetry(); });
    }
    function scheduleRetry() {
      clearTimeout(retry);
      retry = setTimeout(() => {
        if (!peer || peer.destroyed) return start();
        if (peer.disconnected) peer.reconnect(); else connect();
      }, 2000);
    }
    setInterval(() => { if (conn && conn.open) conn.send({ cmd: 'ping' }); }, 3000);
    window.addEventListener('pagehide', () => { if (conn && conn.open) try { conn.send({ cmd: 'bye' }); } catch (e) { /* ignore */ } });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !(conn && conn.open)) scheduleRetry();
    });
    start();
    return {
      get connected() { return !!(conn && conn.open); },
      send(msg) {
        if (!conn || !conn.open) return false;
        try { conn.send(msg); } catch (e) { return false; }
        return true;
      },
      rehello() { if (conn && conn.open) conn.send(Object.assign({ cmd: 'hello' }, opts.hello())); },
    };
  }

  ST.partyHost = partyHost;
  ST.partyJoin = partyJoin;
})();
