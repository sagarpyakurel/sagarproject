# Extreme Boost Racing — Multiplayer Plan (Final, implemented for 2–6 players)

Status: **IMPLEMENTED** (Phases 0–7 built and browser-tested; Phase 8 open-rooms list remains optional/future).
This is the final plan after clarification. Every decision below marked **Locked** was
explicitly confirmed; defaults marked *Default* can be changed by asking.

---

## 1. Goal

Add **online multiplayer racing for 2–6 players** to the existing single-player game (captain-sized rooms of 2–6 players, picked inside the MULTIPLAYER menu):

- No AI rivals in multiplayer — the only cars on the road are the real human players.
- One room creator is the **captain**. After the room fills, the captain picks the
  environment and everyone races in that same world.
- Every human car has its own colour, identical speed/rules to each other, and every
  feature the single-player car has (drive stages, boost, drifting, jumps, hits,
  ghost recovery, live map, rank-only results).
- Flow: **create/join room by code → lobby → captain picks world → everyone loads →
  everyone presses READY → synchronized 3-2-1-GO → race → rank shows 2 seconds →
  back to the same lobby for a rematch.**

## 2. Locked decisions (confirmed during planning)

| # | Decision | Locked rule |
| --- | --- | --- |
| 1 | Finding players | **Room codes first.** Captain creates a room and shares a short code; friends join with it. A public open-rooms list is a later optional phase (Phase 8). |
| 2 | Connection | **PeerJS cloud + WebRTC data connections.** No server of ours in v1. All gameplay code talks to a small transport interface so a self-hosted signalling server can replace PeerJS later without rewriting gameplay. Needs HTTPS or localhost. |
| 3 | Captain | The **room creator** (Seat 1). Picks the environment after the room is full; triggers nothing else — countdown is automatic (Decision 5). |
| 4 | Environment timing | **After the room is full.** Then the choice is locked and broadcast; everyone loads that world. |
| 5 | Countdown trigger | **Auto-start when everyone is loaded and READY.** Captain broadcasts one synchronized “GO at time T”; all clients count down to the same instant. |
| 6 | READY meaning | **READY appears only after loading is finished.** It means “loaded and prepared”. There is no separate lobby-ready step. |
| 7 | Car colours/plates | **By seat:** Seat 1 captain = red “1”, Seat 2 = blue “2”, Seat 3 = yellow “3” *(Default)*. The local car recolours to your seat at race start. Floating **name tags** above opponents, tinted in seat colour. |
| 8 | Multiplayer speeds | **All human cars are high tier: top speed 62**, identical acceleration/boost/drive-stage rules. Single-player tiers (medium, medium-low rivals) do not exist in multiplayer. |
| 9 | Slide boost rule | A qualifying slide (brake + turn drift held ~0.35s, *Default*) **fills charge slowly toward an LV2 cap** (no instant jump). Repeated slides while that boost is unspent do not raise the slide portion above LV2. Hits and normal charging can still reach LV3. Spending boost (activating) re-arms slide charging. **Applies everywhere — single-player too.** |
| 10 | Hit authority | The **captain arbitrates** (changed during implementation — see below): only the captain’s client runs contact detection (same approach logic: behind-and-closing, or who steered into whom) from one consistent viewpoint and broadcasts one HIT event with a unique id; striker gains +2 activated, victim loses 1 and flies off. | Striker-decides was tested first and raced: each client sees its own exact position vs the other’s lagged interpolation, so *both* could believe they were behind/closing and both claimed striker. One viewpoint cannot disagree with itself. |
| 11 | Slow-motion | If **any** human car is airborne, the whole simulation slows to **0.45× for everyone** (from broadcast airborne state, tightened by launch/land events). |
| 12 | Pause in multiplayer | **No race pause.** ESC opens a small menu (Resume = close it, Leave Room = exit). The race keeps running for everyone, including you locally. No audio suspend on this menu (the race is live). |
| 13 | Mid-race disconnect / leaving | After ~5s of no signal the car **ghosts out** (“Player X left the race”). **If only one player remains, that player wins immediately (P1)** through the normal finish/results flow — in a 2-player race an opponent exit is an instant win. No mid-race reconnect in v1. |
| 14 | Captain leaves lobby | Longest-present remaining player is **promoted to captain**; room continues. Captain leaving mid-race changes nothing (captaincy is pre-race only; mesh connections are direct pair-to-pair). |
| 15 | After finish (multiplayer) | Rank shows for **2 seconds**, then everyone returns to the **same lobby room**: captain picks the next world, everyone reloads, READY again — rematch without a new code. (Single-player keeps its current 2s → environment-select flow.) |
| 16 | Third-place max boost | **Exact 3rd place in any room with 3+ players.** Sitting continuously in 3s grants the one-time LV3 boost (all humans are high tier, so all are eligible). It can never trigger in a 2-player room (there is no 3rd place). |
| 17 | Load timeout | A player not loaded ~20s after the world lock is **kicked from the room**; the seat frees up and everyone is notified. |
| 18 | Room filling | A room must be **completely full** (2/2 … 6/6) before the captain can pick a world. A seat freed in the lobby can be re-joined with the same code. |
| 19 | Testing order | Same-machine tabs first (Phases 1–7 gates), then real devices over the internet before calling it done (Phase 9). Same-machine results never count as proof on their own from Phase 4 onward. |

