# Build Prompt — Rebuilding This Project From Scratch

Copy-paste prompt plus the ordered build plan it refers to. Following the steps in order,
with the exact values in [Gameplay](gameplay.md) / [Multiplayer](multiplayer.md) /
[Portfolio](portfolio.md) / [Architecture](architecture.md), rebuilds the shipped project
with no guessing. **Rule: do not move to the next step until its gate passes.** If anything
is ambiguous mid-build, stop and ask one question at a time — do not invent a conflicting rule.

## The prompt (use verbatim)

```text
Build "Extreme Boost Racing" + portfolio site from the specs in docs/.
Stack: static HTML/CSS/vanilla JS, Three.js 0.160.0 UMD from cdnjs, PeerJS 1.5.4 from unpkg,
no build step, no modules, no bundler. Preserve every exact constant, id, key name, and timer
in the docs. Single-player first, multiplayer second, analytics/admin last.
After each numbered step below, run its gate (node --check on JS + a manual/headless drive)
before continuing. Shared classic-script global scope: multiplayer.js wraps everything in an
IIFE and must never redeclare a top-level name from game.js.
```

## Build order

### Step 1 — Portfolio shell
Root `index.html` + `assets/css/advanced-style.css` + `assets/js/advanced-main.js`:
sections `home → experience → portfolio → skills → awards → contact` (ids exactly as named),
dark-by-default theme with inline head bootstrap script reading `localStorage.theme`,
reload-to-top, mobile nav, reveal animations, horizontal experience timeline
(hover/focus details, stacked on mobile), Netlify contact form (`name="contact"`, POST, `netlify`, reCAPTCHA div).
Content from `assets/resume.pdf` (source of truth).
**Gate:** page renders, theme toggles and persists, form markup present, local preview via `python3 -m http.server 8000`.

