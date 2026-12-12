# Mobile View — Prompt & Specification (Landscape Touch Controls)

Status: **IMPLEMENTED** in `game/web/index.html`, `game/web/style.css`, `game/web/game.js` (mobile section after the boost-button listeners). Confirmed decisions from the owner: (1) portrait = rotate overlay only (no CSS-rotated frame), (2) layout = steering bottom-left, BRAKE/ACCEL bottom-right with BOOST above ACCEL, (3) steering = hold ◀ ▶ buttons feeding `keys`, (4) fullscreen + landscape lock attempted on the first START / multiplayer-entry tap, silent on failure.
Goal: on a phone, the game opens landscape, fits the screen, locks orientation where the
browser allows it, and is fully playable with thumbs — accelerator, brake, steering, and
boost on fixed touch controls. Desktop/keyboard play must remain exactly as today.

---

## 1. The prompt (copy-paste this to build it)

```text
Add browser-based mobile support to the existing game in game/ (do not change desktop
behaviour, physics, rules, or multiplayer protocol). Follow docs/mobileview.md exactly:

1. FIT & ORIENTATION
   - viewport meta gains viewport-fit=cover.
   - #gameWrap fits with dvh units (100dvh fallback 100vh), 16:9, centred, safe-area aware.
   - On touch devices (matchMedia('(pointer: coarse)')): on the first TAP/START gesture,
     request fullscreen on #gameWrap and screen.orientation.lock('landscape'); catch and
     ignore every rejection (iOS Safari has no lock API — never show error text for that).
   - In portrait on a touch device, show a full-screen "ROTATE YOUR PHONE" overlay
     (animated phone icon, game hidden behind it). In single-player, auto-pause via the
     existing pauseRace() when rotating to portrait mid-race; in multiplayer the race is
     live, so the overlay says the race keeps running and only covers the view.
   - Landscape again: hide overlay, resume (single-player unpauses only via Resume button),
     resize renderer to the new wrap size (listen to resize + orientationchange).

2. FIXED TOUCH CONTROLS (landscape only, fixed to screen corners inside #gameWrap)
   - Bottom-left: two large steering buttons ◀ ▶ (hold to steer).
   - Bottom-right: BRAKE pedal (left) and ACCELERATOR pedal (right, taller), with the
     existing BOOST button repositioned directly above the accelerator.
   - Controls are visible only while driving (countdown/racing/flying-off states) and
     hidden in menus/lobby/results. Desktop (fine pointer) never sees them.
   - Bind with Pointer Events + setPointerCapture; track each button by pointerId so
     multi-touch (e.g. accelerate + steer + boost at once) works. pointerup/pointercancel
     releases only that control. Feed the existing keys object (keys.left/right/accel/brake)
     so all physics, drift, skid-mark, sound, and multiplayer code paths stay untouched.
   - Steering uses the existing smoothed steering (steerSmooth), so touch steering ramps
     in/out like keyboard — no instant snap.
   - touch-action: none on controls and the wrap in mobile mode; overscroll-behavior: none
     on body; preventDefault on control pointerdowns so the page never scrolls/zooms.

3. HUD LAYOUT IN SMALL LANDSCAPE (max-height ~500px or coarse pointer)
   - Compact stack on the right edge, no overlaps at 844x390 and 915x412:
     score/buttons (top) -> live map (shortened) -> rocket gauge (above BOOST) -> pedals (bottom).
   - All touch targets >= 56px; labels ACCEL / BRAKE / BOOST / ◀ ▶ always visible.
   - Respect safe-area insets (notch/home-indicator) on every fixed control.

4. AUDIO & GESTURES
   - First touch anywhere counts as the audio-unlock gesture: resume the AudioContext
     (initAudio path) so engine/countdown sounds work in the first race on mobile.

Acceptance: on a real phone (or Chrome device emulation, landscape), a full race is
drivable and boostable with thumbs only for a whole lap; rotating to portrait shows the
overlay and never breaks the race; desktop keyboard play is pixel- and behaviour-identical.
```

## 2. Why the current build fails on phones (audit of what exists today)

