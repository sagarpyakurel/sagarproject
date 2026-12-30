/* Ludo Khelum - playable UI. Rules live in engine.js; this file only draws, animates and forwards input. */
(function () {
  'use strict';
  const { LudoGame, TRACK, PLAYERS, SAFE, TRACK_STEPS, FINISH } = window.LudoEngine;
  const game = new LudoGame();
  const cv = document.getElementById('board');
  const g = cv.getContext('2d');
  const CELL = cv.width / 15;
  const COLORS = { red: '#FF1010', green: '#079B36', yellow: '#FFE000', blue: '#079BEA' };
  const INK = '#14181F';
  const CREAM = '#F6F1E6';
  const VIEW_ROT = { red: Math.PI, green: Math.PI / 2, yellow: 0, blue: -Math.PI / 2 }; // every player sees their own side at the bottom

  const px = (col, row) => [col * CELL + CELL / 2, row * CELL + CELL / 2];
  const cfgOf = (id) => PLAYERS.find((x) => x.id === id);

  // ---------------- sound (Web Audio, synthesized) ----------------
  let actx = null;
  function AC() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function blip(freq, dur, type, vol, delay) {
    try {
      const a = AC();
      const t = a.currentTime + (delay || 0);
      const o = a.createOscillator(), gn = a.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.01);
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
    home() { [523, 659, 784].forEach((f, i) => blip(f, 0.15, 'triangle', 0.07, i * 0.1)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.25, 'triangle', 0.09, i * 0.13)); },
  };

  // ---------------- board drawing ----------------
  function roundRect(x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  }
  function drawBoard() {
    g.fillStyle = CREAM;
    g.fillRect(0, 0, cv.width, cv.height);
    PLAYERS.forEach((pl) => {
      const c0 = pl.base[0][0] - 1.5, r0 = pl.base[0][1] - 1.5;
      g.fillStyle = COLORS[pl.id];
      roundRect(c0 * CELL, r0 * CELL, 6 * CELL, 6 * CELL, 14);
      g.fill();
      pl.base.forEach(([c, r]) => {
        g.beginPath(); g.arc(...px(c, r), CELL * 0.42, 0, Math.PI * 2);
        g.fillStyle = CREAM; g.fill();
      });
    });
    TRACK.forEach(([r, c], i) => {
      g.fillStyle = SAFE.has(i) ? '#FFE9A8' : '#FFFFFF';
      roundRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6, 6);
      g.fill();
      g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
    });
    PLAYERS.forEach((pl) => {
      const [r, c] = TRACK[pl.start];
      g.fillStyle = COLORS[pl.id];
      roundRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6, 6);
      g.fill();
    });
    PLAYERS.forEach((pl) => {
      pl.lane.forEach(([r, c]) => {
        g.fillStyle = COLORS[pl.id];
        roundRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6, 6);
        g.fill();
      });
    });
    const cx = 7 * CELL + CELL / 2, cy = 7 * CELL + CELL / 2;
    const tri = [[[6, 6], [9, 6]], [[9, 6], [9, 9]], [[9, 9], [6, 9]], [[6, 9], [6, 6]]];
    const tcol = ['red', 'green', 'yellow', 'blue'];
    tri.forEach(([[c1, r1], [c2, r2]], i) => {
      g.beginPath();
      g.moveTo(c1 * CELL, r1 * CELL);
      g.lineTo(c2 * CELL, r2 * CELL);
      g.lineTo(cx, cy);
      g.closePath();
      g.fillStyle = COLORS[tcol[i]];
      g.fill();
    });
  }

  // ---------------- token positions ----------------
  let anim = null; // { tokenId, cells, i }
  function tokenCell(pl, t) {
    if (anim && anim.tokenId === t.id) return anim.cells[Math.min(anim.i, anim.cells.length - 1)];
    const cfg = cfgOf(pl.id);
    const loc = game.locate(t, pl.id);
    if (loc.kind === 'base') return cfg.base[loc.slot];
    if (loc.kind === 'track' || loc.kind === 'lane') return [loc.col, loc.row];
    return [7, 7];
  }
  function cellForPos(plId, pos) {
    const cfg = cfgOf(plId);
    if (pos < 0) return null;
    if (pos < TRACK_STEPS) { const [r, c] = TRACK[(cfg.start + pos) % 52]; return [c, r]; }
    if (pos < FINISH) { const [r, c] = cfg.lane[pos - TRACK_STEPS]; return [c, r]; }
    return [7, 7];
  }

  function drawTokens() {
    const movable = new Set(game.moves().map((m) => m.tokenId));
    const byCell = new Map();
    game.players.forEach((pl) => {
      pl.tokens.forEach((t) => {
        const [c, r] = tokenCell(pl, t);
        const key = c + ',' + r;
        if (!byCell.has(key)) byCell.set(key, []);
        byCell.get(key).push({ pl, t });
      });
    });
    byCell.forEach((list) => {
      list.forEach(({ pl, t }, i) => {
        const [c, r] = tokenCell(pl, t);
        let [x, y] = px(c, r);
        if (list.length > 1) { x += Math.cos(i * 2.1) * 7; y += Math.sin(i * 2.1) * 7; }
        const moving = anim && anim.tokenId === t.id;
        if (moving) {
          g.beginPath(); g.arc(x, y, CELL * 0.42, 0, Math.PI * 2);
          g.fillStyle = 'rgba(0, 212, 255, .35)'; g.fill();
        }
        g.beginPath();
        g.arc(x, y, CELL * 0.3, 0, Math.PI * 2);
        g.fillStyle = COLORS[pl.id];
        g.fill();
        g.lineWidth = movable.has(t.id) ? 4 : 2;
        g.strokeStyle = moving ? '#00d4ff' : (movable.has(t.id) ? '#00d4ff' : '#fff');
        g.stroke();
        g.fillStyle = pl.id === 'yellow' ? INK : '#fff';
        g.font = 'bold ' + Math.round(CELL * 0.3) + 'px Arial';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(t.id.split('_')[1], x, y + 1);
      });
    });
  }

  // ---------------- panel ----------------
  const turnChip = document.getElementById('turnChip');
  const diceEl = document.getElementById('diceVal');
  const diceBox = document.getElementById('diceBox');
  const hint = document.getElementById('hint');
  const playersEl = document.getElementById('players');
  const winnerEl = document.getElementById('winner');
  const FACES = ['\u2680', '\u2681', '\u2682', '\u2683', '\u2684', '\u2685'];
  const face = (v) => FACES[v - 1];

  function render() {
    g.save();
    g.clearRect(0, 0, cv.width, cv.height);
    const rot = VIEW_ROT[game.current().id] || 0;
    g.translate(cv.width / 2, cv.height / 2);
    g.rotate(rot);
    g.translate(-cv.width / 2, -cv.height / 2);
    drawBoard();
    drawTokens();
    g.restore();

    const cur = game.current();
    turnChip.textContent = game.winner ? '' : cur.name + "'s turn";
    turnChip.style.background = game.winner ? 'transparent' : COLORS[cur.id];
    hint.textContent = game.winner ? '' : (diceAnimating ? 'Dice is rolling…' : (game.dice === null ? 'Hold the dice to shake, release to throw' : (game.moves().length ? 'Pick a highlighted token' : 'No moves - passing…')));
    playersEl.innerHTML = game.players.map((pl) => {
      const base = pl.tokens.filter((t) => t.pos < 0).length;
      const home = pl.tokens.filter((t) => t.pos >= FINISH).length;
      return '<div class="pl-row' + (pl.id === cur.id && !game.winner ? ' active' : '') + '"><span class="dot" style="background:' + COLORS[pl.id] + '"></span>' + pl.name +
        ' <span class="pl-stats">base ' + base + ' \u00b7 home ' + home + '</span></div>';
    }).join('');
    if (game.winner) {
      winnerEl.classList.remove('hidden');
      winnerEl.textContent = game.players.find((x) => x.id === game.winner).name + ' WINS!';
    } else {
      winnerEl.classList.add('hidden');
    }
  }

  // ---------------- dice: hold to shake (max 20s), release to throw ----------------
  let shaking = false, shakeIv = null, shakeStart = 0, shakeTimeout = null, diceAnimating = false;
  const MAX_SHAKE = 20000;

  function canShake() { return !diceAnimating && !anim && game.dice === null && !game.winner; }
  function startShake() {
    if (!canShake() || shaking) return;
    shaking = true;
    shakeStart = performance.now();
    diceBox.classList.add('shaking');
    shakeIv = setInterval(() => {
      diceEl.textContent = face(1 + Math.floor(Math.random() * 6));
      sfx.rattle();
      if (performance.now() - shakeStart >= MAX_SHAKE) throwDice();
    }, 110);
    sfx.rattle();
  }
  function throwDice() {
    if (!shaking) return;
    shaking = false;
    clearInterval(shakeIv);
    shakeIv = null;
    diceBox.classList.remove('shaking');
    diceAnimating = true;
    const v = game.roll(); // the value is committed here - the tumble only displays it
    const tumbleMs = 700 + Math.random() * 900; // unknown outcome duration, like a real throw
    const t0 = performance.now();
    diceBox.classList.add('tumbling');
    const iv = setInterval(() => {
      if (performance.now() - t0 < tumbleMs) {
        diceEl.textContent = face(1 + Math.floor(Math.random() * 6));
        sfx.rollTick();
      } else {
        clearInterval(iv);
        diceBox.classList.remove('tumbling');
        diceBox.classList.add('landed');
        setTimeout(() => diceBox.classList.remove('landed'), 350);
        diceEl.textContent = face(v);
        sfx.land();
        diceAnimating = false;
        render();
        if (!game.moves().length) {
          setTimeout(() => {
            if (!game.winner && game.dice !== null && !game.moves().length) {
              game.pass();
              sfx.turn();
              render();
            }
          }, 900);
        }
      }
    }, 90);
  }
  diceBox.addEventListener('pointerdown', (e) => { e.preventDefault(); startShake(); });
  window.addEventListener('pointerup', () => throwDice());
  window.addEventListener('pointercancel', () => throwDice());

  // ---------------- token selection + step animation ----------------
  function tryMove(t) {
    if (anim || diceAnimating || game.dice === null) return;
    const pl = game.current();
    const m = game.moves().find((x) => x.tokenId === t.id);
    if (!m) return;
    const cells = [];
    if (m.from < 0) {
      cells.push(cellForPos(pl.id, 0));
    } else {
      for (let pos = m.from + 1; pos <= m.to; pos++) cells.push(cellForPos(pl.id, pos));
    }
    const res = game.move(t.id); // logical state is applied NOW - the animation below is only visual
    if (!res.ok) return;
    if (cells.length) {
      anim = { tokenId: t.id, cells, i: 0 };
      sfx.step(0);
      const iv = setInterval(() => {
        anim.i++;
        if (anim.i >= anim.cells.length) {
          clearInterval(iv);
          anim = null;
          if (res.captures.length) sfx.capture();
          if (res.winner) sfx.win();
          else if (game.current().id !== pl.id) sfx.turn();
          render();
          return;
        }
        sfx.step(anim.i);
        render();
      }, 130);
    } else {
      if (res.captures.length) sfx.capture();
      if (res.winner) sfx.win();
      else sfx.turn();
    }
    render();
  }

  cv.addEventListener('click', (e) => {
    const moves = game.moves();
    if (!moves.length || anim || diceAnimating) return;
    const rect = cv.getBoundingClientRect();
    let mx = (e.clientX - rect.left) * (cv.width / rect.width);
    let my = (e.clientY - rect.top) * (cv.height / rect.height);
    const rot = VIEW_ROT[game.current().id] || 0;
    const dx = mx - cv.width / 2, dy = my - cv.height / 2;
    const ix = cv.width / 2 + dx * Math.cos(-rot) - dy * Math.sin(-rot);
    const iy = cv.height / 2 + dx * Math.sin(-rot) + dy * Math.cos(-rot);
    const cur = game.current();
    let best = null, bestD = 24;
    cur.tokens.forEach((t) => {
      if (!moves.some((m) => m.tokenId === t.id)) return;
      const [c, r] = tokenCell(cur, t);
      const [x, y] = px(c, r);
      const d = Math.hypot(x - ix, y - iy);
      if (d < bestD) { bestD = d; best = t; }
    });
    if (best) tryMove(best);
  });

  render();
  window.__ludo = game; // exposed for debugging / automated checks
  window.__ludoUi = { startShake, throwDice, tryMove };
})();
