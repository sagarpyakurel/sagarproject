# Extreme Boost Racing – 20 Miles (2 Laps of 10)

A simple 3D browser racing game. You race 6 rival cars over 20 miles (2 laps of 10 miles each on a circular circuit), earn boost by driving roughly and by hitting cars, drift with brake + turn, jump ramps, and finish by rank — there is no score.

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

**First-time tutorial:** a brand-new player gets three animated hint cards that **pause the race** and show what to press — at the start (accelerator + left/right), when an uphill ramp is ahead (brake + turn to spin in the air), and when you begin a turn (brake + turn to drift). **RETURN TO GAME** resumes exactly where it froze. Each card shows once, and the tutorial is remembered after all three (never shown in multiplayer).

## Words used in this guide

Three different things must not be confused:

1. **Environment** — the world you pick before the race (Countryside, Forest, Desert, Mountain, Snow, Tropical, Sunset City, Neon Night). It changes only colours, fog, and lighting.
2. **Drive stage (LV1–LV3)** — your car's normal speed while driving. You start at LV1 and unlock faster stages by holding accelerate at top speed.
3. **Boost level (LV1–LV5)** — your fuel gauge. You earn it while driving and by hitting cars, then spend it all at once with SPACE.

**Standing rule: speed and rules are the same in every environment.** No feature is locked by environment, and no car gets faster or slower because of where you are racing. See *Speeds are the same everywhere* below.

## How to play

1. Type your racer name. It is saved and shown on screen. You can change it any time before racing with **✎ EDIT NAME** on the main menu (the lobby has its own ✎ EDIT button too) — the new name is saved and used in the HUD, lobby, name tags, and REPORT.
2. The mode menu comes next (SINGLE PLAYER / MULTIPLAYER). For single-player: SINGLE PLAYER opens environment select — pick a world, then CONTINUE (BACK returns to the mode menu, discarding the change) to race.
3. The camera sweeps smoothly from the menu view to behind your car during the 3-2-1-GO countdown. All 7 cars wait stationary, straight and parallel on the start line.
4. Drive 2 laps (20 miles total) back to the finish gantry on the start/finish line. Crashes never end the race — a hit car flies off, vanishes, and reappears ghosted (see *Crashes and hits*).
5. At the finish the **REPORT** panel appears: the full standings list only (1st – name, 2nd – name, …, you highlighted) with RESTART / MAIN MENU buttons — it stays until you tap one (see *Finishing*).

## Speeds are the same everywhere

Speeds do **not** depend on the environment. In SINGLE PLAYER the chosen **LEVEL (1-5)** sets your top speed (190/210/230 displayed) and the rivals' (152/203/220 displayed) - see *Levels*. Multiplayer is always neutral (everyone 62). Boosting goes far beyond all of these. Cars differ in driving decisions (when they charge and spend boost, lane choices, reactions).

Your own normal driving speed grows in three drive stages, as fractions of the high top speed (62):

| Drive stage | Your top speed |
| --- | --- |
| LV1 (race start) | 37.2 (60%) |
| LV2 | 49.6 (80%) |
| LV3 | 62 (100%) |

- Hold accelerate at the top of a stage for a moment to unlock the next stage. Falling well below the previous stage's top speed drops back one stage.
- Acceleration is quick (36 / 50 / 62 by drive stage; 48 while boosting). Letting go of accelerate **coasts down gently** (16/s) — the car glides, it does not stop dead. Brake slows quickly (90/s) and lights the brake lights.
- Boost multiplies **each car's own tier top speed**, so a medium rival boosting is still slower than a high car not boosting.
- The road is nearly flat with very few uphills (4 launch ramps per lap, each followed by a long flat straight to spend boost on); the gentle swell and ramps still nudge speed (downhill builds, uphill loses), bounded by a terrain cap of 130% of the current target (drive-stage or boost speed).
- Braking + turning (drift) scrubs speed a little more gently than pure braking so the slide lasts.

## Boost (rocket fuel)

Boost charge is a number from 0 to LV5, plus a part-filled bar toward the next level, shown instantly on the fuel gauge. You earn boost by drifting, spinning, braking and turning (never by accelerating), by hitting cars, and from **fuel canisters** — **~10 tanks per lap at different locations** spread across the road (red jerry cans with FUEL labels and a light pillar, random spots each race; never in ravines, tunnels, or on ramp crests). Each can adds **+1 boost level** (5 cans = up to LV5), with a metallic clang; the can **disappears the instant you pass it** and **reappears in 0.5 seconds** (not consumed while already full; rivals grab them too). Passing a car gives no boost.