| Area | Current state | Problem on mobile |
| --- | --- | --- |
| Viewport | `width=device-width, initial-scale=1` | No `viewport-fit=cover` → notch/safe-area clipping |
| Frame sizing | `width: min(100vw, calc(100vh * 16/9))`, aspect-ratio 16/9 | In portrait the game is a tiny 390×219 letterbox strip; `100vh` also mis-measures mobile URL-bar heights |
| Orientation | none | Nothing asks for landscape, nothing handles rotation mid-race |
| Driving input | keyboard only (`keys` object); BOOST button is the sole touch control | A phone player cannot accelerate, brake, or steer at all today |
| HUD at small heights | fixed clamp() sizes tuned for desktop | Rocket gauge (bottom 14%) collides with where pedals must live; live map (46vh) eats most of a 390px-tall screen |
| Audio | created on START click | Touch taps on menus are fine, but no explicit first-touch resume path exists for countdown beeps |

## 3. Detailed specification

### 3.1 Orientation lock & fit

- **Detection:** mobile mode = `matchMedia('(pointer: coarse)').matches` (re-evaluated on
  `resize`/`orientationchange`; also treat `navigator.maxTouchPoints > 0` with a small
  screen as touch when pointer media is unavailable). Add class `touch-mode` to `<body>`
  only in mobile mode; every mobile CSS rule is scoped under it or a coarse-pointer
  media query, so desktop is untouched by construction.
- **Lock attempt (best effort, never an error):** on the first qualifying user gesture
  (tapping START in single-player, CREATE/JOIN/READY buttons in multiplayer), call
  `wrap.requestFullscreen({ navigationUI: 'hide' }).catch(()=>{})`, then
  `screen.orientation.lock('landscape').catch(()=>{})` if `screen.orientation.lock` exists.
  Android Chrome fulfils this in fullscreen; desktop Chrome may fulfil/reject — silent either way.
  iOS Safari: no lock API — the rotate overlay (below) is the mechanism there.
- **Portrait overlay** (`#rotateOverlay`, new): shown while `innerHeight > innerWidth` in
  touch mode, hidden otherwise. Content: animated rotating-phone glyph, “ROTATE YOUR PHONE”,
  subtext “Extreme Boost Racing is played in landscape”. In single-player, rotating to
  portrait mid-race calls the existing `pauseRace()` (audio suspends with it); rotating back
  shows the normal pause menu to resume. In multiplayer there is no pause (by locked
  decision) — the overlay covers the view and notes the race is live; on return to landscape
  the interpolated rivals simply continue (no local simulation ran while covered, own car
  keeps its last input state cleared to neutral on overlay show to avoid stuck keys).
- **Fit:** `#gameWrap` width `min(100vw, calc(100dvh * 16 / 9))` with `100vh` fallback line
  above it; `height: auto` via aspect-ratio as today. `resize()` already sizes the renderer
  from the wrap’s client rect — just ensure it also runs on `orientationchange` and
  `visualViewport` resize (mobile URL-bar show/hide) so the canvas never stretches.
- **Safe areas:** HUD clusters and touch controls use `env(safe-area-inset-*)` offsets in
  mobile mode; `viewport-fit=cover` makes those insets real instead of clipping under the notch.

### 3.2 Fixed touch controls (the core feature)

New markup inside `#gameWrap` (so it scales and letterboxes with the game frame):

```html
<div id="touchControls" class="hidden">
  <div class="touch-steer">
    <button id="touchLeft"  type="button" aria-label="Turn left">◀</button>
    <button id="touchRight" type="button" aria-label="Turn right">▶</button>
  </div>
  <div class="touch-pedals">
    <button id="touchBrake" type="button" aria-label="Brake">BRAKE</button>
    <button id="touchAccel" type="button" aria-label="Accelerator">ACCEL</button>
  </div>
</div>
```

- **Positions (landscape, fixed to frame edges):** steer cluster bottom-left; pedals
  bottom-right (BRAKE left of ACCEL, ACCEL taller); the existing `#boostBtn` is repositioned
  directly above the accelerator in mobile mode (do not duplicate a second boost button).
- **Sizes:** steer buttons ≥ 64px circles; pedals ≥ 88px wide, ACCEL ≥ 110px tall;
  BOOST keeps its pill but ≥ 56px tall touch area. All controls `touch-action: none`,
  `user-select: none`, `-webkit-tap-highlight-color: transparent`.
- **Binding:** Pointer Events only. `pointerdown` → `setPointerCapture`, mark active,
  set the matching `keys` flag; `pointerup`/`pointercancel`/`lostpointercapture` → clear it.
  Track actives per `pointerId` so chorded inputs (accel + steer + boost simultaneously)
  work and one finger lifting never cancels another control.
