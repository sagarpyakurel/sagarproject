# Extreme Boost Racing – 40 Miles

A lightweight 3D browser racing game built with Three.js, plain JavaScript, HTML and CSS.
Pick a level (its environment), then drive its 3-mile race against 9 rivals,
and reach the finish — one crash ends the race.

## Run it locally

Option 1 — just open the file:

```
open game/index.html        # macOS
# or double-click game/index.html in your file manager
```

Option 2 — local server (recommended):

```
cd sagarproject
python3 -m http.server 8000
# then open http://localhost:8000/game/
```

The game loads Three.js from a CDN, so an internet connection is needed.
No build step, no dependencies to install.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A / ← | Steer left |
| D / → | Steer right |
| SPACE or BOOST button | Activate boost |
| ESC or P | Pause / resume |

## How it works

- Procedural narrow 10-lane road (30 units wide) with lots of bends (curves and hills), recycled in chunks (no loading screens); each level keeps its own environment for the whole 3-mile race
- After entering your racer name, pick Level 1 (Countryside, easiest) through Level 8 (Neon Night, hardest): higher levels start in a tougher environment, your car is faster, rivals are faster and start a little further ahead
- 8 environments (Countryside → Neon Night) change every 5 miles: sky, fog, lighting, ground and scenery
- You race 9 numbered AI competitors from a standing grid start (10 cars wide); they accelerate/brake smoothly, change lanes, boost when overtaking, and each drives with its own skill/aggression
- The only other cars on the road are the 9 racing competitors (no ordinary obstacle cars); overtaking earns +150 bonus points (no boost) and a mile earns 1,000
- Competitor crashes stop both cars for 0.5s then fade them out and regenerate; hitting a competitor sends it flying off the road, and if a competitor rear-ends you, your car disappears and reappears just behind the hit, ghosted for 3 seconds
- Rocket fuel pickups sit on the road in a random lane: collect one (disappears instantly) to charge +1 boost level (max 3). Using boost spends the whole charge — collect another pickup to boost again. The red rocket gauge on the right shows charge: faint at LV1, fully opaque bright red at LV3, with fractional progress toward the next level visible live
- Driving actions charge boost slowly (braking and turning add a little; plain accelerating only trickles) — rocket fuel pickups are the main source, and the big rocket gauge on the right fills up red in real time as you charge
- Three progressive speed levels: hold the accelerator at a level's cap to step up (LV1 46 → LV2 62 → LV3 78 units) with responsive acceleration — lifting off the pedal slows you straight away
- Crashed/faded competitors regenerate within ~1 second just behind where they crashed (capped near your position, never teleported far ahead), semi-transparent and non-collidable for their first 3 seconds (everyone passes through them) while they fade in, so the track stays populated without unfair hits; crash sounds only play for crashes involving you
- Driving on the shoulder drains 1 boost level/sec (shown live on the HUD) and slows you down
- New visitors are asked for a racer name first (saved in `localStorage`, shown on the HUD)
- Every race starts with a 3-2-1-GO countdown; holding the brake lights up your rear brake lights
- Ramp jumps launch the car into the air at speed (with wind + landing sounds); downhill slopes build speed automatically
- While airborne the chase camera follows the car's height and the action runs in cinematic slow motion (0.45x), easing back to full speed on landing; flying charges boost, and big flights earn a full charge on landing
- Steering is speed-sensitive (filtered input + capped lateral velocity) so boost/high-speed driving stays controllable
- Boost levels equal your fuel charges: LV1 (2s, x1.25), LV2 (3s, x1.45), LV3 (5s, x1.65) — higher charge, faster surge, still controllable
- Hitting a crashed rival's wreck ends the race, but if a rival rear-ends you, your car disappears and reappears just behind the hit spot, ghosted and untouchable for 3 seconds; reaching 3 miles finishes it with your finishing position (P1–P10, shown live as 1st/2nd/3rd… on the HUD). Best score is saved in `localStorage`
- A propeller plane periodically flies across the sky overhead

## Files

- `index.html` — page, HUD and menus
- `style.css` — HUD/menu styling, 16:9 layout
- `game.js` — all game logic (Three.js scene, road, car, obstacles, boost, audio)
- `instruction.md` — the original build specification
