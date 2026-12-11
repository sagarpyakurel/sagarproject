# Extreme Boost Racing – 3 Miles

A simple 3D browser racing game. You race 9 rival cars over 3 miles, earn boost by driving roughly and by hitting cars, drift with brake + turn, jump ramps, and try to finish first.

Everything is made in code — road, cars, people, sounds. There are no downloaded game files and nothing to install. You only need an internet connection once, for the Three.js library.

## Quick start

Easiest way — double-click this file:

```
game/index.html
```

Better way — run a small local server from the project folder:

```
python3 -m http.server 8000
# then open http://localhost:8000/game/
```

## Controls

| Key | What it does |
| --- | --- |
| W or ↑ | Accelerate |
| S or ↓ | Brake |
| A or ← | Turn left |
| D or → | Turn right |
| SPACE or BOOST button | Use boost |
| ESC or P | Pause / resume |

## Three kinds of “level” (important)

This guide uses three different words, and they are not the same thing:

1. **Stage level (1–8)** — the difficulty you pick before the race. It chooses the colours of the world and how fast all cars can go.
2. **Drive stage (LV1–LV3)** — your normal speed while driving. You start slow (LV1) and unlock faster stages by holding accelerate at top speed.
3. **Boost level (LV1–LV3)** — rocket fuel. You earn it while driving and by hitting cars, then spend it all at once with SPACE.

Rule for the whole game: **no feature is locked by stage.** Every stage (1–8) has everything — all scenery types, headlights, the crowd, ramps, the plane, drifting, crashes, and all boost levels. The air is always clear: there are no weather particles in any stage.

## How to play

1. Type your racer name. It is saved and shown on screen.
2. Pick a stage level (table below), then press CONTINUE and START GAME.
3. The camera sweeps smoothly from the menu view to behind your car during the 3-2-1-GO countdown. All 10 cars wait stationary, straight in a line.
4. Drive 3 miles to the finish gantry. There is no crash game-over — a hit always sends a car disappearing and reappearing (see *Crashes and hits*).

## Stage levels

| Stage | World colours | Top speed of every car |
| --- | --- | --- |
| 1 | Countryside (blue sky, green fields) | 44 |
| 2 | Forest (shaded, foggy) | 48.5 |
| 3 | Desert (hot, dusty) | 53 |
| 4 | Mountain (misty, rocky) | 57.5 |
| 5 | Snow (bright white) | 62 |
| 6 | Tropical (turquoise, lush green) | 66.5 |
| 7 | Sunset City (orange sunset) | 71 |
| 8 | Neon Night (dark, glowing) | 75.5 |

Top speed formula: `44 + (stage − 1) × 4.5`. Higher stages are faster for **all** cars, rivals start a little further ahead, and rivals change lanes a little bolder. The colours stay the same for the whole race.

In every stage you will also see: all scenery types (trees, mountains, rocks, cactus, bushes, buildings, neon signs), headlights, cheering people by the road, clouds, and the plane. Scenery is deliberately sparse and set well back from the road, weighted toward each stage's signature props (trees in Countryside, pines and snow peaks in Snow, and so on), so the driving view stays clean and readable — including in the Snow stage, which is bright and clear with no falling snow.

## Speed and drive stages

Your normal speed grows in three stages. Rivals drive straight at full stage speed (100%).

| Drive stage | Your top speed |
| --- | --- |
| LV1 (race start) | 60% of top speed |
| LV2 | 80% of top speed |
| LV3 | 100% of top speed |

- Hold accelerate at the top of a stage for about a moment to unlock the next stage.
- Letting go of accelerate makes the car **coast down gently** — it does not stop suddenly.
- Brake slows the car quickly and lights the brake lights.
- Hills matter: downhill builds speed, uphill loses it.

## Boost (rocket fuel)

Boost charge is a number from 0 to LV3, plus a part-filled bar toward the next level. There are **no fuel pickups on the road** — you earn boost only by driving and by hitting cars. Passing a car gives points, never boost.

How you earn it:

| What you do | Boost gained |
| --- | --- |
| Hold accelerate | a tiny trickle |
| Brake at speed | a small amount |
| Turn hard at speed | a small amount |
| Brake + turn slide (drift) | extra boost while sliding |
| Fly through the air | boost while airborne |
| Land from a big jump | +1 full level |
| Hit another car | see *Crashes and hits* |

How you spend it — press SPACE when you have at least LV1:

| Boost level you hold | Speed burst | How long it lasts |
| --- | --- | --- |
| LV1 | ×1.25 | 2 seconds |
| LV2 | ×1.45 | 3 seconds |
| LV3 | ×1.65 | 5 seconds |

Using boost spends **all** of it, including the part-filled bit. The rocket gauge sits at the bottom-right, just above the BOOST button, and shows what you have stored: faint red at LV1, brighter at LV2, full bright red at LV3. While boosting, the gauge reads empty and a timer bar counts down the burst.

## Crashes and hits

The car that started the contact is the striker. The game decides this when the cars first come together — by who was behind and closing in, or by who steered into whom side-by-side — so a hit you start can never flip and hurt you instead.

| Situation | Striker gets | Victim gets |
| --- | --- | --- |
| You drive into a rival on the ground | +1 boost charge | **Flies tumbling off the road** (~0.8s airborne), vanishes, then reappears ghosted just behind where it lands |
| You land/fly onto a rival | +1 boost charge | Nudged a little further front, speed cut, slowed for 2 seconds — keeps racing |
| A rival hits you (for example rear-ending a slow you) | Boost activated at LV2 or higher | You lose **1** boost level, disappear, and reappear ghosted just behind the hit |
| Rivals hit each other | +1 boost charge, activated | Keeps its boost charge, separating jolt, keeps racing — never disappears |

Good to know:

