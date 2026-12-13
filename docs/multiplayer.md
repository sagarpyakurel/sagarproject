# Multiplayer (2–6 Players, Online)

Status: **implemented and browser-tested** (two-player end-to-end, four-player cascade; see *Testing* below).
This document describes the shipped system — architecture, protocol, and rules. The original phased plan has been removed as implemented history.

## How it works for players

```text
Main menu ─► MULTIPLAYER with CREATE GROUP / JOIN GROUP always shown beneath it ─► CREATE GROUP opens the lobby instantly (no size picker; internal cap 6 seats, short 4-digit numeric code shown big, 100-second join window counting down in the lobby)
Join:       JOIN ROOM + code ───────────────────────────────────► lobby
Lobby ─► Captain picks world (from 2 players, room need not be full) ─► everyone loads ─► captain presses START RACE ─► synced countdown (guests never ready up)
      ─► synchronized 3-2-1-GO ─► race (humans only, no AI cars)
      ─► REPORT panel (standings list, patched live to official ranks); MAIN MENU/RESTART returns to the same lobby (captain picks again for a rematch)
```

- **Captain** = room creator (Seat 1). Picks the environment **after the room is full**; choice is locked and broadcast. If the captain leaves in the lobby, the longest-present player inherits a copy of the lobby state (they must re-pick only if the world was already locked — see *Disconnects*).
- **Name editing:** the lobby's **✎ EDIT: <NAME>** button (and the main menu's EDIT NAME) renames the local player before the race; guests send a `name` message to the captain, who updates the seat and rebroadcasts the lobby (`MP.setName`), so every player list, name tag, and the REPORT update live.
- **Join window (100 s):** from creation, the lobby counts down the open-join window (synced captain deadline, shown as “⏱ JOIN OPEN — Ns left”). Anyone with the code may join until it closes; after that (or once the world locks / race starts) new joiners are turned away (“join window closed” / “race already started”), even with a valid code. The captain may start any time with 2+ seated players, including after the window closes. If the captain leaves, the longest-present player is promoted and inherits the deadline, world-pick rights, and the START RACE button.
- **Captain-only start:** guests have no READY tap. Once every *seated* player has loaded, the captain's **▶ START RACE** button enables; pressing it broadcasts one GO timestamp and every client counts down to the same instant. The captain may pick the world and start with any 2+ seated players (room need not be full); anyone trying to join after the world locks — loading, countdown, or racing — is turned away (“race already started”).
- Rooms must be **completely full** to start. A seat freed in the lobby can be re-joined with the same code.
- Players are identified by seat colour + floating name tag: **1 red · 2 blue · 3 yellow · 4 green · 5 purple · 6 orange** (plate numbers match seats).

## Architecture

- **Transport:** PeerJS (cloud signalling only) + WebRTC data connections in a full mesh — every pair of players connects directly; nothing relays through a server of ours. All netcode lives in `game/web/multiplayer.js` behind a small transport interface, so the signalling service can be swapped later without touching gameplay.
- **Hosting constraint:** multiplayer needs the site served over **HTTPS or localhost** (WebRTC requirement). Opening via `file://` shows a friendly notice; single-player is unaffected.
- **Sync model — state broadcast, not lockstep:** each client simulates only its own car with the existing physics and broadcasts a compact snapshot ~15×/sec (`dist, lane, speed, absY, yaw, pitch, airborne, ghost, flying, boost, braking`). Remote cars are interpolated (~160 ms buffer; when the buffer starves, all channels extrapolate with recent velocities — lateral/vertical capped at 150 ms — and the guest clock offset converges gently after lock-on, so nearby cars don’t flicker side-to-side). The current simulation is non-deterministic, which is why lockstep was rejected.
- **Clock sync:** guests ping the captain (RTT/2 offset estimation, smoothed). The captain’s clock is the reference for countdown and snapshot timestamps.
- **Hit arbitration:** only the **captain’s client** runs contact detection for every pair (15 pairs at 6 players) from one consistent viewpoint and broadcasts one `HIT` event; the striker gains +2 charge activated, the victim loses 1 boost and flies off itself. (Striker-decides was tried first and raced — each client exploded its own exact position against the other’s lagged interpolation, so both could claim striker.) If the captain leaves mid-race, the next present seat automatically takes over arbitration with fresh pair tracking.
- **Slow motion:** if *any* human car is airborne, every client eases to 0.45× (snapshot flags + immediate launch/land events), so all screens agree.

