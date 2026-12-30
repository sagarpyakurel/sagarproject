# MASTER PROJECT INSTRUCTION — BUILD A COMPLETE 3D ONLINE MULTIPLAYER LUDO GAME

Act as a senior game architect, multiplayer engineer, 3D game developer, and QA engineer.

Your task is to turn the existing project into a polished, lightweight, reliable, online multiplayer 3D Ludo game for four players.

This is an implementation task, not just a planning exercise. Inspect the existing code and 3D assets first. Reuse working components wherever possible. Do not unnecessarily rebuild existing objects or replace working systems.

The final game must have correct Ludo rules, synchronized multiplayer gameplay, attractive 3D visuals, smooth animations, and reliable handling of invalid actions, network problems, and unexpected situations.

---

# PHASE 1 — INSPECT THE EXISTING PROJECT

Before changing anything:

1. Inspect the complete project structure.
2. Identify the existing frontend, backend, networking, game engine, and build tools.
3. Inspect all Blender exports and 3D assets.
4. Identify the actual board dimensions, orientation, coordinate system, cell positions, token dimensions, dice dimensions, shaker dimensions, and object origins.
5. Identify existing animations, player hands, camera setup, materials, lighting, and interaction systems.
6. Identify what is already functional and what is incomplete.
7. Run the existing application and record any current errors.

Do not assume that the board orientation or asset coordinates match your expectations.

Create a project inspection report before implementation.

Do not delete existing working functionality without a technical reason.

# PHASE 2 — GAME ARCHITECTURE

Build the game using a clean separation of responsibilities.

The game must have these independent systems:

1. Game rules engine.
2. Board configuration and position mapping.
3. Player and token management.
4. Dice generation and validation.
5. Turn management.
6. Token movement and capture logic.
7. Win detection.
8. Multiplayer room management.
9. Server-authoritative game state.
10. 3D rendering and animation.
11. User interface.
12. Audio and interaction.
13. Automated testing.

The logical game state must be independent of the 3D models.

The 3D scene must display the logical state. It must never decide the rules.

If a token animation fails, the logical token position must still be correct.

If a player refreshes the browser, the game must restore the correct state from the server.

Use clear modules, consistent naming, and maintainable code.

# PHASE 3 — BOARD AND PLAYER CONFIGURATION

Create a standard four-player Ludo board.

Player colors:

- RED
- GREEN
- YELLOW
- BLUE

Each player has exactly four tokens.

Total tokens: 16.

Each token must have a unique ID, such as RED_1, RED_2, and so on.

The board configuration must represent:

- 52 shared outer-track positions.
- Four player-specific entry positions.
- Four private home lanes.
- Six positions per home lane.
- Four starting bases.
- Four final home areas.
- Safe squares.
- Starting positions.
- Finish positions.

Important:

Do not calculate the board by guessing coordinates or manually moving tokens in arbitrary directions.

Create one central board configuration that maps every logical position to its exact 3D world position.

The board must support:

- Logical position to world position.
- World position to logical position where needed.
- Player-specific track offsets.
- Home-lane positions.
- Base positions.
- Final positions.

Validate that all 52 shared-track positions form a continuous, correctly ordered path.

Validate that every player's home lane connects to the correct track entry and final destination.

Do not assume that the visual arrangement determines the logical path. Explicitly map the path according to the actual board orientation.

# PHASE 4 — CONFIGURABLE LUDO RULES

Implement the rules in a dedicated rules engine.

Use the following as the default ruleset, but keep rule variations configurable.

## Basic rules

1. Each player starts with four tokens in their own base.
2. A player must roll a six to move a token out of base.
3. A token that enters the board begins at its player's designated starting position.
4. A token moves clockwise along the shared track.
5. After completing the shared track, it enters its own private home lane.
6. A token must roll the exact number required to reach the final home position.
7. A token cannot move beyond its final position.
8. A player wins when all four of their tokens reach their final home positions.

## Dice and extra turns

Use these default settings:

- Rolling a six grants another roll.
- Three consecutive sixes forfeit the player's turn.
- No additional bonus roll is awarded for capturing an opponent.
- No additional bonus roll is awarded for reaching home.

Keep these settings configurable.

A six must not automatically move a token. The player must choose a legal move if one exists.

## Legal moves

The rules engine must calculate legal moves before accepting a token selection.

