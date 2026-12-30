/* Ludo Khelum 3D - the Blender board, driven by the same rules engine (engine.js).
   The 3D scene only displays the logical state; it never decides the rules. */
(function () {
  'use strict';
  const { LudoGame, TRACK, PLAYERS, TRACK_STEPS, FINISH } = window.LudoEngine;
  const game = new LudoGame();
  const COLORS = { red: '#FF1010', green: '#079B36', yellow: '#FFE000', blue: '#079BEA' };
  const VIEW_ROT = { red: Math.PI, green: Math.PI / 2, yellow: 0, blue: -Math.PI / 2 };
  const cfgOf = (id) => PLAYERS.find((x) => x.id === id);
  const cellToXZ = (c, r) => [c - 7, r - 7]; // 15x15 grid centred on the board

  // ---------- sounds ----------
  let actx = null;
  function AC() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; }
  function blip(freq, dur, type, vol, delay) {
    try {
      const a = AC(), t = a.currentTime + (delay || 0);
      const o = a.createOscillator(), gn = a.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.1));
      o.connect(gn); gn.connect(a.destination); o.start(t); o.stop(t + (dur || 0.1) + 0.02);
    } catch (e) {}
  }
  const sfx = {
    rattle() { blip(300 + Math.random() * 900, 0.045, 'square', 0.04); blip(200 + Math.random() * 600, 0.04, 'triangle', 0.03, 0.02); },
    rollTick() { blip(500 + Math.random() * 500, 0.03, 'square', 0.03); },
    land() { blip(120, 0.18, 'sawtooth', 0.12); blip(90, 0.22, 'triangle', 0.1, 0.03); },
    step(i) { blip(520 + i * 40, 0.05, 'triangle', 0.05); },
    capture() { blip(700, 0.08, 'sawtooth', 0.08); blip(350, 0.2, 'sawtooth', 0.08, 0.08); },
    turn() { blip(660, 0.06, 'triangle', 0.05); blip(880, 0.06, 'triangle', 0.04, 0.07); },
    win() { [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.25, 'triangle', 0.09, i * 0.13)); },
  };

  // ---------- renderer ----------
  const host = document.getElementById('scene');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f1e);
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 400);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x1a1f2b, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(14, 26, 16);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -24; key.shadow.camera.right = 24;
  key.shadow.camera.top = 24; key.shadow.camera.bottom = -24;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd75e, 1.0);
  rim.position.set(-16, 12, -18);
  scene.add(rim);

  // ---------- orbit camera ----------
  let camYaw = 0, camPitch = 0.18, camDist = 30; // start looking straight down at the table, then drag to orbit
  const camTarget = new THREE.Vector3(0, 0.8, 0);
  let dragging = false, lastX = 0, lastY = 0;
  function updateCamera() {
    const rot = VIEW_ROT[viewColor()] || 0;
    const yaw = camYaw + rot;
    camera.position.set(
      camTarget.x + Math.sin(yaw) * Math.sin(camPitch) * camDist,
      camTarget.y + Math.cos(camPitch) * camDist,
      camTarget.z + Math.cos(yaw) * Math.sin(camPitch) * camDist
    );
    camera.lookAt(camTarget);
  }
  renderer.domElement.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('pointerup', () => { dragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    camYaw -= (e.clientX - lastX) * 0.006;
    camPitch = Math.max(0.35, Math.min(1.35, camPitch - (e.clientY - lastY) * 0.004));
    lastX = e.clientX; lastY = e.clientY;
  });
  renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); camDist = Math.max(16, Math.min(60, camDist + e.deltaY * 0.02)); }, { passive: false });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------- load the board ----------
  const tokenObjs = {}; // 'RED_1' -> Object3D
  const tokenBaseY = {}; // resting height of each token on the board
  let diceObj = null, diceFaces = {}, boardTopY = 1.0, model = null;
  const TOKEN_TARGETS = {}; // tokenId -> [x,z]
  let anim = null, animCells = null, animI = 0, animT0 = 0;

  function tokenCell(pl, t) {
    const cfg = cfgOf(pl.id);
    const loc = game.locate(t, pl.id);
    if (loc.kind === 'base') return cfg.base[loc.slot];
    if (loc.kind === 'track' || loc.kind === 'lane') return [loc.col, loc.row];
    return [7, 7];
  }
  function cellForPos(plId, pos) {
    const cfg = cfgOf(plId);
    if (pos < TRACK_STEPS) { const [r, c] = TRACK[(cfg.start + pos) % 52]; return [c, r]; }
    if (pos < FINISH) { const [r, c] = cfg.lane[pos - TRACK_STEPS]; return [c, r]; }
    return [7, 7];
  }
  function layoutAll() {
    const byCell = new Map();
    game.players.forEach((pl) => {
      pl.tokens.forEach((t) => {
        const [c, r] = tokenCell(pl, t);
        const key = c + ',' + r;
        if (!byCell.has(key)) byCell.set(key, []);
        byCell.get(key).push(t.id);
      });
    });
    byCell.forEach((ids, key) => {
      const [c, r] = key.split(',').map(Number);
      const [bx, bz] = cellToXZ(c, r);
      ids.forEach((id, i) => {
        const n = ids.length;
        const ox = n > 1 ? Math.cos(i * 2.1) * 0.22 : 0;
        const oz = n > 1 ? Math.sin(i * 2.1) * 0.22 : 0;
        TOKEN_TARGETS[id] = [bx + ox, bz + oz];
        if (tokenObjs[id]) { tokenObjs[id].position.x = bx + ox; tokenObjs[id].position.z = bz + oz; }
      });
    });
  }
  function syncOthers(exceptId) {
    layoutAll();
    if (exceptId && tokenObjs[exceptId] && TOKEN_TARGETS[exceptId]) {
      tokenObjs[exceptId].position.x = TOKEN_TARGETS[exceptId][0];
      tokenObjs[exceptId].position.z = TOKEN_TARGETS[exceptId][1];
    }
  }

  function loadBoard(onLoad, onError) {
    const loader = new THREE.GLTFLoader();
    if (location.protocol === 'file:' && window.LUDO_GLB_B64) { // file:// blocks local fetches: decode the embedded copy
      const bin = atob(window.LUDO_GLB_B64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      loader.parse(buf.buffer, '', onLoad, onError);
    } else {
      loader.load('ludo-board.glb', onLoad, undefined, onError);
    }
  }
  loadBoard((gltf) => {
    model = gltf.scene;
    scene.add(model);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.x -= center.x; // centre horizontally only: Y stays the real tabletop height
    model.position.z -= center.z;
    const surf = model.getObjectByName('Ludo_Surface');
    if (surf) { const sb = new THREE.Box3().setFromObject(surf); boardTopY = sb.max.y; }
    model.traverse((o) => {
      if (/^Hand_|^Panel_/.test(o.name)) o.visible = false; // hands/panels not needed in play
      if (/^Token_[A-Za-z]+_[0-9]$/.test(o.name)) { const id = o.name.replace('Token_', '').toUpperCase(); tokenObjs[id] = o; tokenBaseY[id] = o.position.y; }
      if (o.name === 'Dice') diceObj = o;
      if (o.name.startsWith('Dice_Dot_')) {
        const num = parseInt(o.name.split('_')[2], 10);
        if (!diceFaces[num]) diceFaces[num] = new THREE.Vector3();
        diceFaces[num].add(o.position.clone().normalize());
      }
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    // white halo + colored ring under every chip: readable on ANY square, even its own home color
    const ringGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.02, 24);
    const haloGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.015, 24);
    Object.keys(tokenObjs).forEach((id) => {
      const col = id.split('_')[0].toLowerCase();
      const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
      halo.position.y = -0.25;
      tokenObjs[id].add(halo);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: COLORS[col] || '#fff', transparent: true, opacity: 1 }));
      ring.position.y = -0.23;
      tokenObjs[id].add(ring);
      tokenObjs[id].scale.setScalar(1.25);
    });
    // guaranteed-visible chip markers: a bright disc pair floating just above each chip
    const markGeoW = new THREE.CylinderGeometry(0.36, 0.36, 0.05, 24);
    const markGeoC = new THREE.CylinderGeometry(0.27, 0.27, 0.09, 24);
    Object.keys(tokenObjs).forEach((id) => {
      const col = id.split('_')[0].toLowerCase();
      const grp = new THREE.Group();
      const w = new THREE.Mesh(markGeoW, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const cc = new THREE.Mesh(markGeoC, new THREE.MeshBasicMaterial({ color: COLORS[col] || '#fff' }));
      cc.position.y = 0.06;
      grp.add(w); grp.add(cc);
      grp.position.y = 0.55;
      tokenObjs[id].add(grp);
    });
    Object.keys(diceFaces).forEach((n) => diceFaces[n].normalize());
    diceHome.set(0, boardTopY + 1.2, 0); // the dice lives above the board centre
    if (diceObj) diceObj.position.copy(diceHome);
    layoutAll();
    render();
    window.__ready = true;
  }, undefined, (e) => { document.getElementById('hint').textContent = 'Could not load the 3D board: ' + e; });

  // ---------- dice ----------
  let shaking = false, shakeIv = null, diceAnimating = false, shakeStart = 0;
  const MAX_SHAKE = 20000;
  const diceHome = new THREE.Vector3(0, 0, 0);
  function faceQuaternion(v) {
    const n = diceFaces[v] || new THREE.Vector3(0, 1, 0);
    return new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 1, 0));
  }
  function canShake() { return !diceAnimating && !anim && game.dice === null && !game.winner; }
  function startShake() {
    if (!canShake() || shaking) return;
    if (!diceObj) { diceHome.set(0, boardTopY + 1.2, 0); }
    shaking = true; shakeStart = performance.now();
    shakeIv = setInterval(() => {
      sfx.rattle();
      if (diceObj) { diceObj.position.set(diceHome.x + (Math.random() - 0.5) * 0.5, diceHome.y + Math.random() * 0.6, diceHome.z + (Math.random() - 0.5) * 0.5); diceObj.rotation.x += 0.6; diceObj.rotation.z += 0.5; }
      if (performance.now() - shakeStart >= MAX_SHAKE) throwDice();
    }, 90);
    sfx.rattle();
  }
  function throwDice() {
    if (!shaking) return;
    shaking = false; clearInterval(shakeIv); shakeIv = null;
    diceAnimating = true;
    const v = game.roll();
    const tumbleMs = 700 + Math.random() * 900;
    const t0 = performance.now();
    const finalQ = faceQuaternion(v);
    const iv = setInterval(() => {
      const el = performance.now() - t0;
      if (diceObj) {
        if (el < tumbleMs) {
          diceObj.position.set(diceHome.x + (Math.random() - 0.5) * 0.8, diceHome.y + Math.random() * 1.2, diceHome.z + (Math.random() - 0.5) * 0.8);
          diceObj.rotation.x += 0.7; diceObj.rotation.y += 0.5;
          sfx.rollTick();
        } else {
          clearInterval(iv);
          diceObj.position.copy(diceHome);
          diceObj.quaternion.copy(finalQ);
          sfx.land();
          diceAnimating = false;
          render();
          if (!game.moves().length) setTimeout(() => { if (!game.winner && game.dice !== null && !game.moves().length) { game.pass(); sfx.turn(); render(); } }, 900);
        }
      } else { clearInterval(iv); diceAnimating = false; }
    }, 90);
  }

  // ---------- moves ----------
  function animateToken(tokenId, cells, done) {
    anim = { tokenId, done };
    animCells = cells; animI = 0; animT0 = performance.now();
    sfx.step(0);
    const iv = setInterval(() => {
      animI++;
      if (animI >= animCells.length) {
        clearInterval(iv);
        const o = tokenObjs[tokenId];
        const last = animCells[animCells.length - 1];
        const [fx, fz] = cellToXZ(last[0], last[1]);
        if (o) { o.position.x = fx; o.position.z = fz; o.position.y = tokenBaseY[tokenId] != null ? tokenBaseY[tokenId] : boardTopY; }
        anim = null;
        if (done) done();
        return;
      }
      const [c, r] = animCells[animI];
      const [x, z] = cellToXZ(c, r);
      TOKEN_TARGETS[tokenId] = [x, z];
      sfx.step(animI);
      animT0 = performance.now();
    }, 130);
  }
  function tryMove(t) {
    if (anim || diceAnimating || game.dice === null) return false;
    const m = game.moves().find((x) => x.tokenId === t.id);
    if (!m) return false;
    const pl = game.current();
    const cells = [];
    if (m.from < 0) cells.push(tokenCell(pl, { pos: 0 }));
    else for (let pos = m.from + 1; pos <= m.to; pos++) cells.push(cellForPos(pl.id, pos));
    const res = game.move(t.id);
    if (!res.ok) return false;
    if (cells.length) {
      animateToken(t.id, cells, () => {
        syncOthers(t.id); // captured tokens are already back in base in the 3D view
        if (res.captures.length) sfx.capture();
        if (res.winner) sfx.win(); else sfx.turn();
        render();
      });
    }
    return true;
  }

  // ---------- click (raycast) ----------
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  renderer.domElement.addEventListener('click', (e) => {
    if (!model || anim || diceAnimating) return;
    const moves = game.moves();
    if (!moves.length) return;
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    ray.setFromCamera(mouse, camera);
    const cur = game.current();
    const targets = cur.tokens.filter((t) => moves.some((m) => m.tokenId === t.id)).map((t) => ({ t, o: tokenObjs[t.id] })).filter((x) => x.o);
    const hits = ray.intersectObjects(targets.map((x) => x.o), true);
    if (!hits.length) return;
    let hit = hits[0].object;
    while (hit && hit.parent && !targets.some((x) => x.o === hit)) hit = hit.parent;
    const found = targets.find((x) => x.o === hit);
    if (found) tryMove(found.t);
  });

  // ---------- HUD ----------
  const turnChip = document.getElementById('turnChip');
  const hint = document.getElementById('hint');
  const playersEl = document.getElementById('players');
  const winnerEl = document.getElementById('winner');
  const viewColor = () => game.current().id;
  function render() {
    const cur = game.current();
    turnChip.textContent = game.winner ? '' : cur.name + "'s turn";
    turnChip.style.background = game.winner ? 'transparent' : COLORS[cur.id];
    hint.textContent = game.winner ? '' : (diceAnimating ? 'Dice is rolling…' : (game.dice === null ? 'Hold the dice to shake, release to throw' : (game.moves().length ? 'Pick a highlighted token' : 'No moves - passing…')));
    playersEl.innerHTML = game.players.map((pl) => {
      const base = pl.tokens.filter((t) => t.pos < 0).length;
      const home = pl.tokens.filter((t) => t.pos >= FINISH).length;
      return '<div class="pl-row' + (pl.id === cur.id && !game.winner ? ' active' : '') + '"><span class="dot" style="background:' + COLORS[pl.id] + '"></span>' + pl.name + ' <span class="pl-stats">base ' + base + ' \u00b7 home ' + home + '</span></div>';
    }).join('');
    if (game.winner) { winnerEl.classList.remove('hidden'); winnerEl.textContent = game.players.find((x) => x.id === game.winner).name + ' WINS!'; }
    else winnerEl.classList.add('hidden');
  }

  const diceBox = document.getElementById('diceBox');
  diceBox.addEventListener('pointerdown', (e) => { e.preventDefault(); startShake(); });
  window.addEventListener('pointerup', () => { if (shaking) throwDice(); });

  renderer.setAnimationLoop(() => {
    updateCamera();
    const tNow = performance.now() / 1000;
    const movable = new Set(game.moves().map((m) => m.tokenId));
    Object.keys(tokenObjs).forEach((id) => {
      const o = tokenObjs[id];
      const s = (movable.has(id) ? 1 + 0.12 * Math.sin(tNow * 6) : 1) * 1.25; // chips stay big
      o.scale.set(s, s, s);
    });
    if (anim && animCells && tokenObjs[anim.tokenId]) { // hop while stepping
      const ph = Math.min(1, (performance.now() - animT0) / 130);
      tokenObjs[anim.tokenId].position.y = (tokenBaseY[anim.tokenId] != null ? tokenBaseY[anim.tokenId] : boardTopY) + Math.sin(ph * Math.PI) * 0.7;
    }
    renderer.render(scene, camera);
  });
  updateCamera();
  render();

  window.__ludo = game;
  window.__ludo3d = { startShake, throwDice, tryMove, tokens: () => Object.keys(tokenObjs), tokenPos: (id) => tokenObjs[id] ? tokenObjs[id].position.toArray().map((v) => +v.toFixed(2)) : null };
})();