Out of scope for v1: accounts, friends, chat, public matchmaking/list (Phase 8
optional), reconnect mid-race, spectators, >6 humans, mobile touch driving.
Keyboard racing, as today (the BOOST button already works by touch).

## 3. Why it is built this way (constraints of the current game)

- The game is a static site: one simulation in `game/game.js`, no server, no build step,
  Three.js from CDN. PeerJS fits this shape; a custom server can come later (Phase 8).
- The simulation is **non-deterministic** (variable timesteps, randomised elements), so
  input-lockstep networking would desync. Hence **state broadcast + interpolation**
  (Section 6), with discrete events (hits, countdown, finish) for rule outcomes.
- `buildCarMesh()` already builds coloured/numbered variants, and competitors already
  carry the exact state remote cars need (`dist`, `lanePos`, speed, boost, ghost, flying).
  Remote humans will reuse competitor objects/meshes with AI updates skipped.
- Hit attribution is already approach-based in `game.js` — the striker-decides model
  (Decision 10) reuses it instead of inventing a new rule.
- Names/environment/sound already persist in `localStorage`; multiplayer reuses the name.

## 4. Screen flow

```text
Main menu
├─ SINGLE PLAYER ── (existing flow, unchanged)
└─ MULTIPLAYER ROOM ─► pick 2-6 players ─► Create (room code shown) ─► Lobby
        Join by Code ───────────────────────────► Lobby
Lobby (names/colours/captain badge, seats, Leave/Copy Code)
  └─ room full ─► Captain picks world (picture cards)
                    └─ everyone: "Loading <World>…" (+ progress)
                        └─ all loaded ─► READY buttons
                            └─ all READY ─► synced 3-2-1-GO ─► RACE (humans only)
                                └─ finish ─► rank (2s) ─► back to Lobby (rematch)
ESC in race ─► Resume / Leave Room    (race never pauses)
```

Opening the game via `file://` shows a friendly notice on multiplayer screens
(“Multiplayer needs the site served over http/https — use the local server command
in the README”) and keeps single-player fully available.

## 5. Architecture

```text
Browser A (captain) ──WebRTC data── Browser B
        │   ╲                       │   ╱
        │    ╲── WebRTC data ───────│──  (3P: full mesh, no relay, no server)
        └────────── PeerJS cloud broker ──────────┘   (introductions/signalling only)
```

- **New file `game/multiplayer.js`** owns all networking: transport interface, room
  lifecycle, lobby state, clock sync, state broadcast/receive, interpolation buffers,
  hit/finish events, disconnect detection. Loaded after `game.js` via a PeerJS CDN
  `<script>` tag (same pattern as Three.js). Single-player must work if this file or
  the CDN fails (menu entries degrade with an error message, never a broken game).