How you earn it:

| What you do | Boost gained |
| --- | --- |
| Hold accelerate | **nothing** — accelerating never charges boost (owner rule) |
| Brake at speed | a small amount |
| Turn hard at speed | a small amount |
| Brake + turn slide (drift) | charge rate grows the longer you hold one continuous slide (see below); like every source it fills the same meter up to the LV5 limit |
| Fly through the air | boost while airborne |
| Land from a flight | tops up **+1 level** above what you hold (cap LV5) — **only if you turned during that flight** (a straight flight pays no ladder boost; no uphill-launch condition anymore) |
| Air drift (brake+turn in flight) | pure yaw spin, tyres down, straight forward momentum (no lateral steer while spinning); rate scales with speed (min 6, 0.27·speed, max 17 rad/s → fast ≈3 rounds/flight, average ≈2, slow ≈1); boost +5/6 level per full round — **6 rounds = LV5 (full)** |
| Fuel canister on the road (~10 per lap at different locations, random each race, 0.5s respawn) | **+1 boost level each** (5 cans = LV5; consumed on pickup unless already full; disappears instantly, back in half a second; rivals grab them too) |
| Hit another car | see *Crashes and hits* |

How you spend it — press SPACE when you have at least LV1:

| Boost level you hold | Speed burst | How long it lasts |
| --- | --- | --- |
| LV1 | ×1.25 | 2 seconds |
| LV2 | ×1.45 | 3 seconds |
| LV3 | ×1.65 | 5 seconds |
| LV4 | ×1.85 | 6 seconds |
| LV5 | ×2.05 | 8 seconds |

Using boost spends **all** of it, including the part-filled bit. Boost is **one continuous meter (0–5, fractions included)**: directed driving (turning, braking, sliding, air-spin rounds) only ever adds to it when it is not already full, and it can never pass LV5. The **fuel gauge** is a vertical temperature/fuel meter on the right side (scale 0–5 with tick marks): its red-orange fill tracks the meter live every frame — rising mid-level while you turn/spin/drift (the LV readout shows tenths, e.g. LV 2.4, so the part-filled amount is always visible, not just whole levels), falling while you spend it, sit off-road, or lose a level to a hit. While a burst is running, the bar shows the draining burst on top of any charge banked during it, so nothing earned is hidden (the timer bar under the speedometer also counts down).

- **Slide boost (distance-based):** boost is charged by **distance drifted**, on top of the brake/turn charge: 20 units of slide = LV1, 40 = LV2, 60 = LV3, 80 = LV4, 100 units = LV5. There is no per-source cap: sliding, turning, accelerating, flights, air-spin rounds, and hits all feed the one continuous meter, and earning stops only at full (LV5) — no source can ever push past LV5, however much you spin, drift, or accelerate.

**Third-place max boost (BOTS ONLY):** a rival that sits continuously in **3rd position** (exactly two cars ahead of it) for **3 seconds** earns a one-time activated **LV5** boost (the maximum). Leaving 3rd resets its timer, and each rival can earn it only **once per race**. This rule never applies to the human player (single-player or multiplayer) — your boost comes from driving, slides, flights, and hits only.

## Crashes and hits

The car that started the contact is the striker. The game decides this when the cars first come together — by who was behind and closing in, or by who steered into whom side-by-side — so a hit you start can never flip and hurt you instead. Ghosted cars never collide and never transfer boost, and cooldowns ensure one contact awards boost only once.

| Situation | Striker gets | Victim gets |
| --- | --- | --- |
| You drive into a rival, on the ground **or** in the air | +1 boost charge | **Flies tumbling off the road** (~0.8s airborne), vanishes, then reappears ghosted just behind where it lands |
| A rival hits you (for example rear-ending a slow you) | Boost activated at LV2 or higher | You lose **1** boost level, disappear, and reappear ghosted just behind the hit |
| Rivals hit each other | +1 boost charge, activated | Keeps its boost charge, separating jolt, keeps racing — never disappears. **Parity rule:** an odd-numbered rival can only hit another odd one, even only even, and only during an occasional reckless "wild" spell (re-rolled every 2–4.5s, ~30% chance) — so bot-bot hits happen sometimes, never constantly |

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
- **Air drift:** hold brake + turn while flying and the car spins horizontally around its vertical axis (tyres down, like a donut) while keeping its forward momentum — it does not travel in a circle. Spin rate scales with flight speed (fast flights ≈3 rounds, average ≈2, slow ≈1), and boost charges with the rotation (+5/6 level per full round, so 6 rounds fill LV5). Land mid-spin and the car unwinds to its heading as it touches down.
- Rivals jump the same ramps the same way — and air-drift too: a rival that is braking or changing lanes in flight spins a full round (speed-scaled, boost +0.5 per round), just like you. Real players’ spins also show on your screen via their synced yaw.