## Gameplay in multiplayer (identical rules, humans only)

- **Cars:** every human car is high tier (**top speed 62**) with the same drive stages, acceleration, boost, drift, jump, and shoulder rules as single-player. Environment choice changes only the palette — speed/rules never depend on the world.
- **Grid:** 2P/3P share one straight row (2P lanes 1+3, 3P captain centred lane 2). 4–6P: captain alone at back-centre (dist 0), rivals fill the front row at dist 12 centre-out (4P lanes 1–3 · 5P lanes 0,1,3,4 · 6P all five lanes).
- **Hits:** you hit a rival (ground or air) → you gain boost, they fly tumbling off the road, vanish, and ghost-respawn behind where they land. You are hit → you lose 1 boost, fly off/disappear, and ghost-respawn just behind the hit while the attacker surges ahead boosted. Ghosted cars never collide.
- **Slide boost:** a qualifying brake+turn drift (~0.35s) caps slide-sourced charging at LV2 total until boost is spent — in multiplayer and single-player alike.
- **Third-place boost is bots-only:** the 3s-in-3rd LV5 rule applies to AI rivals in single-player only — it never applies to human players in any mode (and multiplayer has no AI cars).
- **Pause:** there is none in multiplayer — ESC opens Resume/Leave only; the race keeps running for everyone.
- **Live map:** dots are the human seats only (coloured, you ringed), travelling bottom (START) → top (FINISH) like single-player.

## Disconnects and leaving

- **Mid-race disconnect:** after ~5s of silence (or an immediate close event) the car ghosts out; the race continues. **When only one player remains, that player wins instantly (P1)** through the normal results flow.
- **Lobby departure:** seats free up and can be re-joined by code. If a player leaves after the world was locked but before countdown, the captain cancels back to picking (`envCancel`) so nobody is stuck loaded into a dead room.
- **Load timeout:** a player not loaded ~20s after the world lock is kicked from the room; everyone is notified.
- **Captain leaves:** in the lobby, the longest-present player is promoted (and re-picks the world if it was locked). Mid-race, arbitration hands over to the next present seat (see *Architecture*).
- Voluntary lobby leave is two-step (“CLICK AGAIN TO LEAVE”) to prevent accidental room exits.

## Wire protocol (v1, JSON over the data connections)

| Type | Sender → | Payload essentials | When |
| --- | --- | --- | --- |
| `hello` | joiner → captain / peer | `name`, optional `seat` | connect / mesh join |
| `welcome` | captain → joiner | `seat, roomSize, captainId, seats[]` | seat assigned |
| `lobby` | captain → all | seats with ready/loaded flags, `allLoaded` | any lobby change |
| `ready` | guest → captain | `ready: bool` | READY toggle (post-load) |
| `envPick` | captain → all | `envIndex` | captain confirms world |
| `envCancel` | captain → all | — | loaded player left pre-race |
| `loaded` | player → captain | — | world finished loading |
| `goAt` | captain → all | `goAt` (captain-clock ms) | all loaded + all ready |
| `state` | each → all | snapshot (see *Sync model*) | ~15×/sec during race |
| `airborne` | each → all | `on/off` | launch/land transitions |
| `hit` | captain → all | `id, strikerSeat, victimSeat` | arbitrated contact (once) |
| `finish` | each → all | `seat, at` | crossing the finish |
| `final` | captain → all | ordered `ranks` | all finished/gone |
| `captain` | old captain → all | `peerId, seat` | voluntary captain handover |
| `leave` / `full` / `kicked` | any → all / captain → joiner | seat / reason | departure, full room, load timeout |
| `ping`/`pong` | guest ↔ captain | timestamps | clock sync, ~1×/sec |