- **`game.js` integration points** (small, surgical — no rewrite of the simulation):
  - `startMultiplayerRace(envIndex, seats)` entry: calls `resetRace()` variant with
    **AI creation skipped** (no rival grid/AI updates for human seats), spawns human
    cars on a shared straight row (Section 7), recolours the local car to its seat
    (body material tint + plate material swap — Phase 4 stores a plate-mesh reference
    from `buildCarMesh` to make this clean).
  - Local car continues through the existing `updateCar()` path unchanged.
  - `updateCompetitors()` skips human seats (no AI, no rubber-band, no lane logic);
    remote humans are posed by the interpolation layer instead.
  - Existing outcome helpers are reused for remote effects: `flyOffCompetitor()`,
    `startGhost()`/`updateGhost()`, `respawnCompetitor()`-style ghost returns — but
    driven by received state/events, not AI timers.
  - `updateRaceMap()` gains human markers (2–3 dots in seat colours; in MP there are
    no AI dots). In single-player it behaves exactly as today.
  - `pauseRace()` is bypassed in multiplayer (Decision 12); ESC shows Resume/Leave.
  - Finish flow: local crossing or received FINISH events → results (rank only) →
    2s → lobby (MP variant of the existing finish redirect).
- **Speeds/rules in MP:** `speedCapacity()` stays 62; every human uses high-tier
  values (drive stages 37.2/49.6/62, boost multipliers on 62, identical drift/shoulder/
  jump rules). Environment selection changes **only** palette/world picture — never
  speed, grid, aggression (there is no AI), or any rule.

## 6. Sync model (the core of the design)

- **Own car authority:** each client simulates only its own car with current physics
  and broadcasts a compact state snapshot ~15×/sec: distance, lane offset, speed,
  vertical/airborne (+vy), yaw/pitch for rendering, grounded, boost-active+level,
  drifting, ghost/flying flags, position rank inputs (distance is enough).
- **Remote cars:** snapshots go into a per-player interpolation buffer (~100 ms delay);
  render by interpolating between snapshots, extrapolating briefly (capped) during
  gaps. Launch/land and hit outcomes also send immediate reliable events so tumbling
  flights and landings feel instant (Decision 10/11).
- **Clock sync:** guests ping the captain; offsets are estimated (RTT/2) and applied
  to countdown timestamps and snapshot timestamps. The captain is the time reference.
- **Hit resolution:** striker client runs today’s approach logic against interpolated
  remote positions; on contact it broadcasts `HIT {id, strikerSeat, victimSeat,
  kind: 'ground'|'air', atDist}` once. Striker applies its own gain (+1 charge, or +2
  activation when the victim is the player-side equivalent — i.e. the same numbers as
  single-player: player-side striker +1, rival-side striker +2 activating LV2+);
  victim applies fly-off/disappear/ghost-respawn itself. Duplicate ids are ignored;
  per-pair cooldowns mirror single-player.
- **Slow-mo agreement:** airborne flags in snapshots plus immediate launch/land events
  drive a shared desired timescale (0.45× if any human airborne, else 1×), eased with
  the existing `dampFactor` so all clients settle to the same speed within a frame or two.
- **Finish/rank:** a client finishes when its own distance reaches 10 miles (2 laps); it also
  records others’ FINISH events (with synced timestamps). Rank at own finish =
  1 + count of players already finished; pending players are ranked behind by distance
  when the captain finalizes (all finished, disconnected, or a finalize timeout).

## 7. Race setup details

- **Grid (humans only, same row, dead straight):** 2P — lanes 1 and 3 (symmetric);
  3P — lanes 1, 2, 3 with captain centre (lane 2). Lane indices refer to the 5-lane
  road (−10, −5, 0, 5, 10). All spawn at distance 0, same start heading logic as the
  existing straight grid. No head-start stagger.