- **Rivals boost like humans:** they charge boost from braking, turning, sliding (distance-based, like yours), committed racing pace (0.45/s — rivals bank and spend boost as often as you do), flight and air-drift rounds; they spend at the first overtaking/escape opportunity, launch after landing, or push on the final lap, and make lane decisions on a human reaction cadence instead of instantly. Their cruise top speed is 68 (yours is 62; boost beats both).

## Steering and camera

- Steering is smoothed and speed-sensitive: quick and light when slow, calmer at high speed, so boost stays controllable. Steering authority drops while airborne and while spinning out from a hit, then recovers smoothly.
- Movement is continuous — no snapping, teleporting, or sudden camera jumps. The camera sweeps from the menu view into the chase view during the countdown instead of cutting.
- **Impact/drift juice (game-feel):** trauma-based camera shake (trauma² staging, summed-sine, real-time decay), brief **hit-stop** freezes (60–90 ms at 0.22×) on player hits, red impact flash, FOV kicks on boost activation and drift entry, hard-landing thumps scaled by airtime, and soft **drift smoke puffs** from the rear wheels while sliding.
- The chase camera sits close behind the car (~9.2 units back, ~3.5 up — low and close so the car is big in frame and roadside objects tower over it), so cars look big and solid. It follows you sideways and into the air with an exponentially-smoothed look target (no whip/jitter when direction flips), shakes on impacts, widens slightly while boosting, swings low and sideways while drifting, and while **air-drifting** it pulls back/up and frames the spinning car itself.

## Finishing, rank, and results

- The race finishes at exactly 20 miles (2 laps of 10 miles each on the circular circuit). There is no crash-based game over — collisions always recover.
- Your live position (1st–10th) is shown continuously, worked out from real race distance. Overtakes are counted for the results tally only (once per overtake) and give no points — **there is no score in this game at all**. The only result is your rank.
- The **live race map** is one long horizontal bar across the top-center on every platform (web and phone alike), from **START (left)** to **FINISH (right)** under the distance cluster. A dot for every car in its own colour (you are highlighted) travels left→right along it with a progress fill and a percentage, updated continuously.
- At the finish, the **REPORT** panel appears immediately: title “REPORT” plus the full standings list only — “1st – Name, 2nd – Name, …” (single-player by car, multiplayer by player name, you highlighted) — and RESTART / MAIN MENU buttons. The old detail-stat rows were removed by design; there is no score row and nothing auto-dismisses: the panel stays until you tap a button.
- Completing a race advances the selected environment to the next one in the list (Countryside → Forest → … → Neon Night; finishing Neon Night leaves it selected), so the next START → select opens with the next world highlighted. RESTART on the results screen starts that next world immediately; MAIN MENU returns to the mode menu.
- **Multiplayer:** in a 2-player online race, if your opponent leaves mid-race you win automatically (P1) — no need to reach the finish.
- Your name, chosen environment, and sound setting are kept between visits (all in `localStorage`). There is no best score and nothing score-related is stored.

## Environments

Pick any of the eight worlds (after picking a level in single player); the pick changes the palette (sky, fog, lighting, ground colours), the **road surface**, and the **roadside arrangement**. Speeds, rules, rivals, and features are identical everywhere (one exception: the Mountain hillside fall, below).

