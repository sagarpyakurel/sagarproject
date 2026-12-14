# Extreme Boost Racing – 20 Miles (2 Laps of 10)

A simple 3D browser racing game in Three.js — 7 cars (you + 6 rivals), 5 wide lanes, a closed circular circuit raced for 2 laps (20 miles total, 10 per lap), boost earned by driving well and hitting cars, no score — rank only.

> **Full documentation lives in [`../../docs/`](../../docs/README.md)** — this file is only the game-folder landing page.
> Gameplay rules: [Gameplay](../../docs/gameplay.md) · Online multiplayer: [Multiplayer](../../docs/multiplayer.md) · Tech/deploy: [Architecture](../../docs/architecture.md)

## Play it

Easiest: double-click `index.html` in this folder (single-player works from disk).

Best (required for multiplayer): run a server from the **project root**:

```
python3 -m http.server 8000
# then open http://localhost:8000/game/web/
```

Multiplayer (2–6 players, room codes) needs the site served over http/https — see [Multiplayer](../../docs/multiplayer.md).

## Controls

| Key | What it does |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A / ← | Turn left |
| D / → | Turn right |
| SPACE or BOOST button | Use boost |
| ESC or P | Pause (single-player) / leave menu (multiplayer) |
| ENTER | Start / restart |

## Files in this folder

| File | What it is |
| --- | --- |
| `index.html` | Game page, HUD (live map + rocket gauge), menus, world select |
| `style.css` | Game HUD/menu styling |
| `game.js` | Entire simulation — looped circuit, cars, AI, boost, drift, collisions, audio |
| `multiplayer.js` | Online 2–6 player rooms (PeerJS/WebRTC), lobby, sync, captain-arbitrated hits |
| `vendor/` | Bundled Three.js 0.160.0 + PeerJS 1.5.4 (local copies — the game also runs offline; multiplayer still needs internet) |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installable PWA: home-screen install on phones + offline shell cache |
| `images/worlds/` | Real in-game preview pictures for the world select screen |