- **Visibility:** shown only when touch mode **and** game state is countdown / racing /
  flying-off / multiplayer-ready states; hidden in menus, lobby, results, and portrait.
  Implement by toggling in `updateHUD` state handling or a dedicated `refreshTouchUi()` —
  simplest reliable hook: show when `#hud` is visible and state is a driving state.
- **Feel:** steering inherits `steerSmooth` smoothing (no code change); pedals are digital
  like keys (accel = hold, brake = hold). Skid/drift behaviour, sounds, and marks come for
  free because they read the same `keys`/`isDrifting()` state.
- **Desktop regression guard:** controls render only under `(pointer: coarse)`; with a fine
  pointer the DOM stays `display:none` and keyboard behaviour is byte-identical.

### 3.3 HUD layout in small landscape

At phone heights (~390–412px) the right edge must not collide. Compact rules
(`@media (pointer: coarse) and (max-height: 500px)`):

- Live map: height ~34vh, width ~64px, anchored above the rocket cluster (top area below
  the score/buttons), title abbreviated if needed.
- Rocket gauge: icon ~56px, positioned above BOOST (which sits above the pedals) — bottom
  offset computed from pedal+boost heights so nothing overlaps at 390px tall.
- Speed cluster (top-left) and position (bottom-left above steering buttons) shrink via the
  existing `clamp()` vw sizing; verify no overlap with the 64px steer buttons at 844×390.
- Countdown numbers, off-road warning, and menus remain centred/readable (menu cards already
  scroll/clamp to viewport width — verify the world-select grid at landscape phone size).

### 3.4 Audio & gesture unlock

- Any first `pointerdown` on touch controls or START/CREATE/JOIN/READY buttons resumes the
  `AudioContext` (the existing `initAudio()` already resumes a suspended context on START).
- Countdown beeps, engine, boost, wind, skid, and passing sounds then behave exactly as on
  desktop, including the single-player pause-silence rule.

## 4. Implementation steps (when coded)

1. **Markup/CSS shell:** viewport meta `viewport-fit=cover`; `#touchControls` markup;
   `#rotateOverlay`; mobile CSS (dvh fit, safe areas, control styles, compact HUD media query).
2. **Touch binding layer** (new small section in `game.js`): pointer handlers mapping to
   `keys`, `refreshTouchUi()` state gating, first-gesture fullscreen+orientation attempt.
3. **Orientation handling:** `matchMedia` portrait listener → overlay show/hide, single-player
   auto-pause on portrait entry, neutral-input reset on overlay show, resize re-fit.
4. **Regression pass:** keyboard-only desktop drive, full single-player race, pause silence,
   and two-browser multiplayer smoke test with touch controls hidden (fine pointer).

## 5. Test matrix (acceptance)

| Case | Expected |
| --- | --- |
| Desktop Chrome, mouse+keyboard | No touch controls; behaviour identical to today |
| Phone emulator landscape (844×390) | Fixed steer/pedals/boost visible; full race drivable by touch alone; no page scroll/zoom while holding controls |
| Multi-touch chord | Accel + steer + boost simultaneously; releasing one finger clears only that input |
| Finger slides off a button | That control releases (pointercancel), others unaffected |
| Rotate to portrait mid-race (SP) | Rotate overlay + auto-pause; back to landscape shows pause menu to resume |
| Rotate to portrait mid-race (MP) | Overlay warns race is live; inputs neutral; landscape resumes cleanly |
| Orientation lock (Android Chrome) | Fullscreen + landscape lock succeeds from START tap; failures are silent |
| iOS Safari | No lock API → overlay guidance only; controls still work in landscape |
| Small-height HUD check (844×390, 915×412) | No overlap: score/buttons vs map vs rocket vs BOOST vs pedals |
| URL-bar show/hide resize | Canvas refits without stretching (visualViewport resize) |
| Lobby touch flow | Create/join/pick/ready all tappable; ESC-menu equivalents work by touch |

## 6. Out of scope

Tilt/gyro steering, analog pedal pressure, haptics, customisable layouts, split-screen
(same-device 2P), and any rules/physics changes. Touch is an *input method*, never a
gameplay advantage: identical `keys` semantics to the keyboard.
