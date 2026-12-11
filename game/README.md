# Extreme Boost Racing – 10 Miles (2 Laps)

A simple 3D browser racing game. You race 9 rival cars over 10 miles (2 laps of a circular circuit), earn boost by driving roughly and by hitting cars, drift with brake + turn, jump ramps, and finish by rank — there is no score.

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
| ENTER | Start / restart (see *Finishing* below) |

## Words used in this guide

Three different things must not be confused:

1. **Environment** — the world you pick before the race (Countryside, Forest, Desert, Mountain, Snow, Tropical, Sunset City, Neon Night). It changes only colours, fog, and lighting.
2. **Drive stage (LV1–LV3)** — your car's normal speed while driving. You start at LV1 and unlock faster stages by holding accelerate at top speed.
3. **Boost level (LV1–LV3)** — rocket fuel. You earn it while driving and by hitting cars, then spend it all at once with SPACE.

**Standing rule: speed and rules are the same in every environment.** No feature is locked by environment, and no car gets faster or slower because of where you are racing. See *Speeds are the same everywhere* below.

## How to play

1. Type your racer name. It is saved and shown on screen.
2. Pick an environment, press CONTINUE, then START GAME.
3. The camera sweeps smoothly from the menu view to behind your car during the 3-2-1-GO countdown. All 10 cars wait stationary, straight and parallel on the start line.
4. Drive 2 laps (10 miles total) back to the finish gantry on the start/finish line. Crashes never end the race — a hit car flies off, vanishes, and reappears ghosted (see *Crashes and hits*).
5. At the finish your **rank** is shown. After 2 seconds the game automatically takes you to the environment select page. Pressing ENTER during those 2 seconds instead starts the next environment's race straight away (see *Finishing*).

## Speeds are the same everywhere

Speeds do **not** depend on the environment. The same car tiers race in every world:

| Tier | Top speed | Cars |
| --- | --- | --- |
| High | 62 | You, plus rivals 2, 3, 4, 5, 6 — 6 cars |
| Medium | 52.7 (85% of high) | Rivals 7, 8, 9 — 3 cars |
| Medium-low | 43.4 (70% of high) | Rival 10 — 1 car |

(10 cars in total: you + 9 rivals. The rival groupings above are 5 high + 3 medium + 1 medium-low, plus you as the sixth high-speed car.)

Your own normal driving speed grows in three drive stages, as fractions of the high top speed (62):

| Drive stage | Your top speed |
| --- | --- |
| LV1 (race start) | 37.2 (60%) |
| LV2 | 49.6 (80%) |
| LV3 | 62 (100%) |

- Hold accelerate at the top of a stage for a moment to unlock the next stage. Falling well below the previous stage's top speed drops back one stage.
- Acceleration is quick (36 / 50 / 62 by drive stage; 48 while boosting). Letting go of accelerate **coasts down gently** (16/s) — the car glides, it does not stop dead. Brake slows quickly (90/s) and lights the brake lights.
- Boost multiplies **each car's own tier top speed**, so a medium rival boosting is still slower than a high car not boosting.
- Hills matter: downhill builds speed, uphill loses it, bounded by a terrain cap of 130% of the current target (drive-stage or boost speed).
- Braking + turning (drift) scrubs speed a little more gently than pure braking so the slide lasts.

## Boost (rocket fuel)

Boost charge is a number from 0 to LV3, plus a part-filled bar toward the next level. There are **no fuel pickups on the road** — you earn boost only by driving and by hitting cars. Passing a car gives no boost.

How you earn it:

| What you do | Boost gained |
| --- | --- |
| Hold accelerate | a tiny trickle |
| Brake at speed | a small amount |
| Turn hard at speed | a small amount |
| Brake + turn slide (drift) | tops charge up to LV2 (see below) |
| Fly through the air | boost while airborne |
| Land from a flight | tops up by ladder: to LV1; to LV2 if you already hold LV1; to LV3 only if you hold LV2 **and** the flight launched uphill |
| Hit another car | see *Crashes and hits* |

How you spend it — press SPACE when you have at least LV1:

