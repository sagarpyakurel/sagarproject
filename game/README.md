# Extreme Boost Racing – 40 Miles

A lightweight 3D browser racing game built with Three.js, plain JavaScript, HTML and CSS.
Pick a level (its environment), then drive its 3-mile race against 9 rivals,
and reach the finish.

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

Racing Game – Complete Gameplay Specification

1. Procedural Road and Track

Generate a narrow, 10-lane racing road with a total width of 30 game units (3 units per lane).

Include frequent bends, smooth curves, hills, elevation changes, downhill sections and occasional ramps.

Generate the road continuously in reusable chunks. Recycle chunks behind the player without loading screens or visible gaps.

Each race is exactly 3 miles long.

Each level has its own fixed environment for the entire 3-mile race. Do not change environments during a race.

2. Racer Name and Level Selection

When a new visitor enters the game, ask for their racer name before starting.

Save the name in localStorage and display it on the HUD.

Allow players to select one of 8 difficulty levels:

Level

Environment

Shared speed capacity

1

Countryside

44

2

Forest

48.5

3

Desert

53

4

Mountain

57.5

5

Snow

62

6

Tropical

66.5

7

Sunset City

71

8

Neon Night

75.5

Level 1 is the easiest and Level 8 is the hardest.

Higher levels have faster shared speed capacity, more aggressive AI behavior and rivals starting slightly further ahead.

All 10 cars must share the same normal speed capacity within the selected level.

3. Eight Environments

Create eight visually distinct environments:

Countryside: green fields, farms, trees and blue skies.

Forest: dense trees, shaded roads and atmospheric fog.

Desert: sand dunes, dry mountains and dusty atmosphere.

Mountain: steep terrain, cliffs, mist and rocky scenery.

Snow: snow-covered surroundings, icy atmosphere and snowfall.

Tropical: palm trees, lush vegetation and humid atmosphere.

Sunset City: urban skyline, warm sunset lighting and buildings.

Neon Night: futuristic city, neon lighting, glowing scenery and nighttime atmosphere.

Each environment must have its own sky, fog, lighting, ground, terrain, scenery and visual effects. The selected environment must remain unchanged throughout the entire race.

4. AI Competitors

Include exactly 9 AI competitors plus the player, making 10 racing cars.

Give each AI competitor a visible racing number.

All cars start from a standing grid formation, with a 3-2-1-GO countdown.

Use all 10 lanes for the starting formation, with slightly staggered starting positions where necessary.

Every AI competitor must:

Accelerate and brake smoothly.

Change lanes intelligently.

Overtake other cars.

Use temporary boosts when overtaking.

Have its own driving aggression and personality.

Monitor the positions and movements of the two cars immediately ahead.

Predict potential collisions and select safer lanes.

Avoid unnecessary crashes.

All competitors share the same normal maximum speed capacity for the selected level. AI aggression and temporary boosts can differ, but normal speed limits cannot.

No ordinary traffic or unrelated obstacle vehicles. Only the player and nine AI competitors should be on the road.

5. Collision and Impact Mechanics

When the player hits an AI competitor:

The player instantly gains one full boost level.

The hit competitor loses its available boost charge, if any.

The competitor experiences a visible separating jolt.

It stops at the collision location for approximately 0.5 seconds.

It fades out and regenerates just behind its crash location.

It returns ghosted and non-collidable for 3 seconds.

When an AI competitor hits the player:

The AI competitor instantly gains one full boost level.

The player loses all available boost charge, if any.

The player disappears and respawns just behind the collision location.

The player remains ghosted and non-collidable for 3 seconds.

The attacking competitor continues slightly ahead of the collision location with its newly acquired boost.

When AI competitors hit each other:

The car behind gains one full boost level.

The car hit loses its available boost charge, if any.

Both cars experience a visible separating jolt.

Neither car disappears, fades out or respawns because of the collision.

Both continue racing after the impact.