Examples:

- A token in base cannot move unless the player rolls a six.
- A token already on the track can move by the rolled number if the move is legal.
- A token cannot enter its home lane before completing its shared-track route.
- A token cannot overshoot its final home position.
- A token that has already finished cannot move again.
- A player cannot move another player's token.
- A player cannot move a token when it is not their turn.

If no legal move exists, handle the turn according to the configured rules.

## Capturing

When a token lands on an opponent's unprotected token:

1. Capture the opponent's token.
2. Return that token to its own base.
3. Update the authoritative game state.
4. Animate the captured token returning to base.
5. Ensure all clients see the same result.

Safe squares must protect tokens from capture.

Define safe-square positions explicitly in the board configuration.

## Token stacking and blockades

Use the following defaults:

- Multiple tokens belonging to the same player may occupy the same logical position.
- Opposing tokens may share a safe square if the selected ruleset permits it.
- Blockades are disabled by default.

Do not implement ambiguous stacking behavior. Define it in the rules configuration and test it.

## Winning

A player wins only when all four tokens have reached their final home positions.

The server must determine the winner.

Once a winner is declared:

- Stop further token movement.
- Reject additional game actions.
- Synchronize the winner announcement to every client.
- Display a clear victory screen.

# PHASE 5 — DICE SYSTEM

The dice system must be logically reliable and visually convincing.

Important separation:

The server determines the dice result. The animation only displays that result.

Never use the physical 3D dice animation as the source of randomness.

Requirements:

1. Generate a valid result from 1 through 6 on the authoritative server.
2. Use a suitable secure random-number generator on the server.
3. Send the result to all relevant clients.
4. Animate the dice toward the exact orientation corresponding to that result.
5. Ensure the final visible upper face matches the server result.
6. Do not allow the client to submit an arbitrary dice value.
7. Prevent a player from rolling more than once for the same turn.
8. Reject dice requests from players who are not authorized to roll.

Create and test a reliable mapping between the six dice values and their final 3D orientations.

Test all six possible outcomes individually.

Do not assume that the dice model's local axes match the world axes.

If the model has an unusual origin or rotation, account for it.

The final dice orientation must be deterministic for a given result.

# PHASE 6 — DICE SHAKER AND HAND ANIMATION

Use the existing 3D shaker and hand assets.

Do not create unnecessary duplicate objects.

The shaker should:

1. Be associated with the active player.
2. Respond to the roll action.
3. Move naturally during shaking.
4. Avoid passing through the board or table.
5. Reveal the dice after the shaking animation.
6. Stop at a stable position.
7. Never alter the authoritative dice result.

The dice must not escape through the shaker walls or appear outside the cup.

Inspect the actual cup geometry.

If the shaker is hollow, confirm that the inside is correctly modeled and that the dice fit within it.

If a physical simulation is used, it must not determine the final result.

Use a controlled animation to guarantee the correct result.

# PHASE 7 — 3D BOARD AND TOKEN ANIMATION

The existing Blender assets should be reused wherever possible.

The game should look like a premium 3D tabletop Ludo game.

Requirements:

- Attractive board materials.
- Clearly identifiable player colors.
- Four distinct player bases.
- Sixteen individually identifiable tokens.
- Correctly positioned dice.
- Shaker animation.
- Player-specific hand animations where available.
- Smooth camera and lighting.
- Clear visual indication of the active player.

Token movement must be based on the logical path.

For a move of four spaces, the token must visit the correct four logical positions in the correct order.

Do not animate a token directly from its starting point to its destination using an arbitrary straight line.

Requirements:

1. Animate one logical step at a time.
2. Use smooth interpolation between board positions.
3. Keep the token on the correct board surface.
4. Avoid clipping through the board.
5. Avoid overlapping unrelated objects.
6. Handle stacking consistently.
7. Animate captures correctly.
8. Animate movement into the home lane.
9. Animate the final home arrival.
10. Keep logical state correct even if an animation is interrupted.

If a player moves a token while another animation is still running, prevent conflicting actions.

Use animation completion events carefully. Never allow an animation callback to apply a game move a second time.

# PHASE 8 — PLAYER ZONES AND INTERFACE

Use the existing player hands and transparent player zones if available.

Do not show four full human characters.