| Boost level you hold | Speed burst | How long it lasts |
| --- | --- | --- |
| LV1 | ×1.25 | 2 seconds |
| LV2 | ×1.45 | 3 seconds |
| LV3 | ×1.65 | 5 seconds |

Using boost spends **all** of it, including the part-filled bit. The rocket gauge sits at the bottom-right, just above the BOOST button: faint red at LV1, brighter at LV2, full bright red at LV3. While boosting, the gauge reads empty and the timer bar under the speedometer counts down the burst.

**Slide boost (slow fill to LV2):** holding a brake + turn drift for ~0.35s qualifies the slide, after which brake/turn/drift charging fills your charge slowly toward an **LV2 cap** (no instant jump). While that slide-capped charge is unspent, sliding alone does not stack past LV2 — spending boost (or dropping below LV2) re-arms it. Hits can still take you to LV3.

**Third-place max boost (high-tier cars only):** sit continuously in **3rd position** (exactly two cars ahead of you) for **3 seconds** and you automatically get a one-time maximum boost — a full LV3 charge for the player, an activated LV3 boost for a high-tier rival. Leaving 3rd position resets the 3-second timer, and each car can earn it only **once per race**. Medium and medium-low cars never earn it. (The six high-tier cars are you and rivals 2–6.)

## Crashes and hits

The car that started the contact is the striker. The game decides this when the cars first come together — by who was behind and closing in, or by who steered into whom side-by-side — so a hit you start can never flip and hurt you instead. Ghosted cars never collide and never transfer boost, and cooldowns ensure one contact awards boost only once.

| Situation | Striker gets | Victim gets |
| --- | --- | --- |
| You drive into a rival, on the ground **or** in the air | +1 boost charge | **Flies tumbling off the road** (~0.8s airborne), vanishes, then reappears ghosted just behind where it lands |
| A rival hits you (for example rear-ending a slow you) | Boost activated at LV2 or higher | You lose **1** boost level, disappear, and reappear ghosted just behind the hit |
| Rivals hit each other | +1 boost charge, activated | Keeps its boost charge, separating jolt, keeps racing — never disappears |

Good to know:

- A “ghost” car is semi-transparent and cannot collide for 3 seconds while it fades back to solid. Its stored boost charge survives a crash; only an already-active boost is interrupted.
- A rival knocked flying cannot collide with anyone while it tumbles off the road — there is no wreck left sitting on the racing line.
- A rival boxed in directly behind a slow you (slowest drive stage, or you braking) holds its line and rear-ends you. At higher speeds it normally changes lane to overtake instead.
- While you are respawning (~1.35s), rivals pause briefly, so the car that hit you is only a little further ahead when you reappear — never unfairly far away.
- Crash sounds play only when **you** are involved. Rival-vs-rival hits are silent.

## Drifting (brake + turn slide)

Press brake **and** turn hard together at speed, on the ground, and the car slides. A good slide:

- earns extra boost while you hold it,
- slides with **inertia**: sideways momentum builds toward the turn (brake + turn left = the car keeps sliding left) and carries on briefly after you release the brake/turn, like a real handbrake slide,
- turns the car's nose into the slide so the rear steps out, with the body rolling,
- drifts sideways into the turn and scrubs only a little speed while sliding (plain braking still stops you quickly), so the slide holds instead of killing your speed,
- drops dark skid scratch marks from the rear wheels, aligned with the slide direction,
- plays a quiet tyre hiss that you only hear while sliding at speed,
- shifts the camera gently against the turn, dips it slightly, widens the view a touch, and pans the look direction into the slide — a calm cinematic chase view that follows the slide without swinging around.

Simply tapping brake or simply turning is not a drift — you need both together at speed.

## Road edge (shoulder)

If you drive past the outer lane onto the shoulder:

- you lose **1 boost level every second** (shown live as OFF-ROAD −1 LV/s),
- your speed is held down to 85% of top speed,
- no boost is earned while you are out there, so driving tricks cannot cancel the loss,
- everything stops the moment you are back on the road. The gauge never goes below empty.

## Jumps and slow motion

