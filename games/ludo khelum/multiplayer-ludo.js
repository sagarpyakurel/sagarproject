/* Ludo Khelum online rooms - host-authoritative over PeerJS/WebRTC (same approach as Rocket Drift).
   The HOST owns the rules engine, the dice and all validation. Guests send requests and render snapshots.
   Swapping this transport for a WebSocket server would make it fully server-authoritative - the game logic is unchanged. */
window.LudoMP = (function () {
  'use strict';
  const COLORS = ['red', 'green', 'yellow', 'blue'];
  const st = {
    mode: 'idle', code: null, peer: null, conns: new Map(), hostConn: null,
    myColor: 'red', seats: {},
    onAction: null, onSnapshot: null, onEvent: null, onLobby: null,
  };

  const peerId = (code) => 'lud-' + code;
  const genCode = () => String(1000 + Math.floor(Math.random() * 9000));

  function info() { return { mode: st.mode, code: st.code, myColor: st.myColor, seats: Object.assign({}, st.seats) }; }
  function pushLobby() { if (st.onLobby) st.onLobby(info()); }

  function host(cb) {
    clean();
    const code = genCode();
    const peer = new Peer(peerId(code));
    st.peer = peer;
    peer.on('open', () => {
      st.mode = 'hosting'; st.code = code; st.myColor = 'red'; st.seats = { red: 'host' };
      pushLobby(); cb(null, code);
    });
    peer.on('error', (e) => cb(e));
    peer.on('connection', (conn) => {
      conn.on('open', () => {
        const taken = new Set(Object.keys(st.seats));
        const color = COLORS.find((c) => !taken.has(c));
        if (!color) { conn.send({ type: 'full' }); setTimeout(() => conn.close(), 300); return; }
        st.seats[color] = conn.peer;
        st.conns.set(conn.peer, conn);
        conn.send({ type: 'welcome', color, seats: st.seats });
        broadcastLobby();
      });
      conn.on('data', (msg) => {
        if (!msg || !msg.type) return;
        const color = Object.keys(st.seats).find((c) => st.seats[c] === conn.peer);
        if (!color) return;
        if (msg.type === 'action' && st.onAction) st.onAction(msg.kind, msg.tokenId, color);
      });
      conn.on('close', () => {
        st.conns.delete(conn.peer);
        Object.keys(st.seats).forEach((c) => { if (st.seats[c] === conn.peer) delete st.seats[c]; });
        pushLobby();
      });
    });
  }

  function join(code, cb) {
    clean();
    const peer = new Peer();
    st.peer = peer;
    peer.on('open', () => {
      const conn = peer.connect(peerId(code), { reliable: true });
      st.hostConn = conn;
      conn.on('open', () => { st.mode = 'guest'; st.code = code; cb(null); });
      conn.on('data', (msg) => {
        if (!msg || !msg.type) return;
        if (msg.type === 'welcome') { st.myColor = msg.color; st.seats = msg.seats || {}; pushLobby(); }
        else if (msg.type === 'lobby') { st.seats = msg.seats || {}; pushLobby(); }
        else if (msg.type === 'state' && st.onSnapshot) st.onSnapshot(msg.snap);
        else if (msg.type === 'event' && st.onEvent) st.onEvent(msg.ev);
        else if (msg.type === 'full') cb(new Error('Room is full'));
      });
      conn.on('close', () => { st.mode = 'idle'; pushLobby(); });
      conn.on('error', (e) => cb(e));
    });
    peer.on('error', (e) => cb(e));
  }

  function broadcast(msg) { st.conns.forEach((c) => { try { c.send(msg); } catch (e) {} }); }
  function broadcastState(snap) { broadcast({ type: 'state', snap }); }
  function broadcastEvent(ev) { broadcast({ type: 'event', ev }); if (st.onEvent) st.onEvent(ev); }
  function broadcastLobby() { broadcast({ type: 'lobby', seats: st.seats }); pushLobby(); }
  function requestAction(kind, tokenId) { if (st.mode === 'guest' && st.hostConn) st.hostConn.send({ type: 'action', kind, tokenId }); }

  function clean() {
    try { if (st.peer) st.peer.destroy(); } catch (e) {}
    st.mode = 'idle'; st.code = null; st.peer = null; st.conns = new Map(); st.hostConn = null; st.seats = {};
  }
  function leave() { clean(); pushLobby(); }

  return {
    host, join, leave, broadcastState, broadcastEvent, broadcastLobby, requestAction, info,
    isHost: () => st.mode === 'hosting',
    isGuest: () => st.mode === 'guest',
    active: () => st.mode !== 'idle',
    myColor: () => st.myColor,
    set onAction(fn) { st.onAction = fn; },
    set onSnapshot(fn) { st.onSnapshot = fn; },
    set onEvent(fn) { st.onEvent = fn; },
    set onLobby(fn) { st.onLobby = fn; },
  };
})();