Rival recovery:

A crashed rival must regenerate within approximately 1 second.

Respawn it just behind its crash location, capped near the player's current position. Never teleport it far ahead.

Keep it semi-transparent and non-collidable for its first 3 seconds.

Gradually restore full visibility.

Ghosted cars cannot cause collisions or transfer boost.

Wreck contact:

Contact with a wrecked competitor should physically shove it aside and remove it from the racing path.

Wreck contact must not trigger additional boost transfers or repeated collision events.

Sound rule: Play collision sounds only for collisions involving the player. AI-to-AI collisions must not produce crash sounds.

6. Rocket Fuel Pickups and Charging

Place rocket fuel pickups randomly in one of the 10 road lanes.

Make pickups clearly visible.

When collected, a pickup disappears immediately and adds one full boost level.

Maximum fuel capacity is 3 levels.

Never allow fuel charge to exceed LV3.

Driving also generates boost gradually:

Braking adds a small amount.

Turning adds a small amount.

Ordinary acceleration adds only a tiny amount.

Flying through the air adds boost.

Fuel pickups remain the primary source of boost charging.

Display fractional progress toward the next boost level in real time.

7. Rocket Gauge HUD

Place a large red rocket-shaped fuel gauge on the right side of the HUD.

Display the current boost level and fractional charging progress.

LV1: faint red.

LV2: brighter red.

LV3: fully opaque, bright red.

Animate fuel charging and consumption smoothly.

Update the gauge immediately after pickups, collisions, boost activation, shoulder penalties and airborne charging.

8. Boost Activation

Boost levels determine duration and power:

Boost level

Duration

Speed multiplier

LV1

2 seconds

1.25x

LV2

3 seconds

1.45x

LV3

5 seconds

1.65x

Activating boost consumes the entire available fuel charge.

The boost tier is determined by the number of complete fuel levels available at activation.

Any remaining fractional charge is also consumed.

After activation, the fuel gauge returns to empty.

The player must collect or generate additional fuel before boosting again.

Higher boost levels produce stronger acceleration and faster surges without making steering uncontrollable.

Boost temporarily allows the player to exceed the normal shared speed capacity.

9. Shared Speed Capacity and Driving Levels

Each level has one shared normal speed capacity for all 10 cars.

The player's normal driving speed progression has three stages:

Driving stage

Maximum speed

LV1

60% of shared capacity

LV2

80% of shared capacity

LV3

100% of shared capacity

Start at LV1.

Holding the accelerator at the current stage's speed cap progressively unlocks the next stage.

Progress from LV1 to LV2 and then LV3 through sustained acceleration.

Use responsive acceleration.

Releasing the accelerator must cause immediate, natural deceleration.

Braking must slow the car responsively.

AI competitors normally accelerate toward 100% of the same shared capacity.

Higher difficulty levels increase the shared capacity for every car, not just the AI.

10. Road Shoulder Penalty

Detect when the player drives outside the road boundaries onto the shoulder.

Drain one full boost level per second while the player remains on the shoulder.

Display the boost deduction live on the HUD.

Apply a noticeable speed reduction while driving on the shoulder.

Stop the penalty immediately when the player returns to the road.

Process shoulder penalties separately from normal fractional boost generation. Shoulder penalties take priority, and ordinary driving-based charging must not cancel or offset the deduction.

Never allow the fuel gauge to display negative fuel.

11. Ramps, Airborne Movement and Slow Motion

Generate occasional ramps along the track.

When the player reaches a ramp at speed, launch the car into the air.

Use believable airborne physics and natural landing behavior.

Add wind sounds during flight and landing sounds when touching the road.

The chase camera must follow the actual height of the car.

Cinematic slow motion:

When airborne, smoothly reduce the entire game simulation to 0.45x speed.

Slow down the player, AI competitors, physics, animations, collision processing and gameplay timers together.

Do not slow down only the camera.