### Step 2 — Analytics + admin page
Install GTM (`GTM-NDV2B8FX`, standard head snippet + body noscript) and Umami
(`defer` script, website id in Portfolio doc) on portfolio **and** game pages; build
`admin/index.html` per [Portfolio](portfolio.md#analytics--admin) (shortcut dashboard, checklist, no tracking on admin itself).
**Gate:** screenshot of `/admin/` shows both status pills; GTM/Umami tags present once per tracked page.

### Step 3 — Game shell, track, and camera rig
`game/web/index.html` + `style.css` + `game.js`: DOM ids per [Architecture](architecture.md#dom-ids-the-code-depends-on-game-page);
constants at the very top (`TOTAL_MILES=10`, `LAP_DIST=2000`, `ROAD_WIDTH=25`, `LANE_X=[-10,-5,0,5,10]`,
`JUMPS` defined **before** `roadY` is first called during init); `roadY`/`trackPoint` maths exactly as in
[Gameplay](gameplay.md#appendix--exact-build-values-rebuilding-this-game-use-these-numbers-verbatim);
24×40-unit recycled chunks (6 props/chunk, signature-weighted `zoneProps`), finish gantry at start/finish,
chase camera on the tangent (11.5 back / 4.9 up, near 0.5 far 900) with countdown sweep from the menu pose.
**Gate:** `node --check` clean; trackPoint(0) = trackPoint(2000) = trackPoint(4000) (loop closure);
empty road renders continuously around the bend with no seam gap at the start/finish line.

### Step 4 — Player car, physics, HUD
One player car (extruded body builder, plate, headlights, boost glow), `updateCar` with drive stages
(60/80/100% of 62), steering smoothing + lateral caps, slope gravity, crest launches, boost gauge
(bottom-right rocket above BOOST button) + live vertical map (START bottom → FINISH top).
**Gate:** car drives the loop seam-to-seam, HUD distance reaches 10.00 MI at 4,000 units, gauge fills visibly.

### Step 5 — Boost, drift, flight ladders
Slow capped charging (`addBoostEnergy(amount, cap)`), slide LV3 cap after ~0.35s drift (exponential rate), natural inertia
slide (momentum factor 0.18, yaw 0.16, roll, skid marks, soft hiss, cinematic camera), flight ladder on
landing ladder 1-5 (tops +1 above held, turned flights only, no uphill condition), shoulder drain with charging priority.
**Gate:** scripted checks — drift tops up toward LV3 and stalls there; spending re-arms; flight ladder tops +1/flight to LV5 only if the flight included turning.

### Step 6 — AI rivals, hits, recovery
9 numbered rivals (ALL same 62 top speed as the player — no tiers), two-cars-ahead lane scoring,
follow clamps, human-like boost brain (charge from driving, bank by personality, spend to overtake/
escape/launch/final-push), approach-based hit attribution (recorded when contact begins), fly-off + ghost
respawn outcomes, rear-hit disappear/respawn, third-place one-time max boost (BOTS ONLY, never the player).
Straight shared grid placement (player back-centre dist 0 lane 2; rivals front rows dist 12/22).
**Gate:** headless scenarios — player-initiated hit flies the rival off and never the player;
boxed-in rival rear-ends a slow player; rival-vs-rival never disappears anyone.

### Step 7 — Single-player flow polish
Name prompt → mode menu (single/multiplayer) → START opens world picture select (BACK returns
to the menu, discarding changes) → CONTINUE races → countdown grid → race → REPORT panel
(standings list only: 1st/2nd/3rd... names, you highlighted) stays until tapped
(RESTART races the auto-advanced next world; MAIN MENU returns to the mode menu).
Pause suspends audio. World preview images live in `game/images/worlds/*.jpg` (captured from the
game itself per environment; regenerate by rendering each world from the same elevated viewpoint).
**Gate:** full loop name → finish → select works; pause is silent; results show rank only.

### Step 8 — Multiplayer transport & rooms
`game/web/multiplayer.js` per [Multiplayer](multiplayer.md): PeerJS transport interface, create/join by
4-digit numeric code (peer id prefix `ebr-`, shown big in the lobby), seat assignment (red/blue/yellow/green/purple/orange), lobby with
captain badge + promotion, rooms of 2–6 (captain may start with 2+ seated).
**Gate:** two browser tabs connect, exchange pings, see each other's names/colours in the lobby.

### Phase 9 — World pick, load/start sync, countdown
Captain picks from picture cards (from 2 players; room need not be full) → `envPick` lock → everyone loads →
captain's START RACE enabled (guests have no READY tap) → synchronized countdown (`goAt`) for all.
**Gate:** pick Snow on the captain tab at 2/4 seats; every tab reports loaded in Snow; only the captain can start, and both race.

### Phase 10 — Race replication & rule parity
Own-car simulation unchanged; snapshot broadcast 15 Hz; interpolation (160 ms buffer, velocity extrapolation capped 150-250 ms);
captain-arbitrated HIT events; remote fly-off/ghost rendering; global slow-mo on any airborne human;
no-pause ESC (Resume/Leave); finish/rank/finalize; REPORT standings panel → same-lobby rematch via its buttons.
**Gate:** two browsers complete a full race with a resolved online hit; in single-player a bot holding 3rd for 3s earns its activated LV5 (the human player never does).

### Phase 11 — Third-to-sixth players, disconnects, hardening
Grids per count (captain back-centre for 4–6P), arbitration handover when the captain leaves mid-race,
ghost-out after 5s silence, last-player auto-win at any room size, load-timeout kick (20s),
malformed-message tolerance. Then HTTPS deployment + real two-network test.
**Gate:** 4-browser cascade leaves end in the survivor's P1 win; two real devices race over the internet;
single-player regression pass (hits, drift, slide cap, flight ladder, third-place, pause silence, rank-only results).

## Acceptance checklist (whole project)

- [ ] `node --check game/web/game.js && node --check game/web/multiplayer.js` clean
- [ ] Portfolio: theme persists, form markup intact, both trackers present once per tracked page
- [ ] Game: 10-mile loop closes seamlessly; finish only at 4,000 units; HUD map goes bottom→top
- [ ] Boost LV1–LV5: instant fuel-gauge response; slide caps at LV3 until spent; flight ladder +1/flight for turned flights only (no uphill gate); air-drift +1/round
- [ ] Hits: initiator never becomes the victim; fly-off/ghost recovery; rear-hit −1/+2 swap
- [ ] Multiplayer: code join, captain pick, load sync, ready gate, synced GO, replicated driving, arbitrated hits, auto-win, lobby rematch
- [ ] Admin: `/admin/` renders, checklist persists, no tracking script on admin itself
- [ ] No stale references: no `stop`/`score` systems, no per-environment speed differences, no guide contradicts the code