All messages are version-tagged and sanity-clamped by receivers; duplicate HIT ids are ignored.

## Testing performed

- **Two browsers (2P):** create → join → Snow pick → load sync → captain START RACE → synced countdown → both drive with replicated positions → captain-arbitrated online hit sends the victim flying off — passes end-to-end over real PeerJS/WebRTC between two Chrome instances. Also verified: instant create (no size picker) with the 100s join timer ticking on both clients, and captain promotion shifting the START RACE button to the new captain.
- **Four browsers (4P):** room via size picker → full lobby → Snow → cascade leaves (4→3→2 keep racing, last opponent leaving triggers the P1 auto-win) → back to lobby.
- **Lobby management:** state counts at every stage, two-step leave + code rejoin, env-lock cancellation when a loaded player leaves, ready-gating (no countdown until *everyone* readies).
- Remaining before calling internet play “proven”: same tests across two real machines/networks on HTTPS (NAT/TURN behaviour) — see Build step 11.

## Exact protocol & timers (rebuild reference)

### Snapshot (`state`, ~15 Hz)

```json
{ "type": "state", "seat": 1, "t": 1234.567, "dist": 640.2, "lane": -5.0,
  "speed": 52.0, "absY": 3.1, "yaw": -1.57, "pitch": 0.02,
  "airborne": false, "ghost": false, "flying": false, "boost": 0, "braking": false }
```

`t` is in **seconds** on the synced clock (captain clock + guest offset). Receivers buffer snapshots per peer and render at `syncedNow − 100 ms`, extrapolating forward at most 250 ms.

### Timers & rates

| Thing | Value |
| --- | --- |
| State broadcast | every 1/15 s of simulation time |
| Interpolation delay / extrapolation cap | 100 ms / 250 ms |
| Clock ping (guest → captain) | every 1 s; offset smoothed ×0.5 per pong |
| Load timeout (captain kicks) | 20 s after world lock |
| Disconnect ghost-out | close event immediately, else 5 s silence sweep |
| Hit pair cooldown | 1 s per pair |
| Countdown | captain sends `goAt = captainNow + 3000 ms`; display 3/2/1 then GO at the timestamp |
| Finish moment | REPORT panel with full standings at your finish (updated live when the captain's `final` arrives); its buttons return to the lobby (MP) / mode menu with next world preselected (SP) |

### Spawn grid by room size

| Room | Grid |
| --- | --- |
| 2P | same row dist 0: Seat 1 lane 1, Seat 2 lane 3 |
| 3P | same row dist 0: captain lane 2, Seat 2 lane 1, Seat 3 lane 3 |
| 4–6P | captain back-centre dist 0 lane 2; rivals front row dist 12, lanes centre-out by seat order (Seat2→lane2, Seat3→lane1, Seat4→lane3, Seat5→lane0, Seat6→lane4) |

### Seat colours (all surfaces: body, plate, name tag, map dot, lobby chip)

Seat 1 `#ff5030` red · Seat 2 `#2f7de1` blue · Seat 3 `#f4d03f` yellow · Seat 4 `#28b463` green · Seat 5 `#af7ac5` purple · Seat 6 `#f39c12` orange. Plate numbers are seat+1.

## Files

| File | Role |
| --- | --- |
| `game/web/multiplayer.js` | Transport (PeerJS + test factory override), rooms, lobby, clock sync, snapshots/interpolation, captain hit arbitration, disconnect handling, lobby/pause UI wiring |
| `game/web/game.js` | Simulation hooks: `setupMultiplayerGrid()` (human-only grid, seat colours/plates), local fly-off (`startPlayerFlyOff`), MP guards in AI/collision code, MP slow-mo/finish/map behaviour |
| `game/web/index.html` | Mode buttons, join panel (JOIN MULTIPLAYER ROOM, 4-digit code), lobby panel (big code, player list, world cards, captain START RACE), ESC Resume/Leave menu |
| `game/web/style.css` | Lobby, size-picker, and panel styling |