- **Countdown:** cars stationary until GO. Captain sends `GO_AT` once all are loaded
  and READY (auto-start, Decision 5); each client shows 3-2-1-GO from its synced clock
  and unlocks local input exactly at GO. Countdown beeps follow the local display.
- **Name tags:** a small floating label (canvas sprite: racer name in seat colour)
  above each remote car, billboarded-ish (sprite), hidden for your own car.
- **Live map (MP):** dots = human seats only (2–3), same vertical bottom→top bar.

## 8. Message protocol (v1, all JSON over the data connections)

| Type | Sender → | Payload (essentials) | When |
| --- | --- | --- | --- |
| `hello` | joiner → captain | `v:1, name` | on connect |
| `welcome` | captain → joiner | `seat, captainId, roomSize, players[]` | seat assigned |
| `lobby` | captain → all | full seat list (name/colour/ready/captain flag) | any lobby change |
| `ready` | player → captain | `loaded: bool` | READY toggle (after load) |
| `envPick` | captain → all | `envIndex` | captain confirms world |
| `loaded` | player → captain | — | world finished loading |
| `goAt` | captain → all | `goAt` (captain-clock ms) | all loaded + all ready |
| `state` | each → all | snapshot (Section 6) | ~15×/sec during race |
| `airborne` | each → all | `on/off` | launch/land transitions |
| `hit` | striker → all | `id, strikerSeat, victimSeat, kind` | contact (once per hit) |
| `finish` | each → all | `seat, atTime` | crossing 10 miles |
| `final` | captain → all | ordered ranks | all finished/disconnected |
| `leave` | any → all | `seat` | voluntary leave |
| `ping/pong` | guest ↔ captain | timestamps | clock sync, ~1×/sec in race |

Validation: every message is version-checked and clamped (distances/speeds sanity-
bounded); malformed or duplicate messages are ignored. Unknown future versions get a
clear “please refresh to the latest version” message rather than a broken race.

## 9. Implementation phases (each ends at a test gate)

### Phase 0 — Menu & screens stub
Mode buttons on the main menu; Create/Join/Lobby screens exist but networking does
nothing yet. *Gate:* single-player regression-clean; stub screens navigate.

### Phase 1 — Connection & rooms (PeerJS)
Transport interface + `createRoom(size)` / `joinRoom(code)`; seat assignment by join
order; full-room and bad-code errors. *Gate:* two tabs connect, see each other join,
exchange pings; wrong/full codes fail politely. `file://` shows the HTTPS notice.

### Phase 2 — Lobby
Seat list with colour chips + names, captain badge, copy-code button, Leave Room.
Captain promotion on lobby departure. READY lives here only as *display* until loaded
(Phase 3) — no ready button yet. *Gate:* presence/names/colours sync both ways;
kill captain tab → promotion works.

### Phase 3 — Captain world pick + loading sync
Room-full gate → captain uses the existing world picture cards → `envPick` locks →
each client loads that world and sends `loaded` → load timeout kick at ~20s
(Decision 17) frees the seat and notifies. *Gate:* captain picks Snow; guests load
Snow behind a progress view; all-loaded state reached on every screen.

### Phase 4 — Race sync core, 2 players
Spawn (Section 7), synced countdown, own-car simulation unchanged, state broadcast +
interpolation for the opponent, name tags, live map with 2 dots. *Gate:* two tabs
drive the full 10 miles (2 laps) together — jumping, boosting, drifting visibly on the other
screen — with no teleporting or positional fighting.

### Phase 5 — Rule parity
Hit events + fly-off/ghost outcomes (all rows of the single-player hit table), rear-end
disappear with −1/+2 boost swap, slide-to-LV2 rule **in both modes** (with the
qualifying-slide definition: ~0.35s continuous drift tops up to LV2; re-arms on spend),
global slow-mo agreement, finish/rank/finalize, 2s results → back to lobby.
*Gate:* scripted two-tab scenarios pass — ground hit, airborne hit, rear-end,
slide top-up/no-stack/re-arm, captain-absent finish finalize.