- A “ghost” car is semi-transparent and cannot collide for 3 seconds while it fades back to solid.
- A rival knocked flying cannot collide with anyone while it tumbles off the road — there is no wreck left sitting on the racing line.
- Crash sounds play only when **you** are involved.
- A rival boxed in directly behind a slow you (slowest drive stage, or you braking) will hold its line and rear-end you. At higher speeds it normally changes lane to overtake instead.
- While you are respawning, the rivals pause briefly, so the car that hit you is only a little ahead when you reappear — never unfairly far away.

## Drifting (brake + turn slide)

Press brake **and** turn hard together at speed and the car slides. A good slide:

- earns extra boost while you hold it,
- turns the car's nose into the slide so the rear steps out, with the body rolling,
- scrubs speed more gently than a straight brake, so the slide lasts long enough to enjoy,
- drops dark skid scratch marks from the rear wheels,
- plays a tyre screech sound that you only hear while sliding,
- shifts the camera against the turn and dips it low so you can clearly see the slide angle.

Simply tapping brake or simply turning is not a drift — you need both together, on the ground, at speed.

## Road edge (shoulder)

If you drive past the last lane onto the shoulder:

- you lose **1 boost level every second** (shown live as OFF-ROAD −1 LV/s),
- your speed is held down,
- no boost is earned while you are out there, so driving tricks cannot cancel the loss,
- everything stops the moment you are back on the road. The gauge never goes below empty.

## Jumps and slow motion

- Ramps launch the car into the air with simple, believable flying and landing.
- While you are airborne, the whole race slows smoothly to 0.45× — you, the rivals, physics, collisions, and timers together — then eases back to full speed on landing. The sky, plane, and sounds keep running normally.
- The camera rises and follows your height in the air.
- Big jumps pay +1 boost charge when you land.
- Rivals jump the same ramps the same way.

## Steering and camera

- Steering is smoothed and speed-sensitive: quick and light when slow, calmer at high speed, so boost stays controllable.
- The chase camera sits close behind the car (~11.5 units back, ~5 up), so cars look big and solid, follows you sideways and into the air, widens slightly while boosting, shakes on impacts, and swings low and sideways while drifting.
- Movement is always smooth — no snapping, teleporting, or sudden camera jumps, including the sweep from the menu camera into the race at the countdown.

## Scoring, position, and results

- 1,000 points for every mile completed, plus 150 for each car you overtake (once per overtake).
- Your live position (1st–10th) is shown continuously and is worked out from real race distance, not points.
- The **live race map** on the right side shows the whole race as one tall vertical bar from START (bottom) to FINISH (top), anchored above the rocket gauge so the two never overlap: a dot for every car in its own colour (you are the big red dot) travelling upward, a fill rising from the bottom for your progress, and a percentage — all updated continuously as positions change.
- At exactly 3 miles the race finishes. The results screen shows your racer name, stage level, final score, finishing position (P1–P10), overtakes, distance, and best boost level.
- Your name, chosen stage, and sound setting are kept between visits (all in `localStorage`). There is **no best score** in this game — it is a race, so the result shown is your finishing rank (P1–P10), not a stored high score.

## Small things that are in every race

- The numbered grid start and countdown (Section *How to play*).
- Brake lights on every car, including yours during the countdown.
- The propeller plane crossing the sky — random direction and height each time, pure scenery, never touches the race.
- Cheering roadside people (bouncing, waving) recycled ahead forever, so the crowd never runs out.
- Cars numbered 1 (you, red) to 10, all modelled big and clear so the rivals are easy to tell apart.
- All sounds are made by the computer (engine pitch follows speed, passing cars get louder when near, wind in flight, landing thud, slide screech). Toggle with the SOUND buttons.

## Technical notes (for anyone changing the code)

- One file does everything: `game.js`. Three.js 0.160.0 loads from a CDN; there is no build step and there are no asset files — textures are drawn on canvas at runtime.
- The road is maths, not a model: centre-line, hills, and ramps are functions of distance, shared by rendering, physics, AI, and camera. Road + scenery recycle in 24 chunks behind/ahead of the player with a seeded generator (same look every run, no popping in fog).
- Physics runs with sub-steps at high speed so fast cars cannot tunnel through each other, and every smoothing effect (steering, camera, pitch/roll, fades) uses frame-rate-independent exponential easing, so the feel is the same on slow and fast screens.
- Depth precision was tightened (near 0.5, far 900) and number plates are opaque, polygon-offset, pushed clear of the bodywork, and texture-filtered — together these kill z-fighting and distance shimmer (“plate flicker”).
- One single boost/fuel system handles earning, spending, and losing charge, so the HUD gauge and the game state can never disagree.
- Pooled objects everywhere (cars, props, crowd, skid marks, clouds) keep frame rates smooth on modest hardware.

### Tuning values currently in the code

| Thing | Value |
| --- | --- |
| Road | 25 units wide, 5 lanes × 5 units |
| Stage top speed | 44 + (stage − 1) × 4.5 |
| Drive stages | 60% / 80% / 100% of top speed |
| Acceleration | 36 / 50 / 62 by drive stage, 48 while boosting |
| Slowing down | Brake fast; accelerator released = gentle coast |
| Boost | LV1 ×1.25/2s · LV2 ×1.45/3s · LV3 ×1.65/5s |
| Ghost time | 3 seconds |
| Slow motion | 0.45× while airborne |
| Ramps at | 320 · 560 · 800 · 1020 of 1200 units |

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page, HUD, menus, stage selection |
| `style.css` | HUD and menu styling (16:9 layout) |
| `game.js` | All game logic — road, cars, AI, collisions, boost, drift, crowd, plane, audio |
| `README.md` | This guide |
| `instruction.md` | The original build request (historical) |
