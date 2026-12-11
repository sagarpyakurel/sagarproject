uild: EXTREME BOOST RACING – 40 MILES

Create a complete, lightweight, colorful 3D browser racing game using JavaScript, Three.js, HTML, and CSS.

1. DEVELOPMENT APPROACH

Build the entire playable game in one implementation. Do not split development into phases or repeatedly redesign existing components.

Use:

Three.js for 3D graphics.

JavaScript for game logic.

HTML/CSS for menus and HUD.

Keep the project lightweight. Use basic 3D shapes, simple materials, reusable objects, basic lighting, and procedural road generation. Avoid expensive physics, external 3D models, large textures, and unnecessary libraries.

Use a small, organized project structure and implement all game systems together.

2. CAR AND ROAD

Create a simple rectangular 3D car with four wheels.

Use a third-person camera behind and above the car.

Create a three-lane road with road markings and boundaries.

Support left/right steering, acceleration, and braking.

Include straight roads, curves, hills, uphill and downhill sections.

Keep the car aligned with the road.

Use smooth animations and responsive controls.

Keyboard:

A / Left Arrow: Steer left.

D / Right Arrow: Steer right.

W / Up Arrow: Accelerate.

S / Down Arrow: Brake.

SPACE: Activate boost.

ESC: Pause.

3. 40-MILE JOURNEY

Generate a continuous 40-mile journey using reusable road sections.

Include eight environments, changing every five miles:

Countryside.

Mountains.

Desert.

Forest.

Snow.

Coastal highway.

City.

Neon night.

Use simple but colorful scenery, different sky colors, basic lighting, and environmental objects.

Display distance clearly in miles, from 0 to 40, with a progress bar.

4. OBSTACLES AND BOOST SYSTEM

Generate random obstacles using:

Cubes.

Spheres.

Triangular prisms.

Rectangular prisms.

Distribute obstacles across three lanes, always leaving a possible safe route.

Award one boost point for every successfully crossed obstacle challenge.

Boost levels:

1–2 points = Speed 1.

3–4 points = Speed 2.

5–6 points = Speed 3.

7–8 points = Speed 4.

9+ points = Speed 5.

Create a prominent on-screen BOOST button and SPACEBAR activation.

When activated:

Temporarily increase actual driving speed.

Make higher levels significantly faster.

Use durations of 2, 3, 4, 5, and 6 seconds for levels 1–5 respectively.

Show simple speed lines and a glowing trail.

Return to normal speed when boost expires.

Allow points to accumulate throughout the race.

5. SCORING AND GAMEPLAY

Award 1,000 points per mile.

Award bonus points for successful obstacle crossings.

Increase obstacle difficulty gradually with distance.

Make high-speed driving more challenging.

Implement collision detection.

On collision, end the current race and display GAME OVER.

Show final score, distance, obstacles crossed, and highest boost level.

Provide RESTART and MAIN MENU buttons.

Save the highest score using browser local storage.

6. GAME INTERFACE

Create a clean, modern racing HUD suitable for a laptop screen.

Display:

Current speed and speed level.

Distance / 40 miles.

Score.

Boost points and current boost level.

Obstacles crossed.

Journey progress.

Large, clearly visible BOOST button.

Create START GAME, HOW TO PLAY, PAUSE, RESUME, RESTART, and SOUND controls.

Use a responsive 16:9-oriented layout.

7. VISUAL STYLE

Use a colorful, polished low-poly 3D arcade style.

Include:

Attractive contrasting colors.

Clear road markings.

Basic shadows and lighting.

Colorful environmental scenery.

Smooth car movement.

Simple boost and collision effects.

Prioritize visual clarity and gameplay over realistic graphics.

8. PERFORMANCE AND FINAL DELIVERY

Optimize for ordinary laptops.

Reuse geometries and materials.

Remove distant objects and recycle road sections.

Limit expensive rendering effects.

Use delta-time-based movement.

Avoid unnecessary dependencies.

Ensure all controls and buttons work.

Prevent memory leaks.

Before finishing, perform a basic internal functionality check of the complete game.

Do not leave placeholder buttons, missing mechanics, or unfinished sections.

Deliver:

Complete runnable source code.

All required project files.

Simple local installation and running instructions.

IMPORTANT: Make reasonable implementation decisions independently. Do not stop to ask questions about minor design choices. Prioritize completing the entire functional game in one pass.