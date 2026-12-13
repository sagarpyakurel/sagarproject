# Extreme Boost Racing – 10 Miles (2 Laps)

A simple 3D browser racing game. You race 9 rival cars over 10 miles (2 laps of a circular circuit), earn boost by driving roughly and by hitting cars, drift with brake + turn, jump ramps, and finish by rank — there is no score.

Everything is made in code — road, cars, people, sounds. There are no downloaded game files and nothing to install. You only need an internet connection once, for the Three.js library.

## Quick start

Easiest way — double-click this file:

```
game/web/index.html
```

Better way — run a small local server from the project folder:

```
python3 -m http.server 8000
# then open http://localhost:8000/game/web/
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
3. **Boost level (LV1–LV5)** — your fuel gauge. You earn it while driving and by hitting cars, then spend it all at once with SPACE.

**Standing rule: speed and rules are the same in every environment.** No feature is locked by environment, and no car gets faster or slower because of where you are racing. See *Speeds are the same everywhere* below.

## How to play

1. Type your racer name. It is saved and shown on screen. You can change it any time before racing with **✎ EDIT NAME** on the main menu (the lobby has its own ✎ EDIT button too) — the new name is saved and used in the HUD, lobby, name tags, and REPORT.
2. The mode menu comes next (SINGLE PLAYER / MULTIPLAYER). For single-player: SINGLE PLAYER opens environment select — pick a world, then CONTINUE (BACK returns to the mode menu, discarding the change) to race.
3. The camera sweeps smoothly from the menu view to behind your car during the 3-2-1-GO countdown. All 10 cars wait stationary, straight and parallel on the start line.
4. Drive 2 laps (10 miles total) back to the finish gantry on the start/finish line. Crashes never end the race — a hit car flies off, vanishes, and reappears ghosted (see *Crashes and hits*).
5. At the finish the **REPORT** panel appears: the full standings list only (1st – name, 2nd – name, …, you highlighted) with RESTART / MAIN MENU buttons — it stays until you tap one (see *Finishing*).

## Speeds are the same everywhere

Speeds do **not** depend on the environment, and **every car has the same top speed (62)**: you and all 9 rivals are equal — no slow tiers. Cars differ only in driving decisions (when they charge and spend boost, lane choices, reactions).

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

Boost charge is a number from 0 to LV5, plus a part-filled bar toward the next level, shown instantly on the fuel gauge. There are **no fuel pickups on the road** — you earn boost only by driving and by hitting cars. Passing a car gives no boost.

How you earn it:

| What you do | Boost gained |
| --- | --- |
| Hold accelerate | a tiny trickle |
| Brake at speed | a small amount |
| Turn hard at speed | a small amount |
| Brake + turn slide (drift) | tops charge up to LV3 (see below) |
| Fly through the air | boost while airborne |
| Land from a flight | tops up **+1 level** above what you hold (cap LV5) — **only if you turned during that flight** (a straight flight pays no ladder boost; no uphill-launch condition anymore) |
| Air drift (brake+turn in flight) | pure yaw spin, tyres down, straight forward momentum (no lateral steer while spinning); rate scales with speed (min 6, 0.27·speed, max 17 rad/s → fast ≈3 rounds/flight, average ≈2, slow ≈1); boost +1 level per full round (cap LV5) |
| Hit another car | see *Crashes and hits* |

How you spend it — press SPACE when you have at least LV1:

| Boost level you hold | Speed burst | How long it lasts |
| --- | --- | --- |
| LV1 | ×1.25 | 2 seconds |
| LV2 | ×1.45 | 3 seconds |
| LV3 | ×1.65 | 5 seconds |
| LV4 | ×1.85 | 6 seconds |
| LV5 | ×2.05 | 8 seconds |

Using boost spends **all** of it, including the part-filled bit. The **fuel gauge** is a vertical temperature/fuel meter on the right side (scale 0–5 with tick marks): its red-orange fill rises and falls instantly with your charge, and drains from its level to empty over the burst while boosting (the timer bar under the speedometer also counts down).

- **Slide boost (exponential fill to LV3):** holding a brake + turn drift for ~0.35s qualifies the slide. The longer you hold one continuous slide, the faster boost charges — the slide rate **doubles roughly every 1.4 seconds** (capped at 2.4/s, on top of the brake/turn trickle), so a strong held slide fills toward the **LV3 cap** in about 3-4 seconds. While that slide-capped charge is unspent, sliding alone does not stack past LV3 — spending boost (or dropping below LV3) re-arms it. Hits, flights, and air-drift rounds can still take you to LV5.

**Third-place max boost (BOTS ONLY):** a rival that sits continuously in **3rd position** (exactly two cars ahead of it) for **3 seconds** earns a one-time activated **LV5** boost (the maximum). Leaving 3rd resets its timer, and each rival can earn it only **once per race**. This rule never applies to the human player (single-player or multiplayer) — your boost comes from driving, slides, flights, and hits only.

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

Normal steering (no brake) is smooth and free: input eases in quickly (a touch more filtered at high speed), lateral speed grows with road speed, and the car's nose **yaws into the lane change** along its actual velocity with the front wheels visibly turned — rivals and remote multiplayer cars do the same. You keep most steering authority while boosting and in the air.

Press brake **and** turn hard together at speed, on the ground, and the car slides. A good slide:

- earns extra boost while you hold it,
- slides with **inertia**: sideways momentum builds toward the turn (brake + turn left = the car keeps sliding left) and carries on briefly after you release the brake/turn, like a real handbrake slide,
- turns the car's nose into the slide so the rear steps out, with the body rolling,
- drifts sideways into the turn at an exaggerated arcade angle (~40° of car yaw, rear stepped right out, body rolled) while the world eases into 0.8× slow-motion, and scrubs only a little speed while sliding (plain braking still stops you quickly), so the slide holds instead of killing your speed,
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
- Landing from a flight pays boost by ladder **only if you turned during that flight**: a turned flight tops you one level above what you already hold (cap LV5, any launch — no uphill condition). A straight flight with no steering earns no ladder boost (and there is no passive airborne trickle anymore); air-drift rounds during the flight charge per round on top of this.
- **Air drift:** hold brake + turn while flying and the car spins horizontally around its vertical axis (tyres down, like a donut) while keeping its forward momentum — it does not travel in a circle. Spin rate scales with flight speed (fast flights ≈3 rounds, average ≈2, slow ≈1), and boost charges with the rotation (+1 level per full round). Land mid-spin and the car unwinds to its heading as it touches down.
- Rivals jump the same ramps the same way — and air-drift too: a rival that is braking or changing lanes in flight spins a full round (speed-scaled, boost +1 per round), just like you. Real players’ spins also show on your screen via their synced yaw.

- **Rivals boost like humans:** they charge boost from braking, turning, sliding (exponential, like yours), flight and air-drift rounds; each rival has a patience personality (greedy ones bank to LV2+ before spending), spends it to overtake, escape attackers, launch after landing, or push on the final lap, and makes lane decisions on a human reaction cadence instead of instantly. Their top speed is the same 62 as yours.

## Steering and camera

- Steering is smoothed and speed-sensitive: quick and light when slow, calmer at high speed, so boost stays controllable. Steering authority drops while airborne and while spinning out from a hit, then recovers smoothly.
- Movement is continuous — no snapping, teleporting, or sudden camera jumps. The camera sweeps from the menu view into the chase view during the countdown instead of cutting.
- **Impact/drift juice (game-feel):** trauma-based camera shake (trauma² staging, summed-sine, real-time decay), brief **hit-stop** freezes (60–90 ms at 0.22×) on player hits, red impact flash, FOV kicks on boost activation and drift entry, hard-landing thumps scaled by airtime, and soft **drift smoke puffs** from the rear wheels while sliding.
- The chase camera sits close behind the car (~11.5 units back, ~5 up), so cars look big and solid. It follows you sideways and into the air with an exponentially-smoothed look target (no whip/jitter when direction flips), shakes on impacts, widens slightly while boosting, swings low and sideways while drifting, and while **air-drifting** it pulls back/up and frames the spinning car itself.

## Finishing, rank, and results

- The race finishes at exactly 10 miles (2 laps of the circular circuit). There is no crash-based game over — collisions always recover.
- Your live position (1st–10th) is shown continuously, worked out from real race distance. Overtakes are counted for the results tally only (once per overtake) and give no points — **there is no score in this game at all**. The only result is your rank.
- The **live race map** is one long horizontal bar across the top-center on every platform (web and phone alike), from **START (left)** to **FINISH (right)** under the distance cluster. A dot for every car in its own colour (you are highlighted) travels left→right along it with a progress fill and a percentage, updated continuously.
- At the finish, the **REPORT** panel appears immediately: title “REPORT” plus the full standings list only — “1st – Name, 2nd – Name, …” (single-player by car, multiplayer by player name, you highlighted) — and RESTART / MAIN MENU buttons. The old detail-stat rows were removed by design; there is no score row and nothing auto-dismisses: the panel stays until you tap a button.
- Completing a race advances the selected environment to the next one in the list (Countryside → Forest → … → Neon Night; finishing Neon Night leaves it selected), so the next START → select opens with the next world highlighted. RESTART on the results screen starts that next world immediately; MAIN MENU returns to the mode menu.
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
- All rivals have the **same top speed as you (62)** — no slow tiers (see *Speeds are the same everywhere*).
- Grid start: two straight rows across all 5 lanes (front row of 5 rivals, back row of 4 with you at back-centre), every car aligned straight and parallel on the start line, stationary for the 3-2-1-GO countdown — the same grid in every environment.
- Every rival gains speed quickly (acceleration 62/s, matching your top drive stage, and barely easing off in curves) so rivals keep pace with you instead of trailing off. Rivals change lanes intelligently on a human reaction cadence (scoring lanes by the **two** cars ahead and never merging into an occupied lane), follow traffic without rear-ending a rival leader, overtake, air-drift in flights, and **fight for boost like racers**: they charge from braking, turning, sliding, flight, and close-quarters hunting, bank it by personality (patient ones wait for LV2+), then spend it to overtake, escape attackers, launch on landing, burn their banked boost (up to LV5) on clear road, or push on the final lap — plus boosts gained from hits. Each driver has its own aggression/patience; top speed is identical for every car.
- Rivals use the same jump physics as you, and show brake lights when braking.

## Sound and pausing

- All sound **and music** are synthesized with WebAudio — no audio files. One continuous procedural synthwave loop (Am–F–C–G bass/arp/kick/hats at 112 BPM) starts at the first tap/click that unlocks audio and then plays **consistently through menu, lobby, countdown, race, and REPORT** — it never restarts between screens. The SOUND toggle mutes it along with everything else, and single-player pause suspends it with the rest of the audio. Engine pitch follows speed; boost adds a noise rush; flight adds wind; landings thud; countdowns beep; passing cars get louder when near; drifting adds a soft tyre hiss; crashes sound only when you are involved.
- **Pausing silences everything**: the whole audio context is suspended on pause (no engine, boost, wind, or skid sound leaks through) and resumed on unpause. The SOUND toggle is also saved between visits.

## Small things in every race

- The numbered grid start, countdown camera sweep, and brake lights (yours already work during the countdown).
- The propeller plane crossing the sky roughly every 4–11 seconds — random direction and height each flight, pure scenery, never touches the race.
- Cheering roadside people (bouncing, waving) recycled ahead forever, so the crowd never runs out.
- Ramps at the same places in every environment, and rivals using them too.

---

Technical details, file map, and tuning constants: see [Architecture](architecture.md). Multiplayer: see [Multiplayer](multiplayer.md).


## Appendix — exact build values (rebuilding this game? use these numbers verbatim)

### Track maths

- `LAP_DIST = 2000`, `TOTAL_MILES = 10`, presented distance is `dist / 400` miles, race length `TOTAL_DIST = 4000` units (2 laps × 5 miles).
- `roadY(d)`: lap-local `ld = ((d % 2000) + 2000) % 2000`; elevation `4.2·sin(2a) + 1.2·sin(4a + 0.8) + jumpBump(ld)` where `a = ld/2000·2π`.
- `jumpBump(ld)`: for each ramp centre `c` in `[320, 560, 800, 1020, 1240, 1460, 1680, 1900]`: rise `7·t^1.6` over `[c−45, c]`, then smoothstep-drop to 0 over `[c, c+10]`; take the max over ramps.
- `trackPoint(d, lat)`: angle `a = lapFloat(d)/2000·2π`; radius `R(a) = 318 + 48·sin(2a+0.7) + 28·sin(3a+2.1) + 12·sin(5a+4.0)`; centre `(R·sin a, R·cos a)` in XZ, tangent from finite differences at `a±0.01`, right-hand normal `(−tz, tx)`, yaw `atan2(−tx, −tz)`. All object placement goes through this function (or `roadY` for height-only queries).
- Road: width 25, lanes at lateral offsets `[-10, -5, 0, 5, 10]`; chunks 24 × 40 units, 6 rows of 8-unit steps per chunk, recycled when `baseDist + 40 < playerDist − 120` (then `baseDist += 960`).

### Constants

| Thing | Value |
| --- | --- |
| Miles | 10 (2 laps × 5 mi × 400 units/mi = 4,000 units) |
| High tier top speed | 62 (all environments, all human cars in multiplayer) |
| Drive stages | 60% / 80% / 100% of 62 = 37.2 / 49.6 / 62; unlock: hold top speed ~0.7s; drop a stage below previous cap − 14 |
| Acceleration | Player 36/50/62 by drive stage, 48 boosting · Rivals 62 up / 48 down |
| Deceleration | Brake 90/s straight-only · brake+turn (drift entry incl. ramp-up) 14/s · **accel held through a drift floors engagement speed at 20** (arcade sustain) · accel-held above cap 55/s · coast (released) 16/s |
| Boost tiers | LV1 ×1.25/2s · LV2 ×1.45/3s · LV3 ×1.65/5s · LV4 ×1.85/6s · LV5 ×2.05/8s; activation spends whole + fractional charge |
| Charge rates (/s) | Accel 0.015 · Brake (speed>20) 0.08 · Turn (speed>15) 0.06 · Slide: EXPONENTIAL — 0.24 base doubling every ~1.4s of continuous drift (rate capped 2.4/s; total slide charging still caps at LV3 until boost is spent) · Flight 0.10 |
| Slide cap | After ~0.35s continuous drift, slide-source charging (brake+turn+drift) fills only to total LV3 until boost is spent or charge drops below 3 |
| Gravity / slope | vy −= 36·dt · slope accel `slope·14·dt` · terrain cap 130% of current target |
| Launch | grounded→airborne when above surface by >0.02 with vy > 0.5 (vy from the BACKWARD slope just travelled, so crests/lips launch reliably at any speed; faster = higher launch); per-flight turn accumulator resets at launch |
| Flight ladder (on landing, airtime > 0.25s AND turned ≥0.35∫|steer|dt in flight) | Top up to min(5, held+1); straight flights pay nothing; no uphill condition |
| Third-place boost | BOTS ONLY (never the human player); rival exactly 3rd (2 cars ahead) continuously for 3.0s → activated LV5; once per rival per race; leaving 3rd resets timer |
| Ghost / respawn | Ghost 3s · player respawns 8 units behind hit spot at 60% of 62 · rival respawns 8 behind crash/landing spot, clamped to player [−60, +105], at 55% of its tier top |
| Hit windows | Overlap: \|Δdist\| < 5, \|Δlane\| < 2.7, both clearances < 2.4, OR airborne with height bands meeting (|ΔabsY| < 1.6) — flying over a car with clearance above it never counts as a hit · approach zone: \|Δdist\| < 10, \|Δlane\| < 3.6, cleared beyond 12 / 4.5 |
| Shoulder | Off-road when \|lane\| > 11.6; drain 1 level/s (fraction first); speed cap 85% of 62; no charging while off-road |
| Camera | FOV 68 (73 boosting, 71.5 drifting), near 0.5 far 900; chase ~11.5 back / ~4.9 up along track tangent, pulling back/lowering/swinging wide while drifting; drift slow-motion eases world timescale to 0.8× while sliding (0.45× airborne); countdown sweep = smoothstep over 2.6s from menu pose |
| Pools | Chunks 24×40 (6 props each) · crowd 96 · skid marks 160 (spawn every 0.02s while drifting, recycled 190 behind) · clouds 14 |
| Plane | First flight ~3s after load, then every 4–11s; crossing speed 26 u/s, random direction, height 34–46 |
| Slow motion | 0.45× while airborne (SP: local player; MP: any human), eased with dampFactor(6) |

### Environment palettes (exact hex — `sky / ground / hemiSky / hemiGround / sun / fogFar`)

| Environment | Palette |
| --- | --- |
| Countryside | `87ceeb / 58b368 / bfe3ff / 5a8f5a / fff2d9 / 420` |
| Forest | `7fbfa5 / 2e7d46 / bfe8d2 / 1f4d2a / eaffea / 300` |
| Desert | `ffd27a / e0b56a / ffe6b0 / c9a25e / ffdf9e / 400` |
| Mountain | `9db8d9 / 7a8a99 / cfe0f5 / 6b7a8a / ffffff / 330` |
| Snow | `dfeef7 / f2f7fa / ffffff / dfe8f0 / ffffff / 430` (ground colour multiplied ×1.35 in code for a bright snowfield) |
| Tropical | `63d6c5 / 2fae72 / d2ffe9 / 3d8b5f / fff6c9 / 380` |
| Sunset City | `f7a35c / 5a6170 / ffc98a / 4a5262 / ffb36b / 390` |
| Neon Night | `120826 / 1b1035 / 6a5acd / 1b1035 / 9d7bff / 430` |

Signature props per environment (weighted ×3, all other types ×1 — see Architecture): Countryside tree/rock/bush · Forest treeDark/tree/bush · Desert cactus/sandRock/rock · Mountain mountain/rock/treeDark · Snow treeWhite/mountainSnow/rock · Tropical tree/bush/sandRock · Sunset City building/building2/neonYellow · Neon Night neonCyan/neonPink/building2.