- Ramps launch the car into the air with simple, believable flying and landing.
- While you are airborne, the whole race slows smoothly to 0.45× — you, the rivals, physics, collisions, and timers together — then eases back to full speed on landing. The sky, plane, and sounds keep running normally.
- The camera rises and follows your height in the air.
- Landing from a flight pays boost by ladder: first flight tops you to LV1, a following flight with LV1 held tops you to LV2, and LV3 requires holding LV2 and launching the flight uphill — otherwise flights only ever give LV1 power.
- Rivals jump the same ramps the same way.

## Steering and camera

- Steering is smoothed and speed-sensitive: quick and light when slow, calmer at high speed, so boost stays controllable. Steering authority drops while airborne and while spinning out from a hit, then recovers smoothly.
- Movement is continuous — no snapping, teleporting, or sudden camera jumps. The camera sweeps from the menu view into the chase view during the countdown instead of cutting.
- The chase camera sits close behind the car (~11.5 units back, ~5 up), so cars look big and solid. It follows you sideways and into the air, shakes on impacts, widens slightly while boosting, and swings low and sideways while drifting.

## Finishing, rank, and results

- The race finishes at exactly 10 miles (2 laps of the circular circuit). There is no crash-based game over — collisions always recover.
- Your live position (1st–10th) is shown continuously, worked out from real race distance. Overtakes are counted for the results tally only (once per overtake) and give no points — **there is no score in this game at all**. The only result is your rank.
- The **live race map** on the right side shows the whole race as one tall vertical bar from **START (bottom)** to **FINISH (top)**, anchored above the rocket gauge so the two never overlap: a dot for every car in its own colour (you are the big red dot) travelling upward, a fill rising from the bottom for your progress, and a percentage — updated continuously. (The map is beside the rocket gauge, not over it.)
- The results screen shows your racer name, environment name, finishing position (**P1–P10**), overtakes, distance, and highest boost level reached — no score row.
- **After the rank is shown for 2 seconds, the game automatically takes you to the environment select page.** Completing a race also advances the selected environment to the next one in the list (Countryside → Forest → … → Neon Night; finishing Neon Night leaves it selected), so the select page opens with the next world highlighted. Pressing ENTER (or RESTART) during those 2 seconds instead skips the wait and starts that next environment's race immediately.
- **Multiplayer:** in a 2-player online race, if your opponent leaves mid-race you win automatically (P1) — no need to reach the finish.
- Your name, chosen environment, and sound setting are kept between visits (all in `localStorage`). There is no best score and nothing score-related is stored.

## Environments

Pick any of the eight worlds; the pick changes **only** the palette (sky, fog, lighting, ground colours). Speeds, rules, rivals, and features are identical everywhere.

- **Countryside** — blue sky, green fields
- **Forest** — shaded greens, denser fog
- **Desert** — warm dusty sky, sandy ground
- **Mountain** — pale misty blue-grey, rocky ground
- **Snow** — bright, icy white, clear air with no falling snow
- **Tropical** — turquoise sky, lush green ground
- **Sunset City** — warm orange sunset sky and sunlight
- **Neon Night** — near-black sky, violet glow

In every environment you will also find: all scenery types (trees, mountains, rocks, cactus, bushes, buildings, neon signs) — weighted toward that world's signature props so the roadside reads clean, and set well back from the road; headlights (softer by day, stronger at dusk/night); cheering people along both edges; clouds and the plane. Scenery is deliberately sparse near the road so the driving view stays clear.

## Cars and AI

- Exactly 10 racing cars: you (red, plate “1”) plus 9 numbered rivals (plates 2–10) in distinct colours and body variants, all modelled large and clear. There is no other traffic.
- Rival speed tiers are fixed (see *Speeds are the same everywhere*): rivals 2–6 are high tier, 7–9 medium, 10 medium-low. The player is a high-tier car.
- Grid start: two straight rows across all 5 lanes (front row of 5 rivals, back row of 4 with you at back-centre), every car aligned straight and parallel on the start line, stationary for the 3-2-1-GO countdown — the same grid in every environment.
- Every rival gains speed quickly (acceleration 62/s, matching your top drive stage, and barely easing off in curves) so rivals keep pace with you instead of trailing off. Rivals change lanes intelligently (scoring lanes by the **two** cars ahead and never merging into an occupied lane), follow traffic without rear-ending a rival leader, overtake, and **boost frequently**: they earn a charge every few seconds and spend it eagerly — when traffic is ahead, when airborne, or whenever below their tier top speed, surging visibly — plus boosts gained from hits. Each driver has its own aggression/personality and boost cadence; top speed is fixed by tier.
- Rivals use the same jump physics as you, and show brake lights when braking.

