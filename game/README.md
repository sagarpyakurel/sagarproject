<p align="center">
  <img src="icons/icon-192.png" width="110" alt="Rocket Drift icon" />
</p>

<h1 align="center">Rocket Drift</h1>

<p align="center">Fast 3D arcade racing in your browser - drift, spin and fly across 8 worlds.<br/>Race solo against 6 rivals or go online with friends. No installs, no build step.</p>

![Rocket Drift](images/worlds/sunset-city.jpg)

## Features

- **8 fully styled 3D worlds** - Countryside, Forest, Desert, Mountain, Snow, Tropical, Sunset City and Neon Night, each with its own scenery, sky, lighting and road surface.
- **Boost system** - one continuous LV1-LV5 rocket meter charged by drifting, air spins, fuel cans and hitting rivals. Spend it all in one burst.
- **Arcade driving** - 5 wide lanes, 3 drive stages, ramps, water ravines, glass tunnels with driveable roofs, downhills and cliff edges.
- **3 difficulty levels** - RACER, PRO and ELITE. Each level contains all 8 worlds; the level scales both you and your 6 rivals.
- **Online multiplayer** - 2 to 6 players with a 4-digit room code (WebRTC via PeerJS).
- **Mobile ready** - landscape touch controls on phones and tablets, installable as a PWA, single player works offline.
- **Zero dependencies to install** - Three.js and PeerJS are vendored in the repo.

## Worlds

| # | World | # | World |
|---|-------|---|-------|
| 1 | Countryside | 5 | Snow |
| 2 | Forest | 6 | Tropical |
| 3 | Desert | 7 | Sunset City |
| 4 | Mountain | 8 | Neon Night |

## Controls

**Desktop**

| Key | Action |
| --- | --- |
| W / Up arrow | Accelerate (hold at top speed to unlock the next drive stage) |
| S / Down arrow | Brake |
| A / D or Left / Right | Steer |
| SPACE | Boost |
| ESC / P | Pause (single player) / leave menu (multiplayer) |
| ENTER | Start / restart |

**Mobile (landscape)** - on-screen buttons: `‹` `›` to steer, BRAKE, ACCEL and BOOST.

## How to play

- Hold **ACCELERATE** and reach the top speed to step up drive stages: 60% -> 80% -> 100% of your top speed.
- **DRIFT**: hold BRAKE + a turn key at speed - the car slides and charges boost fast (20 units of slide = +1 level).
- **AIR SPIN**: ramps launch you; hold BRAKE + turn in the air to spin - 6 full rounds fill LV5.
- **BOOST**: SPACE spends all banked charge in one burst - higher level = faster and longer.
- **FUEL CANS** on the road give +1 boost level each and come back in half a second.
- **HIT A RIVAL from behind** for +1 boost - they fly off and respawn.
- **Stay off the shoulder** - it drains boost (-1 LV/s) and caps your speed.
- In the Mountain world, driving off the cliff edge makes you fall - you respawn behind.
- Race 6 rivals to the finish gantry. **Your rank is your result** - there is no score.

## Play single player

1. Open `index.html` in a browser (double-clicking the file works for single player).
2. Enter your racer name the first time.
3. Press **SINGLE PLAYER**.
4. Choose a level: **RACER** (one 10-mile lap), **PRO** or **ELITE** (full 2 laps, 20 miles).
5. Choose one of the 8 worlds and press **CONTINUE**.
6. Wait for the countdown, then race. Your final position is shown in the **REPORT** - restart or return to the main menu from there.

## Play multiplayer

Multiplayer needs the game served over **http/https** (not `file://`) and an internet connection (WebRTC signalling).

1. Start the game server (see below) and open it in a modern browser.
2. **Create a room**: main menu -> **MULTIPLAYER** -> **CREATE GROUP**.
3. Share the **4-digit room code** with your friends (the join window is open for 100 seconds, up to 6 players).
4. **Join a room**: your friends open the same address -> **MULTIPLAYER** -> **JOIN GROUP** -> enter the code -> **JOIN**.
5. The captain (room creator) picks the world once at least 2 players are in, then presses **START RACE**.
6. Races never pause online - ESC opens a menu to resume or leave. If players leave mid-race, the remaining car wins.

## Run it locally

From the project root:

```bash
python3 -m http.server 8000
```

Then open [http://localhost:8000/game/](http://localhost:8000/game/) in your browser.
(Any static server works - for example `npx serve`.)

## Install as an app (PWA)

Open the game in a browser and use "Add to Home Screen" / the install icon. The service worker caches the game shell, so single player keeps working offline.

## Project structure

```
game/
├── README.md                   Full game documentation (this file)
├── index.html                  Game page, HUD, menus
├── style.css                   HUD / menu / mobile styling
├── game.js                     Entire single-player simulation (worlds, cars, AI, boost, audio)
├── multiplayer.js              Online rooms: lobby, sync, captain-arbitrated hits
├── sw.js                       Service worker (offline shell cache)
├── manifest.webmanifest        PWA manifest
├── vendor/                     three.min.js (Three.js 0.160.0) + peerjs.min.js (PeerJS 1.5.4)
├── icons/                      App icons
└── images/worlds/              World preview pictures
```

## Tech

Vanilla JavaScript + [Three.js](https://threejs.org/) for the 3D rendering, [PeerJS](https://peerjs.com/) for the multiplayer WebRTC transport, Web Audio for all sound and music (fully synthesised - no audio files), and a service worker for offline play. Everything runs directly in the browser with no build step.

---

Made by **Sagar Pyakurel**.
