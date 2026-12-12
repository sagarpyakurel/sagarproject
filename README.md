# Sagar Pyakurel — Portfolio & Extreme Boost Racing

Personal portfolio site plus a complete 3D browser racing game (`game/`), built with plain HTML/CSS/JavaScript and Three.js. No build step, no dependencies to install — serve the folder statically and everything runs.

## Quick starts

**Portfolio:** open `index.html`, or serve the project root:

```
python3 -m http.server 8000
# http://localhost:8000/
```

**Game (single-player):** double-click `game/web/index.html`, or use the same server and open `http://localhost:8000/game/web/`.

**Multiplayer:** needs the local server above (or HTTPS hosting) — see [Multiplayer docs](docs/multiplayer.md).

## Documentation

| Document | Covers |
| --- | --- |
| [Gameplay](docs/gameplay.md) | Race rules: circuit, speeds, boost, drifting, hits, jumps, shoulder, results |
| [Multiplayer](docs/multiplayer.md) | Online 2–6 player rooms: lobby, captain world pick, sync, hits, disconnects, protocol |
| [Portfolio](docs/portfolio.md) | Portfolio sections, theme, contact form, analytics + `/admin/` page |
| [Architecture](docs/architecture.md) | Stack, file map, loop maths, performance, testing, deployment |
| [Build](docs/build.md) | Step-by-step rebuild prompt with gates and pitfalls |
| [Mobile View](docs/mobileview.md) | Mobile landscape support: orientation lock, fit, and fixed touch controls (implemented) |
| [iOS App](docs/ios-app.md) | Capacitor iOS wrapper (`ios/`): Xcode build + free-signing install steps |
| [Build](docs/build.md) | Step-by-step rebuild order with gates and pitfalls — start here to rebuild the project from scratch |

## Project map

```text
index.html                  Portfolio page
assets/                     Portfolio CSS/JS, resume PDF
images/                     Portrait + project pictures
game/                       Extreme Boost Racing
  web/                      Web game (see web/README.md): index.html, game.js, multiplayer.js, vendor/, images/worlds/
  ios/                      iOS app (Capacitor/Xcode project; see docs/ios-app.md)
  capacitor.config.json + package.json  App wrapper config (webDir: web)
admin/index.html            Visitor analytics dashboard (GTM + Umami shortcuts)
docs/                       Documentation set (this index links them above)
```

## Notes

- Race distance is presented as **2 laps of the circular circuit = 10 miles** (4,000 world units); environments change only the palette — speeds and rules are identical everywhere. See [Gameplay](docs/gameplay.md).
- There is **no score** in the game — results are rank only (P1–P10 in single-player).
- Analytics: Google Tag Manager (`GTM-NDV2B8FX`) and Umami Cloud both track the portfolio and game pages; visitor numbers themselves live behind those logins — start at [`/admin/`](admin/index.html). See [Portfolio](docs/portfolio.md#analytics--admin).