## Sound and pausing

- All sound is synthesized with WebAudio — no sound files. Engine pitch follows speed; boost adds a noise rush; flight adds wind; landings thud; countdowns beep; passing cars get louder when near; drifting adds a tyre screech; crashes sound only when you are involved.
- **Pausing silences everything**: the whole audio context is suspended on pause (no engine, boost, wind, or skid sound leaks through) and resumed on unpause. The SOUND toggle is also saved between visits.

## Small things in every race

- The numbered grid start, countdown camera sweep, and brake lights (yours already work during the countdown).
- The propeller plane crossing the sky roughly every 4–11 seconds — random direction and height each flight, pure scenery, never touches the race.
- Cheering roadside people (bouncing, waving) recycled ahead forever, so the crowd never runs out.
- Ramps at the same places in every environment, and rivals using them too.

## Technical notes (for anyone changing the code)

- One file does everything: `game.js`. Three.js 0.160.0 loads from a CDN; there is no build step and there are no asset files — textures are drawn on canvas at runtime.
- The road is maths, not a model: centre-line, hills, and ramps are functions of distance, shared by rendering, physics, AI, and camera. The 5-wide-lane road (25 units) and scenery recycle in 24 chunks behind/ahead of the player with a seeded generator, so there is no popping in fog and the route looks the same every run.
- Physics runs with sub-steps at high speed (≤ ~1.5 units per step) so fast cars cannot tunnel through each other, with delta-time clamped. Every smoothing effect (steering, camera, pitch/roll, fades, countdown sweep, slow-motion easing) uses frame-rate-independent exponential easing, so the feel is the same on slow and fast screens.
- Number plates are opaque, polygon-offset, pushed clear of the bodywork, and texture-filtered, with a tightened camera depth range — together these kill z-fighting and distance shimmer (“plate flicker”).
- One single boost/fuel system handles earning, spending, and losing charge, so the HUD gauge and the game state can never disagree. The live map and all HUD values are read from game state every frame.
- Pooled objects everywhere (cars, props, crowd, skid marks, clouds) keep frame rates smooth on modest hardware.

### Tuning values currently in the code

| Thing | Value |
| --- | --- |
| Road | 25 units wide, 5 lanes × 5 units |
| Speed tiers (all environments) | High 62 · Medium 52.7 · Medium-low 43.4 |
| Your drive stages | 37.2 / 49.6 / 62 (60% / 80% / 100% of high) |
| Acceleration | Player 36 / 50 / 62 by drive stage, 48 while boosting · Rivals gain speed at 62 |
| Slowing down | Brake fast; accelerator released = gentle coast |
| Boost | LV1 ×1.25/2s · LV2 ×1.45/3s · LV3 ×1.65/5s (multiplies each car's own tier top) |
| Ghost / respawn | Ghost 3s · you reappear ~1.35s after being hit · hit rivals fly off (~0.8s), vanish, ghost-return behind the landing spot |
| Slow motion | 0.45× while airborne |
| Ramps at (every lap) | 320 · 560 · 800 · 1020 · 1240 · 1460 · 1680 · 1900 of 2000 units |
| After finishing | Rank shown for 2s → environment select page (ENTER skips ahead to the next environment's race) |

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page, HUD (including live map and rocket gauge), menus, environment selection |
| `style.css` | HUD and menu styling (16:9 layout) |
| `game.js` | All game logic — road, cars, AI, collisions, boost, drift, crowd, plane, audio |
| `multiplayer.js` | Online rooms for 2–6 players (PeerJS/WebRTC): lobby, captain world pick, load/ready sync, race replication, captain-arbitrated hits |
| `README.md` | This guide |
| `instruction.md` | The original build request (historical) |
