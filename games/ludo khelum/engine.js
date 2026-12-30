/* Ludo rules engine - pure logic, independent of any rendering.
   15x15 board. Track is 52 shared cells; each player enters at its own start cell,
   walks 50 track cells, then 5 private lane cells, then home (56 steps total). */
(function (root) {
  'use strict';

  // ---------- board configuration ----------
  // 52 shared track cells in clockwise order, [row, col] on the 15x15 grid.
  const TRACK = [
    [6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],[0,6],[0,7],[0,8],[1,8],
    [2,8],[3,8],[4,8],[5,8],[6,9],[6,10],[6,11],[6,12],[6,13],[6,14],[7,14],[8,14],[8,13],
    [8,12],[8,11],[8,10],[8,9],[9,8],[10,8],[11,8],[12,8],[13,8],[14,8],[14,7],[14,6],[13,6],
    [12,6],[11,6],[10,6],[9,6],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0],[7,0],[6,0],
  ];

  const PLAYERS = [
    { id: 'red',    name: 'Red',    color: '#FF1010', start: 0,  laneEntry: 50, lane: [[7,1],[7,2],[7,3],[7,4],[7,5]],       base: [[1.5,1.5],[3.5,1.5],[1.5,3.5],[3.5,3.5]] },
    { id: 'green',  name: 'Green',  color: '#079B36', start: 13, laneEntry: 11, lane: [[1,7],[2,7],[3,7],[4,7],[5,7]],       base: [[10.5,1.5],[12.5,1.5],[10.5,3.5],[12.5,3.5]] },
    { id: 'yellow', name: 'Yellow', color: '#FFE000', start: 26, laneEntry: 24, lane: [[7,13],[7,12],[7,11],[7,10],[7,9]],   base: [[10.5,10.5],[12.5,10.5],[10.5,12.5],[12.5,12.5]] },
    { id: 'blue',   name: 'Blue',   color: '#079BEA', start: 39, laneEntry: 37, lane: [[13,7],[12,7],[11,7],[10,7],[9,7]],   base: [[1.5,10.5],[3.5,10.5],[1.5,12.5],[3.5,12.5]] },
  ];

  // safe cells: the four start cells + four classic star cells
  const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

  const TRACK_STEPS = 50;   // shared cells walked before the lane
  const LANE_STEPS = 5;     // private lane cells
  const FINISH = TRACK_STEPS + LANE_STEPS; // pos 55 = home

  // ---------- game ----------
  class LudoGame {
    constructor(opts) {
      opts = opts || {};
      this.rng = opts.rng || Math.random;
      this.startTokens = opts.startTokens !== false; // must roll 6 to leave base
      this.extraOnSix = opts.extraOnSix !== false;
      this.threeSixesForfeit = opts.threeSixesForfeit !== false;
      this.blockades = !!opts.blockades;
      this.players = PLAYERS.map((pl) => ({
        id: pl.id, name: pl.name, color: pl.color,
        tokens: [1, 2, 3, 4].map((n) => ({ id: pl.id.toUpperCase() + '_' + n, pos: -1 })), // -1 = base
      }));
      this.turn = 0;
      this.dice = null;
      this.consecutiveSixes = 0;
      this.winner = null;
      this.log = [];
    }

    static playerOf(id) { return PLAYERS.find((p) => p.id === id); }

    current() { return this.players[this.turn]; }

    // physical cell of a token: {kind, row, col, index}
    locate(token, playerId) {
      const pl = PLAYERS.find((p) => p.id === playerId);
      if (token.pos < 0) return { kind: 'base', slot: parseInt(token.id.split('_')[1], 10) - 1 };
      if (token.pos < TRACK_STEPS) {
        const idx = (pl.start + token.pos) % TRACK.length;
        return { kind: 'track', index: idx, row: TRACK[idx][0], col: TRACK[idx][1] };
      }
      if (token.pos < FINISH) {
        const s = token.pos - TRACK_STEPS;
        return { kind: 'lane', step: s, row: pl.lane[s][0], col: pl.lane[s][1] };
      }
      return { kind: 'home' };
    }

    roll() {
      if (this.winner || this.dice !== null) return null;
      const value = 1 + Math.floor(this.rng() * 6);
      this.dice = value;
      if (value === 6) this.consecutiveSixes++; else this.consecutiveSixes = 0;
      this.log.push(this.current().id + ' rolled ' + value);
      return value;
    }

    moves() {
      if (this.winner || this.dice === null) return [];
      if (this.threeSixesForfeit && this.consecutiveSixes >= 3 && this.dice === 6) return []; // third six: forfeit
      const pl = this.current();
      const out = [];
      pl.tokens.forEach((t) => {
        if (t.pos >= FINISH) return; // already home
        if (t.pos < 0) {
          if (this.dice === 6 && this.startTokens) out.push({ tokenId: t.id, from: -1, to: 0 });
          return;
        }
        const to = t.pos + this.dice;
        if (to > FINISH) return; // must be exact
        out.push({ tokenId: t.id, from: t.pos, to });
      });
      // blockades (disabled by default): own stacked tokens block opponents
      return out;
    }

    move(tokenId) {
      const legal = this.moves().find((m) => m.tokenId === tokenId);
      if (!legal) return { ok: false, error: 'illegal move' };
      const pl = this.current();
      const token = pl.tokens.find((t) => t.id === tokenId);
      token.pos = legal.to;
      const captures = [];
      if (legal.to < TRACK_STEPS) {
        const ti = (PLAYERS.find((p) => p.id === pl.id).start + legal.to) % TRACK.length;
        if (!SAFE.has(ti)) {
          this.players.forEach((op) => {
            if (op.id === pl.id) return;
            op.tokens.forEach((ot) => {
              if (ot.pos >= 0 && ot.pos < TRACK_STEPS) {
                const oi = (PLAYERS.find((p) => p.id === op.id).start + ot.pos) % TRACK.length;
                if (oi === ti) { ot.pos = -1; captures.push(ot.id); }
              }
            });
          });
        }
      }
      if (captures.length) this.log.push(pl.id + ' captured ' + captures.join(', '));
      const won = pl.tokens.every((t) => t.pos >= FINISH);
      if (won) { this.winner = pl.id; this.log.push(pl.id + ' wins'); }
      this.log.push(pl.id + ' moved ' + tokenId + ' to ' + legal.to);
      // turn handling
      const rolledSix = this.dice === 6;
      this.dice = null;
      if (rolledSix && this.extraOnSix && !won) {
        if (this.threeSixesForfeit && this.consecutiveSixes >= 3) { this.consecutiveSixes = 0; this.turn = (this.turn + 1) % 4; }
      } else if (!won) {
        this.consecutiveSixes = 0;
        this.turn = (this.turn + 1) % 4;
      }
      return { ok: true, captures, winner: this.winner };
    }

    // called when the roll has no legal move
    pass() {
      if (this.winner || this.dice === null || this.moves().length) return false;
      this.log.push(this.current().id + ' had no move');
      this.dice = null;
      this.consecutiveSixes = 0;
      this.turn = (this.turn + 1) % 4;
      return true;
    }
  }

  const api = { LudoGame, TRACK, PLAYERS, SAFE, TRACK_STEPS, LANE_STEPS, FINISH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LudoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