- **Countryside** — blue sky, green fields; **dirt road** (unpaved brown village track with tyre tracks), **wooden houses**, fences along the road, hay bales in the fields
- **Forest** — shaded greens, denser fog; **dirt road** through **dense, oversized trees** (lots of big trees, few fences), occasional wooden cabin
- **Desert** — warm dusty sky, sandy ground; **sand track** surface, cacti and rocks, occasional hut and a far peak on the horizon
- **Mountain** — pale misty blue-grey, rocky ground; paved road on a **hillside**: the left side falls away as a cliff slope (orange warning posts on the edge line) — drive off over the edge and the car tumbles down the hill and ghost-respawns on the road behind, like a crash. The right side banks up under the peaks; wooden chalets sit on the bank
- **Snow** — bright, icy white, clear air with no falling snow; **snow-covered road** with icy tyre tracks, snow cabins with white roofs, snow peaks far off
- **Tropical** — turquoise sky, lush green ground; paved road, **palm trees** and thatched huts
- **Sunset City** — warm orange sunset sky and sunlight; **Chicago-style city street**: dark paved road with concrete seams, big tall buildings (16–42u) in connected aligned rows lining both sides, street lamps along the curb
- **Neon Night** — near-black sky, violet glow; city street at night with neon signs and lit windows

Each world has its **own scenery pool** — villages get wooden houses (never towers), cities get towers (never village houses or peaks), and peaks appear only as Mountain/Snow/Desert backdrop, pushed far out on the horizon by their size. Scenery is placed where it belongs, not sprinkled everywhere.

In every environment you will also find: all scenery types (trees, mountains, rocks, cactus, bushes, buildings, neon signs) — weighted toward that world's signature props; headlights (softer by day, stronger at dusk/night); cheering people along both edges; clouds and the plane. Layout differs per world: city worlds line the road with buildings/lamps close on the sidewalk, village worlds run fences along the dirt track with fields beyond, Mountain puts warning posts on the cliff edge, and the remaining worlds keep scenery sparse and set well back so the driving view stays clear.

## Levels (single player)

SINGLE PLAYER opens a **zigzag level map** (levels 1-3, all open). **RACER (level 1) is a single 10-mile lap**; PRO and ELITE race the full 2-lap 20 miles. A level sets the difficulty, then the world grid lets you race any of the 8 worlds inside it. The **owner's table** drives everything (speeds are the HUD's displayed numbers; the internal unit is displayed / 2.4):

| Parameter | Level 1 (RACER) | Level 2 (PRO) | Level 3 (ELITE) |
| --- | --- | --- | --- |
| Player max speed | 190 | 210 | 230 |
| Bot max speed | 152 | 203 | 220 |
| Bot acceleration | 60% | 80% | 95% |
| Bot braking skill | 55% | 80% | 95% |
| AI intelligence | 3 | 4 | 5 |
| Overtaking ability | 45% | 75% | 95% |
| Collision avoidance | 60% | 85% | 100% |
| Reaction delay | 0.7s | 0.4s | 0.2s |

How each parameter drives the rivals:

- **Bot acceleration / braking skill** are percentages of YOUR own acceleration and straight-line braking.
- **AI intelligence (1-5)** controls how many lanes a bot evaluates (1-2 → only one side, 3+ → two lanes each side), whether it checks for a car alongside before merging (2+), whether it weighs the second car ahead (4+), and how much it misjudges lane choices (noise shrinks as intelligence rises).
- **Overtaking ability** is the chance it actually attempts a pass when boxed in (0% = never).
- **Collision avoidance** is the chance, re-rolled every reaction window, that it brakes for a car ahead or refuses a reckless merge.
- **Reaction delay** is its decision cadence (lane changes and boost choices).
- Boost keeps the SAME power at every level; the old per-level speed/boost scaling rules and the 15-mile / 6-mile booster bonuses are gone.

Multiplayer never applies the level: every human is neutral (top 62).

## Cars and AI

- Exactly 7 racing cars: you (red, plate “1”) plus 6 numbered rivals (plates 2–7) in distinct colours and body variants, all modelled large and clear. There is no other traffic.
- All rivals share the same cruise top speed (**68**, vs your 62 drive top; boost still dominates) — no slow tiers (see *Speeds are the same everywhere*).
- Grid start: two straight rows across all 5 lanes (front row of 5 rivals, one behind-left, with you at back-centre), every car aligned straight and parallel on the start line, stationary for the 3-2-1-GO countdown.
- Every rival gains speed quickly (acceleration 80/s, no curve slowdown — rivals hold their full 68 cruise everywhere) so rivals keep pace with you instead of trailing off. Rivals change lanes intelligently on a human reaction cadence (scoring lanes by the **two** cars ahead and never merging into an occupied lane), follow traffic without rear-ending a rival leader, overtake, air-drift in flights, and **fight for boost like racers**: they charge from braking, turning, sliding, committed pace, flight, and close-quarters hunting, then spend at the first real opportunity (overtake, escape, landing launch, final-lap push, burning banked boost up to LV5 on clear road) — plus boosts gained from hits. Each driver has its own aggression; cruise top speed is 68 for every rival.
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

