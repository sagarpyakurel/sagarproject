/* Rocket Drift — multiplayer (2-3 players, PeerJS/WebRTC).
   Loaded after game.js. All game globals (state, playerDist, resetRace, ...)
   are shared lexical bindings from game.js and are used directly here.
   Single-player never touches this file's logic unless a room is created/joined. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const SEAT_COLORS = ['#ff5030', '#2f7de1', '#f4d03f', '#28b463', '#af7ac5', '#f39c12']; // seats 1-6: red, blue, yellow, green, purple, orange
  const STATE_HZ_MS = 1000 / 15;
  const INTERP_DELAY = 0.16; // seconds of snapshot buffering for remote cars (was 0.1: buffer starved too often, forcing extrapolation snaps)
  const LOAD_TIMEOUT_MS = 20000;
  const LEAVE_AFTER_MS = 5000;
  const MAX_PLAYERS = 6; // internal seat cap (no size picker: room opens instantly, anyone with the code may join until the window closes)
  const JOIN_WINDOW_MS = 100000; // 100 seconds to join a created room; captain may start any time with 2+ seated

  function genCode() {
    return String(Math.floor(Math.random() * 10000)).padStart(4, '0'); // short numeric code, shown big in the lobby (2 digits would cap the whole PeerJS broker at 100 concurrent rooms)
  }
  function nowRaw() { return performance.now(); }

  // ---------- Transport (PeerJS in production; factory can be overridden in tests) ----------
  function makePeerJsTransport() {
    const T = {
      peer: null, conns: new Map(), handlers: {},
      on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); return this; },
      emit(ev, ...a) { (this.handlers[ev] || []).forEach((f) => { try { f(...a); } catch (e) { console.error(e); } }); },
      _waitOpen(id) {
        return new Promise((res, rej) => {
          const to = setTimeout(() => rej(new Error('timeout')), 10000);
          this.peer.on('open', (got) => { if (!id || got === id) { clearTimeout(to); res(got); } });
          this.peer.on('error', (e) => { clearTimeout(to); rej(e); });
        });
      },
      async create(code) {
        this.peer = new Peer(code, { debug: 0 });
        await this._waitOpen(code);
        this.peer.on('connection', (c) => this._add(c));
        this.peer.on('disconnected', () => this.emit('peerError', 'disconnected'));
      },
      async join(code) {
        this.peer = new Peer({ debug: 0 });
        await this._waitOpen(null);
        const c = this.peer.connect(code, { reliable: true });
        this._add(c);
        await new Promise((res, rej) => {
          const to = setTimeout(() => rej(new Error('timeout')), 10000);
          c.on('open', () => { clearTimeout(to); res(); });
          c.on('error', (e) => { clearTimeout(to); rej(e); });
        });
        this.peer.on('connection', (cc) => this._add(cc));
        this.peer.on('disconnected', () => this.emit('peerError', 'disconnected'));
      },
      _add(c) {
        if (this.conns.has(c.peer)) { try { c.close(); } catch (e) {} return; }
        this.conns.set(c.peer, c);
        c.on('open', () => this.emit('open', c.peer));
        c.on('data', (d) => this.emit('data', c.peer, d));
        c.on('close', () => { this.conns.delete(c.peer); this.emit('close', c.peer); });
        c.on('error', () => {});
      },
      connectTo(id) {
        if (!this.peer || this.conns.has(id) || id === this.peer.id) return;
        try { this.peer.connect(id, { reliable: true }); } catch (e) { /* ignore */ }
      },
      sendTo(id, msg) { const c = this.conns.get(id); if (c && c.open) c.send(msg); },
      broadcast(msg, except) { this.conns.forEach((c, id) => { if (id !== except && c.open) c.send(msg); }); },
      destroy() {
        this.conns.forEach((c) => { try { c.close(); } catch (e) {} });
        this.conns.clear();
        if (this.peer) { try { this.peer.destroy(); } catch (e) {} this.peer = null; }
      }
    };
    return T;
  }
  const makeTransport = () => (window.MPTransportFactory ? window.MPTransportFactory() : makePeerJsTransport());

  // ---------- Multiplayer state ----------
  let phase = 'idle'; // idle|creating|joining|lobby|loading|readywait|countdown|racing|finished
  let transport = null;
  let isCaptain = false;
  let captainPeerId = '';
  let mySeat = -1;
  let roomSize = 0;
  let roomCode = '';
  let seats = []; // {seat, peerId, name, ready, loaded, left}
  const peers = new Map(); // peerId -> {seat, name, buffer:[], lastSeen, lastSnap, left, finished, finishAt}
  const readySet = new Set();
  const loadedSet = new Set();
  let myReady = false;
  let allLoadedFlag = false;
  let envIndex = -1;
  let clockOffset = 0;
  let bestRtt = Infinity; // lowest round-trip seen: the least path-asymmetry error for the clock offset
  let pongCount = 0;
  let joinDeadline = 0; // captain-clock ms when the 100s join window closes (0 = none)
  let pingTimer = null;
  let stateTimer = 0;
  let hitSeq = 0;
  const processedHits = new Set();
  let goAtSynced = 0;
  let countdownShown = -1;
  let finishSent = false;
  let finalSent = false;
  let loadDeadline = 0;
  let prevLocalAirborne = false;

  function nowSynced() { return nowRaw() + (isCaptain ? 0 : clockOffset); }
  function myName() { return (typeof racerName !== 'undefined' && racerName) ? racerName : 'Racer'; }
  function seatOfPeer(peerId) { const s = seats.find((x) => x.peerId === peerId); return s ? s.seat : -1; }
  function peerOfSeat(seat) { const s = seats.find((x) => x.seat === seat); return s ? s.peerId : null; }
  function meId() { return transport && transport.peer ? transport.peer.id : ''; }
  function seatsView() {
    return seats.slice().sort((a, b) => a.seat - b.seat).map((s) => ({
      seat: s.seat, peerId: s.peerId, name: s.name,
      ready: readySet.has(s.peerId), loaded: loadedSet.has(s.peerId), left: !!s.left
    }));
  }
  function registerPeer(peerId, info) {
    let p = peers.get(peerId);
    if (!p) { p = { peerId, seat: -1, name: '', buffer: [], lastSeen: nowRaw(), lastSnap: null, left: false, finished: false, finishAt: 0, approach: null, hitCd: 0, prevLanePos: null, ghostOn: false }; peers.set(peerId, p); }
    if (info && info.seat != null) p.seat = info.seat;
    if (info && info.name) p.name = info.name;
    p.lastSeen = nowRaw();
    return p;
  }

  // ---------- UI helpers ----------
  function show(el) { if (el) el.classList.remove('hidden'); }
  function hide(el) { if (el) el.classList.add('hidden'); }
  function hideAllMpPanels() { hide($('mpLobby')); hide($('mpJoin')); hide($('mpPauseMenu')); hide($('mainMenu')); hide($('howTo')); hide($('levelSelect')); hide($('endMenu')); hide($('pauseMenu')); }
  function setStatus(txt) { const el = $('mpLobbyStatus'); if (el) el.textContent = txt; }
  function menuError(txt) { const el = $('mpMenuError'); if (el) el.textContent = txt || ''; const ej = $('mpJoinError'); if (ej && phase !== 'racing') ej.textContent = txt || ''; }

  function renderLobby() {
    const list = $('mpPlayerList');
    if (list) {
      list.innerHTML = '';
      seats.slice().sort((a, b) => a.seat - b.seat).forEach((s) => {
        const li = document.createElement('li');
        const chip = document.createElement('span');
        chip.className = 'mp-seat-chip';
        chip.style.background = SEAT_COLORS[s.seat] || '#fff';
        const name = document.createElement('span');
        name.textContent = s.name + (s.peerId === meId() ? ' (You)' : '') + (s.left ? ' — left' : '');
        const tag = document.createElement('span');
        tag.className = 'mp-seat-tag';
        const tags = [];
        if (s.peerId === captainPeerId) tags.push('CAPTAIN');
        if (readySet.has(s.peerId)) tags.push('READY ✓');
        else if (loadedSet.has(s.peerId)) tags.push('LOADED');
        else if (!s.left) tags.push('CONNECTED');
        tag.textContent = tags.join(' · ');
        li.appendChild(chip); li.appendChild(name); li.appendChild(tag);
        list.appendChild(li);
      });
    }
    const codeEl = $('mpRoomCode'); if (codeEl) codeEl.textContent = roomCode || '------';
    const full = roomSize > 0 && seats.length >= roomSize;
    const envPick = $('mpEnvPick');
    if (envPick) {
      if (isCaptain && seats.length >= 2 && phase === 'lobby') show(envPick); else hide(envPick); // captain can pick/start with 2+ seated
    }
    const readyBtn = $('mpReadyBtn');
    if (readyBtn) {
      if (isCaptain) {
        readyBtn.style.display = '';
        readyBtn.disabled = !(allLoadedFlag && (phase === 'readywait' || phase === 'lobby'));
        readyBtn.textContent = myReady ? 'STARTING…' : '\u25B6 START RACE'; // captain-only start
      } else {
        readyBtn.style.display = 'none'; // guests: no READY tap — captain starts for everyone
      }
    }
    updateLobbyStatus();
  }
  function updateLobbyStatus() {
    if (phase === 'countdown' || phase === 'racing' || phase === 'finished') return;
    let txt = '';
    if (phase === 'creating') txt = 'Creating room…';
    else if (phase === 'joining') txt = 'Connecting to room…';
    else if (roomSize > 0 && seats.length < roomSize) txt = (isCaptain && seats.length >= 2 && envIndex < 0) ? `Room has ${seats.length} players — pick a world to start, or wait for more (${seats.length}/${roomSize})…` : `Waiting for players… (${seats.length}/${roomSize} joined)`;
    else if (envIndex < 0) txt = isCaptain ? 'Room full — choose the world!' : 'Waiting for captain to choose the world…';
    else if (!allLoadedFlag) txt = `Loading ${ZONES[envIndex].name}… (${loadedSet.size}/${seats.length} loaded)`;
    else if (!myReady) txt = isCaptain ? 'World loaded — press START RACE when ready.' : 'World loaded — waiting for the captain to start…';
    else txt = 'Starting…';
    setStatus(txt);
  }
  function updateJoinTimer() {
    const el = $('mpJoinTimer');
    if (!el) return;
    const openPhase = phase === 'lobby' || phase === 'creating' || phase === 'joining';
    if (!joinDeadline || !openPhase) { el.textContent = ''; return; }
    const remain = Math.ceil((joinDeadline - nowSynced()) / 1000);
    el.textContent = remain > 0
      ? `\u23F1 JOIN OPEN \u2014 ${remain}s left (captain can start with 2+ players)`
      : '⏱ JOIN WINDOW CLOSED — captain can still start with players inside';
  }
  function showLobby(status) {
    hideAllMpPanels();
    $('hud').classList.add('hidden');
    show($('mpLobby'));
    if (status) setStatus(status);
    renderLobby();
  }
  function broadcastLobby() {
    if (!isCaptain) return;
    allLoadedFlag = loadedSet.size >= seats.length && seats.length > 0; // active seats: captain may start a not-full room (2+ players)
    const msg = { type: 'lobby', roomSize, roomCode, seats: seatsView(), allLoaded: allLoadedFlag, joinDeadline };
    transport.broadcast(msg);
    renderLobby();
    if (allLoadedFlag && phase === 'loading') { phase = 'readywait'; setStatus('Everyone loaded!'); renderLobby(); }
  }

  // ---------- Room lifecycle ----------
  function cleanupTransport() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    if (transport) { try { transport.destroy(); } catch (e) {} transport = null; }
    peers.clear(); readySet.clear(); loadedSet.clear();
    seats = []; mySeat = -1; isCaptain = false; captainPeerId = '';
    myReady = false; allLoadedFlag = false; envIndex = -1; finishSent = false; finalSent = false; joinDeadline = 0;
    processedHits.clear(); hitSeq = 0;
  }
  function startPingLoop() {
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (phase === 'idle' || !transport) return;
      if (!isCaptain && captainPeerId) transport.sendTo(captainPeerId, { type: 'ping', ct: nowRaw() });
    }, 1000);
  }
  async function createRoom(size) {
    if (typeof Peer === 'undefined') { menuError('Multiplayer library failed to load — check your connection and refresh.'); return; }
    cleanupTransport();
    phase = 'creating'; roomSize = MAX_PLAYERS; isCaptain = true; mySeat = 0; clockOffset = 0; bestRtt = Infinity; pongCount = 0; joinDeadline = 0;
    transport = makeTransport();
    wireTransport();
    showLobby('Creating room…');
    let lastErr = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      roomCode = genCode();
      try { await transport.create('ebr-' + roomCode); lastErr = null; break; }
      catch (e) { lastErr = e; try { transport.destroy(); } catch (err) {} transport = makeTransport(); wireTransport(); }
    }
    if (lastErr) { phase = 'idle'; setStatus('Could not create a room — check your connection and try again.'); menuError('Could not create room. Check your connection and try again.'); return; }
    captainPeerId = meId();
    seats = [{ seat: 0, peerId: meId(), name: myName() }];
    registerPeer(meId(), { seat: 0, name: myName() });
    phase = 'lobby';
    joinDeadline = nowRaw() + JOIN_WINDOW_MS; // 100s open-join window starts now
    startPingLoop();
    setStatus(`Share code ${roomCode} — waiting for players (${seats.length}/${roomSize})…`);
    renderLobby();
  }
  async function joinRoom(codeRaw) {
    const code = String(codeRaw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const errEl = $('mpJoinError');
    if (code.length < 4) { if (errEl) errEl.textContent = 'Enter the room code from your captain.'; return; }
    if (typeof Peer === 'undefined') { if (errEl) errEl.textContent = 'Multiplayer library failed to load — check your connection and refresh.'; return; }
    cleanupTransport();
    phase = 'joining'; roomCode = code; isCaptain = false; clockOffset = 0; bestRtt = Infinity; pongCount = 0;
    transport = makeTransport();
    wireTransport();
    showLobby('Connecting…');
    try {
      await transport.join('ebr-' + code);
    } catch (e) {
      phase = 'idle'; setStatus('Could not reach that room. Check the code and your connection.');
      if (errEl) errEl.textContent = 'Room not found or unreachable. Check the code and try again.';
      return;
    }
    captainPeerId = 'ebr-' + code;
    transport.sendTo(captainPeerId, { type: 'hello', name: myName() });
    startPingLoop();
    setStatus('Connected — waiting for your seat…');
    renderLobby();
  }
  function changeMyName(newName) { // edit-name sync: captain updates own seat + broadcasts; guests ask the captain
    newName = String(newName || '').trim().slice(0, 14);
    if (!newName) return;
    racerName = newName;
    try { localStorage.setItem(NAME_KEY, newName); } catch (e) {}
    if (typeof refreshRacerLabels === 'function') refreshRacerLabels();
    const me = seats.find((s) => s.peerId === meId());
    if (me) me.name = newName;
    if (transport && phase !== 'idle') {
      if (isCaptain) broadcastLobby();
      else if (captainPeerId) { try { transport.sendTo(captainPeerId, { type: 'name', name: newName }); } catch (e) {} }
    }
    renderLobby();
  }
  function leaveToMenu(msg) {
    if (audioCtx) audioCtx.suspend(); // leaving silences everything immediately (lobby/menu stay quiet)
    if (typeof boostActive !== 'undefined' && boostActive && typeof stopBoost === 'function') stopBoost();
    const wasCaptain = isCaptain;
    if (transport && phase !== 'idle') {
      try {
        if (wasCaptain && seats.length > 1) {
          const succ = seats.slice().sort((a, b) => a.seat - b.seat)[1];
          if (succ) transport.broadcast({ type: 'captain', peerId: succ.peerId, seat: succ.seat });
        }
        transport.broadcast({ type: 'leave' });
      } catch (e) {}
    }
    cleanupTransport();
    if (typeof mpMode !== 'undefined') mpMode = false;
    hideAllMpPanels();
    $('hud').classList.add('hidden');
    state = 'menu';
    resetRace();
    show($('mainMenu'));
    if (msg) menuError(msg);
    phase = 'idle';
  }
  function wireTransport() {
    transport.on('data', (peerId, msg) => onData(peerId, msg));
    transport.on('close', (peerId) => onPeerClose(peerId));
    transport.on('open', (peerId) => {
      // announce ourselves on every new connection (captain reads the seat-less hello; guests read seat+name)
      transport.sendTo(peerId, { type: 'hello', name: myName(), seat: mySeat >= 0 ? mySeat : undefined });
    });
  }

  // ---------- Message handling ----------
  function lowestFreeSeat() {
    for (let s = 0; s < roomSize; s++) if (!seats.some((x) => x.seat === s)) return s;
    return -1;
  }
  function onData(peerId, msg) {
    if (!msg || typeof msg !== 'object' || !msg.type) return;
    const peer = registerPeer(peerId, {});
    peer.lastSeen = nowRaw();
    switch (msg.type) {
      case 'hello': onHello(peerId, msg); break;
      case 'welcome': {
        mySeat = msg.seat; roomSize = msg.roomSize || roomSize; captainPeerId = msg.captainId || captainPeerId; joinDeadline = msg.joinDeadline || 0;
        seats = (msg.seats || []).map((s) => ({ seat: s.seat, peerId: s.peerId, name: s.name, ready: !!s.ready, loaded: !!s.loaded }));
        seats.forEach((s) => registerPeer(s.peerId, s));
        seats.forEach((s) => { if (s.peerId !== meId() && s.peerId !== captainPeerId) transport.connectTo(s.peerId); });
        phase = 'lobby';
        setStatus('You are in — waiting for players…');
        renderLobby();
        break;
      }
      case 'lobby': {
        seats = (msg.seats || []).map((s) => ({ seat: s.seat, peerId: s.peerId, name: s.name, left: !!s.left, ready: !!s.ready, loaded: !!s.loaded }));
        readySet.clear(); loadedSet.clear(); // captain's lobby snapshot is authoritative: rebuild, never accumulate stale flags
        seats.forEach((s) => { registerPeer(s.peerId, s); if (s.ready) readySet.add(s.peerId); if (s.loaded) loadedSet.add(s.peerId); });
        allLoadedFlag = !!msg.allLoaded; if (msg.joinDeadline) joinDeadline = msg.joinDeadline;
        seats.forEach((s) => { if (s.peerId !== meId() && s.peerId !== captainPeerId) transport.connectTo(s.peerId); });
        if (allLoadedFlag && phase === 'loading') { phase = 'readywait'; setStatus('Everyone loaded!'); }
        renderLobby();
        break;
      }
      case 'name':
        if (isCaptain && msg.name) {
          const s = seats.find((x) => x.peerId === peerId);
          if (s) { s.name = String(msg.name).trim().slice(0, 14) || s.name; broadcastLobby(); }
        }
        break;
      case 'ping':
        if (isCaptain) transport.sendTo(peerId, { type: 'pong', ct: msg.ct, st: nowRaw() });
        break;
      case 'pong': {
        const now = nowRaw();
        const rtt = now - msg.ct;
        const offset = (msg.st + rtt / 2) - now;
        pongCount++;
        // NTP-style: only low-RTT samples update the offset - a slow sample's queueing delay
        // is asymmetric junk that skews the shared clock (and with it the countdown timing).
        if (rtt <= bestRtt + 30) {
          bestRtt = Math.min(bestRtt, rtt);
          clockOffset += (offset - clockOffset) * (pongCount <= 4 ? 0.5 : 0.12); // fast lock-on, then gentle: big 1s jumps shift render time and make remotes flicker
        }
        break;
      }
      case 'ready':
        if (isCaptain) {
          if (msg.ready) readySet.add(peerId); else readySet.delete(peerId);
          broadcastLobby();
          maybeStartCountdown();
        }
        break;
      case 'envPick':
        if (!isCaptain) { loadWorld(msg.envIndex); }
        break;
      case 'loaded':
        if (isCaptain) {
          loadedSet.add(peerId);
          broadcastLobby();
          if (loadedSet.size >= seats.length && phase === 'loading') { phase = 'readywait'; setStatus('Everyone loaded!'); renderLobby(); }
        }
        break;
      case 'goAt':
        beginCountdown(msg.goAt);
        break;
      case 'state':
        pushSnapshot(peerId, msg);
        break;
      case 'airborne': {
        const p = registerPeer(peerId, {});
        p.airborneEvent = !!msg.on; p.airborneEventAt = nowRaw();
        break;
      }
      case 'hit':
        onHit(peerId, msg);
        break;
      case 'finish': {
        const p = registerPeer(peerId, {});
        p.finished = true; p.finishAt = msg.at;
        maybeFinalize();
        break;
      }
      case 'final':
        if (msg.ranks && msg.ranks[mySeat] != null) {
          if (typeof renderReport === 'function') renderReport(msg.ranks[mySeat], true); // live-update the REPORT standings to official ranks
        }
        break;
      case 'captain': {
        captainPeerId = msg.peerId;
        isCaptain = (msg.peerId === meId());
        if (isCaptain) {
          // rebuild authoritative sets from last known lobby seats
          readySet.clear(); loadedSet.clear();
          seats.forEach((s) => { if (s.ready) readySet.add(s.peerId); if (s.loaded) loadedSet.add(s.peerId); });
          if (envIndex >= 0 && (phase === 'loading' || phase === 'readywait')) { // world was locked by the old captain: cancel so the new captain re-picks cleanly
            envIndex = -1; phase = 'lobby'; myReady = false; allLoadedFlag = false; loadedSet.clear();
            transport.broadcast({ type: 'envCancel' });
          }
          setStatus('Captain left — you are captain now.');
        }
        renderLobby();
        break;
      }
      case 'envCancel':
        envIndex = -1; myReady = false; allLoadedFlag = false;
        loadedSet.delete(meId()); readySet.delete(meId());
        if (phase === 'loading' || phase === 'readywait') phase = 'lobby';
        renderLobby();
        break;
      case 'leave':
        onPeerLeft(peerId, true);
        break;
      case 'closed':
        leaveToMenu('Join window closed (100 seconds) — ask the captain for a new room.');
        break;
      case 'started':
        leaveToMenu('That race has already started — create or join another room.');
        break;
      case 'full':
        leaveToMenu('That room is already full.');
        break;
      case 'kicked':
        leaveToMenu('Removed from room (loading timed out).', true);
        break;
    }
  }
  function onHello(peerId, msg) {
    if (isCaptain && msg.seat === undefined) { // initial hello from a joiner at the captain (seat not yet assigned)
      // initial join hello to the captain: assign a seat
      if (seats.some((s) => s.peerId === peerId)) return;
      if (envIndex >= 0 || phase === 'countdown' || phase === 'racing' || phase === 'finished') { transport.sendTo(peerId, { type: 'started' }); return; } // too late: world locked / race running
      if (joinDeadline && nowRaw() > joinDeadline) { transport.sendTo(peerId, { type: 'closed' }); return; } // 100s join window elapsed (even with the code)
      if (seats.length >= roomSize) { transport.sendTo(peerId, { type: 'full' }); return; }
      const seat = lowestFreeSeat();
      if (seat < 0) { transport.sendTo(peerId, { type: 'full' }); return; }
      seats.push({ seat, peerId, name: msg.name || 'Racer' });
      seats.sort((a, b) => a.seat - b.seat);
      registerPeer(peerId, { seat, name: msg.name });
      transport.sendTo(peerId, { type: 'welcome', seat, roomSize, captainId: meId(), seats: seatsView() });
      broadcastLobby();
      setStatus(seats.length >= roomSize ? 'Room full — choose the world!' : `Waiting for players (${seats.length}/${roomSize})…`);
      renderLobby();
      return;
    }
    registerPeer(peerId, { seat: msg.seat, name: msg.name });
    const s = seats.find((x) => x.peerId === peerId);
    if (s && msg.name) s.name = msg.name;
    if (s && msg.seat != null) s.seat = msg.seat;
    renderLobby();
  }

  // ---------- World pick + loading ----------
  function confirmEnv(i) {
    if (!isCaptain || seats.length < 2) return; // captain may lock a world with 2+ players; room need not be full
    envIndex = i;
    phase = 'loading';
    loadDeadline = nowRaw() + LOAD_TIMEOUT_MS;
    transport.broadcast({ type: 'envPick', envIndex: i });
    loadWorld(i);
    renderLobby();
  }
  function loadWorld(idx) {
    envIndex = idx;
    if (typeof gameLevel !== 'undefined') gameLevel = idx + 1;
    try { localStorage.setItem('extremeBoostRacingLevel', String(idx + 1)); } catch (e) {}
    zoneIndex = -1;
    resetRace();
    zoneIndex = zoneAt(0); applyZone(zoneIndex);
    const seatList = seats.slice().sort((a, b) => a.seat - b.seat).map((s) => ({ seat: s.seat, name: s.name, isLocal: s.peerId === meId() }));
    setupMultiplayerGrid(seatList);
    attachNameTags();
    state = 'mpready';
    phase = 'loading';
    setStatus('Loading ' + ZONES[idx].name + '…');
    if (isCaptain) {
      loadedSet.add(meId());
      broadcastLobby();
      if (loadedSet.size >= seats.length) { phase = 'readywait'; setStatus('Everyone loaded!'); renderLobby(); }
    } else if (captainPeerId) {
      transport.sendTo(captainPeerId, { type: 'loaded' });
    }
  }
  function attachNameTags() {
    seats.forEach((s) => {
      if (s.peerId === meId()) return;
      const c = competitors[s.slot == null ? seats.filter((x) => x.peerId !== meId()).indexOf(s) : s.slot];
      if (!c) return;
      if (c.mpTag) { c.mpTag.removeFromParent(); c.mpTag = null; }
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
      const g = cv.getContext('2d');
      g.fillStyle = 'rgba(6,10,22,0.62)';
      g.beginPath(); g.roundRect(6, 10, 244, 44, 22); g.fill();
      g.strokeStyle = SEAT_COLORS[s.seat] || '#fff'; g.lineWidth = 5; g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(s.name || 'Racer', 128, 34, 230);
      const tex = new THREE.CanvasTexture(cv);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      spr.scale.set(3.6, 0.9, 1);
      spr.position.set(0, 2.9, 0);
      spr.renderOrder = 20;
      c.group.add(spr);
      c.mpTag = spr;
    });
  }

  // ---------- Ready + countdown ----------
  function toggleReady() {
    if (phase !== 'readywait' && phase !== 'lobby') return;
    myReady = !myReady;
    if (isCaptain) {
      if (myReady) readySet.add(meId()); else readySet.delete(meId());
      broadcastLobby();
      maybeStartCountdown();
    } else if (captainPeerId) {
      transport.sendTo(captainPeerId, { type: 'ready', ready: myReady });
    }
    renderLobby();
  }
  function maybeStartCountdown() {
    if (!isCaptain || phase !== 'readywait') return;
    if (!myReady || !allLoadedFlag) return; // captain-only start: guests never ready up separately
    const goAt = nowRaw() + 3000; // captain clock = synced clock for everyone after offset sync
    transport.broadcast({ type: 'goAt', goAt });
    beginCountdown(goAt);
  }
  function beginCountdown(goAt) {
    if (audioCtx) audioCtx.resume(); // racing sound (incl. countdown beeps) lives again from here
    goAtSynced = goAt;
    phase = 'countdown';
    countdownShown = -1;
    hideAllMpPanels();
    $('hud').classList.remove('hidden');
    const cd = $('countdown');
    cd.classList.remove('hidden', 'go');
    state = 'mpready';
  }

  // ---------- Snapshots & interpolation ----------
  function pushSnapshot(peerId, msg) {
    const p = registerPeer(peerId, { seat: msg.seat });
    p.lastSnap = msg;
    p.buffer.push(msg);
    p.buffer.sort((a, b) => a.t - b.t);
    while (p.buffer.length > 40) p.buffer.shift();
    const cutoff = nowSynced() / 1000 - 1.5;
    while (p.buffer.length > 2 && p.buffer[0].t < cutoff) p.buffer.shift();
  }
  function slotForSeat(seat) {
    const remotes = seats.filter((s) => s.peerId !== meId()).sort((a, b) => a.seat - b.seat);
    const idx = remotes.findIndex((s) => s.seat === seat);
    return idx >= 0 ? competitors[idx] : null;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpAngle(a, b, t) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  function interpolateRemotes(dt) {
    const renderT = nowSynced() / 1000 - INTERP_DELAY;
    seats.forEach((s) => {
      if (s.peerId === meId() || s.left) return;
      const peer = peers.get(s.peerId);
      const c = slotForSeat(s.seat);
      if (!peer || !c || !peer.buffer.length) return;
      const buf = peer.buffer;
      let a = null, b = null;
      for (let i = 0; i < buf.length; i++) {
        if (buf[i].t <= renderT) a = buf[i];
        if (buf[i].t > renderT && !b) b = buf[i];
      }
      let snap;
      if (a && b) {
        const span = Math.max(0.001, b.t - a.t);
        const f = Math.max(0, Math.min(1, (renderT - a.t) / span));
        snap = {
          dist: lerp(a.dist, b.dist, f), lane: lerp(a.lane, b.lane, f), absY: lerp(a.absY, b.absY, f),
          yaw: lerpAngle(a.yaw, b.yaw, f), pitch: lerp(a.pitch, b.pitch, f), speed: lerp(a.speed, b.speed, f),
          airborne: b.airborne, ghost: b.ghost, flying: b.flying, boost: b.boost, braking: b.braking
        };
      } else if (a) {
        // Buffer starved (render time past the newest snapshot): extrapolate ALL channels with
        // recent velocities, not just dist. Freezing lane/yaw while dist advanced made nearby
        // cars flicker sideways side-by-side, then snap when the next snapshot landed.
        // Lateral/vertical extrapolation is capped short (0.15s) since steering changes;
        // dist uses the sender's own speed (cap 0.25s).
        const prev = buf.length > 1 ? buf[buf.length - 2] : null;
        const spanAB = prev && a.t > prev.t ? a.t - prev.t : 0.067;
        const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const laneVel = prev ? clampN((a.lane - prev.lane) / spanAB, -16, 16) : 0;
        const yawVel = prev ? clampN((lerpAngle(prev.yaw, a.yaw, 1) - prev.yaw) / spanAB, -3, 3) : 0;
        const pitchVel = prev ? clampN((a.pitch - prev.pitch) / spanAB, -3, 3) : 0;
        const absYVel = prev ? clampN((a.absY - prev.absY) / spanAB, -30, 30) : 0;
        const extra = Math.min(0.25, Math.max(0, renderT - a.t));
        const extraLat = Math.min(extra, 0.15);
        snap = Object.assign({}, a, {
          dist: a.dist + a.speed * extra,
          lane: a.lane + laneVel * extraLat,
          absY: a.absY + absYVel * extraLat,
          yaw: a.yaw + yawVel * extra,
          pitch: a.pitch + pitchVel * extraLat
        });
      } else if (b) {
        snap = b;
      } else return;
      c.dist = snap.dist; c.lanePos = snap.lane; c.speed = snap.speed; c.absY = snap.absY;
      const laneVelEst = dt > 0 && c._prevSnapLane != null ? (snap.lane - c._prevSnapLane) / dt : 0;
      c._prevSnapLane = snap.lane;
      const steerTargetVis = Math.max(-1, Math.min(1, laneVelEst / 14));
      c._steerVis = (c._steerVis || 0) + (steerTargetVis - (c._steerVis || 0)) * dampFactor(8, dt);
      if (c.wheels && c.wheels[0]) { c.wheels[0].rotation.y = c._steerVis * 0.45; c.wheels[1].rotation.y = c._steerVis * 0.45; } // remote front wheels follow lane-change rate
      c.grounded = !snap.airborne;
      const tpSnap = trackPoint(snap.dist, snap.lane);
      c.group.position.set(tpSnap.x, snap.absY, tpSnap.z);
      c.group.rotation.y = snap.yaw;
      c.group.rotation.x = snap.pitch;
      if (c.mpHitFxT > 0) { // knocked-away tumble after a hit (visual only - snapshots keep the truth)
        c.mpHitFxT -= dt;
        const k = Math.max(0, c.mpHitFxT / 0.75); // 1 -> 0 across the effect
        c.group.position.y += Math.sin(k * Math.PI) * 2.5;
        c.group.rotation.z = (1 - k) * Math.PI * 2; // exactly one full roll that ends flat (was += forever: the car stayed tilted for the rest of the race)
        c.group.rotation.x += Math.sin(k * Math.PI) * 1.5;
      } else {
        c.group.rotation.z = -(c._steerVis || 0) * 0.08; // normal steering lean; also clears any leftover tumble tilt
      }
      c.wheels.forEach((w) => { w.rotation.x -= Math.min(0.45, (snap.speed * dt) / 0.42); });
      c.state = snap.flying ? 'flying' : 'racing';
      if (c.glowMat) c.glowMat.opacity += ((snap.boost > 0 ? 0.55 : 0) - c.glowMat.opacity) * dampFactor(8, dt);
      if (c.tailMat) c.tailMat.emissiveIntensity = snap.braking ? 4.2 : 1.3;
      if (snap.ghost && !c.mpGhostOn) { c.mpGhostOn = true; startGhost(c); }
      if (!snap.ghost && c.mpGhostOn) { c.mpGhostOn = false; resetGroupOpacity(c.group); refreshCarMats(c); if (c.glowMat) c.glowMat.opacity = 0; }
    });
  }

  // ---------- Hit detection (captain arbitrates from one consistent viewpoint) ----------
  // Experience showed striker-decides races: each client sees its own exact position vs the
  // other's lagged interpolation, so both can believe they were behind/closing. The captain
  // (seat 1) alone runs detection over every pair and broadcasts one HIT event; the striker
  // gains +2 (activated) and the victim loses one boost and flies off. Ids dedupe repeats.
  const pairApproach = new Map(); // key seatA-seatB -> {strikerSeat, cool}
  function seatStateForHit(seatIdx) {
    if (seatIdx === mySeat) return { dist: playerDist, lane: playerX, speed, absY: carAbsY, clear: carAbsY - roadY(playerDist), airborne: !grounded || landTimer > 0 || airTime > 0, ghost: playerGhost.ghostT > 0, latVel: playerLatVelNow, peer: null };
    const s = seats[seatIdx];
    const c = slotForSeat(seatIdx);
    const peer = s ? peers.get(s.peerId) : null;
    return {
      dist: c ? c.dist : 0, lane: c ? c.lanePos : 0, speed: c ? c.speed : 0, absY: c ? c.absY : 0,
      clear: peer && peer.lastSnap ? peer.lastSnap.absY - roadY(peer.lastSnap.dist) : 0, // height above road at the snapshot's own distance (interp dist extrapolation must not fake altitude)
      airborne: c ? !c.grounded : false, ghost: c ? c.ghostT > 0 : true,
      latVel: 0, peer, comp: c || null // latVel filled by pair loop from peer.prevLanePos
    };
  }
  // ---------- Hit impact FX: sparks + the victim's car tumbling, on EVERY screen (same feel as single player) ----------
  const hitSparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.6);
  const hitSparks = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(hitSparkGeo, new THREE.MeshBasicMaterial({ color: 0xffb347, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    m.visible = false;
    if (typeof scene !== 'undefined' && scene) scene.add(m); // scene is absent when WebGL failed to start (game.js shows the error screen)
    hitSparks.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.45 });
  }
  function burstSparks(x, y, z) {
    let n = 0;
    for (const p of hitSparks) {
      if (p.active) continue;
      if (n++ >= 10) break;
      p.active = true; p.life = p.maxLife = 0.35 + Math.random() * 0.25;
      p.mesh.position.set(x, y + 0.8, z);
      p.mesh.visible = true;
      const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 10;
      p.vx = Math.cos(a) * sp; p.vz = Math.sin(a) * sp; p.vy = 4 + Math.random() * 9;
      p.mesh.material.color.setHex(Math.random() < 0.5 ? 0xffb347 : 0xff5030);
      p.mesh.material.opacity = 1;
      p.mesh.scale.setScalar(0.6 + Math.random());
    }
  }
  function updateHitSparks(dt) {
    for (const p of hitSparks) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.mesh.visible = false; continue; }
      p.mesh.position.x += p.vx * dt; p.mesh.position.z += p.vz * dt; p.mesh.position.y += p.vy * dt;
      p.vy -= 22 * dt;
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      p.mesh.rotation.x += dt * 8; p.mesh.rotation.z += dt * 6;
    }
  }
  function applyHitOutcome(msg) {
    if (processedHits.has(msg.id)) return;
    processedHits.add(msg.id);
    if (processedHits.size > 300) processedHits.delete(processedHits.values().next().value);
    window.__mpLastHit = { striker: msg.strikerSeat, victim: msg.victimSeat, at: Math.floor(nowSynced()) };
    // Same impact read as single player: the victim's car tumbles away with sparks on EVERY screen.
    const vSlot = slotForSeat(msg.victimSeat);
    if (vSlot) {
      vSlot.mpHitFxT = 0.75;
      const tpV = trackPoint(vSlot.dist, vSlot.lanePos);
      burstSparks(tpV.x, vSlot.absY, tpV.z);
      if (Math.abs(vSlot.dist - playerDist) < 80) addShake(0.18);
    }
    if (msg.strikerSeat === mySeat) {
      addBoostCharge(2); // +2 levels on the one continuous meter (clamped at BOOST_MAX, fractions kept)
      activateBoost(); // spends all held charge: LV2 or higher (MP striker rule)
      const vst = seatStateForHit(msg.victimSeat);
      playerLatVel = -(vst.lane >= playerX ? 1 : -1) * 2.5;
      addShake(0.45); hitStop(0.06); impactFlash(); fovKick = Math.max(fovKick, 2.2);
      crashSound();
    }
    if (msg.victimSeat === mySeat) {
      const sst = seatStateForHit(msg.strikerSeat);
      const dir = playerX >= sst.lane ? 1 : -1;
      window.mpVictimHit(dir); // lose 1 boost + fly off, vanish, ghost-respawn
    }
  }
  function detectHits(dt) {
    if (!isCaptain || state !== 'playing') return; // captain-only arbitration (single viewpoint)
    const idxs = seats.filter((s) => !s.left).map((s) => s.seat);
    for (let ii = 0; ii < idxs.length; ii++) {
      for (let jj = ii + 1; jj < idxs.length; jj++) {
        const aSeat = idxs[ii], bSeat = idxs[jj];
        const A = seatStateForHit(aSeat), B = seatStateForHit(bSeat);
        // lateral velocities from frame-to-frame lane movement on this (captain) view
        if (A.peer) { A.latVel = (A.peer.prevLanePos != null && dt > 0) ? (A.lane - A.peer.prevLanePos) / dt : 0; A.peer.prevLanePos = A.lane; }
        if (B.peer) { B.latVel = (B.peer.prevLanePos != null && dt > 0) ? (B.lane - B.peer.prevLanePos) / dt : 0; B.peer.prevLanePos = B.lane; }
        const rel = B.dist - A.dist; // >0: B ahead, A behind
        const laneDiff = B.lane - A.lane;
        const key = aSeat + '-' + bSeat;
        let pr = pairApproach.get(key);
        if (!pr) { pr = { strikerSeat: -1, cool: 0 }; pairApproach.set(key, pr); }
        if (pr.cool > 0) pr.cool -= dt;
        const vertically = A.clear < 2.4 && B.clear < 2.4;
        pr._rel = +rel.toFixed(1); pr._lane = +laneDiff.toFixed(1); pr._vert = vertically ? 1 : 0; pr._air = (A.airborne || B.airborne) ? 1 : 0; pr._clrA = +A.clear.toFixed(2); pr._clrB = +B.clear.toFixed(2);
        const airContact = Math.abs(A.absY - B.absY) < 1.6; // height bands must meet: flying OVER a car is not a hit (descending onto its roof is)
        if (Math.abs(rel) > 12 || Math.abs(laneDiff) > 4.5) pr.strikerSeat = -1;
        if (pr.strikerSeat < 0 && (vertically || airContact) && Math.abs(rel) < 10 && Math.abs(laneDiff) < 3.6) {
          const speedDiff = A.speed - B.speed; // >0: A faster
          const behindClosing = rel > 0.6 && speedDiff > 2 ? aSeat : rel < -0.6 && speedDiff < -2 ? bSeat : -1;
          const behind = rel > 0.6 ? aSeat : rel < -0.6 ? bSeat : -1;
          const aInto = Math.sign(A.latVel) === Math.sign(laneDiff) && Math.abs(A.latVel) > 1;
          const bInto = laneDiff !== 0 && Math.sign(B.latVel) === -Math.sign(laneDiff) && Math.abs(B.latVel) > 1;
          let lateral = -1;
          if (aInto && bInto) lateral = Math.abs(A.latVel) >= Math.abs(B.latVel) ? aSeat : bSeat;
          else if (aInto) lateral = aSeat;
          else if (bInto) lateral = bSeat;
          let decided = -1;
          if (Math.abs(rel) > 1.5 && behindClosing >= 0) decided = behindClosing;
          else if (lateral >= 0) decided = lateral;
          else if (behindClosing >= 0) decided = behindClosing;
          else if (behind >= 0) decided = behind;
          else decided = Math.abs(speedDiff) > 2 ? (speedDiff > 0 ? aSeat : bSeat) : Math.min(aSeat, bSeat);
          pr.strikerSeat = decided;
        }
        const laneNear = Math.abs(laneDiff) < 2.7 || (pr.prevLaneDiff != null && Math.abs(pr.prevLaneDiff) < 2.7);
        const crossed = pr.prevRel != null && rel !== 0 && Math.sign(pr.prevRel) !== Math.sign(rel) && Math.abs(pr.prevRel) < 14; // swept through each other between frames (low-FPS tunnelling guard)
        const overlap = ((Math.abs(rel) < 5.0 && Math.abs(laneDiff) < 2.7) || (crossed && laneNear)) && (vertically || airContact);
        if (overlap && pr.cool <= 0 && !A.ghost && !B.ghost) {
          const strikerSeat = pr.strikerSeat >= 0 ? pr.strikerSeat : (rel < 0 ? bSeat : aSeat);
          const victimSeat = strikerSeat === aSeat ? bSeat : aSeat;
          pr.cool = 1; pr.strikerSeat = -1;
          const msg = { type: 'hit', id: mySeat + '-' + (++hitSeq) + '-' + Math.floor(nowSynced()), strikerSeat, victimSeat };
          applyHitOutcome(msg); // captain applies its own side immediately
          transport.broadcast(msg); // everyone else applies the same single ruling
        }
        pr.prevRel = rel; pr.prevLaneDiff = laneDiff;
      }
    }
  }
  function onHit(peerId, msg) {
    if (!msg || msg.victimSeat === undefined || msg.strikerSeat === undefined) return;
    applyHitOutcome(msg); // dedupe + own gain / own fly-off handled inside
  }

  // ---------- Disconnects ----------
  function ghostOutSeat(seat) {
    const c = slotForSeat(seat);
    if (c) { c.state = 'idle'; c.group.visible = false; }
  }
  function declareLocalWin() {
    // Opponent(s) gone mid-race: the remaining player wins immediately (rank shown P1, normal finish flow)
    if (state === 'over' || playerDist >= TOTAL_DIST) return;
    phase = 'finished';
    finishRace(); // shows the REPORT (rank patched below: leaving beats distance)
    if (typeof renderReport === 'function') renderReport(1, true);
  }
  function onPeerLeft(peerId, voluntary) {
    if (peerId === meId()) return;
    const rec = seats.find((s) => s.peerId === peerId);
    const peer = peers.get(peerId);
    if (peer) peer.left = true;
    if (!rec) return;
    if (phase === 'racing' || phase === 'countdown') {
      rec.left = true;
      ghostOutSeat(rec.seat);
      if (peerId === captainPeerId && !isCaptain) {
        const rem = seats.filter((x) => !x.left);
        if (rem.length && mySeat === Math.min(...rem.map((x) => x.seat))) {
          isCaptain = true; captainPeerId = meId(); pairApproach.clear(); // arbitration handover (fresh pair tracking)
        } else if (rem.length) {
          captainPeerId = rem.slice().sort((a, b) => a.seat - b.seat)[0].peerId;
        }
      }
      const remainingActive = seats.filter((s) => !s.left);
      if (remainingActive.length === 1 && remainingActive[0].peerId === meId()) declareLocalWin(); // 2P (or 3P down to one): last car wins
      else maybeFinalize();
      return;
    }
    readySet.delete(peerId); loadedSet.delete(peerId);
    if (isCaptain && envIndex >= 0 && (phase === 'loading' || phase === 'readywait')) {
      phase = 'lobby'; envIndex = -1; myReady = false; allLoadedFlag = false; loadedSet.clear(); // unlock: captain re-picks once the seat refills
      transport.broadcast({ type: 'envCancel' });
    }
    seats = seats.filter((s) => s.peerId !== peerId);
    if (isCaptain) broadcastLobby();
    if (peerId === captainPeerId && !isCaptain) {
      const remaining = seats.slice();
      if (remaining.length && mySeat === Math.min(...remaining.map((s) => s.seat))) {
        isCaptain = true; captainPeerId = meId();
        remaining.forEach((s) => { if (s.ready) readySet.add(s.peerId); if (s.loaded) loadedSet.add(s.peerId); });
        setStatus('Captain left — you are captain now.');
      }
    }
    renderLobby();
  }
  function onPeerClose(peerId) {
    if (phase === 'idle') return;
    onPeerLeft(peerId, false);
  }

  // ---------- Finish ----------
  function maybeFinalize() {
    if (!isCaptain || finalSent || phase !== 'racing') return;
    const active = seats.filter((s) => !s.left);
    const done = active.every((s) => {
      if (s.peerId === meId()) return finishSent;
      const p = peers.get(s.peerId);
      return !p || p.finished;
    });
    if (!done) return;
    finalSent = true;
    const ordered = seats.slice().sort((a, b) => {
      const fa = a.peerId === meId() ? (finishSentAt || Infinity) : (peers.get(a.peerId) ? peers.get(a.peerId).finishAt || Infinity : Infinity);
      const fb = b.peerId === meId() ? (finishSentAt || Infinity) : (peers.get(b.peerId) ? peers.get(b.peerId).finishAt || Infinity : Infinity);
      if (fa !== fb) return fa - fb;
      const da = a.peerId === meId() ? playerDist : (peers.get(a.peerId) && peers.get(a.peerId).lastSnap ? peers.get(a.peerId).lastSnap.dist : 0);
      const db = b.peerId === meId() ? playerDist : (peers.get(b.peerId) && peers.get(b.peerId).lastSnap ? peers.get(b.peerId).lastSnap.dist : 0);
      return db - da;
    });
    const ranks = {};
    ordered.forEach((s, i) => { ranks[s.seat] = i + 1; });
    transport.broadcast({ type: 'final', ranks });
  }
  function standingsList() { // ordered standings for the big-result screen: finish order, then distance (same comparator as maybeFinalize)
    return seats.slice().sort((a, b) => {
      const fa = a.peerId === meId() ? (finishSentAt || Infinity) : (peers.get(a.peerId) ? peers.get(a.peerId).finishAt || Infinity : Infinity);
      const fb = b.peerId === meId() ? (finishSentAt || Infinity) : (peers.get(b.peerId) ? peers.get(b.peerId).finishAt || Infinity : Infinity);
      if (fa !== fb) return fa - fb;
      const da = a.peerId === meId() ? playerDist : (peers.get(a.peerId) && peers.get(a.peerId).lastSnap ? peers.get(a.peerId).lastSnap.dist : 0);
      const db = b.peerId === meId() ? playerDist : (peers.get(b.peerId) && peers.get(b.peerId).lastSnap ? peers.get(b.peerId).lastSnap.dist : 0);
      return db - da;
    }).map((s, i) => ({ rank: i + 1, name: (s.name || ('P' + (s.seat + 1))).toUpperCase(), seat: s.seat, isMe: s.peerId === meId() }));
  }
  let finishSentAt = 0;

  // ---------- Per-frame ----------
  function anyAirborne() {
    if (!transport || phase === 'idle') return false;
    if (!grounded || state === 'flyingoff') return true;
    let air = false;
    peers.forEach((p) => {
      if (p.left) return;
      if (p.airborneEvent && nowRaw() - p.airborneEventAt < 400) { if (p.airborneEvent) air = true; return; }
      if (p.lastSnap && p.lastSnap.airborne && nowRaw() - p.lastSeen < 400) air = true;
    });
    return air;
  }
  function sendState() {
    if (!transport) return;
    const snap = {
      type: 'state', seat: mySeat, t: nowSynced() / 1000,
      dist: playerDist, lane: playerX, speed,
      absY: state === 'respawning' ? roadY(playerDist) : carAbsY,
      yaw: car.rotation.y, pitch: car.rotation.x,
      airborne: !grounded || state === 'flyingoff',
      ghost: playerGhost.ghostT > 0, flying: state === 'flyingoff',
      boost: boostActive ? boostLevelActive : 0, braking: !!keys.brake
    };
    transport.broadcast(snap);
  }
  function frame(dtSim, tNow) {
    if (phase === 'idle' || !transport) return;
    // load timeout (captain enforces)
    if (isCaptain && phase === 'loading' && nowRaw() > loadDeadline) {
      seats.slice().forEach((s) => {
        if (s.peerId !== meId() && !loadedSet.has(s.peerId)) {
          transport.sendTo(s.peerId, { type: 'kicked' });
          seats = seats.filter((x) => x.peerId !== s.peerId);
        }
      });
      phase = 'lobby';
      broadcastLobby();
      setStatus('A player failed to load and was removed. Waiting for players…');
      renderLobby();
    }
    if (phase === 'countdown') {
      const rem = (goAtSynced - nowSynced()) / 1000;
      const cd = $('countdown');
      if (rem <= 0) {
        cd.classList.add('hidden');
        state = 'playing';
        phase = 'racing';
        prevLocalAirborne = false;
      } else {
        const n = Math.max(1, Math.min(3, Math.ceil(rem)));
        if (n !== countdownShown) {
          countdownShown = n;
          cd.textContent = String(n);
          cd.classList.remove('go', 'pop'); void cd.offsetWidth; cd.classList.add('pop');
          beep(440, 0.16, 'square', 0.12);
        }
      }
      return;
    }
    if (phase !== 'racing') return;
    try { interpolateRemotes(dtSim); detectHits(dtSim); updateHitSparks(dtSim); } catch (e) { window.__mpErr = String(e && e.stack || e); }
    // airborne transition events (tighten slow-mo agreement)
    const airNow = !grounded || state === 'flyingoff';
    if (airNow !== prevLocalAirborne) { prevLocalAirborne = airNow; transport.broadcast({ type: 'airborne', on: airNow }); }
    // local finish event
    if (!finishSent && playerDist >= TOTAL_DIST) {
      finishSent = true; finishSentAt = nowSynced();
      transport.broadcast({ type: 'finish', seat: mySeat, at: finishSentAt });
      maybeFinalize();
    }
    // disconnect sweep (missed-signal ghost-out)
    peers.forEach((p) => {
      if (p.peerId === meId()) return; // never sweep ourselves (our own entry receives no messages)
      if (!p.left && p.seat >= 0 && nowRaw() - p.lastSeen > LEAVE_AFTER_MS) onPeerLeft(p.peerId, false);
    });
    stateTimer += dtSim;
    if (stateTimer >= STATE_HZ_MS / 1000) { stateTimer = 0; sendState(); }
  }

  // ---------- Public API + UI wiring ----------
  function resetLobbyForRematch() {
    if (audioCtx) audioCtx.suspend(); // back in the lobby: silent until the next countdown resumes audio
    phase = 'lobby';
    readySet.clear(); loadedSet.clear();
    if (isCaptain) loadedSet.delete(meId());
    myReady = false; allLoadedFlag = false; envIndex = -1;
    finishSent = false; finalSent = false; finishSentAt = 0;
    seats.forEach((s) => { const p = peers.get(s.peerId); if (p) { p.finished = false; p.finishAt = 0; p.buffer = []; } });
    processedHits.clear();
    state = 'mpready';
    showLobby(isCaptain ? 'Room full — choose the world for the rematch!' : 'Waiting for captain to choose the world…');
    renderLobby();
  }
  function buildEnvGrid() {
    const grid = $('mpEnvGrid');
    if (!grid || grid.children.length) return;
    ZONES.forEach((z, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'level-btn';
      b.dataset.env = String(i);
      const slug = z.name.toLowerCase().replace(/ /g, '-');
      const img = document.createElement('img');
      img.className = 'world-thumb';
      img.src = 'images/worlds/' + slug + '.jpg';
      img.alt = z.name + ' world preview';
      const span = document.createElement('span');
      span.className = 'lvl-name';
      span.textContent = z.name;
      b.appendChild(img); b.appendChild(span);
      b.addEventListener('click', () => confirmEnv(i));
      grid.appendChild(b);
    });
  }
  function bindUi() {
    buildEnvGrid();
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
    setInterval(updateJoinTimer, 250);
    // MULTIPLAYER is now a static section label: CREATE GROUP / JOIN GROUP below are always visible (no hover/tap expand).
    on('mpCreateBtn', () => { if (typeof initAudio === 'function') initAudio(); createRoom(MAX_PLAYERS); }); // CREATE GROUP: instant room, no size picker; 100s join window (initAudio starts the shared music loop)
    on('mpJoinBtn', () => { if (typeof initAudio === 'function') initAudio(); hide($('mainMenu')); show($('mpJoin')); const inp = $('mpCodeInput'); if (inp) inp.focus(); });
    on('mpJoinBackBtn', () => { hide($('mpJoin')); show($('mainMenu')); });
    on('mpJoinGoBtn', () => joinRoom($('mpCodeInput') ? $('mpCodeInput').value : ''));
    on('mpCopyCodeBtn', () => {
      const btn = $('mpCopyCodeBtn');
      const done = () => { if (btn) { btn.textContent = 'COPIED ✓'; setTimeout(() => { btn.textContent = 'COPY'; }, 1500); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(roomCode).then(done, done);
      else done();
    });
    on('mpReadyBtn', () => { if (typeof initAudio === 'function') initAudio(); toggleReady(); });
    let leaveArmed = false, leaveArmTimer = null;
    on('mpLeaveBtn', () => { // two-step confirm in the lobby: first click arms, second click leaves
      const b = $('mpLeaveBtn');
      if (!leaveArmed) {
        leaveArmed = true;
        if (b) b.textContent = 'CLICK AGAIN TO LEAVE';
        leaveArmTimer = setTimeout(() => { leaveArmed = false; if (b) b.textContent = 'LEAVE ROOM'; }, 3000);
        return;
      }
      clearTimeout(leaveArmTimer); leaveArmed = false;
      if (b) b.textContent = 'LEAVE ROOM';
      leaveToMenu();
    });
    on('mpResumeBtn', () => resumeRace());
    on('mpQuitBtn', () => leaveToMenu());
    if (location.protocol === 'file:') menuError('Multiplayer needs the site served over http/https (not file://) — single-player works as usual.');
  }

  window.MP = {
    frame,
    anyAirborne,
    standings: standingsList,
    setName: changeMyName,
    createRoom,
    joinRoom,
    leaveRoom: () => leaveToMenu(),
    pickEnv: confirmEnv,
    toggleReady,
    onFinishRedirect: resetLobbyForRematch,
    debug: () => ({
      phase, isCaptain, mySeat, roomSize, roomCode, envIndex,
      clock: { offsetMs: +clockOffset.toFixed(1), synced: +nowSynced().toFixed(1), wall: Date.now(), goAt: +goAtSynced.toFixed(1) },
      seats: seats.map((s) => ({ seat: s.seat, name: s.name, peerId: s.peerId, ready: readySet.has(s.peerId), loaded: loadedSet.has(s.peerId), left: !!s.left })),
      peers: [...peers.values()].map((p) => ({ peerId: p.peerId, seat: p.seat, name: p.name, left: p.left, dist: p.lastSnap ? p.lastSnap.dist : 0, lane: p.lastSnap ? +p.lastSnap.lane.toFixed(1) : 0, speed: p.lastSnap ? Math.round(p.lastSnap.speed) : 0, approach: p.approach, hitCd: +(p.hitCd || 0).toFixed(2) })),
      pairs: [...pairApproach.entries()].map(([k, v]) => k + '=' + v.strikerSeat + '/cool' + v.cool.toFixed(2) + '/rel' + v._rel + '/lane' + v._lane + '/v' + v._vert + '/a' + v._air + '/clr' + v._clrA + ',' + v._clrB),
      err: window.__mpErr || null,
      lastHit: window.__mpLastHit || null
    }),
    _test: { makeTransport }
  };
  bindUi();
})();
