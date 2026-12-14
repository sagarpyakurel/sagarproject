# Architecture & Technical Notes

How the project is put together, and the constraints shaped by hosting it as plain static files. Player-facing rules live in [Gameplay](gameplay.md); multiplayer internals in [Multiplayer](multiplayer.md); the step-by-step rebuild order is in [Build](build.md).

## Stack

| Layer | Choice (exact) |
| --- | --- |
| Rendering | Three.js **0.160.0 UMD** bundled locally at `game/web/vendor/three.min.js` (downloaded from cdnjs) — no build step, no bundler, no modules, works offline in the app |
| Multiplayer transport | PeerJS **1.5.4** bundled locally at `game/web/vendor/peerjs.min.js` (signalling only; gameplay is peer-to-peer WebRTC data) |
| Icons (portfolio only) | Font Awesome 6.0.0 CSS via cdnjs |
| Game code | Vanilla JS in classic `<script>` files sharing one global lexical scope (`game.js` first, then `multiplayer.js` wrapped in an IIFE so its internals don't collide with game globals) |
| Analytics | Google Tag Manager `GTM-NDV2B8FX` + Umami Cloud script (see [Portfolio](portfolio.md#analytics--admin)) |
| Assets | 100% procedural: canvas textures (road, ground noise, building façades, plates), extruded car bodies, synthesized WebAudio. The only image files are the eight world-preview JPEGs in `game/images/worlds/` |

## File map

```text
index.html                  Portfolio page (all sections inline; GTM + Umami in <head>)
assets/css/advanced-style.css
assets/js/advanced-main.js  Theme toggle, nav, reveal animations, reload-to-top
assets/resume.pdf           Content source of truth for the portfolio
images/profile/me.png, images/portfolio/*.png

game/
  web/                      The web game
    index.html              Game page: HUD (live map, rocket gauge), menus, world select, lobby panels
    style.css               Game HUD/menu/lobby styling (16:9 layout)
    game.js                 Entire simulation (see function map below)
    multiplayer.js          Online 2-6P: transport, rooms, lobby, sync, arbitration
    vendor/three.min.js + peerjs.min.js  Local libraries (offline-ready for the app)
    manifest.webmanifest + sw.js + icons/  Installable PWA: home-screen icons, offline shell cache (bump CACHE_VERSION on asset changes)
    images/worlds/*.jpg     Real in-game world previews for the select screen

admin/index.html            Visitor-analytics shortcut dashboard (single file, inline CSS/JS)
docs/                       This documentation set (see docs/README.md)
README.md                   Project home + quick starts
docs/build.md               Rebuild prompt + build order (start here to rebuild)
```

### `game.js` function map (where things live)

| Area | Entry points |
| --- | --- |
| Track maths | `lapFloat`, `roadY`, `jumpBump`, `trackPointAtAngle`, `trackPoint`, `roadCenterX` (legacy wrapper) |
| Track rendering | `makeStrip`/`updateStrip`, `rebuildChunk`/`layoutChunks`, `placeProp`, finish gantry builder |
| Sky/ambience | clouds + `updateSkyObjects`, propeller plane (`buildPlane`/`updatePlane`), roadside crowd (`placePerson`/`updateCrowd`, 96 people) |
| Cars | `buildCarMesh` (returns `{group, wheels, bodyMat, tailMat, glowMat, plate}`), `buildWheel`, `plateTexture`/`plateMaterial` (cached, opaque, polygon-offset) |
| Player physics | `updateCar` (steering, drive stages, boost charging incl. slide cap, slope gravity, flight), `isDrifting()`, `dropSkidMarks`, `activateBoost`/`stopBoost`, `addBoostEnergy(amount, cap)` |
| AI rivals | `updateCompetitors` (lane scoring by two cars ahead on a reaction cadence, follow caps, human-like boost charge/spend brain, bots-only third-place timer, jump/air-drift physics), `vehAheadInfo` (returns `leaderIsPlayer`) |
| Hits & recovery | approach-based attribution in the player-collision block, `flyOffCompetitor` + `'flying'` branch in `updateCompetitors`, `launchPlayerFromRearHit`/`respawnPlayer`, `respawnCompetitor`, `startGhost`/`updateGhost`, `startFade`/`updateFaders`, `resetGroupOpacity`/`refreshCarMats` |
| Multiplayer hooks in `game.js` | `setupMultiplayerGrid(seats)`, `applySeatAppearance`, `startPlayerFlyOff`/`updatePlayerFlyOff` (+ `window.mpVictimHit`), MP guards (`mpMode`/`mpHuman` skips), `MP.frame()` call + `MP.anyAirborne()` in the slow-mo timescale, MP branch of the finish redirect |
| HUD | `updateHUD` (speed/dist/position/map/gauge), `updateRocketGauge` (fine 1% steps + charge-scaled glow), `updateRaceMap` (vertical bottom→top dots) |
| Audio | `initAudio` (engine + boost noise + wind + passing + skid sources), `updateAudio` (all gains gated by `soundLive`), `crashSound`/`beep`/`landSound` |
| Flow | `startRace` → countdown (`updateCountdown`, `countdownT = 3.4`) → `resetRace`; `pauseRace`/`resumeRace` (single-player audio suspend; MP shows Resume/Leave instead); `finishRace` → `endRace` (rank only, 2s redirect) |

### DOM ids the code depends on (game page)

`gameWrap, scene, speedLines, crashFlash, hud, hudSpeed, hudLevel, hudName, hudDist, hudZone, hudPosNow, progressFill, boostTimerWrap, boostTimerFill, offroadWarn, offroadDeducted, raceMap, raceMapTrack, raceMapFill, raceMapPct, rocketGauge, rocketStopLow, rocketStopHigh, rocketLevelLabel, rocketState, boostBtn, countdown, namePrompt, racerNameInput, saveNameBtn, levelSelect, levelContinueBtn, mainMenu, menuRacer, startBtn, howBtn, howTo, howCloseBtn, soundBtn, `mpMultiBtn, mpWrap, mpSubMenu, mpCreateBtn, mpJoinBtn, mpMenuError, mpJoin, mpCodeInput, mpJoinGoBtn, mpJoinBackBtn, mpJoinError, mpSizePick, mpSizeBackBtn, mpLobby, mpRoomCode, mpCopyCodeBtn, mpPlayerList, mpEnvPick, mpEnvPickLabel, mpEnvGrid, mpLobbyStatus, mpReadyBtn, mpLeaveBtn, mpPauseMenu, mpResumeBtn, mpQuitBtn, pauseMenu, pauseBtn, resumeBtn, restartBtnP, menuBtnP, endMenu, endTitle, reportStandings, restartBtnE, menuBtnE, hudSoundBtn, editNameBtn, levelBackBtn, backToPortfolioBtn, nameEdit, nameEditInput, nameEditSaveBtn, nameEditCancelBtn, mpEditNameBtn, touchControls, touchLeft, touchRight, touchBrake, touchAccel, rotateOverlay, rotateSubtext` (mobile layer — see [Mobile View](mobileview.md))

(Renaming/removing any of these without updating the matching `$('…')` lookups breaks the page — there is no build check for it beyond runtime.)

## The looped circuit (core maths)

- One lap is **4,000 units (10 presented miles)**; the race is **2 laps = 8,000 units = 20 presented miles** (400 units per presented mile everywhere).
- `trackPoint(d, lat)` maps race distance → world position on a closed, radius-modulated loop (mean radius 636, so circumference ≈ lap length), returning position + tangent + right-hand normal + heading yaw. **Every** positioned object (road strips, props, crowd, cars, skid marks, gantry, clouds, plane, camera) goes through it — there is one source of truth for “where is dist X on the road”.
- Elevation `roadY(d)` uses small integer harmonics over the lap (nearly flat base road — very few uphills) plus per-lap ramp bumps and two downhill drops (1000/3000: −8 over 70u, gentle rise back), so height and slope match perfectly at the start/finish seam — the road joins back onto itself with no jump. Seven ramps per lap at 600/1240/1600/1960/2600/2840/3600, each followed by a long flat straight for spending boost; the 600/2600 ramps launch over water ravines (road plunges to −12, river plane at −10.6, surface hidden across the span), and 1240/1960/2840 are tunnel-portal ramps. Flights are 3-tier by launch speed (LV1 slow / LV2 medium / LV3 very high) with a hard launch-vy cap per tier. City worlds add two long glass tunnels (1240–1560, 2840–3160) and Mountain one (1960–2280): per-chunk transparent glass roof decks at base+11 with mid ledges at +5.5 and glowing edge rails over connected building rows — both decks are drivable surfaces. Scale system: cars at `CAR_SCALE` 1.55 (~7.1u long vs 5u lane spacing, `YXZ` rotation order so pitch/roll are heading-independent), chase camera ~9.2 back / 3.5 up; props sized against the car (trees 8–21u, lamps ~7.5u, buildings 16–42u tall with 14–22u frontages spaced ~8u so facades connect, peaks 34–120u on the horizon), 10 props per chunk. Each world has an explicit prop pool (wooden houses/huts/palms/cabins are merged vertex-coloured geometries) — no cross-world scenery mixing.
- Per-world environment (`ZONES[].road/layout`): road surface texture per world (dirt for Countryside/Forest villages, city asphalt for Sunset City/Neon Night, sand, snow, paved otherwise — swapped on the shared road material in `applyZone`), roadside layout per chunk in `rebuildChunk` (city building rows + lamps aligned to the road, village fences/hay bales, Mountain cliff warning posts), and a multi-column ground strip whose Mountain profile (`groundLiftAt`) drops the left side ~15 units into a valley — driving grounded past the left edge line there triggers a tumble-and-respawn fall (`fallingoff` state).
- Physics stays in *(distance, lateral offset, height)* space exactly as in a straight track; only rendering/camera transform to world space. That is why collisions, AI, ghost respawns, and multiplayer snapshots needed no rule changes — only their position setters.

## Performance techniques (why it stays smooth)

- **Sub-stepped physics:** at high speed the frame is split into steps of ≤ ~1.2 world units (max 14), so fast cars cannot tunnel through collision windows; multiplayer hit detection also has a swept-crossing catch for low frame rates. Slope sampling uses a wider baseline (9 units) to stop crest yo-yo jitter.
- **Frame-rate-independent smoothing:** every ease (steering, camera, pitch/roll, FOV, fades, countdown sweep, slow-motion timescale) uses `dampFactor(rate, dt) = 1 − e^(−rate·dt)` — identical feel at 30 or 144 fps.
- **Pooled everything:** 24 recycled road chunks (seeded generation, no popping in fog), 6 rival car meshes, ~96 crowd people, 160 skid marks, cloned-material pools for fades/ghosting that always restore originals. Near-zero allocation during play.
- **Depth budget:** camera near/far tightened to 0.5/900 and plates are opaque + polygon-offset — kills z-fighting shimmer everywhere, not just plates.
- **Adaptive resolution:** pixel ratio starts capped (1.5 phones / 2 desktop) and steps down/up automatically to hold the frame budget (dynamic resolution scaling in the animate loop).
- **Instanced crowd:** 96 cheering people are 3 `InstancedMesh` draw calls (bodies/heads/arms with per-instance colours) instead of 288 meshes.
- **Shadow stability:** texel-snapped shadow-camera centre (kills crawl/shimmer while following), PCFSoft, normalBias, 512px map on touch devices / 1024px desktop.
- **Texture anisotropy** (up to 8×) on canvas colour textures — distant road/lane markings stop sparkling.

## Testing approach

- `node --check game/web/game.js && node --check game/web/multiplayer.js` after every change.
- Headless-Chrome **diagnostic scripts** (kept outside the repo) that drive the real game functions: hit attribution scenarios, drift/boost ladders, lobby state flows, finish/rank, map percentages.
- **Two/four-browser CDP tests** for multiplayer: real PeerJS/WebRTC connections between separate Chrome instances covering room creation, lobby sync, world pick, load/ready gating, synced countdown, replicated driving, captain-arbitrated hits, disconnect auto-win, and the 4→3→2 cascade.
- Screenshots for visual checks (grid alignment, gauge, lobby, drift, world previews).

## Deployment constraints (learned the hard way)

- **Multiplayer and analytics need a real origin.** WebRTC requires HTTPS (or `localhost`); opening via `file://` keeps single-player working but multiplayer shows a friendly notice. Serve locally with `python3 -m http.server 8000` and use `http://localhost:8000/`.
- **Static hosting is enough:** no server code, no build. GitHub Pages or Netlify both work; PeerJS uses its own cloud broker for introductions, gameplay traffic is peer-to-peer.
- **Contact-form email** is a Netlify dashboard setting (Form notifications), not code — see [Portfolio](portfolio.md#contact-form).
- **Analytics data** lives behind Google/Umami logins; `/admin/` is only a shortcut panel and holds no data itself.

## Rebuild pitfalls (errors that actually happened — avoid repeating them)

1. **Constants before first use:** `LAP_DIST` and `JUMPS` are `const`s; `roadY()` is called during initial chunk layout at script load. Define all track constants at the top, before any function that runs during init, or the page dies with a TDZ/ReferenceError on load.
2. **Shared global scope:** classic scripts share one lexical environment. `multiplayer.js` must wrap everything in an IIFE and never redeclare a top-level name from `game.js` (e.g. a second `const $` at top level throws a SyntaxError that kills both files).
3. **Script order matters:** PeerJS → Three.js → `game.js` → `multiplayer.js`, all at the end of `<body>`. Multiplayer code may *call* game functions/globals freely at runtime, but must not execute game code during its own load beyond binding UI handlers.
4. **`resetRace()` ordering:** it restores single-player colours/materials when `mpMode` is false; multiplayer setup runs *after* it and re-applies seat colours. Reversing that order leaves cars in wrong colours/plates.
5. **AudioContext autoplay:** create/resume it only inside user gestures (`startRace` click, countdown start). Suspend on single-player pause and on lobby return; resume at countdown. Headless tests will show it stuck “suspended” — that is the autoplay policy, not a bug.
6. **Disconnect sweeps must exclude self:** a peer entry registered for your own id never receives messages, so a naive “no signal → left” sweep will ghost-out *your own* seat and silently disable hit detection. Always skip `peerId === meId()`.
7. **Hit attribution from lagged views races:** two clients each comparing own-exact vs other-lagged positions can both conclude “I was behind”. Only the captain arbitrates hits (see [Multiplayer](multiplayer.md)).
8. **Vertical-overlap checks must use per-car clearance**, not height difference across different distances — on slopes (and with interpolated remote positions) absolute-height comparison falsely separates grounded cars.
9. **Chunk recycle horizon:** 24 chunks × 40 units spans 960 units around the player; the recycle-ahead edge (~840 units) must stay beyond fog far (≤430) or the road visibly ends. Don’t shrink chunk count/length without checking this.
10. **DOM ids are load-bearing:** renaming an id in HTML without updating every `$('…')` lookup in JS breaks that feature silently at runtime (no build check exists). Grep both files after any rename.