The intended visual presentation is a tabletop game with player hands, not full human avatars.

The player zones should:

- Be associated with the correct player.
- Show the player's color and status.
- Highlight the active player.
- Show whether the player is waiting, rolling, selecting a token, or finished.
- Avoid blocking the board or important game objects.

The interface should clearly show:

- Four players.
- Player names.
- Player colors.
- Current turn.
- Dice result.
- Remaining tokens in base.
- Tokens that have reached home.
- Legal token choices.
- Connection status.
- Game status.
- Winner.

Provide clear feedback when a player has no legal move.

Disable controls that are not currently allowed.

The game must be usable on desktop and mobile screens.

# PHASE 9 — ONLINE MULTIPLAYER

Build the multiplayer system around an authoritative server.

The server owns:

- Room state.
- Player identities.
- Player seats.
- Player colors.
- Current turn.
- Dice results.
- Legal move validation.
- Token positions.
- Captures.
- Winning conditions.
- Game status.

Clients must never be trusted to decide these things.

## Room management

Support four players per room.

Provide:

- Room creation.
- Room codes.
- Joining by room code.
- Player seat assignment.
- Player color assignment.
- Waiting room.
- Game start.
- Player connection status.
- Leaving a room.
- Reconnection.

Prevent a fifth player from joining a full room.

Prevent two connected players from occupying the same seat.

Do not allow a player to impersonate another player.

## Authoritative actions

A client can request:

- Roll dice.
- Move a selected token.
- Leave the room.
- Rejoin the room.

The server validates every request.

The server must reject:

- Actions from non-members.
- Actions from the wrong player.
- Actions outside the player's turn.
- Invalid token IDs.
- Illegal moves.
- Invalid dice requests.
- Duplicate actions.
- Actions after the game has ended.

## Duplicate and simultaneous requests

Use a unique action ID or equivalent idempotency mechanism.

A repeated request must not execute the same move twice.

Process state-changing actions in a controlled, serialized manner.

Use turn IDs, sequence numbers, or version numbers to prevent stale requests from changing the game.

## Synchronization

All clients must receive the same authoritative game state.

Handle:

- Delayed messages.
- Duplicate messages.
- Out-of-order messages.
- Temporary disconnections.
- Browser refresh.
- Reconnection.
- Player leaving.
- Server-side action rejection.

On reconnect, the client must obtain a fresh authoritative snapshot before accepting new actions.

Do not rely on the client remembering the previous state.

If the server restarts, recover the game only if persistence is implemented and verified. Otherwise, clearly handle the room as interrupted rather than pretending the game continued.

# PHASE 10 — SECURITY AND FAIR PLAY

Never trust client-side values for:

- Dice results.
- Player identity.
- Player color.
- Turn ownership.
- Token positions.
- Legal moves.
- Winner status.

Validate all incoming requests on the server.

Apply reasonable limits to repeated requests.

Protect room membership and action authorization.

Do not expose private server secrets in frontend code.

Do not let a modified browser client bypass the rules engine.

A player must not be able to move another player's tokens by changing a request.

# PHASE 11 — PERFORMANCE AND RELIABILITY

Keep the game lightweight.

Reuse geometry and materials where practical.

Avoid unnecessary duplicate 3D objects.

Optimize GLB files and textures.

Avoid excessive network updates.

Send meaningful game-state changes rather than continuously broadcasting the entire 3D scene.

Keep animation and rendering separate from multiplayer state updates.

Ensure the application handles:

- Browser resizing.
- Tab switching.
- Mobile touch input.
- Slow network.
- Lost connection.
- Invalid input.
- Interrupted animations.
- Unexpected player departure.

Do not sacrifice game correctness for visual effects.

# PHASE 12 — THREE INDEPENDENT QUALITY CHECKS

Do not consider the project complete until all three checks have been performed.

Each check must be a separate audit.

Do not report PASS unless the test actually ran and passed.

Do not invent screenshots, logs, test results, or browser behavior.

If a test cannot be executed, report NOT TESTED and explain why.

## CHECK 1 — GAME LOGIC AND RULES

Audit the entire rules engine.

Test:

- Exactly 16 unique tokens.
- Correct 52-position shared track.
- Correct player-specific entry positions.
- Correct four home lanes.
- Correct base positions.
- Correct player turn order.
- Dice values 1–6.
- Leaving base on six.
- Normal token movement.
- Extra roll after six.
- Three consecutive sixes.
- No-legal-move handling.
- Capturing an opponent.
- Safe-square protection.
- Token stacking.
- Home-lane entry.
- Exact final movement.
- No overshooting.
- Finished-token protection.
- Win detection.
- Invalid token selection.
- Wrong-player actions.
- Duplicate requests.
- Simultaneous requests.

Use automated unit tests and integration tests where possible.

Fix all discovered defects.

Run the tests again after fixes.

Produce a report showing:

- Test name.
- Expected result.
- Actual result.
- PASS or FAIL.
- Evidence or relevant log.

Do not proceed to CHECK 2 until CHECK 1 is complete.

## CHECK 2 — 3D VISUALS AND ANIMATIONS

Audit the actual running game.

Inspect:

- Board orientation.
- Track-cell alignment.
- Home-lane alignment.
- Token positions.
- Token movement.
- Token stacking.
- Capture animation.
- Final home animation.
- Dice geometry.
- Dice results 1–6.
- Dice shaker.
- Dice containment.
- Hand animations.
- Player zones.
- Active-player indication.
- Camera.
- Lighting.
- Materials.
- Object clipping.
- Overlapping geometry.
- Mobile layout.
- Browser rendering.

Test all six dice results and verify that the visible upper face matches the authoritative result.

Test token movement across the shared track and into each home lane.

Use actual screenshots or browser evidence when available.

Fix visual defects and rerun the affected tests.

Produce a report with PASS, FAIL, or NOT TESTED for each item.

Do not proceed to CHECK 3 until CHECK 2 is complete.

## CHECK 3 — MULTIPLAYER AND SECURITY

Test using four independent clients if the environment allows it.

Verify:

- Room creation.
- Room joining.
- Correct four-player limit.
- Unique player seats.
- Correct color assignment.
- Game start.
- Turn synchronization.
- Dice synchronization.
- Token movement synchronization.
- Capture synchronization.
- Winner synchronization.
- Wrong-player request rejection.
- Duplicate request rejection.
- Invalid token rejection.
- Simultaneous request handling.
- Delayed messages.
- Reconnection.
- Browser refresh.
- Player departure.
- Full-room rejection.
- Unauthorized access rejection.
- State consistency across all clients.

Compare authoritative server state with all four clients after important actions.

Test that one player cannot modify another player's state.

Test that duplicate requests do not duplicate actions.

If four independent clients cannot be started, use the strongest available automated integration tests and explicitly mark the untested scenarios.

Fix all defects and rerun the tests.

Produce a final multiplayer and security report.

# PHASE 13 — FINAL ACCEPTANCE CRITERIA

The project is complete only when:

1. All four players can join a room.
2. All players have exactly four tokens.
3. The board path and home lanes are correct.
4. The rules engine calculates legal moves correctly.
5. Dice results are authoritative and visually accurate.
6. Tokens move to the correct positions.
7. Captures and safe squares work correctly.
8. Players reach home correctly.
9. The server determines the winner.
10. All clients stay synchronized.
11. Invalid and duplicate requests are rejected.
12. Reconnection works as designed.
13. The game runs smoothly on desktop.
14. Mobile interaction works.
15. All three quality checks have documented results.

# WORKING INSTRUCTIONS

Work incrementally.

After inspecting the project, create an implementation plan based on the existing architecture.

Implement the rules engine first.

Then implement the authoritative multiplayer system.

Then connect the 3D presentation and animations.

Then implement the interface and polish.

Finally perform CHECK 1, CHECK 2, and CHECK 3.

Do not skip phases just to make progress appear faster.

Do not replace real implementation with mock data.

Do not create fake multiplayer behavior that only works on one browser.

Do not mark a feature complete because its button or animation appears to work.

Test the underlying behavior.

Keep the existing project runnable throughout development.

At the end, provide:

- Architecture summary.
- Files created or modified.
- Features implemented.
- Commands to run the project.
- Commands to run tests.
- CHECK 1 report.
- CHECK 2 report.
- CHECK 3 report.
- Known limitations.
- Features not tested.

Be strict about correctness. A beautiful 3D board with incorrect rules is not a finished game. A working local game with broken multiplayer is not a finished game. A multiplayer game that trusts clients is not a finished game.