The camera should smoothly follow the airborne vehicle.

Gradually restore normal simulation speed when the player lands.

Flying generates additional boost.

Big flights should award one full boost level upon landing, subject to the maximum LV3 capacity.

Downhill sections should naturally build vehicle speed.

12. Smooth and Speed-Sensitive Steering

Implement filtered steering input.

Limit lateral velocity to prevent sudden sideways movements.

Make steering speed-sensitive.

Reduce steering sensitivity appropriately at high speeds.

Use smooth lane transitions instead of instant lane snapping.

Boosting must not make the vehicle uncontrollable.

Ensure the car remains responsive while maintaining realistic movement.

13. Countdown and Brake Lights

Every race begins with a visible 3-2-1-GO countdown.

Keep all cars stationary until GO.

After GO, all vehicles accelerate naturally.

Holding the brake illuminates the player's rear brake lights.

Releasing the brake immediately switches them off.

AI vehicles should also have visible brake lights when braking.

14. Scoring

Every completed mile awards 1,000 points.

Every successful overtake awards an additional 150 points.

Overtaking must not automatically grant boost.

Do not award repeated points for the same overtake event.

Update the score immediately on the HUD.

15. Live Racing Position

Continuously calculate the player's actual position among all 10 racing cars.

Display positions as 1st, 2nd, 3rd, through 10th.

Update the HUD whenever positions change.

Determine the final finishing position using actual race progress and finish order, not score or collision count.

16. Race Completion and Saved Records

Finish the race at exactly 3 miles.

Display a results screen containing:

Racer name.

Selected level.

Final score.

Finishing position (P1–P10).

Total overtakes.

Distance completed.

Save the player's best score in localStorage.

Preserve the record between browser sessions.

Keep best scores separate for each difficulty level.

17. Propeller Aircraft

Periodically generate a propeller aircraft flying across the sky overhead.

Vary its flight height, distance and direction.

Animate its propeller and movement naturally.

It must remain environmental scenery and never interfere with racing or collisions.

18. Visual and Audio Quality

Aim for realistic, immersive racing visuals.

Use detailed road surfaces, car models, shadows, reflections, lighting and environmental scenery.

Make the player's vehicle and all nine competitors visually distinguishable.

Use smooth animations, camera movements and transitions.

Add engine sounds, tire sounds, boost sounds, wind effects, landing sounds and appropriate collision sounds.

Engine and passing-car audio must respond to vehicle distance and speed.

Nearby cars should sound louder; distant cars should sound quieter.

Do not play crash sounds for distant or invisible collisions.

Avoid sudden scenery popping, teleportation, unstable physics and abrupt camera movements.

19. Technical Consistency

Use one authoritative game simulation for vehicle positions, speed, physics, collision handling, boost charges and timers.

All game mechanics must use the same game-time scale so airborne slow motion affects the entire simulation consistently.

Prevent duplicate collision events from repeatedly transferring boost.

Keep AI position awareness synchronized with actual vehicle movement.

Make AI anticipate the positions of the two cars ahead and avoid occupied lanes.

Ensure respawn positions are safe and never unfairly far ahead.

Keep boost charging, boost consumption, collision transfers and shoulder deductions synchronized through one fuel system.

Recycle road and scenery chunks seamlessly.

Maintain stable frame rates and smooth gameplay.

Keep HUD values synchronized with the actual game state.

Final objective: Create a polished 3-mile racing game with 8 selectable difficulty levels, 8 fixed environments, 9 intelligent AI competitors, realistic driving, strategic rocket fuel collection, dynamic collision and recovery mechanics, cinematic ramp jumps, smooth controls and a live racing HUD. Prioritize believable, consistent gameplay and smooth performance over unnecessary visual effects.

## Files

- `index.html` — page, HUD and menus
- `style.css` — HUD/menu styling, 16:9 layout
- `game.js` — all game logic (Three.js scene, road, car, obstacles, boost, audio)