- Fuel: 10 cans per lap (`FUEL_COUNT`), +1 boost level each, 0.5s respawn (`FUEL_RESPAWN_S`).
- `LAP_DIST = 4000`, `TOTAL_MILES = 20`, presented distance is `dist / 400` miles, race length `TOTAL_DIST = 8000` units (2 laps × 10 miles).
- `roadY(d)`: lap-local `ld = ((d % 4000) + 4000) % 4000`; elevation `0.9·sin(2a) + 0.35·sin(4a + 0.8) + jumpBump(ld) + downhillBump(ld)` where `a = ld/4000·2π`. The base road is nearly flat (very few uphills — only a gentle swell) so boost can be spent in a straight line on long flat sections.
- `jumpBump(ld)`: for each ramp centre `c` in `[600, 1240, 1600, 1960, 2600, 2840, 3600]`: rise `7·t^1.6` over `[c−45, c]`, then smoothstep-drop to 0 over `[c, c+10]`; take the max over ramps. Ramps at 600 and 2600 are **water ravines** — after the crest the road plunges to −12 (river surface at −10.6, animated flow) and climbs back by `c+55`; the road surface is hidden below the water across the span, so there is no bridge: carry speed off the crest and fly across (at 62 you land ~84 past the crest, safely beyond; slow flights land in the river, splash, and respawn before the lip). Rivals fly the same gaps. Ramps at 1240, 1960 and 2840 are **tunnel portals**: the crest sits at the tunnel mouth, so a fast flight (speed ≳55) lands you **on the tunnel roof** (base line +11) instead of the road — drive the roof line for bonus boost (+1.5 LV/s, rivals too), then drop off the far edge back to the road. Slow approaches just drive through the tunnel as before.
- `downhillBump(ld)`: at `c` in `[500, 1500]`: smoothstep drop of 8 over `[c, c+70]` (pitch ~8° nose-down, gravity feeds speed — boost country), then a gentle rise back over 400 units.
- `trackPoint(d, lat)`: angle `a = lapFloat(d)/4000·2π`; radius `R(a) = 636 + 96·sin(2a+0.7) + 56·sin(3a+2.1) + 24·sin(5a+4.0)` (mean radius doubled for the 4000-unit lap); centre `(R·sin a, R·cos a)` in XZ, tangent from finite differences at `a±0.01`, right-hand normal `(−tz, tx)`, yaw `atan2(−tx, −tz)`. All object placement goes through this function (or `roadY` for height-only queries).
- Road: width 25, lanes at lateral offsets `[-10, -5, 0, 5, 10]`; chunks 24 × 40 units, 6 rows of 8-unit steps per chunk, recycled when `baseDist + 40 < playerDist − 120` (then `baseDist += 960`).

### Constants