### Phase 6 — Third player, then 4–6 players
Seats join the same lobby/race flow (mesh connections pair-to-pair; captain relays nothing). Rooms of 3–6 use the captain back-centre grid (captain alone at dist 0; rivals fill the front row at dist 12 centre-out: 4P lanes 1–3, 5P lanes 0,1,3,4, 6P all five lanes; 2P/3P keep their single-row grids). Seat colours extend red/blue/yellow with green (4), purple (5), orange (6). Exact-3rd-place max boost applies in every room size ≥3. The auto-win triggers whenever only one player remains, in any room size. If the captain leaves mid-race, the next present seat automatically takes over hit arbitration.
*Gate:* clean 3-tab race; 4-tab race with cascading leaves (4→3→2 keep racing, last opponent leaving gives the survivor P1); full-room join rejected; P3 award fires once.

### Phase 7 — Disconnects & robustness
Heartbeat-based leave detection, mid-race ghost-out after ~5s, lobby seat freeing,
interpolation resilience to stalls, malformed-message fuzz sanity. *Gate:* kill tabs
mid-lobby and mid-race; remaining clients continue correctly with clear messages.

### Phase 8 — Open-rooms list *(optional, only after core is proven)*
Tiny lobby/signalling server listing open rooms (code, host name, players/size,
“captain choosing…” state); menu gains an “Open Rooms” browser. Transport swap only —
gameplay protocol unchanged. *Gate:* join a listed room without typing a code.

### Phase 9 — Hardening & deployment
HTTPS hosting check, TURN-relay need assessed from real-network tests, broadcast/
interpolation tuning on real latency, full single-player regression pass (hits,
drift incl. new slide rule, third-place boost, pause silence, rank-only results,
world pictures, vertical map). *Gate:* a complete 2P (then 3P) race over the real
internet finishes cleanly; single-player experience unchanged.

## 10. Testing matrix (minimum before “done”)

| Layer | Cases |
| --- | --- |
| Tabs (same machine) | Phases 1–7 gates |
| Two machines, same Wi-Fi | Phase 4 feel, Phase 5 hits |
| Two machines, internet | Phases 4–9 gates (latency, NAT) |
| Abuse | wrong code, full room, captain leaves (lobby + race), guest closes tab mid-race, player never finishes loading (timeout kick), spam-ready/duplicate hits, `file://` opening |
| Regression | full single-player pass after every phase touching `game.js` |

## 11. Risks & mitigations

- **PeerJS cloud availability/limits** → transport abstraction; Phase 8 server is the escape hatch.
- **NAT/TURN:** most home setups work with public STUN; strict networks may need TURN (Phase 9 decides with data, not hope).
- **Desync arguments** between clients on hits → idempotent HIT events with ids + cooldowns; victim applies its own outcome locally.
- **Slow-mo timing skew** → launch/land events in addition to snapshot flags; 1–2 frames of disagreement are imperceptible after easing.
- **Breaking single-player** → multiplayer lives in its own file, is reached only via new menu entries, and every phase gates on a single-player regression pass.

## 12. Order of work (one line each)

```text
0 Menu/modes stub                       -> demo: screens navigate, single-player intact
1 PeerJS rooms + codes                  -> demo: two tabs connect and ping
2 Lobby (names/colours/captain)         -> demo: presence syncs, promotion works
3 Captain world pick + load sync        -> demo: shared world, all-loaded reached
4 Race sync core, 2P                    -> demo: clean 2P drive, synced countdown
5 Hit/drift/slide/third-place/slow-mo/finish parity -> demo: scripted rule tests pass
6 Third-sixth players (grid/colours)    -> demo: clean 4P race, cascade leaves, P3 award works
7 Disconnects & robustness              -> demo: tab-kills handled safely
8 Open-rooms list (optional server)     -> demo: browse + join without a code
9 HTTPS deployment + internet test      -> done: real online race, single-player intact
```
