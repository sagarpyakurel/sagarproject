/* CHECK 1 - rules engine tests. Run: node engine.test.js */
const { LudoGame, TRACK, PLAYERS, SAFE, TRACK_STEPS, LANE_STEPS, FINISH } = require('./engine.js');

const results = [];
function test(name, fn) {
  try {
    const ev = fn();
    results.push({ name, pass: true, ev: ev || 'ok' });
  } catch (e) {
    results.push({ name, pass: false, ev: e.message });
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}
const diceRng = (...vals) => {
  let i = 0;
  return () => ((vals[i++ % vals.length] - 1) / 6) + 0.001;
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---------------- board ----------------
test('exactly 16 unique tokens', () => {
  const g = new LudoGame();
  const ids = g.players.flatMap((p) => p.tokens.map((t) => t.id));
  assert(ids.length === 16, 'got ' + ids.length);
  assert(new Set(ids).size === 16, 'duplicate ids');
  return ids.join(' ');
});

test('52-position shared track is continuous and closed', () => {
  assert(TRACK.length === 52, 'length ' + TRACK.length);
  assert(new Set(TRACK.map((c) => c.join(','))).size === 52, 'duplicate cells');
  for (let i = 0; i < 52; i++) {
    const a = TRACK[i], b = TRACK[(i + 1) % 52];
    const dd = dist(a, b);
    const straight = dd === 1;
    const corner = Math.abs(a[0] - b[0]) === 1 && Math.abs(a[1] - b[1]) === 1;
    assert(straight || corner, 'break between ' + a + ' and ' + b);
  }
  return '52 cells, closed';
});

test('four player entry positions are distinct and valid', () => {
  const starts = PLAYERS.map((p) => p.start);
  assert(new Set(starts).size === 4, 'starts not distinct');
  starts.forEach((s) => assert(s >= 0 && s < 52, 'bad start ' + s));
  return starts.join(',');
});

test('four home lanes connect correctly', () => {
  PLAYERS.forEach((pl) => {
    assert(pl.lane.length === 5, pl.id + ' lane length');
    assert((pl.start + TRACK_STEPS) % 52 === pl.laneEntry, pl.id + ' lane entry mismatch');
    assert(dist(TRACK[pl.laneEntry], pl.lane[0]) === 1, pl.id + ' lane does not start next to its entry');
    for (let i = 0; i < 4; i++) assert(dist(pl.lane[i], pl.lane[i + 1]) === 1, pl.id + ' lane break');
    pl.lane.forEach((c) => assert(!TRACK.some((t) => t[0] === c[0] && t[1] === c[1]), pl.id + ' lane overlaps track'));
  });
  return '4 lanes, 5 cells each';
});

test('four starting bases (4 slots each)', () => {
  PLAYERS.forEach((pl) => {
    assert(pl.base.length === 4, pl.id + ' base slots');
    assert(new Set(pl.base.map((c) => c.join(','))).size === 4, pl.id + ' duplicate base slots');
  });
  return '16 base slots';
});

// ---------------- dice ----------------
test('dice always 1..6', () => {
  const g = new LudoGame({ rng: Math.random });
  const seen = new Set();
  let guard = 0;
  while (seen.size < 6 && guard++ < 5000) {
    const v = g.roll();
    if (v !== null) { assert(v >= 1 && v <= 6, 'bad dice ' + v); seen.add(v); g.dice = null; }
  }
  assert(seen.size === 6, 'not all values seen');
  return '1-6 seen';
});

test('cannot roll twice in one turn', () => {
  const g = new LudoGame({ rng: diceRng(3) });
  g.roll();
  assert(g.roll() === null, 'second roll allowed');
  return 'second roll rejected';
});

// ---------------- movement ----------------
test('must roll 6 to leave base', () => {
  const g = new LudoGame({ rng: diceRng(5) });
  g.roll();
  assert(g.moves().length === 0, 'moved out on a 5');
  g.dice = null;
  g.rng = diceRng(6);
  g.roll();
  assert(g.moves().some((m) => m.from === -1), 'no base move on 6');
  return 'only on 6';
});

test('normal token movement', () => {
  const g = new LudoGame({ rng: diceRng(6) });
  g.roll();
  const m = g.moves().find((x) => x.from === -1);
  g.move(m.tokenId);
  g.dice = null; g.rng = diceRng(3);
  g.roll();
  const t = g.current().tokens.find((x) => x.pos === 0);
  const r = g.move(t.id);
  assert(r.ok && t.pos === 3, 'pos ' + t.pos);
  return '0 -> 3';
});

test('extra roll after six', () => {
  const g = new LudoGame({ rng: diceRng(6) });
  const turn0 = g.turn;
  g.roll();
  g.move(g.moves()[0].tokenId);
  assert(g.turn === turn0, 'turn changed after a six');
  return 'same player again';
});

test('three consecutive sixes forfeit', () => {
  const g = new LudoGame({ rng: diceRng(6) });
  const turn0 = g.turn;
  for (let i = 0; i < 3; i++) {
    g.roll();
    if (g.moves().length) g.move(g.moves()[0].tokenId);
    else g.pass();
  }
  assert(g.turn !== turn0, 'turn did not pass after three sixes');
  return 'turn passed';
});

test('no-legal-move handling (pass)', () => {
  const g = new LudoGame({ rng: diceRng(3) });
  const turn0 = g.turn;
  g.roll();
  if (g.moves().length === 0) {
    assert(g.pass() === true, 'pass rejected');
    assert(g.turn !== turn0, 'turn did not advance');
  }
  return 'pass advances turn';
});

// ---------------- capture ----------------
function setupChase(redPos, greenPos) {
  const g = new LudoGame({ rng: diceRng(1) });
  g.players[0].tokens[0].pos = redPos;
  g.players[1].tokens[0].pos = greenPos;
  return g;
}

test('capture sends an opponent home', () => {
  // red at track pos 5, green standing on red's target cell (absolute track index 6) -> red rolls 1
  const g = setupChase(5, (6 - PLAYERS[1].start + 52) % 52); // green-relative pos for absolute cell 6
  const ti = (PLAYERS.find((p) => p.id === 'red').start + 6) % 52;
  assert(!SAFE.has(ti), 'test cell is safe');
  g.roll();
  const r = g.move('RED_1');
  assert(r.ok && r.captures.includes('GREEN_1'), 'no capture ' + JSON.stringify(r));
  assert(g.players[1].tokens[0].pos === -1, 'green not home');
  return 'GREEN_1 captured';
});

test('safe square protects', () => {
  // land on index 8 (safe): red 7 -> 8, green standing on 8
  const g = new LudoGame({ rng: diceRng(1) });
  // find green pos that lands on track 8: green start 13 -> pos = (8 - 13 + 52) % 52 = 47
  g.players[0].tokens[0].pos = 7;
  g.players[1].tokens[0].pos = 47;
  const ti = (PLAYERS[0].start + 8) % 52;
  assert(SAFE.has(ti), 'cell 8 should be safe');
  g.roll();
  const r = g.move('RED_1');
  assert(r.ok && r.captures.length === 0, 'captured on a safe cell');
  assert(g.players[1].tokens[0].pos === 47, 'green moved');
  return 'held on safe cell';
});

test('own tokens may stack', () => {
  const g = new LudoGame({ rng: diceRng(3) });
  g.players[0].tokens[0].pos = 5;
  g.players[0].tokens[1].pos = 5;
  g.roll();
  const r = g.move('RED_1');
  assert(r.ok, 'move rejected');
  return 'stack allowed';
});

// ---------------- home lane / finish ----------------
test('home-lane entry', () => {
  const g = new LudoGame({ rng: diceRng(1) });
  g.players[0].tokens[0].pos = TRACK_STEPS - 1; // 49 -> 50 = lane 1
  g.roll();
  g.move('RED_1');
  const loc = g.locate(g.players[0].tokens[0], 'red');
  assert(loc.kind === 'lane' && loc.step === 0, 'not in lane: ' + JSON.stringify(loc));
  return 'entered lane';
});

test('exact roll required to finish', () => {
  const g = new LudoGame({ rng: diceRng(2) });
  g.players[0].tokens[0].pos = FINISH - 1; // 54, needs exactly 1
  g.roll();
  assert(!g.moves().some((m) => m.tokenId === 'RED_1'), 'overshoot allowed');
  g.dice = null; g.rng = diceRng(1);
  g.roll();
  assert(g.moves().some((m) => m.tokenId === 'RED_1'), 'exact move missing');
  return 'no overshoot';
});

test('finished token cannot move', () => {
  const g = new LudoGame({ rng: diceRng(1) });
  g.players[0].tokens[0].pos = FINISH;
  g.roll();
  assert(!g.moves().some((m) => m.tokenId === 'RED_1'), 'home token moved');
  return 'protected';
});

test('win detection', () => {
  const g = new LudoGame({ rng: diceRng(1) });
  g.players[0].tokens.forEach((t, i) => { t.pos = i === 3 ? FINISH - 1 : FINISH; });
  g.roll();
  const r = g.move('RED_4');
  assert(r.ok && g.winner === 'red', 'no winner: ' + g.winner);
  return 'red wins';
});

// ---------------- invalid actions ----------------
test('invalid token selection', () => {
  const g = new LudoGame({ rng: diceRng(3) });
  g.roll();
  const r = g.move('GREEN_1'); // not this player's token
  assert(!r.ok, 'wrong player token accepted');
  const r2 = g.move('NOPE');
  assert(!r2.ok, 'unknown token accepted');
  return 'rejected';
});

test('turn order advances after a normal move', () => {
  const g = new LudoGame({ rng: diceRng(6) });
  g.roll();
  g.move(g.moves()[0].tokenId);
  g.dice = null; g.rng = diceRng(2);
  g.roll();
  if (g.moves().length) g.move(g.moves()[0].tokenId);
  else g.pass();
  assert(g.turn === 1, 'turn ' + g.turn);
  return 'red -> green';
});

// ---------------- report ----------------
const fails = results.filter((r) => !r.pass);
console.log('CHECK 1 - GAME LOGIC AND RULES');
console.log('='.repeat(64));
results.forEach((r) => console.log((r.pass ? 'PASS' : 'FAIL') + '  ' + r.name.padEnd(44) + '  ' + r.ev));
console.log('='.repeat(64));
console.log(results.length + ' tests, ' + fails.length + ' failed');
process.exit(fails.length ? 1 : 0);
