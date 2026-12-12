# Sagar Pyakurel — Portfolio & Extreme Boost Racing

My personal portfolio website, plus a complete 3D browser racing game I built and shipped with it. Everything runs as plain static files — no build step, nothing to install.

## License

This project is licensed under the **MIT License** — you are free to use, copy, modify, merge, publish, distribute, sublicense, and sell copies of the software, as long as the copyright notice and permission notice are included. The software is provided “as is”, without warranty of any kind. Full text: [`LICENSE`](LICENSE).

## How I built my portfolio

I built my portfolio as a fast, lightweight static site with plain **HTML, CSS, and JavaScript** — no frameworks and no bundler — so it loads instantly and can be hosted anywhere for free. My resume is the source of truth for every name, role, date, and link on the page.

Features I added:

- **Dark mode by default**, with a light/dark toggle that remembers the visitor’s choice in the browser
- **Employer-first section order**: Hero → Experience → Projects → Skills → Awards → Contact
- A **horizontal experience timeline** (newest → oldest) whose details reveal on hover/focus on desktop and are always visible stacked on mobile
- **Core skills only**, shown as clean chips instead of a long list
- A working **contact form** (Netlify Forms with reCAPTCHA) plus email and social links
- **Visitor analytics** on both the portfolio and the game page (Google Tag Manager + Umami), with my own shortcut dashboard at `/admin/` linking every report in one click
- Fully **responsive layout** with a mobile menu, smooth scrolling, and scroll-reveal animations
- A **Play Game** button in the hero that opens my racing game (below)

Short version: I’m a **DevOps / Cloud Engineer** — this site presents my experience, cloud/DevOps and full-stack projects, core skills, and awards, and it doubles as proof that I can take something from idea to a deployed, polished product.

## Play my game — Extreme Boost Racing

**[▶ Play Extreme Boost Racing](game/web/index.html)** (or use the Play Game button on my portfolio). No download — it runs entirely in the browser.

![Racing in Countryside — chasing rivals at speed LV3 with boost charged](images/game/countryside-racing.jpg)

| Desert | Neon Night |
| --- | --- |
| ![Racing through the desert at sunset](images/game/desert-racing.jpg) | ![Night racing under neon lights with headlights on](images/game/neon-night-racing.jpg) |

![Catching air off a jump in Countryside, plane passing overhead](images/game/countryside-flying.jpg)

I built this game from scratch in JavaScript with Three.js — the road, cars, crowds, sounds, and all eight worlds are generated in code, with no downloaded game assets. You race 9 rivals over **10 miles (2 laps of a closed circular circuit)** across **5 wide lanes** in 8 environments (Countryside, Forest, Desert, Mountain, Snow, Tropical, Sunset City, Neon Night). Speeds and rules are identical in every world — only the scenery changes. There is **no score**: the finish shows a **REPORT** with the full standings (1st – name, 2nd – name, …).

It works on desktop and on phones (landscape touch controls, installable as a PWA, and packaged as an iOS app in [`game/ios/`](game/ios) — see [iOS App docs](docs/ios-app.md)).

## How to play

| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake |
| `A` / `D` or `←` / `→` | Steer left / right |
| `SPACE` or BOOST button | Use boost |
| `ESC` / `P` | Pause (single-player) |
| `ENTER` | Confirm / start |

**On a phone:** rotate to landscape and hold the fixed on-screen controls — **‹ ›** steering bottom-left, **BRAKE**, the **🚀 boost** button, and **ACCEL** bottom-right.

The rules in short:

- **Boost charges slowly** as you drive — accelerating, braking, turning, drifting, and flying all feed the rocket gauge. Spend it with `SPACE`/BOOST: LV1 ×1.25, LV2 ×1.45, LV3 ×1.65.
- **Drift** with brake + turn at speed for a slide (skid marks, tyre hiss, sliding camera) and faster charging — but slide-source charging caps at LV2 until you spend boost.
- **Jump the ramps** — flying tops up your boost; a second flight, and especially an uphill launch from LV2, can reach LV3.
- **Hits:** ram a rival (ground or air) and they fly off; get rear-ended and you lose a boost level, disappear, and ghost-respawn behind the hit.
- **Stay off the shoulder** — off-road slows you to 85% and drains one boost level per second.
- **Finish by rank** — cross the line in 10 miles and the REPORT shows the full standings. No score, no best score.

**Online multiplayer (2–6 players):** from the main menu choose **MULTIPLAYER ROOM** (create a room and share its code) or **JOIN ROOM**. The captain picks the world once the room is full, everyone loads, presses **READY**, and the countdown starts together. No AI cars — just you and your friends, with name tags over every car. Races don’t pause in multiplayer (`ESC` only offers Resume/Leave), and if everyone else leaves, the last driver wins instantly.

## Run it locally

No dependencies to install. Serve the project root with any static server:

```bash
python3 -m http.server 8000
# Portfolio: http://localhost:8000/
# Game:      http://localhost:8000/game/web/
```

Multiplayer needs the site over `http://localhost` or HTTPS (WebRTC doesn’t work from `file://`); single-player works from a double-click too.

## Project structure

```text
index.html                  My portfolio page
assets/                     Portfolio CSS/JS + resume.pdf (content source of truth)
images/                     Portrait, project pictures, game screenshots
admin/index.html            Visitor analytics dashboard (GTM + Umami shortcuts)

game/
  web/                      The web game (also the app's web assets)
    index.html  style.css  game.js  multiplayer.js  vendor/  images/worlds/
  ios/                      iOS app (Capacitor/Xcode project)
  capacitor.config.json     App wrapper config (webDir: web), package.json/lock
LICENSE                     MIT License
docs/                       Full documentation set (below)
```

## Documentation

| Document | Covers |
| --- | --- |
| [Gameplay](docs/gameplay.md) | Race rules: circuit, speeds, boost, drifting, hits, jumps, shoulder, results |
| [Multiplayer](docs/multiplayer.md) | Online 2–6 player rooms: lobby, captain world pick, sync, hits, disconnects, protocol |
| [Portfolio](docs/portfolio.md) | Portfolio sections, theme, Netlify contact form, GTM/Umami analytics + `/admin/` |
| [Architecture](docs/architecture.md) | Stack, file map, loop maths, performance, testing, deployment |
| [Build](docs/build.md) | Step-by-step rebuild prompt with gates and pitfalls |
| [Mobile View](docs/mobileview.md) | Phone landscape support: orientation handling and fixed touch controls |
| [iOS App](docs/ios-app.md) | Capacitor iOS wrapper: PWA install, cloud `.ipa` build, Xcode route |

## Contact

- LinkedIn: [linkedin.com/in/sagarpyakurel](https://www.linkedin.com/in/sagarpyakurel/)
- Email: pyakurelsagarofficial@gmail.com
- Code: [github.com/sagarpyakurel/sagarproject](https://github.com/sagarpyakurel/sagarproject)