| Thing | Value |
| --- | --- |
| Miles | RACER: 10 (1 lap) · PRO/ELITE and multiplayer: 20 (2 laps × 10 mi × 400 units/mi = 8,000 units) |
| High tier top speed | Per level (SP): player 190/210/230 displayed, rivals 152/203/220 displayed · Multiplayer neutral 62 internal |
| Drive stages | 60% / 80% / 100% of 62 = 37.2 / 49.6 / 62; unlock: hold top speed ~0.7s; drop a stage below previous cap − 14 |
| Acceleration | Player 36/50/62 by drive stage, 48 boosting · Rivals 62 up / 48 down |
| Deceleration | Brake 90/s straight-only · brake+turn (drift entry incl. ramp-up) 14/s · **accel held through a drift floors engagement speed at 20** (arcade sustain) · accel-held above cap 55/s · coast (released) 16/s |
| Boost tiers | LV1 ×1.25/2s · LV2 ×1.45/3s · LV3 ×1.65/5s · LV4 ×1.85/6s · LV5 ×2.05/8s; activation spends whole + fractional charge |
| Charge rates (/s) | Accel NONE (accelerating never charges) · Brake (speed>20) 0.15 · Turn (speed>15) 0.30×\|steer\| · Slide: DISTANCE-based — 1 level per 20 units drifted · Air-spin: +5/6 per full round, credited continuously as the car rotates (6 rounds = LV5) · Hits: +1 (you striker) · Fuel can: +1 level |
| Driving charge cap | Brake/turn/drift fill the meter to **2.5 max** (spin can fill all the way to LV5); only fuel cans, hits, landing ladder and deck bonuses go beyond, never past LV5 |
| Boost limit | Single continuous meter 0–5 (fractions shown live on the gauge, LV readout in tenths); earning adds only when not full and clamps at LV5; no per-source caps |
| Gravity / slope | vy −= 36·dt · slope accel `slope·14·dt` · terrain cap 130% of current target |
| Launch | grounded→airborne when above surface by >0.02 with vy > 0.5 (vy from the BACKWARD slope just travelled, so crests/lips launch reliably at any speed; faster = higher launch); per-flight turn accumulator resets at launch |
| Flight levels (3 tiers by launch speed, hard-capped) | LV1 slow (speed <32): launch vy capped at 7 (~0.7 rise, short hop) · LV2 medium (speed <52): vy capped at 13 (~2.3 rise) · LV3 very high (speed ≥52): vy capped at 20 (~5.6 rise, the maximum flight) — no car (player or rival) can ever fly above its tier, even while boosting |
| Flight ladder (on landing, airtime > 0.25s AND turned ≥0.35∫|steer|dt in flight) | Top up to min(5, floor(held)+1) — e.g. holding 2.4 lands at 3.0; straight flights pay nothing; no uphill condition |
| Third-place boost | BOTS ONLY (never the human player); rival exactly 3rd (2 cars ahead) continuously for 3.0s → activated LV5; once per rival per race; leaving 3rd resets timer |
| Ghost / respawn | Ghost 3s · player respawns 8 units behind hit spot at 60% of 62 · rival respawns 8 behind crash/landing spot, clamped to player [−60, +105], at 55% of its tier top |
| Hit windows | Overlap: \|Δdist\| < 5, \|Δlane\| < 2.7, both clearances < 2.4, OR airborne with height bands meeting (|ΔabsY| < 1.6) — flying over a car with clearance above it never counts as a hit · approach zone: \|Δdist\| < 10, \|Δlane\| < 3.6, cleared beyond 12 / 4.5 |
| Shoulder | Off-road when \|lane\| > 11.6; drain 1 level/s off the continuous meter (fractions drain smoothly, shown live); speed cap 85% of 62; no charging while off-road |
| Camera | FOV 68 (73 boosting, 71.5 drifting), near 0.5 far 900; chase ~9.2 back / ~3.5 up along track tangent (low and close: car big in frame, props tower), pulling back/lowering/swinging wide while drifting, with a **hard lateral clamp** (camera stays within 4.5u of the car's lateral line — 8.5u while drifting — and within ±16.8u of road centre) so the car never leaves the frame sideways and the camera never enters a building; drift slow-motion eases world timescale to 0.8× while sliding (0.45× airborne); countdown sweep = smoothstep over 2.6s from menu pose |
| Water ravines | At ramp crests 600 & 2600 (all worlds): road plunges to −12 with a river at −10.6 between the hills, no bridge; fly across on speed (62 lands ~+84 past crest; 40 lands ~+46 on the far wall; ≤30 splashes into the splash zone +16..+39 → tumble + respawn before the lip) |
| Downhills | At 1000 & 3000: drop 8 over 70u (pitch ~8°, gravity +~2.4/s²), gentle 400u rise back; boosting downhill is held by the 130% terrain cap |
| Tunnels | City worlds: lap ranges 1240–1560 & 2840–3160 (320 long; roof surface spans ±20 beyond, matching covered chunks); Mountain: one rock tunnel at 1960–2280 (320 long). The tunnel is a **two-level glass structure**: a transparent glass roof deck on the base line at +11 (see-through both ways — cars below are silhouetted from above and vice-versa; solid from above, pass-through from below) with a glowing ceiling light line beneath it, plus a **mid-level glass ledge at +5.5** (narrower, centre) — both decks have glowing cyan edge rails. Headlights matter inside. **Deck lines:** portal ramps at 1240/1960/2840 launch flights — slow stays on the road, medium speed (~40) lands on the **mid ledge** (+0.9 boost LV/s), fast (≳55) lands on the **roof** (+1.5 boost LV/s; rivals too) — then drop off the far edge back to the road. No scenery ever spawns inside ravine spans (crest−12…+62) or in the water |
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
