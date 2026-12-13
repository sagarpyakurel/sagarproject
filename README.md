# Sagar Pyakurel — Portfolio & Extreme Boost Racing

## License

MIT License — free to use, copy, modify, publish, distribute, and sell, with the copyright and permission notice preserved; software provided “as is” without warranty. Full text: [`LICENSE`](LICENSE).

## My portfolio — how I built it

I built my portfolio as a fast static website with plain HTML, CSS, and JavaScript — no frameworks, no build step, hosted free. My resume is the source of truth for all its content. Features I added:

- **Dark mode by default** with a light toggle that remembers the visitor’s choice
- Employer-first order: **Hero → Experience → Projects → Skills → Awards → Contact**
- Horizontal **experience timeline** (hover/focus details on desktop, stacked on mobile)
- Core **skills as chips**, a working **Netlify contact form**, and a **Play Game** button
- **Visitor analytics** (Google Tag Manager + Umami) with my `/admin/` shortcut dashboard

I’m a **DevOps / Cloud Engineer** — this site presents my experience, projects, skills, and awards.

## My game — Extreme Boost Racing

**[▶ Play now](game/web/index.html)** — no download, runs in the browser.

I built this game with the help of the **OpenCode assistant** — and within just **2 days** I was able to take it from an idea to a **final deployment packed with features**: a hand-built Three.js racer (all cars, roads, worlds, and sounds generated in code) with 10 cars, 5 lanes, a 2-lap/10-mile circular circuit, 8 environments with identical speeds, boost charging with tiers, drifting, ramp jumps, hit-and-fly-off collisions, a rank-only REPORT finish (no score), online multiplayer for 2–6 players, phone touch controls, a PWA install, and an iOS app build.

<p align="center"><img src="images/game/countryside-racing.jpg" alt="Racing in Countryside at speed LV3" width="100%"></p>
<p align="center"><img src="images/game/desert-racing.jpg" alt="Racing through the desert" width="49%"> <img src="images/game/neon-night-racing.jpg" alt="Night racing in Neon Night" width="49%"></p>
<p align="center"><img src="images/game/countryside-flying.jpg" alt="Catching air off a jump in Countryside" width="100%"></p>

## How to play

| Key | Action |
| --- | --- |
| `W`/`↑` · `S`/`↓` | Accelerate · brake |
| `A`/`D` or `←`/`→` | Steer |
| `SPACE` / BOOST | Use boost |
| `ESC`/`P` · `ENTER` | Pause · confirm/start |

**Phone:** rotate to landscape and hold the on-screen controls — ‹ › steering, BRAKE, 🚀 boost, ACCEL.

- Boost charges slowly as you drive and drift; spend it for LV1–LV3 speed bursts. Brake + turn to drift; hit ramps to fly and top up boost.
- Hit a rival and they fly off; get hit and you lose boost and ghost-respawn. Stay off the shoulder — it drains boost.
- Finish 10 miles and the **REPORT** shows the standings (1st – name, 2nd – name, …). No score.
- **Multiplayer:** create/join a room by its big 4-digit code (2–6 players), captain picks the world and presses START RACE for everyone once loaded — no AI cars, races never pause.

## Run locally · Structure · Docs

```bash
python3 -m http.server 8000   # then open / and /game/web/
```

```text
index.html            Portfolio        game/web/   Web game (+ PWA)
assets/ · images/     Portfolio files  game/ios/   iOS app (Capacitor)
admin/                Analytics shortcuts
```

Docs: [Gameplay](docs/gameplay.md) · [Multiplayer](docs/multiplayer.md) · [Portfolio](docs/portfolio.md) · [Architecture](docs/architecture.md) · [Build](docs/build.md) · [Mobile](docs/mobileview.md) · [iOS App](docs/ios-app.md)

**Contact:** [LinkedIn](https://www.linkedin.com/in/sagarpyakurel/) · pyakurelsagarofficial@gmail.com · [GitHub](https://github.com/sagarpyakurel/sagarproject)
