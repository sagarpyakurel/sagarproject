/* ROCKET DRIFT - 20 MILES PER LAP (CIRCULAR CIRCUIT)
   Lightweight Three.js arcade racer: procedural road, 8 environments,
   obstacle/boost/scoring systems, HTML HUD. Delta-time based. */

// ---------- Constants ----------
let TOTAL_MILES = 20; // set per race in resetRace: RACER (level 1) is ONE 20-mile lap, PRO/ELITE are 2 laps (40 mi)
const METERS_PER_MILE = 400;              // arcade scale: race length = TOTAL_MILES * METERS_PER_MILE units
let TOTAL_DIST = TOTAL_MILES * METERS_PER_MILE;
const LAP_DIST = 8000; // one lap = 20 miles; the race is 2 laps = 40 miles on a closed circular circuit (doubled for longer runs between features)
const ROAD_WIDTH = 34;
const ROAD_HALF = ROAD_WIDTH / 2;
const LANE_X = [-14, -7, 0, 7, 14]; // 5 wide racing lanes (7 units apart) on the wider road
const CHUNK_LEN = 40;
const CHUNK_COUNT = 24;
const LEVEL_RATES = [0, 72, 50, 62];       // acceleration rate per speed level (stage 1 doubled: the car gets moving fast from the line)
// ---------- Level (difficulty) system ----------
// SINGLE PLAYER picks LEVEL 1-5, then a world (all 8 worlds exist inside every level). The level scales BOTH sides,
// but the relationship follows the owner's spec: L1 bots clearly weaker ... L3 equal speed with slightly slower bot
// acceleration and bot boost like ours ... L4 equal strength ... L5 bots a little faster than the player.
// Multiplayer always races with the ELITE car, so every player has the same speed, boost and handling.
const DISPLAY_SPEED = 2.4; // the HUD shows speed x 2.4 - the owner's speed table is written in DISPLAYED numbers, so internal top = table / 2.4
const DIFFICULTIES = [
  // OWNER'S TABLE (replaces every earlier speed/boost level rule). Speeds are displayed numbers.
  // botAccel / botBrake are fractions of the player's own acceleration / braking.
  // ai = intelligence 1-5 (lanes evaluated, merge checks, lane-judgement noise, look-ahead)
  // overtake = chance to attempt a pass when blocked, avoid = chance to brake / not merge recklessly,
  // react = reaction delay in seconds (decision cadence).
  // Every rival is now faster than the player and plays at max skill; each bot still runs its OWN independent AI state.
  { name: 'RACER', desc: 'Fair fight', playerTop: 190, botTop: 200, botAccel: 0.9, botBrake: 0.85, ai: 5, overtake: 1.0, avoid: 1.0, react: 0.3 },
  { name: 'PRO', desc: 'Serious rivals', playerTop: 210, botTop: 231, botAccel: 1.1, botBrake: 1.05, ai: 5, overtake: 1.0, avoid: 1.0, react: 0.08 },
  { name: 'ELITE', desc: 'Elite rivals', playerTop: 230, botTop: 253, botAccel: 1.15, botBrake: 1.1, ai: 5, overtake: 1.0, avoid: 1.0, react: 0.05 }
];
function diffCfg() { return DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, difficulty - 1))]; }
const ELITE_CFG = DIFFICULTIES[DIFFICULTIES.length - 1]; // multiplayer baseline: the ELITE car, identical for every player
function raceCfg() { return mpMode ? ELITE_CFG : diffCfg(); }
function speedCapacity() { return raceCfg().playerTop / DISPLAY_SPEED * 2; } // player drive top from the table (displayed numbers -> internal, doubled for a faster game); multiplayer = ELITE
function botTopSpeed() { return raceCfg().botTop / DISPLAY_SPEED * 2; } // rival cruise top from the table
function addBotCharge(c, amount, cap) { // rival charge (same rules as the player, clamped)
  const lim = cap == null ? BOOST_MAX : cap;
  if ((c.boostCharge || 0) >= lim || !(amount > 0)) return;
  c.boostCharge = Math.min(lim, (c.boostCharge || 0) + amount);
}
const LEVEL_FRACTIONS = [0, 0.6, 0.8, 1];  // player drive stages: 60% / 80% / 100% of the car's top speed
function levelTop(dl) { return speedCapacity() * (LEVEL_FRACTIONS[dl] || 1); }
const BOOST_MUL = [0, 1.25, 1.45, 1.65, 1.85, 2.05];   // boost multipliers for levels 1..5 (controllable, not extreme)
const BOOST_TIME = [0, 2, 3, 5, 6, 8];           // seconds per boost level 1..5
const BOOST_MAX = 3;                             // the one boost limit: the meter is a single continuous value in [0, BOOST_MAX], clamped here - NO source can ever push past LV3
const SPIN_RAD_PER_LEVEL = Math.PI * 6;          // air-spin: 3 full rounds (6pi rad) = +1 boost level
const DRIFT_DIST_PER_LEVEL = 20;                 // drift: 1 level per 20 units drifted (speed*dt while sliding), gained at half rate below
const DRIVING_CHARGE_CAP = 2.5;                  // brake/turn/drift can only fill the meter up to here (drift max 2.5); spin has its own max (SPIN_CHARGE_CAP), fuel cans and hits go beyond
const FUEL_PER_CAN = 2;                          // each road fuel can adds TWO boost levels (5 cans in a lap = up to LV5)
const SPIN_CHARGE_CAP = BOOST_MAX;               // spin can fill the meter all the way (12 rounds = LV5)
const SOUND_KEY = 'extremeBoostRacingSound';
const NAME_KEY = 'extremeBoostRacingName';
const LEVEL_KEY = 'extremeBoostRacingLevel';

// Every stage level gets ALL scenery features; the stage only selects sky/fog/lighting/ground palette (README §2/§3).
// ("Level" inside boost rules means BOOST level LV1-LV3 -- never gate a feature behind a stage level.)
// Each world has its OWN prop pool below (repeated entries = weighted): villages get wooden houses, cities towers,
// forest mostly big trees, desert cacti/huts, snow cabins - foreign scenery (towers in villages, peaks in cities)
// is never sprinkled in. (The old zoneProps() mixed every prop type into every world.)
const ZONES = [ // stage order: 1 Countryside, 2 Forest, 3 Desert, 4 Mountain, 5 Snow, 6 Tropical, 7 Sunset City, 8 Neon Night
  // road = surface texture style ('asphalt' paved, 'city' city asphalt, 'dirt' unpaved village track, 'sand', 'snow'); layout = roadside arrangement in rebuildChunk ('village' fences/fields, 'city' building rows, 'mountain' hillside cliff fall zone, 'sparse')
  { name: 'Countryside', sky: 0x87ceeb, ground: 0x58b368, hemiSky: 0xbfe3ff, hemiGnd: 0x5a8f5a, sun: 0xfff2d9, fogFar: 420, road: 'dirt', layout: 'village', props: ['house', 'house', 'barn', 'tree', 'tree', 'tree', 'bush', 'bush', 'rock', 'flower', 'garden', 'well', 'stonewall', 'logpile', 'cart', 'scarecrow', 'pond', 'church', 'windmill'] },
  { name: 'Forest', sky: 0x7fbfa5, ground: 0x2e7d46, hemiSky: 0xbfe8d2, hemiGnd: 0x1f4d2a, sun: 0xeaffea, fogFar: 300, road: 'dirt', layout: 'village', props: ['treeDark', 'treeDark', 'treeDark', 'treeDark', 'tree', 'tree', 'tree', 'tree', 'bush', 'rock', 'house', 'logfall', 'stump', 'mushroom', 'campfire', 'signpost'] },
  { name: 'Desert', sky: 0xffd27a, ground: 0xe0b56a, hemiSky: 0xffe6b0, hemiGnd: 0xc9a25e, sun: 0xffdf9e, fogFar: 400, road: 'sand', layout: 'sparse', props: ['cactus', 'cactus', 'cactus', 'sandRock', 'sandRock', 'rock', 'rock', 'adobe', 'dune', 'mesa', 'deadbush', 'bones', 'barrel', 'shack', 'hoodoo', 'driftSand', 'oasis', 'milestone', 'fenceOld'] },
  { name: 'Mountain', sky: 0x9db8d9, ground: 0x8a7f72, hemiSky: 0xcfe0f5, hemiGnd: 0x6b6259, sun: 0xffffff, fogFar: 330, road: 'asphalt', layout: 'mountain', props: ['mountain', 'mountain', 'rock', 'rock', 'rock', 'treeDark', 'treeDark', 'house', 'barn', 'sheep', 'altitude', 'signhairpin', 'laybysign', 'waterfall'] },
  { name: 'Snow', sky: 0xdfeef7, ground: 0xf2f7fa, hemiSky: 0xffffff, hemiGnd: 0xdfe8f0, sun: 0xffffff, fogFar: 430, road: 'snow', layout: 'sparse', props: ['treeWhite', 'treeWhite', 'treeWhite', 'mountainSnow', 'rock', 'houseSnow', 'cabinLit', 'snowman', 'pond', 'rocksnow', 'snowplow', 'icicle', 'snowpile', 'driftSnow', 'skilift'] },
  { name: 'Tropical', sky: 0x63d6c5, ground: 0x2fae72, hemiSky: 0xd2ffe9, hemiGnd: 0x3d8b5f, sun: 0xfff6c9, fogFar: 380, road: 'asphalt', layout: 'sparse', props: ['palm', 'palm', 'palm', 'tree', 'tree', 'bush', 'flowerbush', 'hut', 'banana', 'bamboo', 'torch', 'hammock', 'surfboard', 'coconuts', 'parrot', 'fruittree', 'lantern', 'rock'] },
  { name: 'Sunset City', sky: 0xf7a35c, ground: 0x6b6f78, hemiSky: 0xffc98a, hemiGnd: 0x4a5262, sun: 0xffb36b, fogFar: 390, road: 'city', layout: 'city', props: ['building', 'building2', 'neonYellow'] },
  { name: 'Neon Night', sky: 0x120826, ground: 0x232733, hemiSky: 0x6a5acd, hemiGnd: 0x1b1035, sun: 0x9d7bff, fogFar: 430, road: 'city', layout: 'city', props: ['neonCyan', 'neonPink', 'building2', 'building2'] }
];

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const wrap = $('gameWrap');
const hud = $('hud');
const hudSpeed = $('hudSpeed'), hudDist = $('hudDist'), hudZone = $('hudZone');
const progressFill = $('progressFill');
const boostTimerWrap = $('boostTimerWrap'), boostTimerFill = $('boostTimerFill');
const boostBtn = $('boostBtn');
const speedLines = $('speedLines'), crashFlash = $('crashFlash');
const mainMenu = $('mainMenu'), howTo = $('howTo'), pauseMenu = $('pauseMenu'), endMenu = $('endMenu');

// ---------- State ----------
let state = 'menu'; // menu | playing | paused | over
let finished = false;
let playerDist = 0, playerX = 0, speed = 0;
let obstaclesCrossed = 0, boostCharge = 0; // PLAYER boost meter: ONE continuous float in [0, BOOST_MAX] - fractions are real charge and show on the gauge live (no separate integer+fraction pair)
let lastPlaceT = 0, infectedState = false, infectedSavedColor = null, infectionT = 0, infectedOnce = false, infectTick = -1, infectedSavedBoost = 0; // last-place comeback: 10s last -> 7s "infected" window with full boost, once per race
let accelCharge = 0; // 0..1 acceleration meter: fills with speed, bursts from drifting, 3 fuel cans fill it; boost only unlocks at 1
let boostActive = false, boostTimeLeft = 0, boostLevelActive = 0, maxBoostLevel = 1;
let trauma = 0, traumaT = 0, hitStopT = 0, fovKick = 0, prevDrifting = false; // game-feel juice state (trauma shake / hit-stop / fov kicks)
let landDip = 0, landDipVel = 0; // landing suspension compression (visual spring)
function addShake(a) { trauma = Math.max(0, Math.min(1, trauma + a)); } // hits add trauma, they don't reset it
function hitStop(dur) { hitStopT = Math.max(hitStopT, dur); } // brief timescale freeze; longest wins (real-time countdown in animate)
function impactFlash() { crashFlash.classList.remove('hit'); void crashFlash.offsetWidth; crashFlash.classList.add('hit'); }
let zoneIndex = -1;
// Safe storage: some browsers/contexts THROW on any localStorage access (Safari Private Browsing throws on setItem,
// sandboxed iframes throw even on the window.localStorage getter). An unguarded throw at load kills the whole script
// (dead LET'S RACE button is exactly that symptom), so EVERY storage access goes through here and falls back to memory/null.
const safeStore = {
  get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode / blocked storage: keep playing, just don't persist */ } }
};
let soundOn = safeStore.get(SOUND_KEY) !== 'off';
let racerName = safeStore.get(NAME_KEY) || '';
let gameLevel = Math.min(8, Math.max(1, parseInt(safeStore.get(LEVEL_KEY) || '1', 10) || 1));
const DIFFICULTY_KEY = 'extremeBoostRacingDifficulty';
let difficulty = Math.min(DIFFICULTIES.length, Math.max(1, parseInt(safeStore.get(DIFFICULTY_KEY) || '1', 10) || 1)); // default 1 (RACER); older stored values clamp into range
const keys = { accel: false, brake: false, left: false, right: false };
let steerSmooth = 0;
let turnHold = 0; // persistent wheel angle: it only changes while the driver steers - no auto-straightening
let carHeading = 0; // the car's own absolute heading: it turns freely, and its motion is projected onto the track frame
let yawRateSmooth = 0; // smoothed turn rate (no jerky heading changes)
let playerLatVel = 0, yawSpinVel = 0, spinAngle = 0;
let spinSettleTarget = null; // one-time landing decision: which whole turn the spin settles to (45-deg rule), eased visibly
let airSpinAngle = 0; // accumulated yaw from air-drift spins in flight (folded into spinAngle on landing)
let flightTurnAccum = 0; // integrated |steer| this flight: landing ladder only pays if you actually turned in the air
let playerLatVelNow = 0; // actual lateral velocity this step (steering + slide), used to decide who steered into whom
let mpMode = false; // true while a multiplayer race/lobby is active (set by multiplayer.js)
let mpHumanCount = 0;
const MP_SEAT_COLORS = [0xff5030, 0x2f7de1, 0xf4d03f, 0x28b463, 0xaf7ac5, 0xf39c12]; // seats: 1 red, 2 blue, 3 yellow, 4 green, 5 purple, 6 orange
let mpFly = null; // local fly-off state when an MP opponent hits you (see startPlayerFlyOff)
let fallFly = null; // local cliff-fall state in the Mountain world (drove off the hillside edge, see startPlayerFall)
// (no accelerator-hold state any more: accelerating does NOT charge boost - owner rule)
let driftYawSmooth = 0; // smoothed visual slide yaw while brake+turn drifting
let driftLatVel = 0; // inertia: sideways slide momentum (builds in a drift, decays after release)
let driftTime = 0; // continuous drift seconds: the longer the slide, the more boost it earns
let camXSmooth = null;
let camHeadingSmooth = null; // smoothed camera heading (stable at any speed)
let lookXSmooth = null, lookYSmooth = null, lookZSmooth = null, airCamBlend = 0; // smoothed look target + air-drift framing blend (camera-systems skill)
let camZSmooth = null;
let raceCamBlend = 0; // 0 = menu camera, 1 = chase camera (sweeps during countdown)
let camYSmooth = null;
let camAirBlend = 0;
let timeScale = 1;
let isOffroad = false;
let offroadDrainAcc = 0;
let totalDeducted = 0;
let carAbsY = 0, vy = 0, grounded = true, airTime = 0, landTimer = 0, flightLevel = 3; // flightLevel: current flight tier (1 slow / 2 medium / 3 very high, by launch speed) - launch vy is capped to it
let playerHitCd = 0;
let driveLevel = 1;
let countdownT = 0, lastCountNum = -1;
let respawnTimer = 0, hitDist = 0, hitLaneX = 0;
let finishRedirectTimer = null; // legacy timer, still cleared on start/menu (results no longer auto-redirect)
let pendingRaceStart = false; // world select was opened via SINGLE PLAYER: CONTINUE starts the race
let levelBeforeSelect = gameLevel; // world selection snapshot so BACK on the select screen can discard changes
let finishCounter = 0;

// ---------- Road profile (mostly flat, few ramp uphills, long straights after each) ----------
function lapFloat(d) { return ((d % LAP_DIST) + LAP_DIST) % LAP_DIST; }
function roadY(d) {
  // Integer harmonics over one lap: elevation and slope match perfectly at the start/finish seam (circular road).
  // VERY few uphills: the base road is nearly flat (only a gentle swell, amplitude ~1.25 vs the old ~5.4
  // rolling hills) so a spent boost can be used in a straight line on the long flat sections. The only
  // real climbs are the ramp jumps below - each launches a flight, then drops straight back to flat road.
  return roadBaseY(d) + jumpBump(lapFloat(d));
}
function roadBaseY(d) { // elevation WITHOUT jump bumps (tunnel roofs are built on this line + TUNNEL_ROOF_H, so portal ramps don't distort them)
  const ld = lapFloat(d);
  const a = (ld / LAP_DIST) * Math.PI * 2;
  return 0.9 * Math.sin(2 * a) + 0.35 * Math.sin(4 * a + 0.8) + downhillBump(ld);
}
function downhillBump(d) { // smooth descents: -8 over 70 units, then a long gentle rise back over 400 (lap-periodic)
  let v = 0;
  for (const c of DOWNHILLS) {
    const local = d - c;
    if (local < 0 || local > 470) continue;
    if (local < 70) { const t = local / 70; v += -8 * (t * t * (3 - 2 * t)); }
    else { const t = (local - 70) / 400; const s = t * t * (3 - 2 * t); v += -8 * (1 - s); }
  }
  return v;
}
const JUMPS = [1200, 2480, 3200, 3920, 5200, 5680, 7200]; // ramp uphills per 8000-unit lap: 1200/5200 launch over water ravines, 2480/3920/5680 are TUNNEL PORTAL ramps (crest at the tunnel mouth launches fast cars onto the roof), 3200/7200 plain flight ramps
const GAP_RAMPS = [1200, 5200]; // ramps whose crest launches over a WATER RAVINE (no bridge): road plunges to -12 with a river at WATER_Y, far side resumes - fly across on speed, too slow lands in the water (splash respawn)
const WATER_Y = -10.6; // river surface height in the ravines (absolute y; ravine floor ~-12 plus swell)
const DOWNHILLS = [2000, 6000]; // downhill stretches: drop 8 over 70 units (car pitches ~8deg nose-down, gravity feeds speed - prime boosting ground), then a long gentle 400-unit rise back
const TUNNEL_RANGES = [[2480, 3120], [5680, 6320]]; // city-world tunnel sections (lap-local, 640 long): building rows connect overhead with a transparent glass roof deck + mid ledge + glowing edges
function inTunnelRange(d) { const ld = lapFloat(d); return TUNNEL_RANGES.some(([a, b]) => ld >= a && ld <= b); }
const MOUNTAIN_TUNNEL_RANGES = [[3920, 4560]]; // Mountain rock tunnel (same glass decks/strips, one per lap, 640 long)
function inMountainTunnelRange(d) { const ld = lapFloat(d); return MOUNTAIN_TUNNEL_RANGES.some(([a, b]) => ld >= a && ld <= b); }
const TUNNEL_ROOF_H = 11; // roof surface height above the base road line (launch-ramp crest is +7, so only a fast flight (vy>=~17, speed>=~55) can land on it - portal clearance at the crest is 11-7=4 > car height)
const ROOF_BOOST_RATE = 1.5; // extra boost charge per second while driving ON a tunnel roof (reward for taking the roof line)
const MID_ROOF_H = 5.5; // mid-level glass ledge height above the base line (second floor of the two-level tunnel)
const MID_BOOST_RATE = 0.9; // boost charge/s while driving on the MID glass ledge (roof pays ROOF_BOOST_RATE, this pays a bit less)
function tunnelSurfacesAt(d, zone, lat) { // elevated glass decks at distance d: { mid, roof } heights or nulls (spans match covered chunks: range ±20; mid starts 15 past the portal crest so ramp approaches never clip it). lat = lateral offset: the MID ledge is only 13 wide, so it exists only near the centre - at the side you must not float on invisible glass
  if (!zone) return null;
  const ranges = zone.layout === 'city' ? TUNNEL_RANGES : (zone.layout === 'mountain' ? MOUNTAIN_TUNNEL_RANGES : null);
  if (!ranges) return null;
  const ld = lapFloat(d);
  for (const [a, b] of ranges) {
    const roof = (ld >= a - 20 && ld <= b + 20) ? roadBaseY(d) + TUNNEL_ROOF_H : null;
    const mid = (ld >= a + 15 && ld <= b + 20 && Math.abs(lat || 0) <= 6.5) ? roadBaseY(d) + MID_ROOF_H : null; // mid ledge width 13 (±6.5), matching the visible glass
    if (roof != null || mid != null) return { mid, roof };
  }
  return null;
}
function tunnelRoofYAt(d, zone) { const s = tunnelSurfacesAt(d, zone); return s ? s.roof : null; } // compat wrapper (roof height or null)
function inGapCore(d) { const ld = lapFloat(d); return GAP_RAMPS.some((c) => ld >= c + 3 && ld <= c + 52); } // road surface hidden below water here
function inSplashZone(d) { const ld = lapFloat(d); return GAP_RAMPS.some((c) => ld >= c + 16 && ld <= c + 39); } // grounded here = landed in the river itself
// ---------- Flight levels (3 tiers by launch speed; a car can NEVER fly above its tier) ----------
// Launch vertical speed is capped per tier, which caps the rise (vy^2 / (2*36) with gravity 36):
//   LV1 slow    (speed < 32):  vyCap 7  -> rises ~0.7 units, short hop
//   LV2 medium  (speed < 52):  vyCap 13 -> rises ~2.3 units
//   LV3 very high (speed >=52): vyCap 20 -> rises ~5.6 units (the maximum flight in the game)
const FLIGHT_LEVELS = [null, { vyCap: 4 }, { vyCap: 8 }, { vyCap: 12 }]; // lower arcs: the flight should read as a long flat leap, not a balloon
function flightLevelForSpeed(sp) { return sp < 32 ? 1 : (sp < 52 ? 2 : 3); }
function jumpBump(d) {
  let h = 0;
  for (const c of JUMPS) {
    const gap = GAP_RAMPS.includes(c);
    const local = d - (c - 45);
    if (local < 0 || local > (gap ? 100 : 55)) continue;
    if (local < 45) {
      const t = local / 45;
      h = Math.max(h, 7 * Math.pow(t, 1.6)); // ramp up, steepest at the lip
    } else if (!gap) {
      const t = (local - 45) / 10;
      h = Math.max(h, 7 * (1 - t * t * (3 - 2 * t))); // sharp drop after the lip
    } else if (local < 72) {
      const t = (local - 45) / 27; const s = t * t * (3 - 2 * t);
      h = 7 - 19 * s; // GAP ramp: plunge from the crest (+7) into the ravine (-12) - no bridge, water below; assignment (not max) since spans never overlap
    } else {
      const t = (local - 72) / 28; const s = t * t * (3 - 2 * t);
      h = -12 + 12 * s; // far wall climbs back to road level
    }
  }
  return h;
}
function trackPointAtAngle(a) {
  const R = 1272 + 192 * Math.sin(2 * a + 0.7) + 112 * Math.sin(3 * a + 2.1) + 48 * Math.sin(5 * a + 4.0); // mean radius scaled so lap circumference ~= LAP_DIST (8000) - same curve shapes, gentler per-distance
  return { x: R * Math.sin(a), z: R * Math.cos(a) };
}
function trackPoint(d, lat) {
  // World position on the closed circular circuit at race distance d (wraps every lap), lateral offset lat (right = +).
  const a = (lapFloat(d) / LAP_DIST) * Math.PI * 2;
  const p = trackPointAtAngle(a);
  const p2 = trackPointAtAngle(a + 0.01), p1 = trackPointAtAngle(a - 0.01);
  let tx = p2.x - p1.x, tz = p2.z - p1.z;
  const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const nx = -tz, nz = tx; // right-hand normal (at start: facing +X, right is +Z)
  const off = lat || 0;
  return { x: p.x + nx * off, y: roadY(d), z: p.z + nz * off, tx, tz, nx, nz, yaw: Math.atan2(-tx, -tz) };
}
function roadCenterX(d) { return trackPoint(d, 0).x; } // kept for any legacy slope sampling; positions use trackPoint
function zoneAt(d) {
  return gameLevel - 1; // the whole 4-mile race stays in the selected level's environment
}
function boostLevelForCharge(p) { return Math.max(1, Math.min(BOOST_MAX, Math.floor(p || 0))); } // activation level = WHOLE levels held, capped at BOOST_MAX
function dampFactor(rate, dt) { return 1 - Math.exp(-rate * dt); } // smooth, frame-rate independent easing
function seededRand(seed) {
  let s = seed >>> 0 || 1;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------- Three.js setup ----------
// Friendly stop when the browser cannot create a WebGL context (old browser, GPU
// blocklist, hardware acceleration off). Without this the page dies with a cascade
// of errors on a blank screen.
function showWebGLError() {
  const wrap = document.createElement('div');
  wrap.id = 'webglError';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:#05070f;color:#fff;font-family:"Segoe UI",Tahoma,sans-serif;text-align:center;padding:24px';
  wrap.innerHTML = '<div style="max-width:520px">' +
    '<h1 style="font-size:1.5rem;margin:0 0 12px;color:#00d4ff">3D GRAPHICS COULD NOT START</h1>' +
    '<p style="line-height:1.6;margin:0 0 8px">This game needs WebGL and your browser could not create a 3D context.</p>' +
    '<p style="line-height:1.6;margin:0;color:#a9b4c7">Try updating Chrome or Firefox, enabling hardware acceleration, or closing other 3D-heavy tabs, then reload.</p>' +
    '</div>';
  document.body.appendChild(wrap);
}
let renderer;
let scene = null; // declared before the guard so other scripts can safely check it if WebGL fails
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  showWebGLError();
  throw err; // stop this script: everything below needs a live renderer
}
// Adaptive resolution (perf plan Phase 1): phones cap at 1.5x (retina 2x = 4x pixels, thermal throttle city),
// desktop up to 2x; the animate loop dynamically steps the ratio down/up to hold frame budget.
const coarsePointer0 = window.matchMedia('(pointer: coarse)').matches;
const dynPRMax = coarsePointer0 ? 1.5 : Math.min(window.devicePixelRatio || 1, 2);
const dynPRMin = coarsePointer0 ? 0.75 : 1;
let dynPR = dynPRMax;
renderer.setPixelRatio(dynPR);
let frameMsAcc = 0, frameMsCount = 0;
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); // distant road/ground shimmer fix
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('scene').appendChild(renderer.domElement);

scene = new THREE.Scene(); // (declared nullable above the WebGL guard)
scene.background = new THREE.Color(ZONES[0].sky);
scene.fog = new THREE.Fog(ZONES[0].sky, 60, ZONES[0].fogFar);

const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.5, 900); // tighter depth range = far less z-fighting/shimmer on plates & skid marks

const hemi = new THREE.HemisphereLight(ZONES[0].hemiSky, ZONES[0].hemiGnd, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.15);
sun.castShadow = true;
const shadowSize = window.matchMedia('(pointer: coarse)').matches ? 512 : 1024; // mobile: half the shadow cost, soft PCF hides it
sun.shadow.mapSize.set(shadowSize, shadowSize);
sun.shadow.normalBias = 0.03; // shadow acne / crawl reduction at glancing angles
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.camera.far = 220;
scene.add(sun);
scene.add(sun.target);

// Road textures (canvas-generated, repeatable) - one surface style per world type, swapped in applyZone:
// canvas x = across the road (512px = ROAD_WIDTH), y = along the road (256px repeats every ~24 units).
// Lane boundaries at x = i*102.4, lane centres at 51.2 + i*102.4.
const ROAD_STYLES = {
  asphalt: { base: '#3a3f47', dot: 'rgba(255,255,255,0.06)', edge: '#f5f5f5', dash: '#ffd75e', dashAlpha: 1, track: null, seam: null },
  city:    { base: '#2b2f36', dot: 'rgba(255,255,255,0.05)', edge: '#e8e8e8', dash: '#f7f7f7', dashAlpha: 1, track: 'rgba(0,0,0,0.16)', seam: 'rgba(0,0,0,0.35)' },
  dirt:    { base: '#8f6f4a', dot: 'rgba(60,40,20,0.13)', edge: '#b99b74', dash: '#e8dcc4', dashAlpha: 0.22, track: 'rgba(70,48,26,0.30)', seam: null },
  sand:    { base: '#cbb27f', dot: 'rgba(120,92,52,0.12)', edge: '#e3cd9c', dash: '#fff3d0', dashAlpha: 0.18, track: 'rgba(150,118,74,0.32)', seam: null },
  snow:    { base: '#d7dee6', dot: 'rgba(140,160,180,0.10)', edge: '#ffffff', dash: '#ffffff', dashAlpha: 0.55, track: 'rgba(120,140,162,0.35)', seam: null }
};
function makeRoadTexture(style) {
  const st = ROAD_STYLES[style] || ROAD_STYLES.asphalt;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = st.base; g.fillRect(0, 0, 512, 256);
  g.fillStyle = st.dot;
  for (let i = 0; i < 900; i++) g.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  if (style === 'dirt' || style === 'sand') { // mottled patches so unpaved surfaces don't look flat
    for (let i = 0; i < 46; i++) {
      g.fillStyle = style === 'dirt' ? (i % 2 ? 'rgba(112,84,54,0.20)' : 'rgba(172,140,96,0.18)') : (i % 2 ? 'rgba(172,140,96,0.20)' : 'rgba(226,205,156,0.20)');
      g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 256, 14 + Math.random() * 42, 8 + Math.random() * 22, Math.random() * 3, 0, 7); g.fill();
    }
  }
  if (st.track) { // worn tyre tracks down every lane centre (two dark bands per lane)
    g.fillStyle = st.track;
    for (let i = 0; i < 5; i++) { const cx = 51.2 + i * 102.4; g.fillRect(cx - 34, 0, 20, 256); g.fillRect(cx + 14, 0, 20, 256); }
  }
  if (st.seam) { g.fillStyle = st.seam; for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 512, 3); } // city concrete panel seams
  // premium wear: fine cracks and slightly polished edges
  g.strokeStyle = style === 'dirt' || style === 'sand' ? 'rgba(70,50,30,0.20)' : 'rgba(0,0,0,0.22)';
  for (let i = 0; i < 7; i++) {
    g.lineWidth = 0.8 + Math.random() * 1.2;
    g.beginPath();
    let x = Math.random() * 512, y = Math.random() * 256;
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 40; y += Math.random() * 30; g.lineTo(x, y); }
    g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(0, 0, 22, 256); g.fillRect(490, 0, 22, 256);
  g.globalAlpha = style === 'dirt' || style === 'sand' ? 0.75 : 1;
  g.fillStyle = st.edge; g.fillRect(8, 0, 8, 256); g.fillRect(496, 0, 8, 256); // edges
  g.globalAlpha = st.dashAlpha; g.fillStyle = st.dash;
  for (let i = 1; i < 5; i++) g.fillRect(i * 102.4 - 3, 0, 6, 110); // dashes at every lane boundary (4 boundaries for 5 lanes)
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
const roadTexCache = {};
function roadTextureFor(style) { return roadTexCache[style] || (roadTexCache[style] = makeRoadTexture(style)); }
const roadMat = new THREE.MeshStandardMaterial({ map: roadTextureFor('asphalt'), roughness: 0.95 });

// Ground noise texture (tinted per-environment via material color)
function makeNoiseTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 150 + Math.floor(Math.random() * 105);
    g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  g.fillStyle = 'rgba(120,120,120,0.10)';
  for (let i = 0; i < 24; i++) {
    g.beginPath();
    g.ellipse(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 26, 6 + Math.random() * 12, Math.random() * 3, 0, 7);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = maxAniso;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const noiseTex = makeNoiseTexture();

// City building facade + lit windows (emissive map)
function makeBuildingTextures(graffiti) {
  const W = 128, H = 256, cols = 6, rows = 12;
  const mapC = document.createElement('canvas'); mapC.width = W; mapC.height = H;
  const emC = document.createElement('canvas'); emC.width = W; emC.height = H;
  const mg = mapC.getContext('2d'), eg = emC.getContext('2d');
  mg.fillStyle = '#aeb9c9'; mg.fillRect(0, 0, W, H);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H);
  const cw = W / cols, ch = H / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const lit = Math.random() < 0.32;
      mg.fillStyle = lit ? '#ffd98a' : '#2c3542';
      mg.fillRect(x * cw + 3, y * ch + 4, cw - 6, ch - 8);
      if (lit) { eg.fillStyle = '#ffca7a'; eg.fillRect(x * cw + 3, y * ch + 4, cw - 6, ch - 8); }
    }
  }
  // facade detail: floor slab lines, rooftop AC boxes, ground-floor storefront band with awnings
  mg.fillStyle = 'rgba(40,48,62,0.55)';
  for (let y = 1; y < rows; y++) mg.fillRect(0, y * ch - 1, W, 2);
  mg.fillStyle = 'rgba(90,100,118,0.9)';
  for (let i = 0; i < 7; i++) mg.fillRect(Math.random() * (W - 14), Math.random() * (H * 0.4), 9 + Math.random() * 6, 6);
  mg.fillStyle = '#3a4356'; mg.fillRect(0, H * 0.86, W, H * 0.14); // storefront band
  const awn = ['#d23b2e', '#2a6ad2', '#2fa84f', '#e8a33a'];
  for (let x = 0; x < cols; x++) { mg.fillStyle = awn[x % awn.length]; mg.fillRect(x * cw + 2, H * 0.86, cw - 4, 5); mg.fillStyle = '#ffd98a'; mg.fillRect(x * cw + 4, H * 0.905, cw - 8, H * 0.08); }
  if (graffiti) { // street-art scribbles on the lower floors (second tower material, used in both cities)
    const cols2 = ['#00e5ff', '#ff4fd8', '#ffd75e', '#7dff5e', '#ff8c1a'];
    for (let i = 0; i < 26; i++) {
      mg.strokeStyle = cols2[i % cols2.length]; mg.lineWidth = 2 + Math.random() * 3;
      mg.beginPath(); const gx = Math.random() * W, gy = H * 0.55 + Math.random() * H * 0.4;
      mg.moveTo(gx, gy); mg.lineTo(gx + 8 + Math.random() * 26, gy + (Math.random() - 0.5) * 14); mg.lineTo(gx + 14 + Math.random() * 30, gy + (Math.random() - 0.5) * 20); mg.stroke();
      if (i % 3 === 0) { eg.strokeStyle = '#9adfff'; eg.lineWidth = 1.5; eg.beginPath(); eg.moveTo(gx, gy); eg.lineTo(gx + 16, gy - 6); eg.stroke(); }
    }
  }
  const map = new THREE.CanvasTexture(mapC); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(emC); emissiveMap.colorSpace = THREE.SRGBColorSpace; emissiveMap.anisotropy = maxAniso;
  return { map, emissiveMap };
}
const buildingTex = makeBuildingTextures(false);
const buildingTexG = makeBuildingTextures(true); // graffiti variant for the second tower material
const buildingMat1 = new THREE.MeshStandardMaterial({ map: buildingTex.map, emissive: 0xffffff, emissiveMap: buildingTex.emissiveMap, emissiveIntensity: 0.55, roughness: 0.85 });
const buildingMat2 = new THREE.MeshStandardMaterial({ map: buildingTexG.map, emissive: 0xffffff, emissiveMap: buildingTexG.emissiveMap, emissiveIntensity: 0.45, color: 0x8296b5, roughness: 0.85 });

// Water material (river + ponds): defined BEFORE the prop library - PROP_LIB's pond entry references it at load;
// defining it later threw a TDZ ReferenceError that killed the whole script (dead LET'S RACE button).
const waterTex = noiseTex.clone(); waterTex.needsUpdate = true; // own texture instance so the river flows without scrolling the ground
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2e7fb8, map: waterTex, transparent: true, opacity: 0.82, roughness: 0.18, metalness: 0.1 });

// ---------- Prop library ----------
const std = (color, opts) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9 }, opts || {}));
const pinePts = [[0.18, 0], [0.18, 0.8], [1.05, 1.0], [0.55, 1.35], [0.9, 1.8], [0.42, 2.25], [0.62, 2.8], [0.26, 3.3], [0.28, 3.9], [0.02, 4.4]]
  .map((p) => new THREE.Vector2(p[0], p[1]));
const lampPts = [[0.16, 0], [0.10, 0.3], [0.07, 2.5], [0.17, 2.85], [0.21, 3.1], [0.02, 3.35]]
  .map((p) => new THREE.Vector2(p[0], p[1]));
const peakPts = [[4.6, 0], [3.4, 0.9], [3.9, 1.5], [2.6, 2.4], [3.0, 3.0], [1.9, 3.9], [2.2, 4.4], [1.1, 5.2], [0.02, 6.0]]
  .map((p) => new THREE.Vector2(p[0], p[1])); // jagged faceted peak silhouette (replaces the smooth cone)
function partMatrix(x, y, z, rx, ry, rz, sx, sy, sz) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
  return new THREE.Matrix4().compose(new THREE.Vector3(x || 0, y || 0, z || 0), q, new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
}
function mergeColored(parts) { // merge transformed primitives into ONE geometry with per-part vertex colours (single mesh, many colours)
  const pos = [], nor = [], col = [];
  for (const p of parts) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    g = g.clone(); if (p.m) g.applyMatrix4(p.m);
    const pa = g.attributes.position.array, na = g.attributes.normal.array;
    const c = new THREE.Color(p.color);
    for (let i = 0; i < pa.length; i++) { pos.push(pa[i]); nor.push(na[i]); col.push(c.r, c.g, c.b); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}
function prismGeo(w, h, len) { // pitched roof prism (ridge along Z, open underside sits on the walls)
  const x = w / 2, z = len / 2;
  const A = [-x, 0, -z], B = [x, 0, -z], C = [0, h, -z], D = [-x, 0, z], E = [x, 0, z], F = [0, h, z];
  const tris = [A, C, B, E, F, D, A, D, F, A, F, C, B, C, F, B, F, E];
  const pos = []; tris.forEach((v) => pos.push(v[0], v[1], v[2]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const mergedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); // shared by merged props (colour lives in the geometry)
const glowMergedMat = new THREE.MeshBasicMaterial({ vertexColors: true }); // unlit variant: billboards, vending, booths, lit windows, torches (always bright)
const BP = (geo, x, y, z, color, rx, ry, rz, sx, sy, sz) => ({ geo, m: partMatrix(x, y, z, rx, ry, rz, sx, sy, sz), color }); // compact merged-part builder (all geos built base-at-y=0)
const BOXG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CYLG = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s || 8);
const SPHG = (r, s) => new THREE.SphereGeometry(r, s || 8, Math.max(5, (s || 8) - 2));
function makeHouseGeo(roofColor, wallColor, winColor) { // wooden village house / chalet / snow cabin / weathered shack: plank walls, windows, door, pitched roof, chimney
  const wc = wallColor == null ? 0x9a6b44 : wallColor, nc = winColor == null ? 0x2c3542 : winColor;
  return mergeColored([
    { geo: BOXG(2.6, 1.7, 3.4), m: partMatrix(0, 0.85, 0), color: wc },
    { geo: BOXG(0.55, 0.6, 0.06), m: partMatrix(-0.72, 1.05, -1.72), color: nc },
    { geo: BOXG(0.55, 0.6, 0.06), m: partMatrix(0.72, 1.05, -1.72), color: nc },
    { geo: BOXG(0.62, 1.15, 0.06), m: partMatrix(0, 0.58, -1.72), color: 0x5e3d24 },
    { geo: prismGeo(3.0, 0.95, 3.8), m: partMatrix(0, 1.7, 0), color: roofColor },
    { geo: BOXG(0.32, 0.75, 0.32), m: partMatrix(0.8, 2.55, 0.7), color: 0x8a8f98 }
  ]);
}
function makeCableGeo(cabinColor) { // pylon + crossarm + cables + one hanging gondola (mountain cable car / snow ski lift)
  return mergeColored([
    BP(CYLG(0.16, 0.24, 7, 7), -0.7, 3.5, 0, 0x5a6068), BP(CYLG(0.16, 0.24, 7, 7), 0.7, 3.5, 0, 0x5a6068),
    BP(BOXG(3.4, 0.22, 0.22), 0, 6.85, 0, 0x4a5058),
    BP(BOXG(0.05, 0.05, 9), -0.9, 6.7, 0, 0x2c3542), BP(BOXG(0.05, 0.05, 9), 0.9, 6.7, 0, 0x2c3542),
    BP(BOXG(0.08, 1.0, 0.08), 0.9, 6.2, 1.2, 0x3a3f47), BP(BOXG(1.15, 1.25, 1.15), 0.9, 5.1, 1.2, cabinColor),
    BP(BOXG(1.25, 0.18, 1.25), 0.9, 5.8, 1.2, 0x3a3f47)
  ]);
}
function makeParkedGeo(bodyColor, glowUnder) { // parked street car (length along Z when aligned): body, cabin, wheels, lights (+ neon underglow slab)
  const parts = [
    BP(BOXG(1.8, 0.78, 4.4), 0, 0.78, 0, bodyColor),
    BP(BOXG(1.6, 0.62, 2.1), 0, 1.42, 0.15, 0x242c36),
    BP(BOXG(0.42, 0.16, 0.07), -0.55, 0.85, -2.22, 0xfff2c0), BP(BOXG(0.42, 0.16, 0.07), 0.55, 0.85, -2.22, 0xfff2c0)
  ];
  [[-0.85, -1.45], [0.85, -1.45], [-0.85, 1.45], [0.85, 1.45]].forEach(([x, z]) => parts.push(BP(CYLG(0.42, 0.42, 0.28, 10), x, 0.42, z, 0x151515, 0, 0, Math.PI / 2)));
  if (glowUnder) parts.push(BP(BOXG(2.1, 0.1, 4.7), 0, 0.1, 0, 0x00e5ff));
  return mergeColored(parts);
}
const GEO = {
  cone: new THREE.ConeGeometry(1.7, 4.4, 7),
  pine: new THREE.LatheGeometry(pinePts, 7),
  lamp: new THREE.LatheGeometry(lampPts, 8),
  peak: new THREE.LatheGeometry(peakPts, 9),
  house: makeHouseGeo(0x6e4a2f), // wooden house (brown shingle roof)
  houseSnow: makeHouseGeo(0xeef4f8), // snow-country cabin (white roof)
  hut: mergeColored([ // tropical/desert hut: tan walls, pyramid thatch roof, dark doorway
    { geo: new THREE.BoxGeometry(2.4, 1.5, 2.8), m: partMatrix(0, 0.75, 0), color: 0xc9a877 },
    { geo: new THREE.ConeGeometry(2.3, 1.3, 4), m: partMatrix(0, 2.15, 0, 0, Math.PI / 4, 0), color: 0x8a6a45 },
    { geo: new THREE.BoxGeometry(0.6, 1.05, 0.06), m: partMatrix(0, 0.53, -1.42), color: 0x4a3520 }
  ]),
  palm: mergeColored([ // palm tree: tilted trunk + flattened frond canopy blob
    { geo: new THREE.CylinderGeometry(0.09, 0.15, 3.2, 7), m: partMatrix(0.19, 1.6, 0, 0, 0, 0.12), color: 0x8a6a48 },
    { geo: new THREE.SphereGeometry(1.3, 8, 6), m: partMatrix(0.08, 3.35, 0, 0, 0, 0, 1.15, 0.38, 1.15), color: 0x2fa84f }
  ]),
  // ---- per-world detail props (all merged, base at y=0; scaled in placeProp by kind group) ----
  barn: mergeColored([ // red barn: big door, warm window, dark pitched roof
    BP(BOXG(4.2, 2.6, 5.2), 0, 1.3, 0, 0xa03a30), BP(BOXG(1.9, 2.0, 0.08), 0, 1.0, -2.62, 0x4a2e1e),
    BP(BOXG(0.7, 0.7, 0.06), 1.35, 1.75, -2.62, 0xffd98a), BP(prismGeo(4.9, 1.5, 5.9), 0, 2.6, 0, 0x4a3a32) ]),
  shack: makeHouseGeo(0x5a5048, 0x8a8578, 0x2e2a24),
  cabinLit: makeHouseGeo(0xeef4f8, 0x9a6b44, 0xffd98a),
  adobe: mergeColored([ // desert adobe hut: flat slab roof, dark door/window
    BP(BOXG(2.6, 1.7, 3.0), 0, 0.85, 0, 0xc19a68), BP(BOXG(3.0, 0.22, 3.4), 0, 1.81, 0, 0xa87f52),
    BP(BOXG(0.65, 1.2, 0.06), 0, 0.6, -1.52, 0x4a3520), BP(BOXG(0.5, 0.5, 0.06), 0.8, 1.1, -1.52, 0x2c3542) ]),
  flower: mergeColored([ // flower patch: green mound dotted with coloured blooms
    BP(SPHG(0.95, 7), 0, 0.4, 0, 0x3fae5a, 0, 0, 0, 1.3, 0.62, 1.3),
    BP(SPHG(0.17, 6), -0.7, 0.85, 0.3, 0xff5f8f), BP(SPHG(0.17, 6), 0.5, 0.95, -0.4, 0xffd75e), BP(SPHG(0.17, 6), 0.1, 1.05, 0.5, 0xffffff),
    BP(SPHG(0.17, 6), -0.2, 0.8, -0.7, 0xff8c6a), BP(SPHG(0.17, 6), 0.85, 0.7, 0.45, 0xff5f8f) ]),
  garden: mergeColored([ // vegetable garden: soil bed + three leafy rows
    BP(BOXG(3.2, 0.18, 2.2), 0, 0.09, 0, 0x6e4f30),
    BP(BOXG(2.9, 0.3, 0.42), 0, 0.3, -0.68, 0x3f9e4d), BP(BOXG(2.9, 0.3, 0.42), 0, 0.3, 0, 0x54b45e), BP(BOXG(2.9, 0.3, 0.42), 0, 0.3, 0.68, 0x3f9e4d) ]),
  well: mergeColored([ // stone well: ring, posts, crank, little pitched cap
    BP(CYLG(0.62, 0.68, 0.85, 10), 0, 0.42, 0, 0x8a8f98), BP(BOXG(0.12, 1.7, 0.12), -0.62, 0.85, 0, 0x6e4f30), BP(BOXG(0.12, 1.7, 0.12), 0.62, 0.85, 0, 0x6e4f30),
    BP(CYLG(0.05, 0.05, 1.5, 6), 0, 1.45, 0, 0x4a3520, 0, 0, Math.PI / 2), BP(prismGeo(1.9, 0.55, 1.15), 0, 1.68, 0, 0x6e4a2f) ]),
  stonewall: mergeColored([ BP(BOXG(3.6, 0.75, 0.5), 0, 0.37, 0, 0x8a8f98), BP(BOXG(3.7, 0.18, 0.62), 0, 0.83, 0, 0x9aa0a8), BP(BOXG(0.7, 0.95, 0.55), -1.55, 0.47, 0.04, 0x84898f) ]),
  logpile: mergeColored([ // stacked firewood (3-2-1)
    BP(CYLG(0.32, 0.32, 2.6, 8), 0, 0.32, -0.5, 0x7a5636, 0, 0, Math.PI / 2), BP(CYLG(0.32, 0.32, 2.6, 8), 0, 0.32, 0.18, 0x86643c, 0, 0, Math.PI / 2), BP(CYLG(0.32, 0.32, 2.6, 8), 0, 0.32, 0.86, 0x7a5636, 0, 0, Math.PI / 2),
    BP(CYLG(0.3, 0.3, 2.6, 8), 0, 0.86, -0.16, 0x86643c, 0, 0, Math.PI / 2), BP(CYLG(0.3, 0.3, 2.6, 8), 0, 0.86, 0.52, 0x7a5636, 0, 0, Math.PI / 2),
    BP(CYLG(0.28, 0.28, 2.6, 8), 0, 1.36, 0.18, 0x86643c, 0, 0, Math.PI / 2) ]),
  cart: mergeColored([ // farm cart heaped with hay
    BP(BOXG(1.5, 0.18, 2.6), 0, 0.98, 0, 0x8a6238), BP(BOXG(0.1, 0.5, 2.6), -0.72, 1.25, 0, 0x8a6238), BP(BOXG(0.1, 0.5, 2.6), 0.72, 1.25, 0, 0x8a6238),
    BP(CYLG(0.56, 0.56, 0.14, 10), -0.88, 0.56, 0.35, 0x4a3520, 0, 0, Math.PI / 2), BP(CYLG(0.56, 0.56, 0.14, 10), 0.88, 0.56, 0.35, 0x4a3520, 0, 0, Math.PI / 2),
    BP(BOXG(0.09, 0.09, 1.7), -0.48, 0.72, -1.95, 0x6e4f30, -0.3), BP(BOXG(0.09, 0.09, 1.7), 0.48, 0.72, -1.95, 0x6e4f30, -0.3),
    BP(SPHG(0.95, 7), 0, 1.42, 0.25, 0xd8b36a, 0, 0, 0, 0.82, 0.55, 1.35) ]),
  scarecrow: mergeColored([
    BP(CYLG(0.06, 0.07, 2.6, 6), 0, 1.3, 0, 0x6e4f30), BP(BOXG(1.9, 0.09, 0.09), 0, 1.95, 0, 0x6e4f30),
    BP(CYLG(0.17, 0.36, 1.1, 7), 0, 1.5, 0, 0xd87030), BP(SPHG(0.24, 7), 0, 2.32, 0, 0xd8b36a),
    BP(CYLG(0.34, 0.34, 0.05, 9), 0, 2.52, 0, 0xb08d3f), BP(new THREE.ConeGeometry(0.26, 0.34, 8), 0, 2.7, 0, 0xb08d3f) ]),
  church: mergeColored([ // small village church: nave, slate roof, tower + spire
    BP(BOXG(2.8, 2.2, 4.6), 0, 1.1, 0.4, 0xe2dcc8), BP(prismGeo(3.2, 1.1, 5.0), 0, 2.2, 0.4, 0x4a4f5a),
    BP(BOXG(1.3, 4.4, 1.3), 0, 2.2, -1.9, 0xe2dcc8), BP(new THREE.ConeGeometry(1.05, 1.8, 4), 0, 5.3, -1.9, 0x3a3f47, 0, Math.PI / 4, 0),
    BP(BOXG(0.5, 0.8, 0.06), 0, 2.9, -2.57, 0xffd98a), BP(BOXG(0.62, 1.2, 0.06), 0, 0.6, -1.92, 0x4a3520) ]),
  windmill: mergeColored([ // stone tower windmill, static sails
    BP(CYLG(0.55, 0.98, 5.6, 8), 0, 2.8, 0, 0x9a8f80), BP(new THREE.ConeGeometry(0.98, 1.1, 8), 0, 6.15, 0, 0x6e4a2f),
    BP(SPHG(0.3, 7), 0, 5.3, -0.8, 0x4a3520),
    BP(new THREE.BoxGeometry(0.34, 2.5, 0.07).translate(0, 1.35, 0), 0, 5.3, -0.95, 0xd8cdb4, 0, 0, 0.4), BP(new THREE.BoxGeometry(0.34, 2.5, 0.07).translate(0, 1.35, 0), 0, 5.3, -0.95, 0xd8cdb4, 0, 0, 0.4 + Math.PI / 2),
    BP(new THREE.BoxGeometry(0.34, 2.5, 0.07).translate(0, 1.35, 0), 0, 5.3, -0.95, 0xd8cdb4, 0, 0, 0.4 + Math.PI), BP(new THREE.BoxGeometry(0.34, 2.5, 0.07).translate(0, 1.35, 0), 0, 5.3, -0.95, 0xd8cdb4, 0, 0, 0.4 + 3 * Math.PI / 2) ]),
  logfall: mergeColored([ BP(CYLG(0.34, 0.42, 4.4, 8), 0, 0.38, 0, 0x6e4f30, 0, 0, Math.PI / 2), BP(CYLG(0.07, 0.1, 1.1, 6), 1.2, 0.85, 0.15, 0x5e3d24, 0, 0, -0.7) ]),
  stump: mergeColored([ BP(CYLG(0.62, 0.74, 0.75, 9), 0, 0.37, 0, 0x7a5636), BP(CYLG(0.58, 0.58, 0.08, 9), 0, 0.78, 0, 0xc9a876) ]),
  signpost: mergeColored([ BP(BOXG(0.16, 2.4, 0.16), 0, 1.2, 0, 0x6e4f30), BP(BOXG(1.5, 0.42, 0.07), 0.55, 2.0, 0, 0x8a6238), BP(BOXG(1.3, 0.42, 0.07), -0.45, 1.55, 0, 0x8a6238) ]),
  laybysign: mergeColored([ BP(BOXG(0.15, 2.3, 0.15), 0, 1.15, 0, 0x5a6068), BP(BOXG(1.6, 0.62, 0.07), 0.45, 2.0, 0, 0x2a6ad2), BP(BOXG(1.6, 0.18, 0.08), 0.45, 2.0, 0, 0xf0f4f8) ]),
  signhairpin: mergeColored([ BP(BOXG(0.14, 2.3, 0.14), 0, 1.15, 0, 0x5a6068), BP(BOXG(0.95, 0.95, 0.07), 0, 2.3, 0, 0xffd75e, 0, 0, Math.PI / 4) ]),
  campfire: mergeColored([ // stone ring + teepee logs + flame cones
    BP(SPHG(0.24, 6), 0.72, 0.16, 0, 0x8a8f98), BP(SPHG(0.24, 6), 0.36, 0.16, 0.62, 0x84898f), BP(SPHG(0.24, 6), -0.36, 0.16, 0.62, 0x8a8f98), BP(SPHG(0.24, 6), -0.72, 0.16, 0, 0x84898f), BP(SPHG(0.24, 6), -0.36, 0.16, -0.62, 0x8a8f98), BP(SPHG(0.24, 6), 0.36, 0.16, -0.62, 0x84898f),
    BP(CYLG(0.07, 0.09, 1.5, 6), 0.3, 0.55, 0.1, 0x5e3d24, 0.5, 0, -0.4), BP(CYLG(0.07, 0.09, 1.5, 6), -0.3, 0.55, -0.1, 0x5e3d24, -0.5, 0, 0.4),
    BP(new THREE.ConeGeometry(0.34, 0.95, 7), 0, 0.8, 0, 0xff8c1a), BP(new THREE.ConeGeometry(0.2, 0.6, 7), 0, 0.72, 0, 0xffd75e) ]),
  mushroom: mergeColored([
    BP(CYLG(0.09, 0.13, 0.4, 7), 0, 0.2, 0, 0xf0e6d2), BP(SPHG(0.3, 8), 0, 0.48, 0, 0xc23b2e, 0, 0, 0, 1, 0.55, 1),
    BP(CYLG(0.07, 0.1, 0.3, 7), 0.45, 0.15, 0.2, 0xf0e6d2), BP(SPHG(0.22, 8), 0.45, 0.36, 0.2, 0xc23b2e, 0, 0, 0, 1, 0.55, 1),
    BP(CYLG(0.06, 0.09, 0.26, 7), -0.4, 0.13, -0.15, 0xf0e6d2), BP(SPHG(0.18, 8), -0.4, 0.3, -0.15, 0xd87030, 0, 0, 0, 1, 0.55, 1) ]),
  birdpost: mergeColored([ BP(BOXG(0.14, 2.2, 0.14), 0, 1.1, 0, 0x6e4f30), BP(BOXG(1.6, 0.1, 0.1), 0, 2.15, 0, 0x6e4f30), BP(SPHG(0.3, 7), 0.4, 2.42, 0, 0x3a6ea8, 0, 0, 0, 1.25, 0.85, 0.85), BP(SPHG(0.16, 7), 0.68, 2.62, 0, 0x3a6ea8), BP(BOXG(0.12, 0.5, 0.3), 0.08, 2.3, 0, 0x2c3542, 0, 0, 0.6) ]),
  parrot: mergeColored([ BP(CYLG(0.09, 0.11, 2.6, 7), 0, 1.3, 0, 0x6e4f30), BP(SPHG(0.34, 8), 0, 2.85, 0, 0xe23b3b, 0, 0, 0, 0.85, 1.25, 0.85), BP(SPHG(0.19, 8), 0.1, 3.3, 0, 0x3ba7e2), BP(BOXG(0.14, 1.0, 0.05), -0.15, 2.15, 0, 0x2a9ebe, 0, 0, 0.35) ]),
  mesa: new THREE.CylinderGeometry(2.0, 4.4, 3.2, 7),
  bones: mergeColored([ // bleached ribcage + skull with horns
    BP(BOXG(1.5, 0.16, 0.24), 0, 0.55, 0, 0xe8e2d4),
    BP(new THREE.TorusGeometry(0.55, 0.05, 6, 10, Math.PI), -0.45, 0.3, 0, 0xe8e2d4, 0, Math.PI / 2, 0), BP(new THREE.TorusGeometry(0.55, 0.05, 6, 10, Math.PI), 0, 0.3, 0, 0xe8e2d4, 0, Math.PI / 2, 0), BP(new THREE.TorusGeometry(0.55, 0.05, 6, 10, Math.PI), 0.45, 0.3, 0, 0xe8e2d4, 0, Math.PI / 2, 0),
    BP(BOXG(0.55, 0.45, 0.75), 1.0, 0.38, 0, 0xe8e2d4), BP(CYLG(0.04, 0.07, 0.85, 6), 1.05, 0.62, 0.5, 0xe8e2d4, 0.9, 0, -0.5), BP(CYLG(0.04, 0.07, 0.85, 6), 1.05, 0.62, -0.5, 0xe8e2d4, -0.9, 0, -0.5) ]),
  barrel: mergeColored([ BP(CYLG(0.42, 0.42, 1.15, 10), 0, 0.58, 0, 0x9a5a34), BP(CYLG(0.4, 0.4, 0.09, 10), 0, 1.18, 0, 0x7a4526) ]),
  hoodoo: mergeColored([ BP(CYLG(0.9, 1.35, 1.6, 8), 0, 0.8, 0, 0xb07a52), BP(CYLG(0.65, 0.92, 1.4, 8), 0, 2.3, 0, 0xa06a46), BP(CYLG(0.42, 0.64, 1.2, 8), 0, 3.6, 0, 0xb07a52), BP(SPHG(0.55, 7), 0, 4.35, 0, 0x9a6242, 0, 0, 0, 1, 0.6, 1) ]),
  milestone: mergeColored([ BP(BOXG(0.5, 1.1, 0.28), 0, 0.55, 0, 0xd8d4c8), BP(BOXG(0.54, 0.22, 0.32), 0, 1.15, 0, 0xf0ece2) ]),
  oasis: mergeColored([ // pond ringed with grass + two leaning palms (all in one prop)
    BP(CYLG(1.7, 1.7, 0.1, 14), 0, 0.05, 0, 0x3a86b8), BP(new THREE.TorusGeometry(1.85, 0.32, 6, 14), 0, 0.12, 0, 0x3f9e4d, Math.PI / 2, 0, 0),
    BP(CYLG(0.09, 0.14, 2.6, 7), -1.7, 1.3, -0.5, 0x8a6a48, 0, 0, 0.18), BP(SPHG(1.1, 7), -2.05, 2.75, -0.5, 0x2fa84f, 0, 0, 0, 1.15, 0.42, 1.15),
    BP(CYLG(0.09, 0.14, 2.6, 7), 1.7, 1.3, 0.6, 0x8a6a48, 0, 0, -0.18), BP(SPHG(1.1, 7), 2.05, 2.75, 0.6, 0x2fa84f, 0, 0, 0, 1.15, 0.42, 1.15) ]),
  rail: mergeColored([ // guardrail segment: posts + two rails (cliff edge, aligned along road)
    BP(BOXG(0.14, 0.62, 0.14), 0, 0.31, -3.3, 0x6a7076), BP(BOXG(0.14, 0.62, 0.14), 0, 0.31, -1.1, 0x6a7076), BP(BOXG(0.14, 0.62, 0.14), 0, 0.31, 1.1, 0x6a7076), BP(BOXG(0.14, 0.62, 0.14), 0, 0.31, 3.3, 0x6a7076),
    BP(BOXG(0.09, 0.2, 7.6), 0, 0.55, 0, 0xb8c0c8), BP(BOXG(0.09, 0.16, 7.6), 0, 0.3, 0, 0x9aa4ae) ]),
  cable: makeCableGeo(0xd23b2e),
  skilift: makeCableGeo(0x2a6ad2),
  waterfall: mergeColored([ BP(BOXG(1.7, 6.5, 0.18), 0, 3.25, 0, 0x7fc4e8), BP(SPHG(1.1, 7), 0, 0.25, 0.3, 0xf2f8fa, 0, 0, 0, 1.3, 0.4, 0.8), BP(SPHG(0.9, 7), -1.5, 0.5, 0, 0x8a8f98), BP(SPHG(0.9, 7), 1.5, 0.5, 0, 0x84898f) ]),
  sheep: mergeColored([ BP(SPHG(0.62, 8), 0, 0.72, 0, 0xf0ece2, 0, 0, 0, 1.35, 0.95, 0.95), BP(BOXG(0.36, 0.38, 0.42), 0.95, 0.72, 0, 0x3a332c), BP(CYLG(0.06, 0.06, 0.5, 6), 0.45, 0.25, 0.28, 0x3a332c), BP(CYLG(0.06, 0.06, 0.5, 6), 0.45, 0.25, -0.28, 0x3a332c), BP(CYLG(0.06, 0.06, 0.5, 6), -0.45, 0.25, 0.28, 0x3a332c), BP(CYLG(0.06, 0.06, 0.5, 6), -0.45, 0.25, -0.28, 0x3a332c) ]),
  altitude: mergeColored([ BP(CYLG(0.85, 1.0, 0.35, 9), 0, 0.17, 0, 0x8a8f98), BP(CYLG(0.66, 0.82, 0.35, 9), 0, 0.52, 0, 0x84898f), BP(BOXG(0.5, 0.3, 0.5), 0, 0.85, 0, 0xf0ece2) ]),
  snowman: mergeColored([ BP(SPHG(0.85, 9), 0, 0.8, 0, 0xf4f8fa), BP(SPHG(0.6, 9), 0, 2.0, 0, 0xf4f8fa), BP(SPHG(0.42, 9), 0, 3.0, 0, 0xf4f8fa), BP(new THREE.ConeGeometry(0.11, 0.55, 7), 0, 3.05, -0.55, 0xff8c1a, -Math.PI / 2, 0, 0), BP(new THREE.TorusGeometry(0.4, 0.1, 6, 12), 0, 2.62, 0, 0xd23b2e, Math.PI / 2, 0, 0), BP(CYLG(0.04, 0.05, 1.1, 6), 0.75, 2.1, 0, 0x6e4f30, 0, 0, -0.8), BP(CYLG(0.04, 0.05, 1.1, 6), -0.75, 2.1, 0, 0x6e4f30, 0, 0, 0.8) ]),
  snowpole: mergeColored([ BP(CYLG(0.07, 0.09, 3.4, 7), 0, 1.7, 0, 0xff7a1a), BP(CYLG(0.1, 0.1, 0.3, 7), 0, 2.9, 0, 0xffffff), BP(SPHG(0.16, 7), 0, 3.5, 0, 0xffd75e) ]),
  pond: new THREE.CylinderGeometry(1.6, 1.6, 0.08, 14),
  rocksnow: mergeColored([ BP(new THREE.DodecahedronGeometry(1.5), 0, 1.2, 0, 0x8a8f98), BP(SPHG(1.35, 8), 0, 2.1, 0, 0xf4f8fa, 0, 0, 0, 1, 0.45, 1) ]),
  snowplow: mergeColored([ BP(BOXG(1.9, 1.0, 4.2), 0, 0.95, 0, 0xe8a33a), BP(BOXG(1.7, 0.95, 1.6), 0, 1.85, -0.9, 0xe8a33a), BP(BOXG(1.5, 0.7, 0.06), 0, 1.9, -1.72, 0x2c3542), BP(BOXG(2.6, 0.85, 0.18), 0, 0.55, -2.5, 0x5a6068, -0.25), BP(BOXG(0.3, 0.18, 0.3), 0, 2.45, -0.9, 0xff8c1a), BP(CYLG(0.42, 0.42, 0.3, 10), -0.95, 0.42, -1.4, 0x151515, 0, 0, Math.PI / 2), BP(CYLG(0.42, 0.42, 0.3, 10), 0.95, 0.42, -1.4, 0x151515, 0, 0, Math.PI / 2), BP(CYLG(0.42, 0.42, 0.3, 10), -0.95, 0.42, 1.4, 0x151515, 0, 0, Math.PI / 2), BP(CYLG(0.42, 0.42, 0.3, 10), 0.95, 0.42, 1.4, 0x151515, 0, 0, Math.PI / 2) ]),
  icicle: mergeColored([ BP(BOXG(1.6, 1.3, 1.2), 0, 0.65, 0, 0x8a8f98), BP(new THREE.ConeGeometry(0.16, 1.1, 6), -0.55, 0.75, -0.62, 0xd8ecf4, Math.PI, 0, 0), BP(new THREE.ConeGeometry(0.16, 1.3, 6), -0.18, 0.65, -0.62, 0xd8ecf4, Math.PI, 0, 0), BP(new THREE.ConeGeometry(0.16, 1.0, 6), 0.2, 0.8, -0.62, 0xd8ecf4, Math.PI, 0, 0), BP(new THREE.ConeGeometry(0.16, 1.2, 6), 0.58, 0.7, -0.62, 0xd8ecf4, Math.PI, 0, 0) ]),
  fencesnow: mergeColored([ BP(BOXG(0.14, 1.25, 0.14), 0, 0.62, -2.7, 0x7a6a58), BP(BOXG(0.14, 1.25, 0.14), 0, 0.62, -0.9, 0x7a6a58), BP(BOXG(0.14, 1.25, 0.14), 0, 0.62, 0.9, 0x7a6a58), BP(BOXG(0.14, 1.25, 0.14), 0, 0.62, 2.7, 0x7a6a58), BP(BOXG(0.08, 0.24, 5.8), 0, 0.95, 0, 0xe8eef2), BP(BOXG(0.08, 0.24, 5.8), 0, 0.55, 0, 0xe8eef2) ]),
  snowpile: mergeColored([ BP(SPHG(1.1, 8), 0, 0.5, 0, 0xf4f8fa, 0, 0, 0, 1.2, 0.6, 1.2), BP(SPHG(0.8, 8), 1.1, 0.4, 0.4, 0xeef4f8, 0, 0, 0, 1.1, 0.55, 1.1), BP(SPHG(0.7, 8), -1.0, 0.35, -0.3, 0xf4f8fa, 0, 0, 0, 1.1, 0.5, 1.1) ]),
  banana: mergeColored([ BP(CYLG(0.16, 0.23, 2.2, 7), 0, 1.1, 0, 0x5a9e4d),
    BP(SPHG(1.1, 7), 0.9, 2.7, 0, 0x2fa84f, 0, 0, -0.5, 1.5, 0.26, 0.65), BP(SPHG(1.1, 7), -0.9, 2.7, 0, 0x2fa84f, 0, 0, 0.5, 1.5, 0.26, 0.65),
    BP(SPHG(1.1, 7), 0, 2.9, 0.9, 0x36b455, 0, 0, 0, 0.65, 0.26, 1.5), BP(SPHG(1.1, 7), 0, 2.9, -0.9, 0x36b455, 0, 0, 0, 0.65, 0.26, 1.5) ]),
  bamboo: mergeColored([ // tight cluster of tall green canes with leafy tops
    BP(CYLG(0.07, 0.09, 4.6, 6), 0, 2.3, 0, 0x3f9e4d), BP(CYLG(0.07, 0.09, 4.3, 6), 0.35, 2.15, 0.2, 0x54b45e), BP(CYLG(0.07, 0.09, 4.9, 6), -0.3, 2.45, -0.15, 0x3f9e4d), BP(CYLG(0.07, 0.09, 4.1, 6), 0.15, 2.05, -0.35, 0x54b45e),
    BP(SPHG(0.85, 7), 0, 4.7, 0, 0x2fa84f, 0, 0, 0, 1.2, 0.5, 1.2), BP(SPHG(0.7, 7), 0.35, 4.4, 0.2, 0x36b455, 0, 0, 0, 1.1, 0.45, 1.1) ]),
  flowerbush: mergeColored([ BP(SPHG(1.3, 8), 0, 0.85, 0, 0x2e8f46, 0, 0, 0, 1.15, 0.75, 1.15),
    BP(SPHG(0.2, 6), -0.9, 1.5, 0.4, 0xff5f8f), BP(SPHG(0.2, 6), 0.7, 1.6, -0.5, 0xffd75e), BP(SPHG(0.2, 6), 0.2, 1.75, 0.7, 0xffffff), BP(SPHG(0.2, 6), -0.4, 1.35, -0.8, 0xff8c6a), BP(SPHG(0.2, 6), 1.1, 1.25, 0.5, 0xff5f8f), BP(SPHG(0.2, 6), -1.1, 1.15, -0.3, 0xffd75e) ]),
  torch: mergeColored([ BP(CYLG(0.07, 0.09, 2.2, 7), 0, 1.1, 0, 0x6e4f30), BP(CYLG(0.16, 0.2, 0.5, 7), 0, 2.15, 0, 0x4a3520), BP(new THREE.ConeGeometry(0.26, 0.85, 7), 0, 2.8, 0, 0xffa02a) ]),
  hammock: mergeColored([ BP(CYLG(0.09, 0.11, 2.3, 7), -1.7, 1.15, 0, 0x6e4f30), BP(CYLG(0.09, 0.11, 2.3, 7), 1.7, 1.15, 0, 0x6e4f30),
    BP(BOXG(1.8, 0.07, 1.0), -0.85, 1.28, 0, 0x2a9ebe, 0, 0, 0.3), BP(BOXG(1.8, 0.07, 1.0), 0.85, 1.28, 0, 0x2a9ebe, 0, 0, -0.3) ]),
  surfboard: mergeColored([ BP(BOXG(0.62, 2.3, 0.09), 0, 1.15, 0, 0xff5f8f, 0, 0, 0.3), BP(BOXG(0.2, 2.32, 0.1), 0.06, 1.15, 0.01, 0xffffff, 0, 0, 0.3) ]),
  coconuts: mergeColored([ BP(SPHG(0.3, 7), 0, 0.3, 0, 0x6e4f30), BP(SPHG(0.3, 7), 0.55, 0.3, 0.25, 0x7a5636), BP(SPHG(0.3, 7), -0.45, 0.3, 0.35, 0x6e4f30), BP(SPHG(0.3, 7), 0.25, 0.3, -0.45, 0x7a5636), BP(SPHG(0.3, 7), -0.2, 0.3, -0.5, 0x6e4f30), BP(SPHG(0.3, 7), 0.15, 0.82, 0.05, 0x86643c) ]),
  boardwalk: mergeColored([ // plank walkway along the verge (aligned)
    BP(BOXG(2.4, 0.12, 0.85), 0, 0.14, -2.5, 0x9a7a54), BP(BOXG(2.4, 0.12, 0.85), 0, 0.14, -1.5, 0xa8885f), BP(BOXG(2.4, 0.12, 0.85), 0, 0.14, -0.5, 0x9a7a54),
    BP(BOXG(2.4, 0.12, 0.85), 0, 0.14, 0.5, 0xa8885f), BP(BOXG(2.4, 0.12, 0.85), 0, 0.14, 1.5, 0x9a7a54), BP(BOXG(2.4, 0.12, 0.85), 0, 0.14, 2.5, 0xa8885f),
    BP(BOXG(0.18, 0.1, 5.6), -1.0, 0.05, 0, 0x7a5f3e), BP(BOXG(0.18, 0.1, 5.6), 1.0, 0.05, 0, 0x7a5f3e) ]),
  fruittree: mergeColored([ BP(CYLG(0.16, 0.24, 2.4, 7), 0, 1.2, 0, 0x6e4f30), BP(SPHG(1.25, 8), 0, 3.1, 0, 0x2e8f46),
    BP(SPHG(0.14, 6), 0.8, 3.6, 0.5, 0xff8c1a), BP(SPHG(0.14, 6), -0.9, 3.3, -0.4, 0xff8c1a), BP(SPHG(0.14, 6), 0.1, 4.1, -0.7, 0xffa02a), BP(SPHG(0.14, 6), -0.3, 3.0, 1.0, 0xff8c1a), BP(SPHG(0.14, 6), 1.05, 2.9, -0.5, 0xffa02a) ]),
  lantern: mergeColored([ BP(BOXG(0.7, 0.25, 0.7), 0, 0.12, 0, 0x8a8f98), BP(BOXG(0.32, 0.9, 0.32), 0, 0.7, 0, 0x84898f), BP(BOXG(0.55, 0.5, 0.55), 0, 1.4, 0, 0xffd98a), BP(new THREE.ConeGeometry(0.65, 0.45, 4), 0, 1.88, 0, 0x6a7076, 0, Math.PI / 4, 0) ]),
  tank: mergeColored([ BP(BOXG(1.6, 2.2, 1.6), 0, 1.1, 0, 0x8a8f98), BP(CYLG(0.95, 0.95, 1.7, 10), 0, 3.05, 0, 0x9a7048), BP(new THREE.ConeGeometry(1.15, 0.8, 10), 0, 4.3, 0, 0x4a5058) ]),
  billboard: mergeColored([ BP(BOXG(0.25, 3.4, 0.25), -1.8, 1.7, 0, 0x4a5058), BP(BOXG(0.25, 3.4, 0.25), 1.8, 1.7, 0, 0x4a5058), BP(BOXG(7.5, 2.6, 0.18), 0, 4.6, 0, 0xf5f2e8), BP(BOXG(7.5, 0.8, 0.2), 0, 3.95, 0, 0xff5f8f) ]),
  traffic: mergeColored([ BP(CYLG(0.09, 0.11, 4.6, 7), 0, 2.3, 0, 0x3a3f47), BP(BOXG(2.2, 0.14, 0.14), -0.9, 4.5, 0, 0x3a3f47), BP(BOXG(0.42, 1.15, 0.3), -1.9, 3.9, 0, 0x14181f), BP(BOXG(0.3, 0.3, 0.06), -1.9, 4.3, -0.18, 0xff3b30), BP(BOXG(0.3, 0.3, 0.06), -1.9, 3.9, -0.18, 0xffd75e), BP(BOXG(0.3, 0.3, 0.06), -1.9, 3.5, -0.18, 0x3ddc68) ]),
  busstop: mergeColored([ BP(BOXG(0.14, 2.5, 0.14), -1.5, 1.25, 0, 0x3a6ea8), BP(BOXG(0.14, 2.5, 0.14), 1.5, 1.25, 0, 0x3a6ea8), BP(BOXG(3.4, 0.12, 1.5), 0, 2.55, 0, 0x3a6ea8), BP(BOXG(2.6, 0.12, 0.55), 0, 0.75, 0.3, 0x8a6238), BP(BOXG(0.5, 0.7, 0.05), 1.9, 2.2, 0, 0xffd75e) ]),
  parkedRed: makeParkedGeo(0xb03a30, false),
  parkedBlue: makeParkedGeo(0x2a5a9e, false),
  parkedGlow: makeParkedGeo(0x2a4a8f, true),
  hydrant: mergeColored([ BP(CYLG(0.22, 0.26, 0.85, 9), 0, 0.42, 0, 0xd23b2e), BP(SPHG(0.24, 8), 0, 0.9, 0, 0xd23b2e), BP(CYLG(0.09, 0.09, 0.5, 7), 0, 0.55, 0, 0xffd75e, 0, 0, Math.PI / 2) ]),
  tcone: mergeColored([ BP(BOXG(0.85, 0.1, 0.85), 0, 0.05, 0, 0xd8541a), BP(new THREE.ConeGeometry(0.42, 1.15, 10), 0, 0.65, 0, 0xff6a1a), BP(CYLG(0.27, 0.34, 0.3, 10), 0, 0.8, 0, 0xf5f5f5) ]),
  barrier: mergeColored([ BP(BOXG(0.12, 1.0, 0.5), -1.3, 0.5, 0, 0x6a7076), BP(BOXG(0.12, 1.0, 0.5), 1.3, 0.5, 0, 0x6a7076), BP(BOXG(1.15, 0.32, 0.08), -1.2, 1.05, 0, 0xff6a1a), BP(BOXG(1.15, 0.32, 0.08), 0, 1.05, 0, 0xf5f5f5), BP(BOXG(1.15, 0.32, 0.08), 1.2, 1.05, 0, 0xff6a1a) ]),
  banner: mergeColored([ BP(CYLG(0.06, 0.08, 4.6, 7), 0, 2.3, 0, 0x3a3f47), BP(BOXG(0.08, 2.6, 1.1), 0.5, 3.1, 0, 0xff5f8f), BP(BOXG(0.09, 0.5, 1.1), 0.5, 4.15, 0, 0xffd75e) ]),
  skyline: mergeColored([ BP(BOXG(6, 15, 6), -7, 7.5, 0, 0x39414e), BP(BOXG(5, 21, 5), 0, 10.5, 2, 0x333c48), BP(BOXG(6.5, 12, 6), 7, 6, -1, 0x39414e) ]),
  planter: mergeColored([ BP(BOXG(1.9, 0.7, 1.9), 0, 0.35, 0, 0x9aa0a8), BP(BOXG(1.7, 0.15, 1.7), 0, 0.75, 0, 0x5e4630), BP(CYLG(0.12, 0.18, 1.8, 7), 0, 1.6, 0, 0x6e4f30), BP(SPHG(1.15, 8), 0, 3.1, 0, 0x2fa84f) ]),
  antenna: mergeColored([ BP(CYLG(0.05, 0.09, 4.6, 6), 0, 2.3, 0, 0x8a8f98), BP(BOXG(1.5, 0.08, 0.08), 0, 3.6, 0, 0x8a8f98), BP(BOXG(1.0, 0.08, 0.08), 0, 4.2, 0, 0x8a8f98), BP(SPHG(0.17, 7), 0, 4.75, 0, 0xff3b30) ]),
  vending: mergeColored([ BP(BOXG(1.3, 2.2, 0.8), 0, 1.1, 0, 0x00c8e8), BP(BOXG(1.0, 1.4, 0.06), 0, 1.3, -0.42, 0xeafcff), BP(BOXG(1.3, 0.25, 0.8), 0, 0.12, 0, 0x14202c) ]),
  booth: mergeColored([ // lit phone booth: corner posts, glowing panels, cap
    BP(BOXG(0.12, 2.4, 0.12), -0.55, 1.2, -0.55, 0x2a6ad2), BP(BOXG(0.12, 2.4, 0.12), 0.55, 1.2, -0.55, 0x2a6ad2), BP(BOXG(0.12, 2.4, 0.12), -0.55, 1.2, 0.55, 0x2a6ad2), BP(BOXG(0.12, 2.4, 0.12), 0.55, 1.2, 0.55, 0x2a6ad2),
    BP(BOXG(1.2, 1.9, 0.05), 0, 1.25, -0.56, 0xbfefff), BP(BOXG(1.2, 1.9, 0.05), 0, 1.25, 0.56, 0xbfefff), BP(BOXG(0.05, 1.9, 1.2), -0.56, 1.25, 0, 0xbfefff), BP(BOXG(0.05, 1.9, 1.2), 0.56, 1.25, 0, 0xbfefff),
    BP(BOXG(1.5, 0.18, 1.5), 0, 2.5, 0, 0x2a6ad2) ]),
  beam: (() => { const g = new THREE.ConeGeometry(2.2, 7, 12, 1, true); g.rotateX(Math.PI); g.translate(0, 3.5, 0); g.rotateZ(0.45); return g; })(), // searchlight beam, narrow at base widening up, tilted
  steam: (() => { const g = new THREE.ConeGeometry(1.1, 3.2, 10, 1, true); g.translate(0, 1.6, 0); return g; })(),
  fuelCan: mergeColored([ // classic jerry can: red body, X ribs front/back, carry handle, angled spout with yellow cap (FUEL label planes added in buildFuelMeshesOnce)
    BP(BOXG(1.15, 1.5, 0.62), 0, 0.75, 0, 0xd23b2e),
    BP(BOXG(0.95, 0.22, 0.66), 0, 0.32, 0, 0xb02e22), BP(BOXG(1.02, 0.16, 0.64), 0, 1.42, 0, 0xb02e22),
    BP(BOXG(0.95, 0.12, 0.1), 0, 0.8, -0.33, 0xb02e22, 0, 0, 0.7), BP(BOXG(0.95, 0.12, 0.1), 0, 0.8, -0.33, 0xb02e22, 0, 0, -0.7),
    BP(BOXG(0.95, 0.12, 0.1), 0, 0.8, 0.33, 0xb02e22, 0, 0, 0.7), BP(BOXG(0.95, 0.12, 0.1), 0, 0.8, 0.33, 0xb02e22, 0, 0, -0.7),
    BP(CYLG(0.09, 0.09, 0.85, 8), 0, 1.68, 0, 0x8a2a20, 0, 0, Math.PI / 2),
    BP(BOXG(0.1, 0.28, 0.5), -0.38, 1.56, 0, 0x8a2a20), BP(BOXG(0.1, 0.28, 0.5), 0.38, 1.56, 0, 0x8a2a20),
    BP(CYLG(0.11, 0.13, 0.4, 8), 0.52, 1.58, 0, 0x8a2a20, 0, 0, -0.6), BP(CYLG(0.16, 0.16, 0.18, 8), 0.66, 1.74, 0, 0xffd75e, 0, 0, -0.6) ]),
  rock: new THREE.DodecahedronGeometry(1.5),
  cyl: new THREE.CylinderGeometry(0.38, 0.55, 3.2, 7),
  capsule: new THREE.CapsuleGeometry(0.38, 2.2, 4, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1.5, 10, 8)
};
const PROP_LIB = {
  tree:        { geo: 'pine', mat: std(0x2fa84f, { flatShading: true }), kind: 'pine' },
  treeDark:    { geo: 'pine', mat: std(0x1e6b34, { flatShading: true }), kind: 'pine' },
  treeWhite:   { geo: 'pine', mat: std(0xeef6fa, { flatShading: true }), kind: 'pine' },
  mountain:    { geo: 'peak', mat: std(0x7d8aa0, { flatShading: true }), kind: 'mountain' },
  mountainSnow:{ geo: 'peak', mat: std(0xdfe9f2, { flatShading: true }), kind: 'mountain' },
  rock:        { geo: 'rock', mat: std(0x8a8f98, { flatShading: true }), kind: 'rock' },
  sandRock:    { geo: 'rock', mat: std(0xc9a06a, { flatShading: true }), kind: 'rock' },
  cactus:      { geo: 'capsule', mat: std(0x3d9963), kind: 'cyl' },
  bush:        { geo: 'sphere', mat: std(0x3fae5a), kind: 'bush' },
  building:    { geo: 'box',  mat: buildingMat1, kind: 'building' },
  building2:   { geo: 'box',  mat: buildingMat2, kind: 'building' },
  neonCyan:    { geo: 'box',  mat: std(0x173a44, { emissive: 0x00d4ff, emissiveIntensity: 1.4 }), kind: 'neon' },
  neonPink:    { geo: 'box',  mat: std(0x3a1730, { emissive: 0xff4fd8, emissiveIntensity: 1.4 }), kind: 'neon' },
  neonYellow:  { geo: 'box',  mat: std(0x3a3017, { emissive: 0xffd75e, emissiveIntensity: 1.1 }), kind: 'neon' },
  lamp:        { geo: 'lamp', mat: std(0x3a3f47, { emissive: 0xffc978, emissiveIntensity: 0.85 }), kind: 'lamp' }, // street lamp (glowing lathe pole+head, city layout)
  fence:       { geo: 'box',  mat: std(0x8a6238), kind: 'fence' }, // village fence rail segment, aligned along the road
  hay:         { geo: 'sphere', mat: std(0xd8b36a), kind: 'hay' }, // round hay bale in village fields
  warn:        { geo: 'box',  mat: std(0x3a2410, { emissive: 0xff8c1a, emissiveIntensity: 1.3 }), kind: 'warn' }, // orange cliff-edge warning post (mountain layout)
  house:       { geo: 'house', mat: mergedMat, kind: 'house' }, // wooden village house / chalet
  houseSnow:   { geo: 'houseSnow', mat: mergedMat, kind: 'house' }, // snow cabin (white roof)
  hut:         { geo: 'hut', mat: mergedMat, kind: 'hut' }, // tropical/desert hut
  palm:        { geo: 'palm', mat: mergedMat, kind: 'palm' }, // palm tree (tropical)
  // ---- per-world detail props (kind = scale group in placeProp: big / med / small / special) ----
  barn:        { geo: 'barn', mat: mergedMat, kind: 'big' },
  shack:       { geo: 'shack', mat: mergedMat, kind: 'house' },
  cabinLit:    { geo: 'cabinLit', mat: glowMergedMat, kind: 'house' },
  adobe:       { geo: 'adobe', mat: mergedMat, kind: 'hut' },
  flower:      { geo: 'flower', mat: mergedMat, kind: 'small' },
  garden:      { geo: 'garden', mat: mergedMat, kind: 'med' },
  well:        { geo: 'well', mat: mergedMat, kind: 'med' },
  stonewall:   { geo: 'stonewall', mat: mergedMat, kind: 'med' },
  logpile:     { geo: 'logpile', mat: mergedMat, kind: 'med' },
  cart:        { geo: 'cart', mat: mergedMat, kind: 'med' },
  scarecrow:   { geo: 'scarecrow', mat: mergedMat, kind: 'med' },
  church:      { geo: 'church', mat: mergedMat, kind: 'big' },
  windmill:    { geo: 'windmill', mat: mergedMat, kind: 'big' },
  logfall:     { geo: 'logfall', mat: mergedMat, kind: 'med' },
  stump:       { geo: 'stump', mat: mergedMat, kind: 'med' },
  signpost:    { geo: 'signpost', mat: mergedMat, kind: 'med' },
  laybysign:   { geo: 'laybysign', mat: mergedMat, kind: 'med' },
  signhairpin: { geo: 'signhairpin', mat: mergedMat, kind: 'med' },
  campfire:    { geo: 'campfire', mat: mergedMat, kind: 'med' },
  mushroom:    { geo: 'mushroom', mat: mergedMat, kind: 'small' },
  birdpost:    { geo: 'birdpost', mat: mergedMat, kind: 'med' },
  parrot:      { geo: 'parrot', mat: mergedMat, kind: 'med' },
  dune:        { geo: 'sphere', mat: std(0xd8b878, { flatShading: true }), kind: 'dune' },
  mesa:        { geo: 'mesa', mat: std(0xb07a52, { flatShading: true }), kind: 'mesa' },
  deadbush:    { geo: 'sphere', mat: std(0x8a7355, { flatShading: true }), kind: 'bush' },
  bones:       { geo: 'bones', mat: mergedMat, kind: 'med' },
  barrel:      { geo: 'barrel', mat: mergedMat, kind: 'small' },
  hoodoo:      { geo: 'hoodoo', mat: mergedMat, kind: 'med' },
  driftSand:   { geo: 'sphere', mat: std(0xe0c088), kind: 'drift' },
  driftSnow:   { geo: 'sphere', mat: std(0xf4f8fa), kind: 'drift' },
  milestone:   { geo: 'milestone', mat: mergedMat, kind: 'small' },
  oasis:       { geo: 'oasis', mat: mergedMat, kind: 'med' },
  fenceOld:    { geo: 'box', mat: std(0x9a938a), kind: 'fence' },
  fenceSnow:   { geo: 'fencesnow', mat: mergedMat, kind: 'med' },
  rail:        { geo: 'rail', mat: mergedMat, kind: 'rail' },
  cable:       { geo: 'cable', mat: mergedMat, kind: 'big' },
  skilift:     { geo: 'skilift', mat: mergedMat, kind: 'big' },
  waterfall:   { geo: 'waterfall', mat: mergedMat, kind: 'med' },
  sheep:       { geo: 'sheep', mat: mergedMat, kind: 'med' },
  altitude:    { geo: 'altitude', mat: mergedMat, kind: 'small' },
  snowman:     { geo: 'snowman', mat: mergedMat, kind: 'med' },
  snowpole:    { geo: 'snowpole', mat: mergedMat, kind: 'small' },
  pond:        { geo: 'pond', mat: waterMat, kind: 'pond' },
  pondNeon:    { geo: 'pond', mat: new THREE.MeshBasicMaterial({ color: 0x1a5a7a, transparent: true, opacity: 0.75 }), kind: 'pond' },
  rocksnow:    { geo: 'rocksnow', mat: mergedMat, kind: 'med' },
  snowplow:    { geo: 'snowplow', mat: mergedMat, kind: 'med' },
  icicle:      { geo: 'icicle', mat: mergedMat, kind: 'med' },
  snowpile:    { geo: 'snowpile', mat: mergedMat, kind: 'med' },
  banana:      { geo: 'banana', mat: mergedMat, kind: 'palm' },
  bamboo:      { geo: 'bamboo', mat: mergedMat, kind: 'med' },
  flowerbush:  { geo: 'flowerbush', mat: mergedMat, kind: 'small' },
  torch:       { geo: 'torch', mat: glowMergedMat, kind: 'small' },
  hammock:     { geo: 'hammock', mat: mergedMat, kind: 'med' },
  surfboard:   { geo: 'surfboard', mat: mergedMat, kind: 'med' },
  coconuts:    { geo: 'coconuts', mat: mergedMat, kind: 'small' },
  boardwalk:   { geo: 'boardwalk', mat: mergedMat, kind: 'boardwalk' },
  fruittree:   { geo: 'fruittree', mat: mergedMat, kind: 'med' },
  lantern:     { geo: 'lantern', mat: mergedMat, kind: 'small' },
  tank:        { geo: 'tank', mat: mergedMat, kind: 'big' },
  billboard:   { geo: 'billboard', mat: glowMergedMat, kind: 'big' },
  traffic:     { geo: 'traffic', mat: glowMergedMat, kind: 'med' },
  busstop:     { geo: 'busstop', mat: mergedMat, kind: 'med' },
  parkedRed:   { geo: 'parkedRed', mat: mergedMat, kind: 'med' },
  parkedBlue:  { geo: 'parkedBlue', mat: mergedMat, kind: 'med' },
  parkedGlow:  { geo: 'parkedGlow', mat: glowMergedMat, kind: 'med' },
  hydrant:     { geo: 'hydrant', mat: mergedMat, kind: 'small' },
  tcone:       { geo: 'tcone', mat: mergedMat, kind: 'small' },
  barrier:     { geo: 'barrier', mat: mergedMat, kind: 'med' },
  banner:      { geo: 'banner', mat: glowMergedMat, kind: 'med' },
  skyline:     { geo: 'skyline', mat: mergedMat, kind: 'big' },
  planter:     { geo: 'planter', mat: mergedMat, kind: 'med' },
  antenna:     { geo: 'antenna', mat: glowMergedMat, kind: 'med' },
  vending:     { geo: 'vending', mat: glowMergedMat, kind: 'med' },
  booth:       { geo: 'booth', mat: glowMergedMat, kind: 'med' },
  beam:        { geo: 'beam', mat: new THREE.MeshBasicMaterial({ color: 0x66d9ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), kind: 'beam' },
  steam:       { geo: 'steam', mat: new THREE.MeshBasicMaterial({ color: 0xe8f2f8, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }), kind: 'steam' }
};

// ---------- HD environment props (baked from the Blender rebuild; data in props-hd-data.js) ----------
// Geometry swap with baked vertex colors: each prop keeps its kind, placement, scale and clearance rules.
if (window.PROPS_HD) {
  const hdGeoMatching = (data, refGeo) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(data.nrm, 3));
    if (data.col) g.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
    g.setIndex(data.idx);
    refGeo.computeBoundingBox();
    const ref = refGeo.boundingBox;
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const minY = bb.min.y, h = bb.max.y - bb.min.y;
    const k = (ref.max.y - ref.min.y) / Math.max(0.001, h);
    g.scale(k, k, k);
    g.translate(0, ref.min.y - minY * k, 0); // same base and height as the geometry it replaces
    g.computeBoundingBox();
    return g;
  };
  const hdMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.05 });
  const keepMat = { neonCyan: 1, neonPink: 1, neonYellow: 1 }; // emissive signs keep their glow material
  let swapped = 0;
  Object.keys(window.PROPS_HD).forEach((key) => {
    const e = PROP_LIB[key];
    if (!e || !GEO[e.geo]) return;
    GEO['hd_' + key] = hdGeoMatching(window.PROPS_HD[key], GEO[e.geo]);
    e.geo = 'hd_' + key;
    if (!keepMat[key]) e.mat = hdMat;
    swapped++;
  });
  console.log('[HD] swapped prop types:', swapped);
  // free the replaced environment geometry: nothing references it anymore (PROP_LIB + the few static GEO.* uses keep theirs)
  const keepGeo = new Set(Object.values(PROP_LIB).map((e) => e.geo));
  ['barn', 'body', 'fuelCan', 'house', 'pine', 'wheels', 'windmill'].forEach((k) => keepGeo.add(k));
  let freed = 0;
  Object.keys(GEO).forEach((k) => {
    if (keepGeo.has(k)) return;
    if (GEO[k] && GEO[k].dispose) GEO[k].dispose();
    delete GEO[k];
    freed++;
  });
  console.log('[HD] freed old geometries:', freed);
}

function placeProp(mesh, key, dist, side, lateral, rng, align, scaleMul) {
  const e = PROP_LIB[key];
  mesh.geometry = GEO[e.geo];
  mesh.material = e.mat;
  // ground height is resolved after lateral is known (hillside props must sit ON the slope, not float at road level)
  let yOff = 1;
  let radius = 1.5; // footprint radius: prop is pushed out so it never overlaps the road
  let clear = 4.9; // extra clearance beyond the footprint: guarantees the nearest facade/extent is >= ROAD_HALF+4.9 = 17.4, beyond the car's max edge (14.9 clamp + ~1.9 half-width = 16.8) - the car can NEVER clip inside a prop and vanish into it (edge-hugging props override below)
  // Sizes are balanced against the car (~7.1u long, ~2.2u tall at CAR_SCALE 1.55; 1 unit ≈ 0.74m at car scale):
  // trees 9–19u tall (real 7–14m), lamps ~7.5u (5.5m), buildings 12–32u (3–8 storeys), peaks 35–95u on the horizon.
  if (e.kind === 'pine') { const s = (1.9 + rng() * 1.4) * (scaleMul || 1); mesh.scale.set(s, s * (0.95 + rng() * 0.5), s); yOff = 0; radius = 1.05 * s; } // Forest passes scaleMul 1.35: bigger trees
  else if (e.kind === 'cone') { const s = 0.9 + rng() * 0.9; mesh.scale.set(s, s, s); yOff = 2.2 * s; radius = 1.7 * s; }
  else if (e.kind === 'mountain') { const s = 7 + rng() * 9; mesh.scale.set(s, s * (0.8 + rng() * 0.5), s); yOff = 0; radius = 4.6 * mesh.scale.x; } // huge faceted peaks (lathe base at y=0); clearance pushes them far out on the horizon
  else if (e.kind === 'rock') { const s = 1.1 + rng() * 1.9; mesh.scale.set(s, s * 0.8, s); yOff = 1.05 * s; radius = 1.5 * s; }
  else if (e.kind === 'cyl') { const s = 1.8 + rng() * 1.3; mesh.scale.set(s, s, s); yOff = 1.45 * s; radius = 0.55 * s; } // desert cacti tower like real saguaros
  else if (e.kind === 'bush') { mesh.scale.set(1.1 + rng() * 0.7, 0.45, 1.1 + rng() * 0.7); yOff = 0.6; radius = 1.5 * mesh.scale.x; }
  else if (e.kind === 'building') { const sy = 16 + rng() * 26; mesh.scale.set(8 + rng() * 5, sy, 14 + rng() * 8); yOff = sy / 2; radius = (align ? mesh.scale.x : Math.max(mesh.scale.x, mesh.scale.z)) / 2; clear = align ? 4.8 : 4.9; } // big city blocks: depth 8–13 (clearance uses depth when aligned), frontage 14–22 so facades overlap into a CONNECTED wall; 16–42u towers vs the ~2u-tall car; facade stays >=17.3 from centre, beyond the car's 16.8 max edge
  else if (e.kind === 'lamp') { const s = 2.0 + rng() * 0.5; mesh.scale.set(s, s, s); yOff = 0; radius = 0.22 * s; clear = 3.4; } // pole sits at >=18.3 out (layout lateral), clear of the car's 16.8 edge
  else if (e.kind === 'fence') { mesh.scale.set(0.18, 1.25, 7 + rng() * 4); yOff = 0.62; radius = 0.25; clear = 2.6; } // long axis along local Z = along the road when aligned
  else if (e.kind === 'hay') { mesh.scale.set(1.2 + rng() * 0.5, 0.78, 1.2 + rng() * 0.5); yOff = 0.95; radius = 1.4; }
  else if (e.kind === 'warn') { mesh.scale.set(0.5, 1.9, 0.5); yOff = 0.95; radius = 0.3; clear = 1.1; } // cliff-edge post sits right at the edge line
  else if (e.kind === 'house') { const s = 2.2 + rng() * 1.0; mesh.scale.set(s, s, s); yOff = 0; radius = (align ? 1.3 : 1.9) * s; } // wooden house footprint 2.6 wide x 3.4 long (unscaled)
  else if (e.kind === 'hut') { const s = 2.0 + rng() * 0.9; mesh.scale.set(s, s, s); yOff = 0; radius = (align ? 1.4 : 2.1) * s; }
  else if (e.kind === 'palm') { const s = (1.8 + rng() * 0.8) * (scaleMul || 1); mesh.scale.set(s, s, s); yOff = 0; radius = 1.2 * s; }
  else if (e.kind === 'big') { const s = 2.0 + rng() * 1.4; mesh.scale.set(s, s, s); yOff = 0; radius = 2.0 * s; } // barn/church/windmill/cable car/tank/billboard/skyline (geometries built base-at-0, car-scale ~2-3.4x)
  else if (e.kind === 'med') { const s = 1.3 + rng() * 0.9; mesh.scale.set(s, s, s); yOff = 0; radius = 1.35 * s; } // carts, signs, vehicles, animals, torches-class props
  else if (e.kind === 'small') { const s = 0.9 + rng() * 0.5; mesh.scale.set(s, s, s); yOff = 0; radius = 0.85 * s; } // flowers, mushrooms, milestones, hydrants, cones
  else if (e.kind === 'dune') { mesh.scale.set(10 + rng() * 6, 1.6 + rng() * 0.9, 5 + rng() * 3); yOff = -0.3; radius = mesh.scale.x * 1.5; } // wide sand dune (sphere geo, half-buried)
  else if (e.kind === 'mesa') { const s = 4.5 + rng() * 4.5; mesh.scale.set(s, s * (0.8 + rng() * 0.4), s); yOff = 1.6 * mesh.scale.y; radius = 4.4 * s; } // flat-top mesa (centred cylinder geo)
  else if (e.kind === 'drift') { mesh.scale.set(1.4, 0.55, 5 + rng() * 4); yOff = 0.1; radius = 2.2; } // sand/snow drift along the verge (long axis = road when aligned by layout lateral)
  else if (e.kind === 'beam') { mesh.scale.set(1.5 + rng(), 2.2 + rng() * 1.3, 1.5 + rng()); yOff = 0; radius = 1.2; }
  else if (e.kind === 'steam') { mesh.scale.set(1.4 + rng() * 0.8, 1.6 + rng() * 0.9, 1.4 + rng() * 0.8); yOff = 0; radius = 1.2; }
  else if (e.kind === 'pond') { const s = 1.4 + rng() * 1.6; mesh.scale.set(s, 1, s); yOff = 0.03; radius = 1.6 * s; }
  else if (e.kind === 'rail') { mesh.scale.set(1.15, 1.15, 1.15); yOff = 0; radius = 0.4; clear = 1.1; } // guardrail hugs the cliff edge line (like warn posts)
  else if (e.kind === 'boardwalk') { mesh.scale.set(1.15, 1.15, 1.15); yOff = 0; radius = 1.3; }
  else { const sy = 2.5 + rng() * 3.5; mesh.scale.set(2 + rng() * 1.5, sy, 1.0); yOff = sy / 2; radius = Math.max(mesh.scale.x, mesh.scale.z) / 2; } // neon signs sit ON the ground (was floating +1.2)
  const lat = Math.max(Math.abs(lateral), ROAD_HALF + radius + clear); // keep clear of the road surface (city buildings keep the full sidewalk gap)
  const gy = roadY(dist) - 0.2 + groundLiftAt(side * lat, ZONES[zoneAt(dist)]); // terrain height at this prop (Mountain slope/bank included)
  const tpProp = trackPoint(dist, side * lat);
  mesh.position.set(tpProp.x, gy + yOff, tpProp.z);
  mesh.rotation.set(0, align ? tpProp.yaw : rng() * Math.PI, 0); // aligned props (buildings, fences) face along the road; full reset so recycled meshes never inherit a tilt
  mesh.visible = true;
}

// ---------- Road chunks (recycled) ----------
const ROWS = 11; // segments of 4 units per 40-unit chunk (was 8u: the coarse chord cut through crests and visually buried the body on slopes)
function makeStrip(width, material) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(ROWS * 2 * 3);
  const uv = new Float32Array(ROWS * 2 * 2);
  const idx = [];
  for (let r = 0; r < ROWS - 1; r++) {
    const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, b, c, b, d, c);
  }
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return mesh;
}
function updateStrip(mesh, width, baseDist, yOff, worldUV, hideGaps) {
  const pos = mesh.geometry.attributes.position.array;
  const uv = mesh.geometry.attributes.uv.array;
  const step = CHUNK_LEN / (ROWS - 1);
  for (let r = 0; r < ROWS; r++) {
    const dist = baseDist + r * step;
    const tpL = trackPoint(dist, -width / 2), tpR = trackPoint(dist, width / 2);
    let y = roadY(dist) + yOff;
    if (hideGaps && inGapCore(dist)) y = WATER_Y - 3.8; // ravine spans: road surface dives below the river (the road simply ENDS at the lip)
    pos[(r * 2) * 3] = tpL.x; pos[(r * 2) * 3 + 1] = y; pos[(r * 2) * 3 + 2] = tpL.z;
    pos[(r * 2 + 1) * 3] = tpR.x; pos[(r * 2 + 1) * 3 + 1] = y; pos[(r * 2 + 1) * 3 + 2] = tpR.z;
    if (worldUV) {
      uv[(r * 2) * 2] = tpL.x / 24; uv[(r * 2) * 2 + 1] = dist / 24;
      uv[(r * 2 + 1) * 2] = tpR.x / 24; uv[(r * 2 + 1) * 2 + 1] = dist / 24;
    } else {
      uv[(r * 2) * 2] = 0; uv[(r * 2) * 2 + 1] = dist / 24;
      uv[(r * 2 + 1) * 2] = 1; uv[(r * 2 + 1) * 2 + 1] = dist / 24;
    }
  }
  mesh.geometry.attributes.position.needsUpdate = true;
  mesh.geometry.attributes.uv.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

// Ground terrain columns (lateral offsets): shoulder edge columns let the Mountain hillside fall/rise beside the road
const GROUND_LATS = [-140, -45, -(ROAD_HALF + 1.5), ROAD_HALF + 1.5, 45, 140];
const CLIFF_EDGE = ROAD_HALF + 1.5; // lateral where the Mountain hillside starts dropping (left side)
function groundLiftAt(lat, zone) {
  if (!zone || zone.layout !== 'mountain') return 0;
  if (lat < -CLIFF_EDGE) { const t = -CLIFF_EDGE - lat; return -15 * (1 - Math.exp(-t / 14)); } // left: hillside falls away to a valley ~15 units below the road
  if (lat > CLIFF_EDGE) { const t = lat - CLIFF_EDGE; return 7 * (1 - Math.exp(-t / 45)); } // right: inside bank rises gently under the peaks
  return 0;
}
function makeGroundStrip(material) {
  const cols = GROUND_LATS.length;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(ROWS * cols * 3);
  const uv = new Float32Array(ROWS * cols * 2);
  const idx = [];
  for (let r = 0; r < ROWS - 1; r++) for (let cI = 0; cI < cols - 1; cI++) {
    const a = r * cols + cI, b = a + 1, d = a + cols, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return mesh;
}
function updateGroundStrip(mesh, baseDist, zone) {
  const pos = mesh.geometry.attributes.position.array;
  const uv = mesh.geometry.attributes.uv.array;
  const step = CHUNK_LEN / (ROWS - 1);
  for (let r = 0; r < ROWS; r++) {
    const dist = baseDist + r * step;
    const yBase = roadY(dist) - 0.18;
    GROUND_LATS.forEach((lat, cI) => {
      const tp = trackPoint(dist, lat);
      const vi = (r * GROUND_LATS.length + cI);
      pos[vi * 3] = tp.x; pos[vi * 3 + 1] = yBase + groundLiftAt(lat, zone); pos[vi * 3 + 2] = tp.z;
      uv[vi * 2] = tp.x / 24; uv[vi * 2 + 1] = dist / 24;
    });
  }
  mesh.geometry.attributes.position.needsUpdate = true;
  mesh.geometry.attributes.uv.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

const tunnelRoofMat = new THREE.MeshStandardMaterial({ color: 0xaee9ff, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }); // MAGIC GLASS deck: see-through both ways (road cars visible from the roof, roof cars silhouetted from below); solid from above, pass-through from below
const tunnelEdgeMat = new THREE.MeshBasicMaterial({ color: 0x7fe8ff, side: THREE.DoubleSide }); // glowing deck edge rails
const tunnelLightMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide }); // tunnel ceiling light line (DoubleSide: visible from inside the tunnel, not culled)
// (waterTex/waterMat live above the prop library now - see the TDZ note there)
function updateTunnelStrip(mesh, baseDist, h, width, centreOff) { // tunnel glass deck / edge rail following the BASE line + h (portal bumps don't distort the decks)
  const pos = mesh.geometry.attributes.position.array;
  const uv = mesh.geometry.attributes.uv.array;
  const step = CHUNK_LEN / (ROWS - 1);
  const halfW = width / 2, co = centreOff || 0;
  for (let r = 0; r < ROWS; r++) {
    const dist = baseDist + r * step;
    const tpL = trackPoint(dist, co - halfW), tpR = trackPoint(dist, co + halfW), y = roadBaseY(dist) + h;
    pos[(r * 2) * 3] = tpL.x; pos[(r * 2) * 3 + 1] = y; pos[(r * 2) * 3 + 2] = tpL.z;
    pos[(r * 2 + 1) * 3] = tpR.x; pos[(r * 2 + 1) * 3 + 1] = y; pos[(r * 2 + 1) * 3 + 2] = tpR.z;
    uv[(r * 2) * 2] = 0; uv[(r * 2) * 2 + 1] = dist / 24;
    uv[(r * 2 + 1) * 2] = 1; uv[(r * 2 + 1) * 2 + 1] = dist / 24;
  }
  mesh.geometry.attributes.position.needsUpdate = true;
  mesh.geometry.attributes.uv.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}
function updateWaterStrip(mesh, baseDist) { // flat river surface at WATER_Y across the ravine (visible only inside GAP_RAMPS spans - elsewhere it sits under the ground)
  const pos = mesh.geometry.attributes.position.array;
  const uv = mesh.geometry.attributes.uv.array;
  const step = CHUNK_LEN / (ROWS - 1);
  for (let r = 0; r < ROWS; r++) {
    const dist = baseDist + r * step;
    const tpL = trackPoint(dist, -85), tpR = trackPoint(dist, 85);
    pos[(r * 2) * 3] = tpL.x; pos[(r * 2) * 3 + 1] = WATER_Y; pos[(r * 2) * 3 + 2] = tpL.z;
    pos[(r * 2 + 1) * 3] = tpR.x; pos[(r * 2 + 1) * 3 + 1] = WATER_Y; pos[(r * 2 + 1) * 3 + 2] = tpR.z;
    uv[(r * 2) * 2] = tpL.x / 24; uv[(r * 2) * 2 + 1] = dist / 24;
    uv[(r * 2 + 1) * 2] = tpR.x / 24; uv[(r * 2 + 1) * 2 + 1] = dist / 24;
  }
  mesh.geometry.attributes.position.needsUpdate = true;
  mesh.geometry.attributes.uv.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

const chunks = [];
for (let i = 0; i < CHUNK_COUNT; i++) {
  const groundMat = new THREE.MeshStandardMaterial({ color: ZONES[0].ground, map: noiseTex, roughness: 1 });
  const road = makeStrip(ROAD_WIDTH, roadMat);
  road.receiveShadow = true;
  const ground = makeGroundStrip(groundMat);
  ground.receiveShadow = true;
  scene.add(road); scene.add(ground);
  const tunnelRoof = makeStrip(ROAD_WIDTH + 18, tunnelRoofMat); tunnelRoof.visible = false; scene.add(tunnelRoof);
  const tunnelLight = makeStrip(1.4, tunnelLightMat); tunnelLight.visible = false; scene.add(tunnelLight);
  const tunnelMid = makeStrip(13, tunnelRoofMat); tunnelMid.visible = false; scene.add(tunnelMid); // mid-level glass ledge (second floor)
  const tunnelEdgeL = makeStrip(0.6, tunnelEdgeMat); tunnelEdgeL.visible = false; scene.add(tunnelEdgeL);
  const tunnelEdgeR = makeStrip(0.6, tunnelEdgeMat); tunnelEdgeR.visible = false; scene.add(tunnelEdgeR);
  const tunnelMidEdgeL = makeStrip(0.5, tunnelEdgeMat); tunnelMidEdgeL.visible = false; scene.add(tunnelMidEdgeL);
  const tunnelMidEdgeR = makeStrip(0.5, tunnelEdgeMat); tunnelMidEdgeR.visible = false; scene.add(tunnelMidEdgeR);
  const water = makeStrip(170, waterMat); water.visible = false; scene.add(water);
  const props = [];
  for (let s = 0; s < 10; s++) { // 10 props per chunk: dense, detailed roadside everywhere (city rows read connected at 5 per side per 40u)
    const m = new THREE.Mesh(GEO.pine, PROP_LIB.tree.mat);
    scene.add(m); props.push(m);
  }
  chunks.push({ road, ground, groundMat, props, baseDist: i * CHUNK_LEN - 80, seq: i, tunnelRoof, tunnelLight, tunnelMid, tunnelEdgeL, tunnelEdgeR, tunnelMidEdgeL, tunnelMidEdgeR, water });
}
function rebuildChunk(chunk) {
  chunk.seq += 0; // seq carries the absolute index identity via baseDist
  const zone = ZONES[zoneAt(chunk.baseDist + CHUNK_LEN / 2)];
  updateStrip(chunk.road, ROAD_WIDTH, chunk.baseDist, 0, false, true); // hideGaps: road surface dives below the river inside ravines
  updateGroundStrip(chunk.ground, chunk.baseDist, zone); // terrain beside the road (Mountain: left side falls away as a hillside)
  const midDist = chunk.baseDist + CHUNK_LEN / 2;
  const inTunnel = (zone.layout === 'city' && inTunnelRange(midDist)) || (zone.layout === 'mountain' && inMountainTunnelRange(midDist)); // city tunnels + Mountain rock tunnel share the roof/light strips
  chunk.tunnelRoof.visible = inTunnel; chunk.tunnelLight.visible = inTunnel; chunk.tunnelMid.visible = inTunnel;
  chunk.tunnelEdgeL.visible = inTunnel; chunk.tunnelEdgeR.visible = inTunnel; chunk.tunnelMidEdgeL.visible = inTunnel; chunk.tunnelMidEdgeR.visible = inTunnel;
  if (inTunnel) { // TWO-LEVEL glass tunnel: roof deck at +TUNNEL_ROOF_H, mid glass ledge at +MID_ROOF_H, glowing edge rails on both, ceiling light line under the roof
    updateTunnelStrip(chunk.tunnelRoof, chunk.baseDist, TUNNEL_ROOF_H, ROAD_WIDTH + 18);
    updateTunnelStrip(chunk.tunnelLight, chunk.baseDist, TUNNEL_ROOF_H - 0.2, 1.4);
    updateTunnelStrip(chunk.tunnelMid, chunk.baseDist, MID_ROOF_H, 13);
    updateTunnelStrip(chunk.tunnelEdgeL, chunk.baseDist, TUNNEL_ROOF_H, 0.6, -(ROAD_WIDTH + 18) / 2 + 0.3);
    updateTunnelStrip(chunk.tunnelEdgeR, chunk.baseDist, TUNNEL_ROOF_H, 0.6, (ROAD_WIDTH + 18) / 2 - 0.3);
    updateTunnelStrip(chunk.tunnelMidEdgeL, chunk.baseDist, MID_ROOF_H, 0.5, -6.2);
    updateTunnelStrip(chunk.tunnelMidEdgeR, chunk.baseDist, MID_ROOF_H, 0.5, 6.2);
  }
  const nearWater = GAP_RAMPS.some((c) => { const cc = c + Math.floor(chunk.baseDist / LAP_DIST) * LAP_DIST; return chunk.baseDist < cc + 58 && chunk.baseDist + CHUNK_LEN > cc - 40; });
  chunk.water.visible = nearWater;
  if (nearWater) updateWaterStrip(chunk.water, chunk.baseDist);
  chunk.groundMat.color.setHex(zone.ground);
  if (zone.name === 'Snow') chunk.groundMat.color.multiplyScalar(1.35); // bright clean snowfield (the shared noise texture otherwise greys it)
  const rng = seededRand(Math.floor(chunk.baseDist) + 7);
  const isForestZone = zone.name === 'Forest';
  const houseChunk = zone.layout === 'village' && rng() < (isForestZone ? 0.12 : 0.4); // villages cluster houses in some chunks, fields/trees in others (not a continuous roadside line)
  const landmarkChunk = (Math.floor(lapFloat(chunk.baseDist) / CHUNK_LEN) % 7) === 0; // rare landmarks (church, windmill, cable car...) only on gated chunks (~1 in 7)
  const LANDMARK_KEYS = ['church', 'windmill', 'cable', 'skilift', 'oasis', 'skyline'];
  for (let s = 0; s < chunk.props.length; s++) {
    let dist = chunk.baseDist + rng() * CHUNK_LEN;
    { const ldSlot = lapFloat(dist); if (GAP_RAMPS.some((c) => ldSlot >= c - 12 && ldSlot <= c + 62)) dist += 80; } // NEVER place scenery in/near a ravine span (the house-in-the-river fix)
    const side = s % 2 === 0 ? -1 : 1;
    let key, lateral = ROAD_HALF + 6 + rng() * 30, align = false; // default: scattered nature, set well back
    const r = rng();
    if (zone.layout === 'city') {
      // Chicago-style street: connected tower rows (aligned), lamps, signs - plus per-city furniture (billboards, parked cars, bus stops...). Neon Night swaps in its glowing extras.
      lateral = ROAD_HALF + 4 + rng() * 5;
      if (r < 0.42) { key = rng() < 0.5 ? 'building' : 'building2'; align = true; }
      else if (r < 0.56) { key = 'lamp'; lateral = ROAD_HALF + 5.8; }
      else if (r < 0.68) { const neon = zone.props.filter((p) => p.startsWith('neon')); key = neon.length ? neon[Math.floor(rng() * neon.length)] : 'building'; align = key.startsWith('building'); }
      else if (zone.name === 'Neon Night') {
        if (r < 0.73) { key = 'billboard'; align = true; lateral = ROAD_HALF + 6; }
        else if (r < 0.77) key = 'vending';
        else if (r < 0.80) key = 'booth';
        else if (r < 0.83) { key = 'beam'; lateral = ROAD_HALF + 7; }
        else if (r < 0.86) key = 'steam';
        else if (r < 0.90) { key = 'parkedGlow'; align = true; lateral = ROAD_HALF + 6; }
        else if (r < 0.94) { key = 'antenna'; lateral = ROAD_HALF + 5; }
        else if (r < 0.97) key = 'pondNeon'; // PROP_LIB key is 'pondNeon' ('puddleNeon' here crashed Neon Night layout at load)
        else { key = 'parkedRed'; align = true; lateral = ROAD_HALF + 6; }
      } else {
        if (r < 0.74) { key = 'billboard'; align = true; lateral = ROAD_HALF + 6; }
        else if (r < 0.79) { key = 'traffic'; lateral = ROAD_HALF + 5.2; }
        else if (r < 0.86) { key = 'parkedBlue'; align = true; lateral = ROAD_HALF + 6; }
        else if (r < 0.90) { key = 'busstop'; align = true; lateral = ROAD_HALF + 5.5; }
        else if (r < 0.94) { key = 'tank'; lateral = ROAD_HALF + 5 + rng() * 4; }
        else if (r < 0.97) { key = 'skyline'; lateral = 55 + rng() * 45; }
        else { key = 'planter'; lateral = ROAD_HALF + 5; }
      }
    } else if (zone.layout === 'village') {
      // dirt-track village fields: fences along the road, hay bales in the fields, houses/trees set back.
      // Forest variant: far fewer fences/bales - almost every slot is a BIG tree (scaleMul below).
      const isForest = zone.name === 'Forest';
      const fenceP = isForest ? 0.10 : 0.28, hayP = fenceP + (isForest ? 0.04 : 0.16);
      if (r < fenceP) { key = 'fence'; align = true; lateral = ROAD_HALF + 4.8 + rng() * 2.5; } // fence line at >=17.3 lateral: beyond the car's 16.8 max edge, never clipped through
      else if (r < hayP) { key = 'hay'; lateral = ROAD_HALF + 7 + rng() * 14; }
      else key = (houseChunk && rng() < 0.55) ? 'house' : zone.props[Math.floor(rng() * zone.props.length)]; // clustered houses only in house-chunks
    } else if (zone.layout === 'mountain') {
      if (side < 0) { // cliff side (left): warning posts + guardrail sections on the edge line, cable car over the valley, sparse rocks on the slope
        if (r < 0.50) { key = 'warn'; lateral = ROAD_HALF + 1.8; }
        else if (r < 0.72) { key = 'rail'; align = true; lateral = ROAD_HALF + 1.7; }
        else if (r < 0.78) { key = 'cable'; lateral = ROAD_HALF + 15; }
        else { key = 'rock'; lateral = ROAD_HALF + 9 + rng() * 16; }
      } else { // hillside bank (right): peaks and rocks rising above the road
        key = zone.props[Math.floor(rng() * zone.props.length)];
        lateral = ROAD_HALF + 5 + rng() * 15;
      }
    } else if (zone.name === 'Snow') { // sparse snowfield: orange visibility poles + snowdrift banks line the road, world scenery beyond
      if (r < 0.26) { key = 'snowpole'; lateral = ROAD_HALF + 5.2; }
      else if (r < 0.38) { key = 'driftSnow'; align = true; lateral = ROAD_HALF + 5; }
      else key = zone.props[Math.floor(rng() * zone.props.length)];
    } else if (zone.name === 'Tropical') { // sparse tropics: plank boardwalk along the verge, world scenery beyond
      if (r < 0.16) { key = 'boardwalk'; align = true; lateral = ROAD_HALF + 5.5; }
      else key = zone.props[Math.floor(rng() * zone.props.length)];
    } else {
      key = zone.props[Math.floor(rng() * zone.props.length)];
    }
    if (key === 'house' || key === 'houseSnow' || key === 'hut' || key === 'shack' || key === 'cabinLit' || key === 'adobe' || key === 'parkedRed' || key === 'parkedBlue' || key === 'parkedGlow') align = true; // buildings/huts/parked cars face along the road wherever picked
    if (LANDMARK_KEYS.indexOf(key) >= 0 && !landmarkChunk) key = (key === 'skyline' ? 'building' : (zone.props.indexOf('tree') >= 0 ? 'tree' : 'rock')); // landmarks only on gated chunks
    const scaleMul = (zone.name === 'Forest' && (key === 'tree' || key === 'treeDark' || key === 'treeWhite')) ? 1.35 : 1; // Forest = lots of BIG trees
    if (isForestZone && (key === 'tree' || key === 'treeDark' || key === 'treeWhite') && rng() < 0.45) lateral = ROAD_HALF + 18 + rng() * 30; // forest depth layer: canopy wall set far back
    placeProp(chunk.props[s], key, dist, side, lateral, rng, align, scaleMul);
  }
}
function layoutChunks() { chunks.forEach(rebuildChunk); }
layoutChunks();

// ---------- Finish gantry at 40 miles ----------
(function buildFinish() {
  const g = new THREE.Group();
  const pillarMat = std(0xffd75e);
  [-1, 1].forEach((s) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), pillarMat);
    p.position.set(s * (ROAD_HALF + 1), 3.5, 0); g.add(p);
  });
  const c = document.createElement('canvas'); c.width = 256; c.height = 32;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { ctx.fillStyle = (x + y) % 2 ? '#111' : '#fff'; ctx.fillRect(x * 16, y * 16, 16, 16); }
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = maxAniso; tex.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 3, 1.6, 0.5), new THREE.MeshStandardMaterial({ map: tex }));
  banner.position.y = 7.4; g.add(banner);
  const tpFin = trackPoint(TOTAL_DIST, 0);
  g.position.set(tpFin.x, tpFin.y, tpFin.z);
  g.rotation.y = tpFin.yaw;
  scene.add(g);
})();

// ---------- Sky: sun disc + drifting clouds ----------
const sunDisc = new THREE.Mesh(
  new THREE.CircleGeometry(17, 32),
  new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false, transparent: true, opacity: 0.95 })
);
scene.add(sunDisc);

// Stars (Neon Night only, toggled in applyZone): fixed points on a far dome
const stars = (() => {
  const n = 700, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.85); // upper dome
    const r = 820;
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = r * Math.cos(ph) + 40; pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xeaf2ff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false }));
  pts.visible = false; pts.frustumCulled = false;
  return pts;
})();
scene.add(stars);

const clouds = [];
(function buildClouds() {
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const puffs = 3 + Math.floor(Math.random() * 2);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(j * 4 - puffs * 2, Math.random() * 1.5, Math.random() * 2 - 1);
      const s = 3 + Math.random() * 3;
      puff.scale.set(s * 1.6, s * 0.45, s);
      g.add(puff);
    }
    scene.add(g);
    clouds.push({
      g,
      dist: -80 + Math.random() * 800,
      lat: (Math.random() * 2 - 1) * 95,
      y: 36 + Math.random() * 28
    });
  }
})();
function updateSkyObjects(dt) {
  clouds.forEach((c) => {
    c.dist += dt * 2.5;
    if (c.dist < playerDist - 150 || c.dist > playerDist + 900) {
      c.dist = playerDist + 500 + Math.random() * 400;
      c.lat = (Math.random() * 2 - 1) * 95;
      c.y = 36 + Math.random() * 28;
    }
    const tpCloud = trackPoint(c.dist, c.lat);
    c.g.position.set(tpCloud.x, roadY(c.dist) + c.y, tpCloud.z);
  });
  const tpSun = trackPoint(playerDist, 0);
  sunDisc.position.set(camera.position.x - 130, roadY(playerDist) + 72, tpSun.z - 520);
  sunDisc.lookAt(camera.position);
}

// ---------- Plane flying across the sky ----------
const planeFly = { active: false, delay: 3, x: -170, dir: 1, h: 38 };
let planeGroup, planeBank, planeProp;
(function buildPlane() {
  const white = std(0xf2f4f8, { roughness: 0.45, metalness: 0.2 });
  const red = std(0xe63946, { roughness: 0.45 });
  const dark = std(0x22262e, { roughness: 0.5 });
  planeGroup = new THREE.Group();
  planeBank = new THREE.Group();
  planeGroup.add(planeBank);

  const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 6, 4, 12), white);
  fuselage.rotation.x = Math.PI / 2; // axis -> Z (nose toward -Z)
  planeBank.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 14), red);
  nose.rotation.x = -Math.PI / 2; nose.position.z = -4.4;
  planeBank.add(nose);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), std(0x101c2c, { roughness: 0.15, metalness: 0.5 }));
  canopy.scale.set(0.75, 0.5, 1.6); canopy.position.set(0, 0.75, -0.6);
  planeBank.add(canopy);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.18, 1.6), white);
  wing.position.set(0, 0.15, -0.9);
  planeBank.add(wing);
  [-5.2, 5.2].forEach((x) => {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 1.6), red);
    tip.position.set(x, 0.15, -0.9);
    planeBank.add(tip);
  });
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.15, 1.0), red);
  tailWing.position.set(0, 0.35, 3.6);
  planeBank.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.7, 1.2), red);
  fin.position.set(0, 1.0, 3.6);
  planeBank.add(fin);

  planeProp = new THREE.Group();
  const bladeGeo = new THREE.BoxGeometry(0.28, 3.4, 0.08);
  const bladeMat = std(0x22262e, { roughness: 0.5 });
  const b1 = new THREE.Mesh(bladeGeo, bladeMat); planeProp.add(b1);
  const b2 = new THREE.Mesh(bladeGeo, bladeMat); b2.rotation.z = Math.PI / 2; planeProp.add(b2);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 10), red);
  spinner.rotation.x = -Math.PI / 2; spinner.position.z = -0.3;
  planeProp.add(spinner);
  planeProp.position.z = -5.3;
  planeBank.add(planeProp);

  planeGroup.scale.setScalar(1.5);
  planeGroup.rotation.y = -Math.PI / 2; // nose (-Z) faces +X: flies left -> right across the sky
  planeGroup.visible = false;
  scene.add(planeGroup);
})();
function updatePlane(dt) {
  if (!planeFly.active) {
    planeFly.delay -= dt;
    if (planeFly.delay <= 0) {
      planeFly.active = true;
      planeFly.dir = Math.random() < 0.5 ? -1 : 1; // vary direction each flight
      planeFly.x = -170 * planeFly.dir;
      planeFly.h = 34 + Math.random() * 12; // vary height each flight
      planeGroup.rotation.y = planeFly.dir > 0 ? -Math.PI / 2 : Math.PI / 2; // nose toward travel direction
      planeGroup.visible = true;
    }
    return;
  }
  planeFly.x += 26 * dt * planeFly.dir;
  const dAhead = playerDist + 170;
  const tpPlane = trackPoint(dAhead, planeFly.x);
  planeGroup.position.set(tpPlane.x, roadY(dAhead) + planeFly.h + Math.sin(clock.elapsedTime * 1.5) * 1.5, tpPlane.z);
  planeBank.rotation.z = Math.sin(planeFly.x * 0.02) * 0.18;
  planeProp.rotation.z += dt * 35;
  if (Math.abs(planeFly.x) > 170) {
    planeFly.active = false;
    planeFly.delay = 4 + Math.random() * 7;
    planeGroup.visible = false;
  }
}

// ---------- Roadside crowd (cheering people, INSTANCED: 3 draw calls instead of 288) ----------
const crowdPeople = [];
const CROWD_SHIRT_HEX = [0xe63946, 0x2f7de1, 0xf4d03f, 0x28b463, 0xf39c12, 0xaf7ac5, 0xf8f9f9, 0x00b8d4];
const CROWD_SKIN_HEX = [0xf2c79b, 0xc68850, 0x8d5524];
const crowdBodyGeo = new THREE.CapsuleGeometry(0.3, 0.85, 3, 8); // torso+legs silhouette
const crowdHeadGeo = new THREE.SphereGeometry(0.24, 10, 8);
const crowdArmGeo = new THREE.BoxGeometry(1.0, 0.13, 0.13); // both arms raised as one cheering bar
const CROWD_COUNT = 96;
const crowdBodyIM = new THREE.InstancedMesh(crowdBodyGeo, std(0xffffff, { roughness: 0.9 }), CROWD_COUNT);
const crowdHeadIM = new THREE.InstancedMesh(crowdHeadGeo, std(0xffffff, { roughness: 0.85 }), CROWD_COUNT);
const crowdArmIM = new THREE.InstancedMesh(crowdArmGeo, std(0xffffff, { roughness: 0.9 }), CROWD_COUNT);
[crowdBodyIM, crowdHeadIM, crowdArmIM].forEach((im) => {
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false; // instances span the whole circuit; per-instance culling would need manual bounds
  scene.add(im);
});
const _crowdM = new THREE.Matrix4(), _crowdM2 = new THREE.Matrix4(), _crowdRotZ = new THREE.Matrix4();
const _crowdQ = new THREE.Quaternion(), _crowdE = new THREE.Euler(), _crowdV = new THREE.Vector3(), _crowdOne = new THREE.Vector3(1, 1, 1);
const _offBody = new THREE.Matrix4().makeTranslation(0, 0.78, 0);
const _offHead = new THREE.Matrix4().makeTranslation(0, 1.72, 0);
const _offArm = new THREE.Matrix4().makeTranslation(0, 1.98, 0);
function placePerson(p, dist, side, off) {
  p.dist = dist; p.side = side; p.off = off;
  p.baseY = roadY(dist) - 0.15;
  const tpPerson = trackPoint(dist, side * (ROAD_HALF + off));
  p.x = tpPerson.x; p.z = tpPerson.z;
  p.baseYaw = tpPerson.yaw + Math.PI; // face back along the track toward approaching cars (arm bar reads to drivers)
}
(function buildCrowd() {
  const colTmp = new THREE.Color();
  for (let i = 0; i < CROWD_COUNT; i++) {
    crowdBodyIM.setColorAt(i, colTmp.setHex(CROWD_SHIRT_HEX[i % CROWD_SHIRT_HEX.length]));
    crowdArmIM.setColorAt(i, colTmp.setHex(CROWD_SHIRT_HEX[(i + 3) % CROWD_SHIRT_HEX.length]));
    crowdHeadIM.setColorAt(i, colTmp.setHex(CROWD_SKIN_HEX[i % CROWD_SKIN_HEX.length]));
    const person = { dist: 0, side: 1, off: 2, baseY: 0, x: 0, z: 0, baseYaw: 0, phase: Math.random() * Math.PI * 2 };
    placePerson(person, -20 + i * 8 + Math.random() * 4, i % 2 ? 1 : -1, 1.3 + Math.random() * 2.4);
    crowdPeople.push(person);
  }
  if (crowdBodyIM.instanceColor) crowdBodyIM.instanceColor.needsUpdate = true;
  if (crowdArmIM.instanceColor) crowdArmIM.instanceColor.needsUpdate = true;
  if (crowdHeadIM.instanceColor) crowdHeadIM.instanceColor.needsUpdate = true;
})();
function updateCrowd(dt, t) {
  for (let i = 0; i < crowdPeople.length; i++) {
    const p = crowdPeople[i];
    if (p.dist < playerDist - 35) { // recycle ahead so the crowd is endless along the race
      placePerson(p, playerDist + 300 + Math.random() * 140, Math.random() < 0.5 ? -1 : 1, 1.3 + Math.random() * 2.4);
    }
    const bounce = Math.abs(Math.sin(t * 5.5 + p.phase)) * 0.16; // bouncing/cheering
    const yaw = (p.baseYaw || 0) + Math.sin(t * 5.5 + p.phase) * 0.14;
    _crowdQ.setFromEuler(_crowdE.set(0, yaw, 0));
    _crowdM.compose(_crowdV.set(p.x, p.baseY + bounce, p.z), _crowdQ, _crowdOne);
    crowdBodyIM.setMatrixAt(i, _crowdM2.copy(_crowdM).multiply(_offBody));
    crowdHeadIM.setMatrixAt(i, _crowdM2.copy(_crowdM).multiply(_offHead));
    _crowdRotZ.makeRotationZ(Math.sin(t * 9 + p.phase) * 0.45); // waving raised arms
    crowdArmIM.setMatrixAt(i, _crowdM2.copy(_crowdM).multiply(_offArm).multiply(_crowdRotZ));
  }
  crowdBodyIM.instanceMatrix.needsUpdate = true;
  crowdHeadIM.instanceMatrix.needsUpdate = true;
  crowdArmIM.instanceMatrix.needsUpdate = true;
}

// ---------- Infield park (the middle of the circuit - a whole little world seen from the air) ----------
const infieldActors = { peopleRing: null, monkeys: [], riders: [] };
const PARK_Y = -0.5;
(function buildInfield() {
  const park = new THREE.Mesh(new THREE.CircleGeometry(300, 48), new THREE.MeshStandardMaterial({ color: 0x4f9e4f, roughness: 1 }));
  park.rotation.x = -Math.PI / 2; park.position.y = PARK_Y; scene.add(park);
  const put = (geo, x, z, ry, sc) => { const m = new THREE.Mesh(geo, mergedMat); m.position.set(x, PARK_Y, z); if (ry) m.rotation.y = ry; if (sc) m.scale.setScalar(sc); scene.add(m); return m; };

  // lake with sandy shore and a small wooden pier
  const lake = new THREE.Mesh(new THREE.CircleGeometry(55, 36), new THREE.MeshStandardMaterial({ color: 0x2e7fb8, roughness: 0.15, metalness: 0.1 }));
  lake.rotation.x = -Math.PI / 2; lake.position.set(-110, PARK_Y + 0.05, 60); scene.add(lake);
  const shore = new THREE.Mesh(new THREE.RingGeometry(55, 62, 36), new THREE.MeshStandardMaterial({ color: 0xd8c08a, roughness: 1 }));
  shore.rotation.x = -Math.PI / 2; shore.position.set(-110, PARK_Y + 0.02, 60); scene.add(shore);
  put(mergeColored([
    BP(BOXG(3.5, 0.22, 6), 0, 0.11, 0, 0x8a6238),
    BP(BOXG(0.2, 0.9, 0.2), -1.5, -0.35, -2), BP(BOXG(0.2, 0.9, 0.2), 1.5, -0.35, -2), BP(BOXG(0.2, 0.9, 0.2), -1.5, -0.35, 2), BP(BOXG(0.2, 0.9, 0.2), 1.5, -0.35, 2)
  ]), -110, 60 - 52, Math.PI / 2, 2.0);

  // school with a red roof, windows, door and flag
  put(mergeColored([
    BP(BOXG(14, 4, 8), 0, 2, 0, 0xe8e2d0),
    BP(prismGeo(15, 2.2, 8.6), 0, 4, 0, 0xb03a30),
    BP(BOXG(4, 3.2, 4), 8.5, 1.6, 0, 0xe8e2d0),
    BP(BOXG(4.4, 1.0, 4.4), 8.5, 3.8, 0, 0xb03a30),
    BP(BOXG(1.6, 2.2, 0.1), 8.5, 1.2, -2.05, 0x4a3520),
    BP(BOXG(1.4, 1.2, 0.1), -5, 2.4, -4.05, 0x2c3542), BP(BOXG(1.4, 1.2, 0.1), -1.4, 2.4, -4.05, 0x2c3542), BP(BOXG(1.4, 1.2, 0.1), 2.2, 2.4, -4.05, 0x2c3542), BP(BOXG(1.4, 1.2, 0.1), 5.8, 2.4, -4.05, 0x2c3542),
    BP(CYLG(0.05, 0.05, 6, 6), 12, 3, 0, 0xffffff),
    BP(BOXG(1.6, 1.0, 0.06), 12.9, 5.4, 0, 0xffd75e)
  ]), 120, -90, 0.6, 2.2);

  // playground: swing set, slide, sandbox
  put(mergeColored([
    BP(BOXG(0.15, 3, 0.15), -3, 1.5, 0, 0xff8c1a), BP(BOXG(0.15, 3, 0.15), 3, 1.5, 0, 0xff8c1a),
    BP(BOXG(6.2, 0.16, 0.16), 0, 3, 0, 0xff8c1a),
    BP(BOXG(0.05, 1.6, 0.05), -1.4, 2.2, 0, 0x333333), BP(BOXG(0.05, 1.6, 0.05), 1.4, 2.2, 0, 0x333333),
    BP(BOXG(1.0, 0.1, 0.5), -1.4, 1.35, 0, 0x00a8e8), BP(BOXG(1.0, 0.1, 0.5), 1.4, 1.35, 0, 0xe83b3b),
    BP(BOXG(1.2, 0.12, 5), 6.5, 1.2, 0, 0xffd75e, -0.35),
    BP(BOXG(0.12, 1.8, 0.12), 6.5, 0.9, -2.6, 0x9aa0a8), BP(BOXG(0.12, 0.1, 0.12), 6.5, 1.8, -1.4, 0x9aa0a8),
    BP(BOXG(6, 0.3, 4), -6, 0.15, 4, 0xd8c08a)
  ]), 60, -150, -0.4, 2.0);

  // people walking around the lake (the ring slowly rotates)
  function personGeo(shirt) {
    return mergeColored([
      BP(BOXG(0.14, 0.5, 0.14), -0.1, 0.25, 0, 0x2c3542), BP(BOXG(0.14, 0.5, 0.14), 0.1, 0.25, 0, 0x2c3542),
      BP(BOXG(0.36, 0.5, 0.2), 0, 0.75, 0, shirt),
      BP(BOXG(0.1, 0.42, 0.12), -0.24, 0.72, 0, shirt), BP(BOXG(0.1, 0.42, 0.12), 0.24, 0.72, 0, shirt),
      BP(SPHG(0.14, 7), 0, 1.15, 0, 0xd8b08a),
      BP(SPHG(0.15, 7), 0, 1.26, 0, 0x2c2320, 0, 0, 0, 1, 0.6, 1)
    ]);
  }
  const ring = new THREE.Group();
  ring.position.set(-110, PARK_Y, 60);
  const shirts = [0xe83b3b, 0x2a6ad2, 0xffd75e, 0x3ddc68];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const m = new THREE.Mesh(personGeo(shirts[i % 4]), mergedMat);
    m.position.set(Math.cos(a) * 72, 0, Math.sin(a) * 72);
    m.rotation.y = -a + Math.PI / 2;
    m.scale.setScalar(2.2);
    ring.add(m);
  }
  scene.add(ring);
  infieldActors.peopleRing = ring;

  // cows eating grass
  const cowGeo = mergeColored([
    BP(BOXG(0.7, 0.6, 1.2), 0, 0.8, 0, 0xf2f0ea),
    BP(BOXG(0.72, 0.3, 0.5), 0, 0.75, 0.2, 0x2c2320),
    BP(BOXG(0.4, 0.36, 0.45), 0, 0.58, -0.75, 0xf2f0ea),
    BP(BOXG(0.12, 0.1, 0.1), -0.14, 0.7, -0.95, 0xf2f0ea), BP(BOXG(0.12, 0.1, 0.1), 0.14, 0.7, -0.95, 0xf2f0ea),
    BP(new THREE.ConeGeometry(0.05, 0.2, 5), -0.12, 0.85, -0.88, 0xf2f0ea), BP(new THREE.ConeGeometry(0.05, 0.2, 5), 0.12, 0.85, -0.88, 0xf2f0ea),
    BP(CYLG(0.08, 0.08, 0.5, 6), -0.22, 0.25, -0.4, 0x2c2320), BP(CYLG(0.08, 0.08, 0.5, 6), 0.22, 0.25, -0.4, 0x2c2320),
    BP(CYLG(0.08, 0.08, 0.5, 6), -0.22, 0.25, 0.4, 0x2c2320), BP(CYLG(0.08, 0.08, 0.5, 6), 0.22, 0.25, 0.4, 0x2c2320),
    BP(BOXG(0.06, 0.5, 0.06), 0, 0.85, 0.65, 0x2c2320)
  ]);
  put(cowGeo, 30, 150, 2.4, 2.6); put(cowGeo, 48, 168, -0.7, 2.4);

  // monkeys playing (bobbing)
  const monkeyGeo = mergeColored([
    BP(SPHG(0.16, 7), 0, 0.4, 0, 0x8a5a30),
    BP(SPHG(0.12, 7), 0, 0.62, 0, 0x8a5a30),
    BP(SPHG(0.05, 6), -0.1, 0.68, 0, 0xd8b08a), BP(SPHG(0.05, 6), 0.1, 0.68, 0, 0xd8b08a),
    BP(BOXG(0.05, 0.3, 0.05), -0.12, 0.55, 0, 0x8a5a30, 0, 0, 0.7), BP(BOXG(0.05, 0.3, 0.05), 0.12, 0.55, 0, 0x8a5a30, 0, 0, -0.7),
    BP(BOXG(0.05, 0.35, 0.05), -0.08, 0.18, 0, 0x8a5a30), BP(BOXG(0.05, 0.35, 0.05), 0.08, 0.18, 0, 0x8a5a30),
    BP(new THREE.TorusGeometry(0.18, 0.03, 5, 8, Math.PI), 0, 0.4, 0.16, 0x8a5a30, Math.PI / 2, 0, 0)
  ]);
  [[-40, -170, 1.8], [-18, -188, 1.5]].forEach(([x, z, sc], i) => {
    const m = put(monkeyGeo, x, z, 0, sc * 2.2);
    m.userData.baseY = PARK_Y;
    infieldActors.monkeys.push(m);
  });

  // horse riders circling in the field
  const horseGeo = mergeColored([
    BP(BOXG(0.5, 0.55, 1.3), 0, 0.85, 0, 0x7a4a24),
    BP(BOXG(0.3, 0.5, 0.35), 0, 1.2, -0.65, 0x7a4a24, 0.3),
    BP(BOXG(0.28, 0.3, 0.5), 0, 1.45, -0.9, 0x7a4a24),
    BP(BOXG(0.08, 0.25, 0.08), -0.1, 1.6, -0.75, 0x5e3d24), BP(BOXG(0.08, 0.25, 0.08), 0.1, 1.6, -0.75, 0x5e3d24),
    BP(CYLG(0.09, 0.09, 0.7, 6), -0.18, 0.35, -0.45, 0x5e3d24), BP(CYLG(0.09, 0.09, 0.7, 6), 0.18, 0.35, -0.45, 0x5e3d24),
    BP(CYLG(0.09, 0.09, 0.7, 6), -0.18, 0.35, 0.45, 0x5e3d24), BP(CYLG(0.09, 0.09, 0.7, 6), 0.18, 0.35, 0.45, 0x5e3d24),
    BP(BOXG(0.1, 0.5, 0.1), 0, 0.85, 0.7, 0x2c2320),
    BP(BOXG(0.3, 0.45, 0.25), 0, 1.35, 0.05, 0xd23b2e),
    BP(SPHG(0.12, 7), 0, 1.7, 0.05, 0xd8b08a),
    BP(BOXG(0.1, 0.35, 0.1), -0.2, 1.3, 0.05, 0x2c3542), BP(BOXG(0.1, 0.35, 0.1), 0.2, 1.3, 0.05, 0x2c3542),
    BP(BOXG(0.1, 0.35, 0.1), -0.22, 1.45, 0.2, 0xd23b2e), BP(BOXG(0.1, 0.35, 0.1), 0.22, 1.45, 0.2, 0xd23b2e),
    BP(SPHG(0.1, 6), 0, 1.85, 0.05, 0x2c2320, 0, 0, 0, 1, 0.5, 1)
  ]);
  [0, Math.PI].forEach((a0, i) => {
    const m = put(horseGeo, Math.cos(a0) * 210, Math.sin(a0) * 210, 0, 2.4);
    m.userData.a0 = a0;
    infieldActors.riders.push(m);
  });

  // scattered trees + a bench
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = 120 + (i * 37) % 140;
    const m = new THREE.Mesh(GEO.pine, PROP_LIB.treeDark.mat);
    m.position.set(Math.cos(a) * r, PARK_Y, Math.sin(a) * r);
    m.scale.setScalar(2.2);
    scene.add(m);
  }
  put(mergeColored([BP(BOXG(2.4, 0.15, 0.6), 0, 0.5, 0, 0x8a6238), BP(BOXG(0.15, 0.5, 0.5), -1.1, 0.25, 0, 0x5a6068), BP(BOXG(0.15, 0.5, 0.5), 1.1, 0.25, 0, 0x5a6068)]), -60, 110, 0.4, 2.0);

  // ---- farm corner: barn, farmhouse, windmill, silo ----
  put(GEO.barn, -150, -120, 0.7, 2.4);
  put(GEO.house, -120, -155, 2.1, 2.6);
  put(GEO.windmill, 170, 90, -0.4, 2.2);
  put(mergeColored([BP(CYLG(1.1, 1.25, 6, 10), 0, 3, 0, 0x9aa0a8), BP(new THREE.ConeGeometry(1.45, 1.2, 10), 0, 6.6, 0, 0x6a7076)]), -172, -95, 0, 2.0);

  // ---- duck pond ----
  const pond = new THREE.Mesh(new THREE.CircleGeometry(30, 24), new THREE.MeshStandardMaterial({ color: 0x2e7fb8, roughness: 0.15, metalness: 0.1 }));
  pond.rotation.x = -Math.PI / 2; pond.position.set(80, PARK_Y + 0.04, 120); scene.add(pond);

  // ---- animals ----
  const sheepGeo = mergeColored([
    BP(SPHG(0.55, 8), 0, 0.75, 0, 0xf2f0ea, 0, 0, 0, 1.2, 0.9, 0.95),
    BP(BOXG(0.3, 0.32, 0.4), 0.75, 0.7, 0, 0x2c2320),
    BP(CYLG(0.06, 0.06, 0.45, 5), 0.4, 0.22, 0.25, 0x2c2320), BP(CYLG(0.06, 0.06, 0.45, 5), -0.4, 0.22, 0.25, 0x2c2320),
    BP(CYLG(0.06, 0.06, 0.45, 5), 0.4, 0.22, -0.25, 0x2c2320), BP(CYLG(0.06, 0.06, 0.45, 5), -0.4, 0.22, -0.25, 0x2c2320)
  ]);
  const pigGeo = mergeColored([
    BP(SPHG(0.5, 8), 0, 0.6, 0, 0xe8a0a8, 0, 0, 0, 1.25, 0.9, 1.0),
    BP(SPHG(0.28, 7), 0.6, 0.6, 0, 0xf0b0b8),
    BP(CYLG(0.12, 0.14, 0.18, 7), 0.85, 0.55, 0, 0xd88a94, 0, 0, Math.PI / 2),
    BP(new THREE.ConeGeometry(0.1, 0.22, 5), 0.5, 0.85, 0.18, 0xd88a94), BP(new THREE.ConeGeometry(0.1, 0.22, 5), 0.5, 0.85, -0.18, 0xd88a94),
    BP(CYLG(0.07, 0.07, 0.4, 5), 0.35, 0.2, 0.3, 0xd88a94), BP(CYLG(0.07, 0.07, 0.4, 5), -0.35, 0.2, 0.3, 0xd88a94),
    BP(CYLG(0.07, 0.07, 0.4, 5), 0.35, 0.2, -0.3, 0xd88a94), BP(CYLG(0.07, 0.07, 0.4, 5), -0.35, 0.2, -0.3, 0xd88a94)
  ]);
  const chickenGeo = mergeColored([
    BP(SPHG(0.22, 7), 0, 0.35, 0, 0xf5f2ea, 0, 0, 0, 1.1, 0.9, 1.0),
    BP(SPHG(0.14, 7), 0.2, 0.55, 0, 0xf5f2ea),
    BP(BOXG(0.08, 0.1, 0.06), 0.34, 0.55, 0, 0xff8c1a),
    BP(BOXG(0.04, 0.14, 0.1), 0.2, 0.7, 0, 0xff3b30),
    BP(CYLG(0.025, 0.025, 0.2, 4), -0.08, 0.12, 0, 0xff8c1a), BP(CYLG(0.025, 0.025, 0.2, 4), 0.08, 0.12, 0, 0xff8c1a)
  ]);
  const duckGeo = mergeColored([
    BP(SPHG(0.24, 7), 0, 0.3, 0, 0xffd75e, 0, 0, 0, 1.2, 0.8, 1.0),
    BP(SPHG(0.12, 7), 0.22, 0.55, 0, 0x2e8f46),
    BP(BOXG(0.12, 0.05, 0.08), 0.34, 0.55, 0, 0xff8c1a)
  ]);
  const dogGeo = mergeColored([
    BP(BOXG(0.35, 0.3, 0.7), 0, 0.35, 0, 0x8a6a48),
    BP(SPHG(0.16, 7), 0, 0.5, -0.42, 0x8a6a48),
    BP(BOXG(0.06, 0.18, 0.1), -0.1, 0.62, -0.38, 0x5e4630), BP(BOXG(0.06, 0.18, 0.1), 0.1, 0.62, -0.38, 0x5e4630),
    BP(CYLG(0.05, 0.05, 0.3, 5), -0.1, 0.15, 0.25, 0x8a6a48), BP(CYLG(0.05, 0.05, 0.3, 5), 0.1, 0.15, 0.25, 0x8a6a48),
    BP(CYLG(0.05, 0.05, 0.3, 5), -0.1, 0.15, -0.25, 0x8a6a48), BP(CYLG(0.05, 0.05, 0.3, 5), 0.1, 0.15, -0.25, 0x8a6a48),
    BP(BOXG(0.06, 0.06, 0.25), 0, 0.42, 0.42, 0x8a6a48)
  ]);
  [[-20, 120], [-5, 135], [15, 150]].forEach(([x, z]) => put(sheepGeo, x, z, x * 0.1, 3.2));
  [[-60, 60], [-45, 40]].forEach(([x, z]) => put(pigGeo, x, z, x * 0.2, 2.6));
  [[-100, 20], [-92, 8], [-108, 12]].forEach(([x, z]) => put(chickenGeo, x, z, x, 2.4));
  [[62, 112], [70, 126], [90, 130]].forEach(([x, z]) => put(duckGeo, x, z, x, 2.0));
  put(dogGeo, -70, 100, 1.2, 2.2);
})();
function updateInfield(dt) {
  const t = clock.elapsedTime;
  if (infieldActors.peopleRing) infieldActors.peopleRing.rotation.y += dt * 0.06; // people strolling
  infieldActors.monkeys.forEach((m, i) => { m.position.y = m.userData.baseY + Math.abs(Math.sin(t * 3 + i)) * 0.6; m.rotation.y += dt * 1.5; }); // monkeys playing
  infieldActors.riders.forEach((r, i) => { const a = r.userData.a0 + t * 0.05 * (i ? -1 : 1); r.position.set(Math.cos(a) * 210, PARK_Y, Math.sin(a) * 210); r.rotation.y = -a + (i ? Math.PI / 2 : -Math.PI / 2); }); // horse riders circling
}

// ---------- Car ----------
// Sports-car body: extruded side profile (front faces -Z), beveled edges
const CAR_BODY_GEO = (() => {
  const s = new THREE.Shape();
  s.moveTo(-2.3, 0.32);
  s.lineTo(-2.28, 0.58);
  s.lineTo(-1.7, 0.7);
  s.lineTo(-0.75, 0.76);
  s.lineTo(-0.15, 1.08);
  s.lineTo(0.75, 1.14);
  s.lineTo(1.35, 0.92);
  s.lineTo(2.05, 0.84);
  s.lineTo(2.3, 0.72);
  s.lineTo(2.3, 0.3);
  s.lineTo(1.9, 0.2);
  s.lineTo(-1.9, 0.2);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 1.84, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, steps: 1 }); // smoother bevel: less crude-box look
  geo.rotateY(-Math.PI / 2);
  geo.translate(1.0, 0, 0);
  geo.computeVertexNormals();
  return geo;
})();

const carGlassMat = new THREE.MeshStandardMaterial({ color: 0x101c2c, roughness: 0.12, metalness: 0.55 });
const carDarkMat = new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.55, metalness: 0.3 });
const tireMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xc7d0da, roughness: 0.35, metalness: 0.7 });
const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff6c9, emissive: 0xffedb0, emissiveIntensity: 1.8 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b5, roughness: 0.3, metalness: 0.8 });
const wheelTireGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.4, 18); // bigger wheels fill the arches (less toy-like)
const wheelRimGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.42, 12);
const spokeGeo = new THREE.BoxGeometry(0.44, 0.52, 0.1);

function buildWheel() {
  const wg = new THREE.Group();
  const tire = new THREE.Mesh(wheelTireGeo, tireMat); tire.rotation.z = Math.PI / 2;
  const rim = new THREE.Mesh(wheelRimGeo, rimMat); rim.rotation.z = Math.PI / 2;
  wg.add(tire); wg.add(rim);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wg.add(spoke);
  }
  return wg;
}

const plateTexCache = {};
function plateTexture(label) {
  if (plateTexCache[label]) return plateTexCache[label];
  const c = document.createElement('canvas'); c.width = 160; c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, 160, 48); // fully painted: plate is opaque (no transparent-border sorting shimmer)
  g.strokeStyle = '#14181f'; g.lineWidth = 4; g.strokeRect(5, 5, 150, 38);
  g.fillStyle = '#14181f'; g.font = '900 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 80, 26);
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = maxAniso; tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); // steady numbers at distance (no mip-level shimmer)
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  plateTexCache[label] = tex;
  return tex;
}

const plateMatCache = {};
function plateMaterial(label) {
  if (plateMatCache[label]) return plateMatCache[label];
  const mat = new THREE.MeshBasicMaterial({ map: plateTexture(label), transparent: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  plateMatCache[label] = mat;
  return mat;
}
const CAR_SCALE = 1.55; // every car (player + rivals): ~7.1 units long / 3.9 wide incl. wheels (lane spacing is 5) - big in frame, not toy-like (was 1.35)
// ---------- HD car (baked from the Blender rebuild; data in car-hd-data.js) ----------
// Same contract as the primitive car: { group, wheels, bodyMat, tailMat, glowMat, plate }.
const CAR_HD_GEO = { body: {}, wheels: {} };
function carHDGeometry(cache, key, part) {
  if (cache[key]) return cache[key];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(part.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(part.nrm, 3));
  g.setIndex(part.idx);
  cache[key] = g;
  return g;
}
function buildCarMeshHD(color, isPlayer, variant, number) {
  const v = variant || {};
  const wid = v.wid || 1, len = v.len || 1;
  const D = window.CAR_HD;
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const wheelList = [];
  const paintMat = new THREE.MeshPhysicalMaterial({ color, roughness: isPlayer ? 0.3 : 0.32, metalness: isPlayer ? 0.5 : 0.45, clearcoat: isPlayer ? 0.8 : 0.65, clearcoatRoughness: 0.25 });
  let tailMat = null;
  const matCache = {};
  const matFor = (name) => {
    if (name === 'Mat_Paint_Player') return paintMat;
    if (matCache[name]) return matCache[name];
    const md = (D.mats && D.mats[name]) || {};
    const col = md.color ? new THREE.Color(md.color[0], md.color[1], md.color[2]) : new THREE.Color(0x888888);
    let m;
    if (name === 'Mat_Taillight') {
      m = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff2a2a, emissiveIntensity: 1.3 });
      tailMat = m;
    } else if ((md.transmission || 0) > 0.5) {
      m = new THREE.MeshPhysicalMaterial({ color: col, metalness: 0, roughness: Math.min(0.1, md.roughness || 0.05), transparent: true, opacity: 0.3, depthWrite: false });
    } else {
      m = new THREE.MeshStandardMaterial({ color: col, metalness: md.metallic || 0, roughness: md.roughness == null ? 0.5 : md.roughness });
      if ((md.emissionStrength || 0) > 0 && md.emission) {
        m.emissive = new THREE.Color(md.emission[0], md.emission[1], md.emission[2]);
        m.emissiveIntensity = 2.0;
      }
    }
    matCache[name] = m;
    return m;
  };
  const addPart = (parent, part, matName, cache, key) => {
    const mesh = new THREE.Mesh(carHDGeometry(cache, key, part), matFor(matName));
    mesh.castShadow = true;
    if (matName === 'Mat_Taillight') mesh.userData.isTail = true;
    if (matName === 'Mat_Glass_Canopy') mesh.userData.keepTransparent = true;
    parent.add(mesh);
    return mesh;
  };
  Object.keys(D.parts).forEach((matName) => addPart(group, D.parts[matName], matName, CAR_HD_GEO.body, matName));
  ['FL', 'FR', 'RL', 'RR'].forEach((tag) => {
    const w = D.wheels[tag];
    if (!w) return;
    const wg = new THREE.Group();
    wg.rotation.order = 'YXZ'; // steer around the hub first, then spin
    wg.position.set(w.center[0], w.center[1], w.center[2]);
    if (!CAR_HD_GEO.wheels[tag]) CAR_HD_GEO.wheels[tag] = {};
    Object.keys(w.parts).forEach((matName) => addPart(wg, w.parts[matName], matName, CAR_HD_GEO.wheels[tag], matName));
    group.add(wg);
    wheelList.push(wg);
  });
  // spin markers: a bright tread block on every tire - the 5-spoke rim is too symmetric to read as motion
  const markMat = new THREE.MeshStandardMaterial({ color: 0xffd75e, emissive: 0xffd75e, emissiveIntensity: 0.8 });
  wheelList.forEach((wg) => {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.1), markMat);
    mark.position.set(0, 0.47, 0); // on the tire crown: orbits visibly with the spin
    wg.add(mark);
  });
  let glowMat = null;
  if (v.glow) {
    glowMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.8 * wid, 6.5 * len), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.07, 4.6 * len);
    glow.userData.isGlow = true;
    group.add(glow);
  }
  // exhaust flames out of the tailpipes: yellow for a small boost, red for a big one (driven live)
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd75e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  [-0.25, 0.25].forEach((fx) => {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 8), flameMat);
    flame.rotation.x = Math.PI / 2; // tip points backward
    flame.position.set(fx, 0.3, 2.56);
    flame.userData.keepTransparent = true;
    group.add(flame);
  });
  let plateMesh = null;
  if (number) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.55 * wid, 0.165), plateMaterial(String(number)));
    plate.position.set(0, 0.45, 2.40); // real-plate size on the rear bumper
    group.add(plate);
    plateMesh = plate;
  }
  group.scale.set(CAR_SCALE * (0.8 + 0.2 * wid), CAR_SCALE, CAR_SCALE * (0.8 + 0.2 * len));
  return { group, wheels: wheelList, bodyMat: paintMat, tailMat, glowMat, flameMat, plate: plateMesh };
}
function buildCarMesh(color, isPlayer, variant, number) {
  if (window.CAR_HD) return buildCarMeshHD(color, isPlayer, variant, number);
  const v = variant || {};
  const wid = v.wid || 1, hei = v.hei || 1, len = v.len || 1, wheelS = v.wheel || 1;
  const group = new THREE.Group();
  group.rotation.order = 'YXZ'; // vehicle axes: yaw outermost, then pitch, then roll - pitch/roll stay correct at EVERY heading (default 'XYZ' made pitch heading-dependent: inverted/no-op on half the circular lap, digging the body into uphills)
  const wheelList = [];
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, roughness: isPlayer ? 0.3 : 0.32, metalness: isPlayer ? 0.5 : 0.45, clearcoat: isPlayer ? 0.8 : 0.65, clearcoatRoughness: 0.25 }); // premium clear-coat paint on every car
  const body = new THREE.Mesh(CAR_BODY_GEO, bodyMat);
  body.scale.set(wid, hei, len);
  group.add(body);

  if (v.stripe) {
    const sm = std(v.stripe, { roughness: 0.4 });
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.44 * wid, 0.03, 1.5 * len), sm);
    hood.position.set(0, 0.82 * hei, -1.5 * len); hood.rotation.x = -0.05; group.add(hood);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.44 * wid, 0.03, 2.0 * len), sm);
    roof.position.set(0, 1.17 * hei, 0.35 * len); group.add(roof);
    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44 * wid, 0.03, 1.3 * len), sm);
    rearStripe.position.set(0, 0.97 * hei, 1.55 * len); rearStripe.rotation.x = 0.08; group.add(rearStripe);
  }

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), carGlassMat);
  canopy.scale.set(0.88 * wid, 0.34 * hei, 1.35 * len); // sleeker, lower glasshouse (was a tall bubble -> toy look)
  canopy.position.set(0, 0.98 * hei, 0.3 * len);
  group.add(canopy);

  // Aero/detail trim so the silhouette reads as a real car at chase distance, not a box toy:
  [-1, 1].forEach((s) => { // side skirts
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22 * hei, 2.6 * len), carDarkMat);
    skirt.position.set(s * 1.0 * wid, 0.3 * hei, 0.1 * len); group.add(skirt);
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.5 * wid, 0.05, 0.4 * len), carDarkMat); // front winglets
    canard.position.set(s * 0.95 * wid, 0.34 * hei, -2.05 * len); canard.rotation.z = s * -0.18; group.add(canard);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.3 * wid, 0.04, 0.7 * len), carDarkMat); // hood vents
    vent.position.set(s * 0.45 * wid, 0.78 * hei, -1.35 * len); vent.rotation.x = -0.05; group.add(vent);
  });
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3 * hei, 0.7 * len), carDarkMat); // roof antenna fin
  fin.position.set(0, 1.24 * hei, 0.95 * len); fin.rotation.x = 0.15; group.add(fin);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.7 * wid, 0.3, 0.5 * len), carDarkMat); // rear diffuser panel
  diffuser.position.set(0, 0.34 * hei, 2.22 * len); diffuser.rotation.x = 0.22; group.add(diffuser);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.5 * wid, 0.28, 0.08), carDarkMat);
  grille.position.set(0, 0.42 * hei, -2.34 * len); group.add(grille);
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.0 * wid, 0.1, 0.55 * len), carDarkMat);
  splitter.position.set(0, 0.16 * hei, -2.25 * len); group.add(splitter);

  [-0.68, 0.68].forEach((x) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.5 * wid, 0.16, 0.08), headlightMat);
    h.position.set(x * wid, 0.6 * hei, -2.32 * len); group.add(h);
  });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff2a2a, emissiveIntensity: 1.3 });
  [-0.68, 0.68].forEach((x) => {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.55 * wid, 0.16, 0.08), tailMat);
    tail.position.set(x * wid, 0.7 * hei, 2.32 * len);
    tail.userData.isTail = true;
    group.add(tail);
  });

  [-1.08, 1.08].forEach((x) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.09), carDarkMat);
    mirror.position.set(x * wid, 0.98 * hei, -0.55 * len); group.add(mirror);
  });

  const spoilerGroup = new THREE.Group();
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.25 * wid, 0.09, 0.5 * len), carDarkMat);
  wing.position.set(0, 1.24 * hei, 2.05 * len); wing.rotation.x = -0.12; spoilerGroup.add(wing);
  [-0.75, 0.75].forEach((x) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42 * hei, 0.18 * len), carDarkMat);
    strut.position.set(x * wid, 1.0 * hei, 2.02 * len); spoilerGroup.add(strut);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3 * hei, 0.55 * len), carDarkMat);
    plate.position.set((x > 0 ? 1.12 : -1.12) * wid, 1.22 * hei, 2.05 * len); spoilerGroup.add(plate);
  });
  spoilerGroup.visible = v.spoiler !== false;
  group.add(spoilerGroup);

  [-0.62, 0.62].forEach((x) => {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 10), chromeMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(x * wid, 0.3 * hei, 2.32 * len); group.add(ex);
  });

  [[-1.02, -1.42], [1.02, -1.42], [-1.02, 1.42], [1.02, 1.42]].forEach(([x, z]) => {
    const w = buildWheel();
    w.scale.setScalar(wheelS);
    w.position.set(x * wid, 0.5 * wheelS, z * len); // tyre radius 0.5: centre sits one radius up so the wheel touches the road
    group.add(w); wheelList.push(w);
  });

  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  let plateMesh = null;
  if (number) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15 * wid, 0.72),
      plateMaterial(String(number))
    );
    plate.position.set(0, 0.52 * hei, 2.56 * len); // clear of the body bevel: no coplanar z-fighting flicker
    group.add(plate);
    plateMesh = plate;
  }

  let glowMat = null;
  if (v.glow) {
    glowMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.8 * wid, 6.5 * len), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.07, 4.6 * len);
    glow.userData.isGlow = true;
    group.add(glow);
  }

  group.scale.setScalar(CAR_SCALE);
  return { group, wheels: wheelList, bodyMat, tailMat, glowMat, plate: plateMesh };
}

const playerParts = buildCarMesh(0xff5030, true, { stripe: 0xffffff, wheel: 1.05 }, '1');
const car = playerParts.group;
const wheels = playerParts.wheels;
const playerTailMat = playerParts.tailMat;
const playerFlameMat = playerParts.flameMat;
scene.add(car);

// Headlight beams (switched on at dusk/night zones)
const headlightSpots = [];
[-0.68, 0.68].forEach((x) => {
  const spot = new THREE.SpotLight(0xfff2c0, 0, 95, 0.55, 0.6, 1.15);
  spot.position.set(x, 0.65, -2.3);
  spot.target.position.set(x * 1.6, 0, -32);
  car.add(spot); car.add(spot.target);
  headlightSpots.push(spot);
});

// Boost glow trail + light (children of car)
const boostGlowMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const boostGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 8), boostGlowMat);
boostGlow.rotation.x = -Math.PI / 2; boostGlow.position.set(0, 0.07, 5.2);
boostGlow.userData.isGlow = true; // so opacity resets correctly at race start (no cyan slab under the car on the grid)
car.add(boostGlow);
const boostLight = new THREE.PointLight(0x00d4ff, 0, 32);
boostLight.position.set(0, 1.6, 3.5);
car.add(boostLight);
const playerGhost = { group: car, tailMat: playerTailMat, glowMat: boostGlowMat, ghostT: 0 };

// ---------- Skid marks (slide scratches from brake+turn slides) ----------
const skidMarks = [];
let skidIdx = 0, skidTimer = 0;
(function buildSkidMarks() {
  const geo = new THREE.PlaneGeometry(0.55, 2.6); // subtle scratches
  for (let i = 0; i < 160; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.5, depthWrite: false });
    mat.polygonOffset = true; mat.polygonOffsetFactor = -1;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 1;
    mesh.visible = false;
    scene.add(mesh);
    skidMarks.push({ mesh, dist: -9999 });
  }
})();
function dropSkidMarks(dt) {
  skidTimer -= dt;
  if (skidTimer > 0 || !isDrifting()) return;
  skidTimer = 0.02; // denser marks while sliding
  smokeTimer -= dt;
  if (smokeTimer <= 0) { smokeTimer = 0.05; spawnDriftSmoke(); }
  const rearDist = Math.max(0, playerDist - 2.2);
  [-1.35, 1.35].forEach((off) => {
    const m = skidMarks[skidIdx++ % skidMarks.length];
    m.dist = rearDist;
    const tpSkid = trackPoint(rearDist, playerX + off);
    m.mesh.position.set(tpSkid.x, roadY(rearDist) + 0.05, tpSkid.z);
    m.mesh.rotation.set(-Math.PI / 2, 0, car.rotation.y); // scratches aligned with actual travel/slide direction
    m.mesh.material.opacity = 0.5;
    m.mesh.visible = true;
  });
}
// Drift smoke: pooled soft sprites puffed from the rear wheels while sliding (juice only, no physics)
const driftSmokes = [];
let smokeIdx = 0, smokeTimer = 0;
(function buildDriftSmoke() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)'); grad.addColorStop(0.55, 'rgba(255,255,255,0.38)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = maxAniso;
  for (let i = 0; i < 18; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, color: 0xd7dee6 });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(1.2, 1.2, 1); spr.visible = false; spr.renderOrder = 3;
    scene.add(spr);
    driftSmokes.push({ spr, t: 0, life: 0.6, vx: 0, vy: 0, vz: 0 });
  }
})();
function spawnDriftSmoke() {
  const s = driftSmokes[smokeIdx++ % driftSmokes.length];
  const tpS = trackPoint(playerDist - 3.4, playerX + (Math.random() < 0.5 ? -0.95 : 0.95));
  s.spr.position.set(tpS.x, carAbsY + 0.3, tpS.z);
  s.t = 0; s.life = 0.55 + Math.random() * 0.3;
  s.vx = (Math.random() - 0.5) * 1.4; s.vy = 1.1 + Math.random() * 0.9; s.vz = (Math.random() - 0.5) * 1.4;
  s.spr.visible = true;
}
function updateDriftSmoke(dt) {
  for (const s of driftSmokes) {
    if (!s.spr.visible) continue;
    s.t += dt;
    if (s.t >= s.life) { s.spr.visible = false; s.spr.material.opacity = 0; continue; }
    const f = s.t / s.life;
    s.spr.position.x += s.vx * dt; s.spr.position.y += s.vy * dt; s.spr.position.z += s.vz * dt;
    const sc = 1.1 + f * 2.6;
    s.spr.scale.set(sc, sc, 1);
    s.spr.material.opacity = 0.38 * (1 - f) * Math.min(1, f * 6);
  }
}
function updateSkidMarks() {
  skidMarks.forEach((m) => { if (m.mesh.visible && playerDist - m.dist > 190) m.mesh.visible = false; });
}

// ---------- Fade-outs (crash wreck removal, smoothed) ----------
const faders = [];
function startFade(group, dur, onDone) {
  const mats = [];
  group.traverse((o) => {
    if (o.isMesh) {
      if (!o.userData.origMat) o.userData.origMat = o.material;
      o.material = o.userData.origMat.clone(); // always clone the original: no clone-of-clone leaks
      o.material.transparent = true;
      mats.push(o.material);
    }
  });
  faders.push({ group, mats, t: 0, dur, onDone, startY: group.position.y });
}
function cancelFaders(group) { // drop any running fade on this group (a fade finishing AFTER respawn would drag/hide the freshly respawned car - the invisible-car bug)
  for (let i = faders.length - 1; i >= 0; i--) if (faders[i].group === group) faders.splice(i, 1);
}
function updateFaders(dt) {
  for (let i = faders.length - 1; i >= 0; i--) {
    const f = faders[i];
    f.t += dt;
    const p = Math.min(1, f.t / f.dur);
    f.mats.forEach((m) => { m.opacity = 1 - p; });
    f.group.position.y = f.startY - p * 1.3;
    if (p >= 1) {
      f.group.visible = false;
      if (f.onDone) f.onDone();
      faders.splice(i, 1);
    }
  }
}
function resetGroupOpacity(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.origMat) { o.material.dispose(); o.material = o.userData.origMat; delete o.userData.origMat; }
    if (o.userData.keepTransparent) return; // HD glass keeps its own blend settings
    o.material.transparent = false;
    o.material.opacity = 1;
    if (o.userData.isTail) o.material.emissiveIntensity = 1.3;
    if (o.userData.isGlow) { o.material.transparent = true; o.material.opacity = 0; }
  });
}
function refreshCarMats(obj) {
  obj.group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.isTail) obj.tailMat = o.material;
    if (o.userData.isGlow) obj.glowMat = o.material;
  });
}

// ---------- Racing competitors (AI rivals, numbered) ----------
const COMPETITOR_COLORS = [0x2f7de1, 0x28b463, 0xf4d03f, 0xaf7ac5, 0xf39c12, 0x1abc9c, 0xf8f9f9, 0x2e4053, 0xec7063];
const COMP_VARIANTS = [
  { len: 1.05, wid: 1.05, hei: 0.95, spoiler: true, stripe: 0xffffff, wheel: 1.1, glow: true },
  { len: 0.92, wid: 1.0, hei: 1.05, spoiler: true, stripe: 0x111111, wheel: 0.95, glow: true },
  { len: 1.12, wid: 1.08, hei: 0.92, spoiler: true, stripe: 0xffffff, wheel: 1.15, glow: true },
  { len: 0.95, wid: 0.95, hei: 1.12, spoiler: false, stripe: 0xffd75e, wheel: 1.0, glow: true },
  { len: 1.0, wid: 1.02, hei: 1.0, spoiler: true, stripe: 0x111111, wheel: 1.05, glow: true },
  { len: 1.08, wid: 0.98, hei: 0.98, spoiler: true, stripe: 0xffffff, wheel: 1.12, glow: true },
  { len: 0.9, wid: 1.06, hei: 1.08, spoiler: false, stripe: 0xff5030, wheel: 0.92, glow: true },
  { len: 1.03, wid: 1.0, hei: 0.94, spoiler: true, stripe: 0x00d4ff, wheel: 1.08, glow: true },
  { len: 0.97, wid: 1.04, hei: 1.02, spoiler: true, stripe: 0xffffff, wheel: 1.0, glow: true }
];
const BOT_COUNT = 6; // 6 rival bot cars (owner choice: 6 reads better than 9) - everything else follows this constant
const competitors = [];
for (let i = 0; i < BOT_COUNT; i++) {
  const parts = buildCarMesh(COMPETITOR_COLORS[i], false, COMP_VARIANTS[i], String(i + 2));
  parts.group.visible = false;
  scene.add(parts.group);
  competitors.push({
    group: parts.group, wheels: parts.wheels, bodyMat: parts.bodyMat, tailMat: parts.tailMat, glowMat: parts.glowMat, flameMat: parts.flameMat, plateMesh: parts.plate, mpHuman: false, mpSeat: -1, mpTag: null,
    number: i + 2,
    skill: 0.82 + Math.random() * 0.18, baseAggression: 0.7 + Math.random() * 0.6, aggression: 0.7, tierFactor: 1, thirdTimer: 0, thirdBoostUsed: false, // all rivals share one per-level top speed (no slow tiers among rivals)
    state: 'idle', dist: 0, lanePos: 0, laneIdx: 2, speed: 0, baseSpeed: DIFFICULTIES[2].botTop / DISPLAY_SPEED, targetSpeed: 50, // placeholder at load; resetRace sets the per-level value
    boostT: 0, boostCharge: 0, boostMul: 0, nextBoostIn: 1 + Math.random() * 2, braking: false, hitCd: 0, airSpinAngle: 0,
    crashT: 0, flyT: 0, latVel: 0, yaw: 0, yawVel: 0, vy: 0, absY: 0, grounded: true, airTime: 0,
    finished: false, finishRank: 0, leader: null, gap: Infinity, countedPass: false, ghostT: 0, respawnAt: 0, landTimer: 0, approachStriker: null, prevLanePos: null,
    wild: false, wildT: 0 // occasional reckless spell that allows a same-parity bot-bot hit
  });
}

function vehAheadInfo(c, laneXPos) {
  let bestGap = Infinity, bestSpeed = 0, bestDist = Infinity, secondGap = Infinity, bestIsPlayer = false, bestLeader = null; // two cars immediately ahead
  const consider = (dist, x, spd, isPlayer, carObj) => {
    if (dist <= c.dist) return;
    if (Math.abs(x - laneXPos) > 2.6) return;
    const g = dist - c.dist;
    if (g < bestGap) { secondGap = bestGap; bestGap = g; bestSpeed = spd; bestDist = dist; bestIsPlayer = !!isPlayer; bestLeader = carObj; }
    else if (g < secondGap) secondGap = g;
  };
  competitors.forEach((o) => {
    if (o !== c && !o.ghostT && (o.state === 'racing' || o.state === 'crashed')) consider(o.dist, o.lanePos, o.speed, false, o);
  });
  if (playerDist > c.dist && !playerGhost.ghostT) consider(playerDist, playerX, speed, true, null);
  return { gap: bestGap, speed: bestSpeed, dist: bestDist, gap2: secondGap, leaderIsPlayer: bestIsPlayer, leader: bestLeader };
}

// ---------- Hit rules (README §5) ----------
// Player hits a rival: player gains a first-level boost (+1), rival disappears and reappears.
// Rival hits the player: rival gains a second-level boost (+2, activates LV2+), player loses one boost.
// Rival hits rival: striker gains one full boost level; the victim does NOT lose its boost charge.
function gainPlayerBoost() {
  // fuel is the ONLY boost source now: hitting a rival no longer pays boost
  updateRocketGauge(true);
  flashDeduction('deduct-hit');
}
function losePlayerBoost() {
  // The player loses ONE boost level per hit (README §5)
  if (boostCharge >= 1) boostCharge -= 1;
  else if (boostActive) stopBoost();
  else boostCharge = 0; // a part-filled charge is wiped by the hit
  updateRocketGauge(true);
  flashDeduction('deduct-hit');
}
function activateCompetitorBoost(c) {
  if ((c.boostCharge || 0) <= 0 || c.boostT > 0) return;
  const lvl = Math.max(1, Math.min(5, Math.floor(c.boostCharge || 0))); // FLOOR: bot charge is fractional now (driving trickle/air-drift) - a fractional index made BOOST_TIME[lvl] undefined and NaN-poisoned the car
  c.boostCharge = 0; // like the player: activating spends the whole charge
  c.boostT = BOOST_TIME[lvl];
  c.boostMul = BOOST_MUL[lvl]; // same boost multipliers as the player
  c.speed = Math.min((c.speed || 0) + 10, (c.baseSpeed || speedCapacity()) * c.boostMul); // visible surge kick // boost multiplies this car's own tier top speed
}
function gainBoostCompetitor(c, amount) {
  c.boostCharge = Math.min(5, (c.boostCharge || 0) + (amount || 1));
  activateCompetitorBoost(c); // surge away boosted right away
}
// Rival victims do NOT lose boost charge (README §5): no lose helper needed any more.

function flyOffCompetitor(c, dir) {
  // Player hit it on the ground: the rival flies tumbling off the road, then vanishes
  // and ghost-respawns just behind where it lands (handled in the 'flying' branch below)
  if (c.state !== 'racing') return;
  c.state = 'flying';
  c.flyT = 0;
  c.crashDist = c.dist; // hit spot; updated to the landing spot when it vanishes
  c.absY = roadY(c.dist);
  c.vy = 9 + Math.random() * 3;
  c.speed *= 0.55;
  c.latVel = dir * (11 + Math.random() * 4); // away from the player, off the road
  c.yawVel = dir * (2 + Math.random() * 1.5);
  c.yaw = c.group.rotation.y;
  c.airSpinAngle = 0; // tumble spin (c.yaw) takes over from here
  c.braking = true;
  c.approachStriker = null;
}

function launchPlayerFromRearHit(c) {
  // Rear-ended: your car disappears and reappears just behind the hit spot, ghosted
  state = 'respawning';
  respawnTimer = 0;
  hitDist = playerDist;
  hitLaneX = playerX;
  speedLines.classList.remove('active');
  if (boostActive) stopBoost();
  addShake(0.65); hitStop(0.09); impactFlash();
  crashSound();
  startFade(car, 0.35, () => { car.visible = false; });
}
function respawnPlayer() {
  playerDist = Math.max(2, hitDist - 8); // just behind the hit spot (the car that hit you is already further ahead)
  playerX = Math.max(-(ROAD_HALF - 1.5), Math.min(ROAD_HALF - 1.5, hitLaneX)); // never respawn back onto the shoulder/edge - always inside the drivable road
  speed = speedCapacity() * 0.6; vy = 0; grounded = true; airTime = 0;
  carAbsY = roadY(playerDist);
  steerSmooth = 0; turnHold = 0; carHeading = trackPoint(playerDist, 0).yaw; yawRateSmooth = 0; playerLatVel = 0; yawSpinVel = 0; spinAngle = 0; airSpinAngle = 0; spinSettleTarget = null; flightTurnAccum = 0; driftYawSmooth = 0; driftLatVel = 0; driftTime = 0;
  camXSmooth = null; camHeadingSmooth = null; camYSmooth = null; camZSmooth = null; lookXSmooth = null; lookYSmooth = null; lookZSmooth = null; airCamBlend = 0; camAirBlend = 0; timeScale = 1;
  car.rotation.set(0, 0, 0);
  cancelFaders(car); // a fall/hit fade must never outlive the respawn (it would sink + hide the car again)
  resetGroupOpacity(car);
  refreshCarMats(playerGhost);
  const tpCarPos = trackPoint(playerDist, playerX); car.position.set(tpCarPos.x, carAbsY, tpCarPos.z);
  car.visible = true;
  startGhost(playerGhost);
  addShake(0.15);
  state = 'playing';
}

function applySeatAppearance(partsLike, seat) {
  const col = MP_SEAT_COLORS[seat] || 0xffffff;
  if (partsLike.bodyMat) partsLike.bodyMat.color.setHex(col);
  if (partsLike.plateMesh) partsLike.plateMesh.material = plateMaterial(String(seat + 1));
  else if (partsLike.plate) partsLike.plate.material = plateMaterial(String(seat + 1));
}
function setupMultiplayerGrid(seats) {
  // seats: [{seat, name, isLocal}] sorted by seat. Humans only, same row, dead straight.
  mpMode = true;
  mpHumanCount = seats.length;
  const laneForSeat = (seat) => {
    if (seats.length === 2) return [1, 3][seat]; // 2P symmetric pair, same row
    if (seats.length === 3) return [2, 1, 3][seat]; // 3P captain centred, same row
    if (seat === 0) return 2; // 4-6P: captain back-centre...
    return [2, 1, 3, 0, 4][seat - 1]; // ...rivals fill the front row centre-out (only 5 lanes exist)
  };
  const distForSeat = (seat) => (seats.length >= 4 && seat !== 0 ? 12 : 0); // 4-6P: captain alone on the back row
  const heading0 = trackPoint(0, 0).yaw;
  const localSeat = seats.find((s) => s.isLocal);
  playerDist = distForSeat(localSeat.seat); playerX = LANE_X[laneForSeat(localSeat.seat)]; speed = 0;
  carAbsY = roadY(playerDist); vy = 0; grounded = true; airTime = 0; landTimer = 0;
  car.rotation.set(0, heading0, 0);
  carHeading = heading0; yawRateSmooth = 0;
  const tpCarPos = trackPoint(playerDist, playerX); car.position.set(tpCarPos.x, carAbsY, tpCarPos.z);
  car.visible = true;
  applySeatAppearance(playerParts, localSeat.seat);
  let slot = 0;
  seats.forEach((s) => {
    if (s.isLocal) return;
    const c = competitors[slot++];
    c.mpHuman = true; c.mpSeat = s.seat;
    c.state = 'racing'; c.finished = false; c.dist = distForSeat(s.seat);
    c.laneIdx = laneForSeat(s.seat); c.lanePos = LANE_X[c.laneIdx];
    c.speed = 0; c.baseSpeed = speedCapacity(); c.tierFactor = 1; // MP: the same ELITE car for every human
    c.boostCharge = 0; c.boostT = 0; c.boostMul = 0; c.hitCd = 0; c.thirdTimer = 0; c.thirdBoostUsed = false;
    c.latVel = 0; c.yaw = 0; c.yawVel = 0; c.vy = 0; c.grounded = true; c.airTime = 0; c.landTimer = 0; c.flyT = 0;
    c.approachStriker = null; c.prevLanePos = c.lanePos; c.countedPass = false;
    c.absY = roadY(c.dist);
    const tpCPos = trackPoint(c.dist, c.lanePos); c.group.position.set(tpCPos.x, c.absY, tpCPos.z);
    c.group.rotation.set(0, heading0, 0);
    c.group.visible = true;
    applySeatAppearance(c, s.seat);
  });
  for (let i = slot; i < competitors.length; i++) {
    const c = competitors[i];
    c.mpHuman = false; c.mpSeat = -1; c.state = 'idle'; c.respawnAt = 1e9; c.group.visible = false;
  }
}
function startPlayerFlyOff(dir) {
  // Multiplayer victim at home: your own car tumbles off the road, vanishes, then ghost-respawns (respawnPlayer)
  if (state !== 'playing') return;
  state = 'flyingoff';
  hitDist = playerDist; hitLaneX = playerX;
  mpFly = { t: 0, vy: 10 + Math.random() * 2, latVel: dir * 12, yaw: car.rotation.y, yawVel: dir * 2.2 };
  speedLines.classList.remove('active');
  if (boostActive) stopBoost();
  addShake(0.55); hitStop(0.08); impactFlash();
  crashSound();
}
function updatePlayerFlyOff(dt) {
  if (!mpFly) return;
  mpFly.t += dt;
  speed = Math.max(0, speed - 42 * dt);
  playerDist += speed * dt;
  playerX += mpFly.latVel * dt;
  playerX = Math.max(-(ROAD_HALF + 6), Math.min(ROAD_HALF + 6, playerX));
  mpFly.latVel *= Math.exp(-0.6 * dt);
  mpFly.vy -= 36 * dt;
  carAbsY += mpFly.vy * dt;
  const floorY = roadY(playerDist) - 0.18;
  if (carAbsY < floorY) { carAbsY = floorY; mpFly.vy *= -0.25; if (Math.abs(mpFly.vy) < 1) mpFly.vy = 0; }
  mpFly.yawVel *= Math.exp(-1.4 * dt);
  mpFly.yaw += mpFly.yawVel * dt;
  const tpCarPos = trackPoint(playerDist, playerX); car.position.set(tpCarPos.x, carAbsY, tpCarPos.z);
  car.rotation.y = mpFly.yaw;
  car.rotation.x = Math.atan2(mpFly.vy, Math.max(speed, 1)) * 0.8;
  wheels.forEach((w) => { w.rotation.x -= (speed * dt) / 0.42; });
  if (mpFly.t >= 0.8) { mpFly = null; respawnPlayer(); } // vanish + ghost-respawn behind the hit spot
}
function startPlayerFall(hitOverride) {
  // Mountain world cliff: drove off the left hillside edge - tumble down the slope, then ghost-respawn on the road behind (respawnPlayer, same cost as a crash)
  // Water ravine splash reuses this tumble: hitOverride places the respawn before the ramp lip (respawnPlayer lands 8 behind hitDist)
  if (state !== 'playing') return;
  state = 'fallingoff';
  hitDist = hitOverride != null ? hitOverride : playerDist; hitLaneX = -9; // respawn back on the road (left lane), just behind the edge
  fallFly = { t: 0, vy: Math.min(vy, 0), latVel: -7, yaw: car.rotation.y, yawVel: -2.4, faded: false };
  speedLines.classList.remove('active');
  if (boostActive) stopBoost();
  addShake(0.55); hitStop(0.08); impactFlash();
  crashSound();
}
function updatePlayerFall(dt) {
  if (!fallFly) return;
  fallFly.t += dt;
  speed = Math.max(0, speed - 30 * dt);
  playerDist += speed * dt;
  playerX += fallFly.latVel * dt;
  playerX = Math.max(-(ROAD_HALF + 18), Math.min(ROAD_HALF + 2.4, playerX));
  fallFly.latVel *= Math.exp(-0.8 * dt);
  fallFly.vy -= 36 * dt;
  carAbsY += fallFly.vy * dt;
  const zoneNow = ZONES[zoneAt(playerDist)];
  const floorY = roadY(playerDist) - 0.18 + (zoneNow.layout === 'mountain' ? groundLiftAt(playerX, zoneNow) : 0); // land/bounce on the hillside slope below the road
  if (carAbsY < floorY) { carAbsY = floorY; fallFly.vy *= -0.25; if (Math.abs(fallFly.vy) < 1) fallFly.vy = 0; }
  fallFly.yawVel *= Math.exp(-1.2 * dt);
  fallFly.yaw += fallFly.yawVel * dt;
  const tpCarPos = trackPoint(playerDist, playerX); car.position.set(tpCarPos.x, carAbsY, tpCarPos.z);
  car.rotation.y = fallFly.yaw;
  car.rotation.x = Math.atan2(fallFly.vy, Math.max(speed, 1)) * 0.8;
  wheels.forEach((w) => { w.rotation.x -= (speed * dt) / 0.42; });
  if (fallFly.t >= 0.88 && !fallFly.faded) { fallFly.faded = true; startFade(car, 0.15, () => { car.visible = false; }); } // vanish before respawning (fade ends 1.03 < respawn 1.05, and respawnPlayer also cancels any late fade)
  if (fallFly.t >= 1.05) { fallFly = null; respawnPlayer(); }
}
window.setupMultiplayerGrid = setupMultiplayerGrid;
window.startPlayerFlyOff = startPlayerFlyOff;
window.mpVictimHit = (dir) => { losePlayerBoost(); startPlayerFlyOff(dir); };

// Ghost mode for regenerated vehicles: semi-transparent for 3s, no collisions meanwhile
function startGhost(obj) {
  obj.ghostT = 3;
  obj.group.traverse((o) => {
    if (o.isMesh) {
      if (!o.userData.origMat) o.userData.origMat = o.material;
      o.material = o.userData.origMat.clone();
      o.material.transparent = true;
      o.material.opacity = 0.45; // ghosted but clearly visible (0.3 read as "car gone")
    }
  });
  refreshCarMats(obj);
}
function updateGhost(obj, dt) {
  if (!obj.ghostT) return;
  obj.ghostT -= dt;
  const p = 1 - Math.max(0, obj.ghostT) / 3;
  const op = 0.45 + 0.55 * p;
  obj.group.traverse((o) => { if (o.isMesh) o.material.opacity = op; });
  if (obj.ghostT <= 0) {
    obj.ghostT = 0;
    resetGroupOpacity(obj.group);
    refreshCarMats(obj);
    if (obj.glowMat) obj.glowMat.opacity = 0;
  }
}

function respawnCompetitor(c) {
  // Reappear just behind where the crash/landing happened (capped near the
  // player), never teleported far ahead to a place it couldn't have reached
  const target = (c.crashDist !== undefined ? c.crashDist : playerDist + 40) - 8;
  let dist = Math.max(playerDist - 60, Math.min(target, playerDist + 105));
  dist = Math.max(2, Math.min(dist, TOTAL_DIST - 10));
  const lanes = [c.laneIdx, ...LANE_X.map((_, idx) => idx).filter((l) => l !== c.laneIdx).sort(() => Math.random() - 0.5)];
  for (const lane of lanes) {
    const x = LANE_X[lane];
    const blocked = competitors.some((o) => o !== c && o.state !== 'idle' && Math.abs(o.lanePos - x) < 2.6 && Math.abs(o.dist - dist) < 14)
      || (Math.abs(playerX - x) < 2.6 && Math.abs(playerDist - dist) < 14);
    if (blocked) continue;
    c.state = 'racing'; c.finished = false; c.dist = dist; c.laneIdx = lane; c.lanePos = x;
    c.speed = (c.baseSpeed || speedCapacity()) * 0.55; c.boostT = 0; c.boostMul = 0; c.nextBoostIn = 0.8 + Math.random() * 1.4; c.hitCd = 0; c.braking = false; // stored boostCharge survives: hit rivals do not lose it (README §5)
    c.latVel = 0; c.yaw = 0; c.yawVel = 0; c.vy = 0; c.respawnAt = 0; c.grounded = true; c.airTime = 0; c.landTimer = 0; c.flyT = 0; c.approachStriker = null; c.prevLanePos = null; c.airSpinAngle = 0;
    resetGroupOpacity(c.group); refreshCarMats(c);
    if (c.glowMat) c.glowMat.opacity = 0;
    if (c.flameMat) c.flameMat.opacity = 0;
    c.tailMat.emissiveIntensity = 1.3;
    c.absY = roadY(dist);
    const tpResp = trackPoint(dist, x);
    c.group.position.set(tpResp.x, c.absY, tpResp.z);
    c.group.rotation.set(0, 0, 0);
    c.group.visible = true;
    startGhost(c);
    return;
  }
  c.respawnAt = clock.elapsedTime + 0.5; // every lane blocked right now: retry shortly
}

function updateCompetitors(dt) {
  competitors.forEach((c) => {
    if (c.state === 'idle' && c.respawnAt != null && clock.elapsedTime >= c.respawnAt) respawnCompetitor(c);
    if (c.ghostT > 0) updateGhost(c, dt);
    if (c.hitCd > 0) c.hitCd -= dt;
    if (c.state === 'idle' || c.state === 'fading') return;
    if (mpMode && c.mpHuman) return; // remote human: posed by multiplayer interpolation, never AI-driven

    if (c.state === 'flying') {
      // Knocked flying by the player: tumbles off the road, then vanishes and ghost-respawns behind where it lands
      c.flyT += dt;
      c.speed = Math.max(0, c.speed - 42 * dt); // sheds forward speed fast: lands nearby, not far ahead
      c.dist += c.speed * dt;
      c.lanePos += c.latVel * dt;
      c.latVel *= Math.exp(-0.6 * dt);
      c.vy -= 36 * dt;
      c.absY += c.vy * dt;
      const floorY = roadY(c.dist) - 0.2;
      if (c.absY < floorY) { c.absY = floorY; c.vy *= -0.25; if (Math.abs(c.vy) < 1) c.vy = 0; }
      c.yaw += c.yawVel * dt;
      c.yawVel *= Math.exp(-1.4 * dt);
      const tpCPos = trackPoint(c.dist, c.lanePos); c.group.position.set(tpCPos.x, c.absY, tpCPos.z);
      c.group.rotation.y = c.yaw;
      c.group.rotation.x = Math.atan2(c.vy, Math.max(c.speed, 1)) * 0.8;
      c.wheels.forEach((w) => { w.rotation.x -= Math.min(0.45, (c.speed * dt) / 0.42); });
      c.tailMat.emissiveIntensity = 1.3;
      if (c.flyT > 0.8) { c.crashDist = c.dist; c.state = 'idle'; c.group.visible = false; c.respawnAt = clock.elapsedTime + 0.1; }
      return;
    }

    if (c.state !== 'racing') return;

    // FINISHED rivals roll out just past the line and STOP - the circuit loops, so without this
    // the same car kept coming round again after completing its 2 laps.
    if (c.finished) {
      c.speed = Math.max(0, c.speed - 60 * dt);
      c.dist = Math.min(TOTAL_DIST + 6, c.dist + c.speed * dt);
      c.grounded = true; c.vy = 0; c.boostT = 0;
      c.absY = roadY(c.dist);
      const tpFinC = trackPoint(c.dist, c.lanePos);
      c.group.position.set(tpFinC.x, c.absY, tpFinC.z);
      c.group.rotation.set(0, tpFinC.yaw, 0);
      c.wheels.forEach((w) => { w.rotation.x -= Math.min(0.45, (c.speed * dt) / 0.42); });
      c.tailMat.emissiveIntensity = c.speed > 1 ? 4.2 : 1.3;
      return;
    }

    // --- AI from the owner's level table: reaction delay sets the decision cadence, intelligence sets how
    // well it judges lanes, overtaking ability whether it tries a pass, collision avoidance whether it brakes. ---
    const cfg = diffCfg();
    const own = vehAheadInfo(c, c.lanePos);
    c.laneThinkT = c.laneThinkT == null ? Math.random() * cfg.react : c.laneThinkT - dt;
    if (c.laneThinkT <= 0) {
      c.laneThinkT = cfg.react * (0.75 + Math.random() * 0.5); // reaction delay (1.5s at L1 ... 0.2s at L5)
      c.avoidNow = Math.random() < cfg.avoid; // collision-avoidance roll for this reaction window
      const boxedIn = own.gap < 30 && !(own.leaderIsPlayer && speed < speedCapacity() * 0.65); // (behind a slow player: hold the line, README §5.3)
      if (boxedIn && Math.random() < cfg.overtake) { // overtaking ability: 0% never attempts, 95% almost always
        let bestLane = c.laneIdx;
        let bestGap = own.gap - (cfg.ai >= 4 ? Math.max(0, 18 - (own.gap2 || Infinity)) * 0.5 : 0); // only smart bots weigh the 2nd car ahead
        const offs = cfg.ai >= 3 ? [-1, 1, -2, 2] : [-1, 1]; // intelligence: how many lanes it even considers
        const noise = (5 - cfg.ai) * 4; // dumb bots misjudge lanes by up to +-4 ... 0
        offs.forEach((off) => {
          const nl = c.laneIdx + off;
          if (nl < 0 || nl >= LANE_X.length) return;
          if (cfg.ai >= 2) { // only smarter bots check for a car alongside (dumb ones merge into it)
            const sideBlocked = competitors.some((o) => o !== c && o.state !== 'idle' && Math.abs(o.dist - c.dist) < 12 && Math.abs(o.lanePos - LANE_X[nl]) < 2.8)
              || (Math.abs(playerDist - c.dist) < 12 && Math.abs(playerX - LANE_X[nl]) < 2.8);
            if (sideBlocked) return;
          }
          const infoN = vehAheadInfo(c, LANE_X[nl]);
          const g = infoN.gap - Math.max(0, 18 - (infoN.gap2 || Infinity)) * 0.5 + (Math.random() - 0.5) * noise;
          if (g > bestGap + (Math.abs(off) * 3) / c.aggression) { bestGap = g; bestLane = nl; }
        });
        c.laneIdx = bestLane;
      }
    }

    let target = c.baseSpeed; // this rival's fixed tier top speed -- same in every environment, and the SAME 62 as the player (no curve ease-off: the old -6..12% curve cut on this ever-curving circuit held rivals at ~56-58 while the player held 62, and follow-the-leader logic cascaded that through the pack - rivals looked slow)

    if (c.boostT > 0) { c.boostT -= dt; target *= (c.boostMul || BOOST_MUL[3]); } // same boost multipliers as the player (fallback mid-tier if mul missing)
    // --- Human-like boost: charge from driving (brake/turn/slide/flight, mirroring the player), bank it, spend with intent ---
    if (c.boostGreed == null) { c.boostGreed = 0.3 + Math.random() * 0.7; c.boostThinkT = Math.random() * 0.3; }
    {
      const laneDeltaPre = LANE_X[c.laneIdx] - c.lanePos;
      const hardTurn = Math.abs(laneDeltaPre) > 1.5;
      const capC = DRIVING_CHARGE_CAP; // same 2.5 driving cap as the player
      if (c.braking && c.speed > 20) addBotCharge(c, dt * 0.08, capC); // braking charges (x level multiplier)
      if (hardTurn && c.speed > 15) addBotCharge(c, dt * 0.1, capC); // turning charges
      if (c.grounded && c.braking && hardTurn && c.speed > 12) // slide charging while boxed-in lane-changing behind traffic: DISTANCE-based like the player's
        addBotCharge(c, (c.speed * dt) / DRIFT_DIST_PER_LEVEL, capC);
      // (no pace/accelerator charging - owner rule: accelerating never increases boost)
      { const tsC = tunnelSurfacesAt(c.dist, ZONES[zoneAt(c.dist)], c.lanePos); if (c.grounded && tsC) { const lvlC = (tsC.roof != null && c.absY >= tsC.roof - 0.5) ? 2 : (tsC.mid != null && c.absY >= tsC.mid - 0.5 ? 1 : 0); if (lvlC === 2) c.boostCharge = Math.min(5, (c.boostCharge || 0) + dt * ROOF_BOOST_RATE); else if (lvlC === 1) c.boostCharge = Math.min(5, (c.boostCharge || 0) + dt * MID_BOOST_RATE); } } // deck bonuses are a location reward, not acceleration (can exceed 2.5)
      if (own.gap < 45 && c.speed > c.baseSpeed * 0.85) addBotCharge(c, dt * 0.05, capC); // attacking the car ahead: hunting charges boost
      if (own.gap < 25 && c.speed > c.baseSpeed * 0.85) addBotCharge(c, dt * 0.09, capC); // nose-to-tail fighting: close-quarters hunting charges boost faster
    }
    c.boostThinkT -= dt; // spend decisions on a staggered human cadence
    if (c.boostThinkT <= 0) {
      c.boostThinkT = 0.1 + cfg.react * 0.25 + Math.random() * 0.1; // slower reactions = slower boost choices
      const chargeC = c.boostCharge || 0;
      if (c.boostT <= 0 && chargeC >= 1 && c.grounded) { // humans bank boost in the air and spend it on touchdown
        const clearAhead = own.gap > 10;
        const overtake = own.gap < 42 && own.gap > 7;
        const justLanded = (c.landTimer || 0) > 0;
        const chasingPlayer = c.dist < playerDist && (playerDist - c.dist) < 60;
        const threatened = competitors.some((o) => o !== c && o.state === 'racing' && o.dist < c.dist && (c.dist - o.dist) < 11 && o.speed > c.speed + 2)
          || (playerDist < c.dist && (c.dist - playerDist) < 11 && speed > c.speed + 2);
        const holdFor = 1; // rivals spend boost at the first real opportunity (banking to LV2+ made them look slow vs the player)
        const finalPush = playerDist > LAP_DIST && chargeC >= 2 && clearAhead;
        if (threatened || justLanded || finalPush || (clearAhead && chargeC >= 3) || (overtake && chargeC >= holdFor) || (chasingPlayer && clearAhead && chargeC >= holdFor)) {
          activateCompetitorBoost(c);
          c.laneThinkT = 0; // commit to the pass: re-evaluate lane immediately
        }
      }
    }
    if (c.glowMat) c.glowMat.opacity += ((c.boostT > 0 ? 0.55 : 0) - c.glowMat.opacity) * dampFactor(8, dt);
    if (c.flameMat) { // rival exhaust fire: yellow small boost, red big boost
      c.flameMat.color.setHex((c.boostMul || 0) >= 1.65 ? 0xff3b2a : 0xffd75e);
      c.flameMat.opacity += ((c.boostT > 0 ? 0.9 : 0) - c.flameMat.opacity) * dampFactor(12, dt);
    }

    // Third-place max boost (BOTS ONLY - never the human player): a rival 3s continuously in 3rd earns an activated LV3 boost, once per race
    if (c.tierFactor === 1) {
      let rnk = 1 + (playerDist > c.dist ? 1 : 0);
      competitors.forEach((o) => { if (o !== c && o.state !== 'idle' && o.dist > c.dist) rnk++; });
      if (rnk === 3 && !c.thirdBoostUsed) {
        c.thirdTimer += dt;
        if (c.thirdTimer >= 3) {
          c.thirdBoostUsed = true; c.thirdTimer = 0;
          c.boostCharge = 0; c.boostT = BOOST_TIME[5]; c.boostMul = BOOST_MUL[5]; // third-place bots earn the MAX boost (LV5)
          c.speed = Math.min(c.speed + 6, c.baseSpeed * c.boostMul);
        }
      } else if (rnk !== 3) c.thirdTimer = 0;
    }

    // Braking skill: better bots spot trouble earlier and slow down harder; sloppy ones barely react.
    const brakeGap = 4 + cfg.botBrake * 12; // 6.4 units at L1 ... 15.4 at L5
    if (own.gap < brakeGap && !own.leaderIsPlayer) {
      if (c.avoidNow) target = Math.min(target, own.speed * (0.5 + 0.45 * cfg.botBrake)); // avoids the car ahead
      else target = Math.min(target, own.speed * 0.97); // failed the avoidance roll: keeps pushing into it
    }
    // Dynamic rival pace (bot-brain.js): their ceiling RISES with your speed, so as you get
    // faster they get faster too - capped so they stay beatable.
    const effTop = c.baseSpeed * (window.BOT_BRAIN ? BOT_BRAIN.speedFactor(speed, c.baseSpeed) : 1);
    const pace = Math.max(effTop * 0.85, Math.min(effTop * 1.1, speed * 1.03)); // stay on the player's pace
    target = Math.min(target, pace);
    c.braking = target < c.speed - 2;
    c.accelMeter = Math.min(1, (c.accelMeter || 0) + (window.BOT_BRAIN ? BOT_BRAIN.accelFill(c.speed, c.baseSpeed, dt) : (0.02 + 0.24 * Math.min(1, c.speed / Math.max(1, c.baseSpeed))) * dt));
    const stageC = 1 + Math.min(2, Math.floor(c.accelMeter * 3 - 1e-6));
    target = Math.min(target, effTop * (LEVEL_FRACTIONS[stageC] || 1)); // stage-capped top speed, scaled with the player's speed
    const rateC = target > c.speed ? cfg.botAccel * LEVEL_RATES[stageC] : Math.max(20, cfg.botBrake * 90); // accel = % of YOUR max accel, brake = % of your 90/s straight braking
    c.speed = target > c.speed ? Math.min(target, c.speed + rateC * dt) : Math.max(target, c.speed - rateC * dt);
    c.tailMat.emissiveIntensity = c.braking ? 4.2 : 1.3;

    const laneDelta = LANE_X[c.laneIdx] - c.lanePos;
    const latCapC = 13 * dt * (c.grounded ? 1 : 0.7); // rivals change lanes more freely now (was 9)
    c.lanePos += Math.max(-latCapC, Math.min(latCapC, laneDelta * dt * 4.5));
    c.lanePos += (c.latVel || 0) * dt;
    c.latVel *= Math.exp(-3 * dt);

    // Same jump physics as the player: launch off crests, fly, land, slope gravity
    if (c.landTimer > 0) c.landTimer -= dt;
    const surfAtC = (d) => { const ts = tunnelSurfacesAt(d, ZONES[zoneAt(d)], c.lanePos); let best = roadY(d); if (ts) { if (ts.mid != null && c.absY >= ts.mid - 0.5) best = Math.max(best, ts.mid); if (ts.roof != null && c.absY >= ts.roof - 0.5) best = Math.max(best, ts.roof); } return best; }; // highest glass deck at/below the car (mid ledge or roof), axle-sampled below
    const sCF = surfAtC(c.dist + 3), sCB = surfAtC(c.dist - 6);
    const slopeBackC = Math.abs(sCF - sCB) > 1.5 ? 0 : (sCF - sCB) / 9; // slope of the driven surface (road/deck); a deck edge is not a launch slope (same guard as the player: no one-frame snap from the tunnel roof)
    if (c.grounded) {
      const capC = c.baseSpeed * (c.boostT > 0 ? (c.boostMul || BOOST_MUL[3]) : 1) * 1.3; // fallback mid-tier mul if unset
      c.speed = Math.max(0, Math.min(capC, c.speed - slopeBackC * 14 * dt));
    }
    const prevDistC = c.dist;
    c.dist += c.speed * dt;
    // Parity rule: odd bots collide with odd, even with even (see the bot-bot hit block). During an occasional
    // "wild" spell a bot may tailgate a SAME-PARITY leader into contact; otherwise it never rear-ends a rival.
    c.wildT = (c.wildT || 0) - dt;
    if (c.wildT <= 0) { c.wildT = 2 + Math.random() * 2.5; c.wild = Math.random() < 0.3; } // re-rolled every 2-4.5s: hits happen sometimes, not constantly
    const leaderC = own.leader;
    const ramSameParity = !!(leaderC && c.wild && (leaderC.number % 2) === (c.number % 2));
    if (own.dist !== Infinity && own.gap < 9 && !own.leaderIsPlayer && !ramSameParity) c.dist = Math.max(prevDistC, Math.min(c.dist, own.dist - 9)); // never rear-end a rival leader (and never snap backwards); player leader: closing in is allowed and resolved as a hit below
    for (const f of fuels) { // rivals grab road fuel too (instant full meter, consumed unless already full; height-checked like the player)
      if (!f.taken && (c.boostCharge || 0) < 5 && Math.abs(c.dist - (Math.floor(c.dist / LAP_DIST) * LAP_DIST + f.dist)) < 3.0 && Math.abs(c.lanePos - f.laneX) < 2.9 && Math.abs(c.absY - f.baseY) < 4.0) { f.taken = true; f.group.visible = false; f.respawnT = FUEL_RESPAWN_S; c.boostCharge = Math.min(5, (c.boostCharge || 0) + FUEL_PER_CAN); break; }
    }
    if (c.grounded) {
      c.vy = slopeBackC * Math.max(c.speed, 0) * 1.3; // same launch factor as the player
      c.flightLevel = flightLevelForSpeed(c.speed); // same 3 flight tiers by launch speed (slow/medium/very high)
      if (c.vy > FLIGHT_LEVELS[c.flightLevel].vyCap) c.vy = FLIGHT_LEVELS[c.flightLevel].vyCap; // hard flight cap like the player: never above its tier, LV3 max
      c.absY += c.vy * dt;
      const surfC = Math.max(surfAtC(c.dist), surfAtC(c.dist + 2.2), surfAtC(c.dist - 2.2), surfAtC(c.dist + 3.8), surfAtC(c.dist - 3.8)); // axle + body-extreme samples: bridges crests/valleys and clears the full body length (tunnel roof included via surfAtC)
      if (c.absY > surfC + 0.02 && c.vy > 0.5) { c.grounded = false; c.airTime = 0; }
      else if (surfC < c.absY - 0.5) { c.grounded = false; c.airTime = 0; c.vy = Math.min(c.vy, 0); } // drove off the roof's far edge: fall, don't snap down
      else c.absY = surfC;
    } else {
      c.airTime += dt;
      c.vy -= 36 * dt;
      c.absY += c.vy * dt;
      if (c.speed > 18) { // AIR DRIFT for bots: like the player, bots spin a full round in EVERY flight above 18 u/s (tyres down, momentum unchanged), speed-scaled
        const spinRateC = Math.min(17, Math.max(6, c.speed * 0.27));
        const dirC = laneDelta !== 0 ? Math.sign(laneDelta) : (c.latVel >= 0 ? 1 : -1);
        const intenC = Math.max(0.55, Math.min(1, Math.abs(laneDelta) / 3)); // straight flights still spin at >=55% (showboat rounds), lane-change flights full rate
        const spinDeltaC = -dirC * intenC * spinRateC * dt;
        c.airSpinAngle = (c.airSpinAngle || 0) + spinDeltaC; // visuals
        addBotCharge(c, Math.abs(spinDeltaC) / SPIN_RAD_PER_LEVEL); // same as the player: 3 full rounds = +1 level
      }
      const surfC = Math.max(surfAtC(c.dist), surfAtC(c.dist + 2.2), surfAtC(c.dist - 2.2), surfAtC(c.dist + 3.8), surfAtC(c.dist - 3.8)); // axle + body-extreme surface for landings (roof included, descending only)
      if (c.absY <= surfC && c.vy <= 0) {
        c.absY = surfC; c.grounded = true; c.landTimer = 0.3; c.vy = 0; c.airTime = 0;
        if (c.airSpinAngle) { c.yaw = settleAirSpin((c.yaw || 0) + c.airSpinAngle); c.airSpinAngle = 0; } // same 45-deg landing rule as the player
      }
    }
    const tpRace = trackPoint(c.dist, c.lanePos);
    const dy = (surfAtC(c.dist + 2.2) - surfAtC(c.dist - 2.2)) / 4.4; // axle-to-axle slope: rival pitch matches ground under both axles
    c.group.position.set(tpRace.x, c.absY, tpRace.z);
    c.yaw = (c.yaw || 0) * Math.exp(-2 * dt);
    const latVelVisC = dt > 0 && c._posePrevLane != null ? (c.lanePos - c._posePrevLane) / dt : 0;
    c._posePrevLane = c.lanePos;
    const yawVisC = -Math.max(-0.38, Math.min(0.38, Math.atan2(latVelVisC, Math.max(c.speed, 12)))) * 0.85; // nose follows velocity in lane changes
    c.group.rotation.y = tpRace.yaw + c.yaw + yawVisC + (c.airSpinAngle || 0); // + air-drift spin while flying
    const wheelSteerC = Math.max(-1, Math.min(1, latVelVisC / 14)) * 0.45;
    if (c.wheels[0]) { c.wheels[0].rotation.y = wheelSteerC; c.wheels[1].rotation.y = wheelSteerC; }
    const targetPitchC = c.grounded ? Math.atan(dy) : Math.atan2(c.vy, Math.max(c.speed, 1)) * 0.8; // YXZ groups: +atan(dy) = nose up on uphill at every heading (see buildCarMesh)
    c.group.rotation.x += (targetPitchC - c.group.rotation.x) * dampFactor(16, dt);
    c.wheels.forEach((w) => { w.rotation.x -= Math.min(0.45, (c.speed * dt) / 0.42); });

    if (!c.finished && c.dist >= TOTAL_DIST) {
      c.finished = true;
      c.finishRank = ++finishCounter;
    }

    // Overtaken by the player: counted for the results tally only (no score, no boost)
    if (!c.countedPass && c.dist < playerDist - 3.5) {
      c.countedPass = true;
      obstaclesCrossed++;
    }
    if (c.dist > playerDist + 12) c.countedPass = false;
  });

  if (!mpMode) {
  // Competitor <-> competitor collisions: the striker gains booster, the victim loses
  // booster (if it has any) and both separate with a jolt. They NEVER disappear here --
  // a rival only disappears/reappears when the PLAYER hits it.
  for (let i = 0; i < competitors.length; i++) {
    for (let j = i + 1; j < competitors.length; j++) {
      const a = competitors[i], b = competitors[j];
      if ((a.number % 2) !== (b.number % 2)) continue; // PARITY RULE: odd bots hit odd bots, even hit even - never odd-vs-even
      if (!a.wild && !b.wild) continue; // exceptional case only: a hit needs one of them in a reckless spell ("sometime", not every frame)
      if (a.state !== 'racing' || b.state !== 'racing' || a.ghostT > 0 || b.ghostT > 0) continue;
      if (a.hitCd > 0 || b.hitCd > 0) continue; // one transfer per hit, while they separate
      if ((a.absY - roadY(a.dist)) > 2.4 || (b.absY - roadY(b.dist)) > 2.4) continue; // flying over each other
      if (Math.abs(a.dist - b.dist) < 8 && Math.abs(a.lanePos - b.lanePos) < 2.6) {
        const striker = a.dist !== b.dist ? (a.dist < b.dist ? a : b) : (a.speed >= b.speed ? a : b); // the car behind hits
        const victim = striker === a ? b : a;
        const dir = victim.lanePos >= striker.lanePos ? 1 : -1;
        gainBoostCompetitor(striker); // striker: gains one full boost level, surges away
        // victim: does NOT lose its available boost charge (README §5) -- it keeps racing, just slowed by the jolt
        victim.speed *= 0.45;
        victim.latVel = dir * 6;      // separating jolt apart
        victim.yawVel = dir * 1.6;
        victim.yaw = 0;
        striker.latVel = -dir * 2;
        striker.hitCd = 1; victim.hitCd = 1;
        // No crash sound for AI-only collisions (only player-involved crashes are audible)
        if (Math.abs(a.dist - playerDist) < 60) addShake(0.15); // distant rival rumble: small tier, no hit-stop
      }
    }
  }

  // (No wreck block any more: rivals you hit fly off the road -- see the 'flying' branch in updateCompetitors)

  // Player <-> competitor collisions: the car BEHIND hits the car ahead.
  // Striker gains booster, victim loses booster (if it has any) -- and the victim
  // disappears and reappears (only ever involving the player, never rival-vs-rival).
  // Contact needs the cars' height bands to meet: flying OVER a rival with clear
  // height above it is NOT a hit (it used to be, via the airborne bypass); descending
  // onto its roof or clipping it mid-air at matching height still counts.
  competitors.forEach((c) => {
    if (c.state !== 'racing' || c.ghostT > 0 || playerGhost.ghostT > 0 || state !== 'playing') return;
    const rel = c.dist - playerDist;
    const playerClear = carAbsY - roadY(playerDist);
    const compClear = c.absY - roadY(c.dist);
    const playerAirborne = !grounded || landTimer > 0 || airTime > 0; // flying, or in the landing window
    const compAirborne = !c.grounded || (c.landTimer || 0) > 0 || (c.airTime || 0) > 0;
    const verticallyOverlapping = playerClear < 2.4 && compClear < 2.4;
    const airContact = Math.abs(carAbsY - c.absY) < 1.6; // height bands meet (roof landing / mid-air clip), not merely airborne somewhere above
    const laneDiff = c.lanePos - playerX;
    const rivalLatVelNow = (c.prevLanePos == null || dt <= 0) ? 0 : (c.lanePos - c.prevLanePos) / dt;
    c.prevLanePos = c.lanePos;
    // Record who is hitting whom as soon as the cars come together. Using the instantaneous
    // sign of rel at contact misclassifies passes/side-swipes (rel flips as cars cross), which
    // made the player's own hits disappear the player. Clear rear-end approaches win, except
    // side-by-side contacts, where whoever steered into the other is the striker.
    if (Math.abs(rel) > 12 || Math.abs(laneDiff) > 4.5) c.approachStriker = null; // separated: forget the approach
    if (!c.approachStriker && (verticallyOverlapping || airContact) && Math.abs(rel) < 10 && Math.abs(laneDiff) < 3.6) {
      const behindStriker = rel > 0.6 ? 'player' : rel < -0.6 ? 'rival' : null;
      const behindClosing = rel > 0.6 && speed > c.speed + 0.5 ? 'player' : rel < -0.6 && c.speed > speed + 0.5 ? 'rival' : null;
      const playerInto = Math.sign(playerLatVelNow) === Math.sign(laneDiff) && Math.abs(playerLatVelNow) > 1;
      const rivalInto = laneDiff !== 0 && Math.sign(rivalLatVelNow) === -Math.sign(laneDiff) && Math.abs(rivalLatVelNow) > 1;
      let lateralStriker = null;
      if (playerInto && rivalInto) lateralStriker = Math.abs(playerLatVelNow) >= Math.abs(rivalLatVelNow) ? 'player' : 'rival';
      else if (playerInto) lateralStriker = 'player';
      else if (rivalInto) lateralStriker = 'rival';
      let decided = null;
      if (Math.abs(rel) > 1.5 && behindClosing) decided = behindClosing;
      else if (lateralStriker) decided = lateralStriker;
      else if (behindClosing) decided = behindClosing;
      else if (behindStriker) decided = behindStriker;
      else decided = speed >= c.speed ? 'player' : 'rival';
      c.approachStriker = decided;
    }
    if (Math.abs(rel) < 5.0 && Math.abs(laneDiff) < 2.7 && (verticallyOverlapping || airContact)) {
      const sideDir = c.lanePos >= playerX ? 1 : -1;
      const striker = c.approachStriker || (rel < 0 ? 'rival' : 'player'); // fallback only for cars spawned already overlapping
      if (striker === 'rival') {
        // Rival behind hits YOU: you lose booster, disappear, and reappear just behind
        // the hit spot ghosted -- the rival (already boosted) is a little further ahead
        // of that spot, and surges away as soon as play resumes
        if (c.hitCd > 0) return;
        c.hitCd = 2.5;
        playerHitCd = 1;
        losePlayerBoost(); // player loses one boost per hit
        gainBoostCompetitor(c, 2); // rival gains a second-level boost on hitting you
        if (compAirborne) c.dist += 4; // came down on you: already a little further front
        c.approachStriker = null;
        launchPlayerFromRearHit(c);
      } else {
        // YOU hit the rival ahead: you gain a first-level boost (+1); rival jolted (charge kept) and disappears/reappears on the ground
        if (playerHitCd > 0) return;
        playerHitCd = 1;
        c.approachStriker = null;
        gainPlayerBoost(); // you hit it: YOU keep driving, the rival takes the hit (never the reverse)
        // Same outcome in the air as on the road: rival flies tumbling off the road,
        // vanishes, and ghost-respawns just behind where it lands
        flyOffCompetitor(c, sideDir);
        playerLatVel = -sideDir * 2.5;
        addShake(0.45); hitStop(0.06); impactFlash(); fovKick = Math.max(fovKick, 2.2);
        crashSound();
      }
    }
  });
  } // end single-player collisions (multiplayer resolves human hits via events)
}

// ---------- Audio (simple WebAudio engine, no assets) ----------
let audioCtx = null, engineOsc = null, engineOsc2 = null, engineSub = null, engineFilter = null, engineGain = null, noiseGain = null, windGain = null, passGain = null, skidGain = null;
function initAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  // Engine: saw + detuned square + sub sine through a speed-tracking lowpass (fuller than the old bare saw)
  engineFilter = audioCtx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 0.9;
  engineGain = audioCtx.createGain(); engineGain.gain.value = 0;
  engineOsc = audioCtx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
  engineOsc2 = audioCtx.createOscillator(); engineOsc2.type = 'square'; engineOsc2.frequency.value = 55.5; engineOsc2.detune.value = 7;
  engineSub = audioCtx.createOscillator(); engineSub.type = 'sine'; engineSub.frequency.value = 27.5;
  engineOsc.connect(engineFilter); engineOsc2.connect(engineFilter); engineSub.connect(engineFilter);
  engineFilter.connect(engineGain); engineGain.connect(audioCtx.destination);
  engineOsc.start(); engineOsc2.start(); engineSub.start();
  const len = audioCtx.sampleRate * 1;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = audioCtx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900;
  noiseGain = audioCtx.createGain(); noiseGain.gain.value = 0;
  noise.connect(bp); bp.connect(noiseGain); noiseGain.connect(audioCtx.destination);
  noise.start();
  const wind = audioCtx.createBufferSource(); wind.buffer = buf; wind.loop = true;
  const wf = audioCtx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 480; wf.Q.value = 0.6;
  windGain = audioCtx.createGain(); windGain.gain.value = 0;
  wind.connect(wf); wf.connect(windGain); windGain.connect(audioCtx.destination);
  wind.start();
  const pass = audioCtx.createBufferSource(); pass.buffer = buf; pass.loop = true;
  const pf = audioCtx.createBiquadFilter(); pf.type = 'bandpass'; pf.frequency.value = 750; pf.Q.value = 0.8;
  passGain = audioCtx.createGain(); passGain.gain.value = 0;
  pass.connect(pf); pf.connect(passGain); passGain.connect(audioCtx.destination);
  pass.start();
  const skid = audioCtx.createBufferSource(); skid.buffer = buf; skid.loop = true;
  const sf = audioCtx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1400; sf.Q.value = 0.8; // soft tyre hiss, not a screech
  skidGain = audioCtx.createGain(); skidGain.gain.value = 0;
  skid.connect(sf); sf.connect(skidGain); skidGain.connect(audioCtx.destination);
  skid.start();
  startMusic(); // one continuous music loop from first unlock: menu, lobby, race and REPORT all share it
}
function updateAudio() {
  if (!audioCtx || !engineOsc) return;
  const t = audioCtx.currentTime;
  const soundLive = soundOn && state !== 'paused'; // nothing audible while paused, whatever is active
  if (musicGain) musicGain.gain.setTargetAtTime(soundLive ? 0.35 : 0, t, 0.1); // same music level in every screen
  const rpm = 50 + speed * 1.5;
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.1);
  if (engineOsc2) engineOsc2.frequency.setTargetAtTime(rpm * 2.01, t, 0.1); // harmonic grit
  if (engineSub) engineSub.frequency.setTargetAtTime(rpm * 0.5, t, 0.1);   // sub rumble
  if (engineFilter) engineFilter.frequency.setTargetAtTime(360 + speed * 11 + (keys.accel ? 220 : 0) + (boostActive ? 520 : 0), t, 0.12); // opens with throttle / boost
  engineGain.gain.setTargetAtTime(soundLive && (state === 'playing' || state === 'countdown' || state === 'respawning' || state === 'over') ? 0.03 : 0, t, 0.12);

  noiseGain.gain.setTargetAtTime(soundLive && boostActive && (state === 'playing' || state === 'countdown' || state === 'respawning' || state === 'flyingoff' || state === 'fallingoff') ? 0.1 : 0, t, 0.08);
  if (windGain) windGain.gain.setTargetAtTime(soundLive && !grounded && (state === 'playing' || state === 'countdown' || state === 'respawning' || state === 'flyingoff' || state === 'fallingoff') ? 0.1 + Math.min(0.12, Math.abs(vy) * 0.008) : 0, t, 0.09);
  if (passGain) {
    let nearestGap = Infinity;
    competitors.forEach((o) => { if (o.state === 'racing') nearestGap = Math.min(nearestGap, Math.abs(o.dist - playerDist)); });
    const passVol = soundLive && state === 'playing' ? Math.max(0, 1 - nearestGap / 55) * 0.055 : 0; // nearby cars louder, distant cars quieter
    passGain.gain.setTargetAtTime(passVol, t, 0.08);
  }
  if (skidGain) skidGain.gain.setTargetAtTime(soundLive && state === 'playing' && isDrifting() && speed > 20 ? 0.045 : 0, t, 0.08); // quiet sliding sound only at real drift speeds
}
// ---------- Music: one continuous procedural loop (menu / lobby / race / REPORT share it, never restarts between screens) ----------
let musicGain = null, musicTimer = null, musicNextTime = 0, musicStep = 0, musicNoiseBuf = null;
const MUS_BPM = 116; // a touch quicker than before: more drive in menus and races
const MUS_CHORDS = [ // Am - F - C - G (vi-IV-I-V), synthwave drive
  { root: 55.00, arp: 220.00, tones: [0, 3, 7, 12] },
  { root: 43.65, arp: 174.61, tones: [0, 4, 7, 12] },
  { root: 65.41, arp: 261.63, tones: [0, 4, 7, 12] },
  { root: 49.00, arp: 196.00, tones: [0, 4, 7, 12] }
];
const MUS_BASS_PAT = [0, 0, 12, 0, 0, 12, 0, 7];
const MUS_ARP_PAT = [0, 2, 1, 2, 0, 2, 3, 2];
function musTone(freq, time, dur, type, vol, cutoff) {
  const o = audioCtx.createOscillator(); o.type = type; o.frequency.value = freq;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(0.001, time + dur);
  if (cutoff) { const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f); f.connect(g); }
  else o.connect(g);
  g.connect(musicGain);
  o.start(time); o.stop(time + dur + 0.02);
}
function musKick(time) {
  const o = audioCtx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(150, time); o.frequency.exponentialRampToValueAtTime(45, time + 0.11);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.85, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  o.connect(g); g.connect(musicGain); o.start(time); o.stop(time + 0.2);
}
function musHat(time, vol) {
  const src = audioCtx.createBufferSource(); src.buffer = musicNoiseBuf;
  const f = audioCtx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  src.connect(f); f.connect(g); g.connect(musicGain); src.start(time); src.stop(time + 0.06);
}
function musSnare(time, vol) {
  // noise crack + short pitched body: the backbeat that makes the loop feel like a song
  const src = audioCtx.createBufferSource(); src.buffer = musicNoiseBuf;
  const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 1.2;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
  src.connect(f); f.connect(g); g.connect(musicGain); src.start(time); src.stop(time + 0.14);
  const o = audioCtx.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(190, time); o.frequency.exponentialRampToValueAtTime(120, time + 0.08);
  const og = audioCtx.createGain();
  og.gain.setValueAtTime(vol * 0.9, time); og.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  o.connect(og); og.connect(musicGain); o.start(time); o.stop(time + 0.12);
}
function musSub(time, freq) {
  const o = audioCtx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(freq, time); o.frequency.exponentialRampToValueAtTime(freq * 0.7, time + 0.18);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.45, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.2);
  o.connect(g); g.connect(musicGain); o.start(time); o.stop(time + 0.22);
}
function musPad(time, chord, dur) {
  // slow-attack chord bed: fills the space between the bass and the arp
  chord.tones.forEach((semi, i) => {
    const o = audioCtx.createOscillator(); o.type = i ? 'triangle' : 'sine';
    o.frequency.value = chord.root * 2 * Math.pow(2, semi / 12);
    const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = audioCtx.createGain();
    const v = 0.05 / (i + 1);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(v, time + dur * 0.25);
    g.gain.linearRampToValueAtTime(0.0001, time + dur);
    o.connect(f); f.connect(g); g.connect(musicGain);
    o.start(time); o.stop(time + dur + 0.02);
  });
}
function musFill(time) {
  // 4 quick descending toms fill the last beat of every 4th bar
  const stepDur = 60 / MUS_BPM / 4;
  for (let i = 0; i < 4; i++) {
    const t = time + i * stepDur;
    const o = audioCtx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(340 - i * 55, t);
    o.frequency.exponentialRampToValueAtTime(150 - i * 15, t + 0.07);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.1);
  }
}
function scheduleMusicStep(step, time) {
  const bar = Math.floor(step / 16);
  const chord = MUS_CHORDS[bar % MUS_CHORDS.length];
  const s16 = step % 16;
  const breath = bar % 8 === 7; // every 8th bar breathes: no drums/bass, chord swells
  if (s16 === 0) musPad(time, chord, (60 / MUS_BPM / 4) * 16); // one pad per bar follows the chord
  if (!breath) {
    if (s16 % 4 === 0) { musKick(time); musSub(time, chord.root); }
    if (s16 === 4 || s16 === 12) musSnare(time, 0.16); // backbeat: the groove's spine
    if (s16 % 2 === 0) musTone(chord.root * Math.pow(2, MUS_BASS_PAT[(s16 / 2) | 0] / 12), time, 0.24, 'sawtooth', 0.5, 650); // driving bass 8ths
  }
  const arpSemi = chord.tones[MUS_ARP_PAT[step % 8]];
  musTone(chord.arp * Math.pow(2, arpSemi / 12), time, 0.13, 'triangle', 0.16); // bright 16th arpeggio
  if (boostActive) musTone(chord.arp * 2 * Math.pow(2, arpSemi / 12), time, 0.09, 'square', 0.045); // boost: octave sparkle layer
  if (s16 % 4 === 2) musHat(time, 0.16); else if (s16 % 2 === 1) musHat(time, 0.05); // hats: offbeats + ghost 16ths
  if (bar % 4 === 3 && s16 >= 12) musFill(time); // fill into the next phrase
}
function startMusic() {
  if (!audioCtx || musicTimer) return;
  if (!musicGain) {
    musicGain = audioCtx.createGain(); musicGain.gain.value = 0.35;
    const comp = audioCtx.createDynamicsCompressor(); // keeps the busier loop from clipping
    musicGain.connect(comp); comp.connect(audioCtx.destination);
  }
  if (!musicNoiseBuf) {
    const len = audioCtx.sampleRate;
    musicNoiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = musicNoiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  musicNextTime = audioCtx.currentTime + 0.08;
  musicStep = 0;
  musicTimer = true; // driven by scheduleMusicTick() from the animate loop (immune to setInterval throttling in hidden/busy pages)
}
function scheduleMusicTick() {
  if (!audioCtx || !musicTimer) return;
  const stepDur = 60 / MUS_BPM / 4;
  while (musicNextTime < audioCtx.currentTime + 0.18) { scheduleMusicStep(musicStep, musicNextTime); musicNextTime += stepDur; musicStep++; }
}
function crashSound() {
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  const len = audioCtx.sampleRate * 0.4;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  src.buffer = buf;
  const g = audioCtx.createGain(); g.gain.value = 0.5;
  src.connect(g); g.connect(audioCtx.destination); src.start(t);
}
function uiClickSound() {
  // Premium UI click: bright descending tick + soft triangle body + tiny filtered noise transient.
  // Short, rounded envelope (no hard cut) so it feels glossy rather than a beep.
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  const detune = 0.97 + Math.random() * 0.06; // very slight per-click variation so repeated clicks don't feel robotic
  const tick = audioCtx.createOscillator(), tickG = audioCtx.createGain();
  tick.type = 'sine';
  tick.frequency.setValueAtTime(1680 * detune, t);
  tick.frequency.exponentialRampToValueAtTime(840 * detune, t + 0.045);
  tickG.gain.setValueAtTime(0.055, t);
  tickG.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
  tick.connect(tickG); tickG.connect(audioCtx.destination);
  tick.start(t); tick.stop(t + 0.08);
  const body = audioCtx.createOscillator(), bodyG = audioCtx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(640 * detune, t);
  body.frequency.exponentialRampToValueAtTime(250, t + 0.08);
  bodyG.gain.setValueAtTime(0.032, t);
  bodyG.gain.exponentialRampToValueAtTime(0.0005, t + 0.1);
  body.connect(bodyG); bodyG.connect(audioCtx.destination);
  body.start(t); body.stop(t + 0.11);
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * 0.02));
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const ns = audioCtx.createBufferSource(); ns.buffer = buf;
  const nf = audioCtx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 2600;
  const ng = audioCtx.createGain(); ng.gain.value = 0.045;
  ns.connect(nf); nf.connect(ng); ng.connect(audioCtx.destination);
  ns.start(t);
}
function beep(freq, dur, type, vol) {
  if (!audioCtx || !soundOn) return;
  dur = dur || 0.16; type = type || 'square'; vol = vol || 0.1;
  const t = audioCtx.currentTime;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function metalClang() { // fuel pickup: inharmonic metal partials with fast decay + a low thud (like hitting a steel can)
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  [[2093, 0.15], [2960, 0.09], [4230, 0.055], [587, 0.18]].forEach(([f, v]) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.3);
  });
  beep(180, 0.1, 'triangle', 0.16);
}
function landSound() {
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
  g.gain.setValueAtTime(0.22, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(t); o.stop(t + 0.22);
}
function boostLaunchSound() {
  // rising whoosh when a boost burst fires: saw sweep through an opening lowpass
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain(), f = audioCtx.createBiquadFilter();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.45);
  f.type = 'lowpass';
  f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2800, t + 0.4);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  o.connect(f); f.connect(g); g.connect(audioCtx.destination);
  o.start(t); o.stop(t + 0.55);
}
function jumpSound() {
  // short upward air whoosh when a ramp launches the car
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  const len = Math.floor(audioCtx.sampleRate * 0.28);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
  f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(1800, t + 0.22);
  const g = audioCtx.createGain(); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  src.connect(f); f.connect(g); g.connect(audioCtx.destination); src.start(t);
}
function countdownBeep(num) {
  if (!audioCtx || !soundOn) return;
  if (num === 0) { beep(880, 0.5, 'square', 0.1); beep(1318, 0.5, 'triangle', 0.06); } // GO: bright two-note hit
  else beep(440, 0.16, 'square', 0.12);
}
function finishFanfare() {
  if (!audioCtx || !soundOn) return;
  const t0 = audioCtx.currentTime + 0.05;
  [[523.25, 0], [659.25, 0.1], [783.99, 0.2], [1046.5, 0.34], [783.99, 0.5], [1046.5, 0.6]].forEach(([fr, off]) => {
    const t = t0 + off;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'triangle'; o.frequency.value = fr;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.4);
  });
}
function refreshSoundButtons() {
  $('soundBtn').innerHTML = (soundOn ? '&#128266;' : '&#128263;') + ' SOUND: ' + (soundOn ? 'ON' : 'OFF');
  $('hudSoundBtn').innerHTML = soundOn ? '&#128266;' : '&#128263;';
}
function toggleSound() {
  soundOn = !soundOn;
  safeStore.set(SOUND_KEY, soundOn ? 'on' : 'off');
  refreshSoundButtons();
}

// ---------- Race flow ----------
function boostLevel() { return boostLevelForCharge(boostCharge); }

// ---------- Fuel canisters (road pickups: drive through to fill the boost meter to LV5 instantly) ----------
const FUEL_COUNT = 42; // triple the tanks: 42 per lap (evenly spaced on the ground + the tunnel decks), one mesh each, shared across laps
const FUEL_RESPAWN_S = 0.5; // consumed cans reappear after half a second
const fuels = [];
const fuelBeamMat = new THREE.MeshBasicMaterial({ color: 0xffa02a, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const fuelDiscMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
function makeFuelLabelTexture() { // bold FUEL sign on transparent background (planes on both faces of the jerry can)
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  g.font = '900 72px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(60,10,5,0.92)'; g.strokeText('FUEL', 128, 56);
  g.fillStyle = '#ffe45e'; g.fillText('FUEL', 128, 56);
  g.fillStyle = '#ffe45e'; g.fillRect(48, 96, 160, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const fuelLabelMat = new THREE.MeshBasicMaterial({ map: makeFuelLabelTexture(), transparent: true, side: THREE.DoubleSide });
function buildFuelMeshesOnce() {
  if (fuels.length) return;
  for (let i = 0; i < FUEL_COUNT; i++) { // 5 tanks in the whole race world, spread across the lap
    const group = new THREE.Group();
    const can = new THREE.Group(); // spinning group: jerry-can body + FUEL label planes front/back
    const canMesh = new THREE.Mesh(GEO.fuelCan, mergedMat); can.add(canMesh);
    const labF = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.52), fuelLabelMat); labF.position.set(0, 0.82, -0.42); labF.rotation.y = Math.PI; can.add(labF);
    const labB = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.52), fuelLabelMat); labB.position.set(0, 0.82, 0.42); can.add(labB);
    can.scale.setScalar(1.55); can.position.y = 0.15; group.add(can);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 7, 10, 1, true), fuelBeamMat); beam.position.y = 3.6; group.add(beam); // light pillar so the pickup reads from afar
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 20), fuelDiscMat); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06; group.add(disc); // ground glow ring
    group.visible = false;
    scene.add(group);
    fuels.push({ group, can, beam, dist: 0, laneX: 0, taken: true, respawnT: 0, baseY: 0, phase: i * 1.7 });
  }
}
function randomFuelSpots() { // FUEL_COUNT tanks per lap: tunnel decks get their fixed cans, the rest are evenly spaced on the ground
  const zone = ZONES[zoneAt(0)];
  const blocked = (p) => JUMPS.some((c) => Math.abs(p - c) < 60) || TUNNEL_RANGES.concat(MOUNTAIN_TUNNEL_RANGES).some(([a, b]) => p >= a - 70 && p <= b + 30);
  const spots = [];
  // inside tunnels: 3 cans on the 3rd floor (roof), 1 on the 2nd floor (mid ledge), ZERO on the ground - counts are always 1 or 3, never 2
  const tunnelList = zone.layout === 'city' ? TUNNEL_RANGES : (zone.layout === 'mountain' ? MOUNTAIN_TUNNEL_RANGES : []);
  tunnelList.forEach(([a, b]) => {
    [a + 60, (a + b) / 2, b - 20].forEach((p, k) => spots.push({ p, laneX: [0, -7, 7][k % 3], h: 'roof' }));
    spots.push({ p: a + 50, laneX: 0, h: 'mid' });
  });
  // ground cans for the rest of the lap, evenly spaced and snapped to legal spots
  const groundCount = Math.max(0, FUEL_COUNT - spots.length);
  const allowed = [];
  for (let p = 0; p < LAP_DIST; p += 10) if (!blocked(p)) allowed.push(p);
  const stride = LAP_DIST / Math.max(1, groundCount);
  const laneOrder = [0, -7, 7, -14, 14]; // centre first, then alternating outwards: every lane gets its share
  for (let i = 0; i < groundCount; i++) {
    const center = (i + 0.5) * stride;
    let best = allowed[0], bestGap = Infinity;
    for (const p of allowed) {
      const gap = Math.abs(p - center);
      const g = Math.min(gap, LAP_DIST - gap);
      if (g < bestGap) { bestGap = g; best = p; }
    }
    spots.push({ p: best, laneX: laneOrder[i % laneOrder.length], h: 0 });
  }
  return spots;
}
function layoutFuels() {
  buildFuelMeshesOnce();
  const spots = randomFuelSpots(); // 5 lap positions spread across the road (same spots encountered every lap)
  fuels.forEach((f, i) => {
    const spot = spots[i];
    f.dist = spot.p; f.laneX = spot.laneX; f.taken = false; f.respawnT = 0;
    const tp = trackPoint(f.dist, f.laneX);
    let baseY = roadY(f.dist);
    if (spot.h) { // tunnel deck can: sit on the real glass surface
      const ts = tunnelSurfacesAt(f.dist, ZONES[zoneAt(f.dist)], f.laneX);
      if (ts) baseY = (spot.h === 'roof' ? ts.roof : ts.mid) || baseY;
    }
    f.baseY = baseY;
    f.group.position.set(tp.x, f.baseY, tp.z); f.group.rotation.y = tp.yaw; f.group.visible = true;
  });
}
function updateFuels(dt, t) { // spin/bob/pulse the unconsumed canisters; consumed ones reappear after half a second
  for (const f of fuels) {
    if (f.taken) { if (f.respawnT > 0) { f.respawnT -= dt; if (f.respawnT <= 0) { f.taken = false; f.group.visible = true; } } continue; }
    f.can.rotation.y += dt * 2.4;
    f.group.position.y = f.baseY + Math.sin(t * 3 + f.phase) * 0.12;
    const pulse = 1 + 0.18 * Math.sin(t * 5 + f.phase);
    f.beam.scale.set(pulse, 1, pulse);
  }
}
function collectFuelPlayer() { // called from updateCar after moving: drive through a canister -> +2 boost levels
  if (accelCharge >= 1 && boostCharge >= BOOST_MAX) return; // nothing left to give: leave it on the road for later
  const lapBase = Math.floor(playerDist / LAP_DIST) * LAP_DIST; // this tank's instance this lap (5 tanks total, shared across laps)
  for (const f of fuels) {
    if (f.taken) continue;
    if (Math.abs(playerDist - (lapBase + f.dist)) < 3.0 && Math.abs(playerX - f.laneX) < 2.9 && Math.abs(carAbsY - f.baseY) < 4.0) { // generous window, but flying OVER the can doesn't count - you must actually drive through it (height checked against the can's own floor)
      f.taken = true; f.group.visible = false; f.respawnT = FUEL_RESPAWN_S; // disappears INSTANTLY (single mesh per tank), back in half a second
      if (accelCharge < 1) accelCharge = Math.min(1, accelCharge + 1 / 3); // three cans = full acceleration
      else { boostCharge = Math.min(BOOST_MAX, boostCharge + 1); maxBoostLevel = Math.max(maxBoostLevel, boostCharge); } // extra cans = +1 boost level (max LV5)
      fovKick = Math.max(fovKick, 2);
      flashDeduction('deduct-hit'); // gauge pop juice (reuse)
      metalClang(); // metallic clang: hitting steel
      updateRocketGauge(true);
      break;
    }
  }
}

function resetRace() {
  // Race length by level: RACER = a single lap; PRO and ELITE = 2 laps (the default / multiplayer length).
  const raceLaps = (!mpMode && difficulty === 1) ? 1 : 2;
  TOTAL_MILES = raceLaps * (LAP_DIST / METERS_PER_MILE);
  TOTAL_DIST = raceLaps * LAP_DIST;
  skidMarks.forEach((m) => { m.dist = -9999; m.mesh.visible = false; });
  playerDist = 0; playerX = LANE_X[2]; speed = 0; // middle lane of 5
  obstaclesCrossed = 0; boostCharge = 0; accelCharge = 0; lastPlaceT = 0; infectedState = false; infectedOnce = false; infectionT = 0; infectedSavedBoost = 0; if ($('infectCountdown')) $('infectCountdown').classList.add('hidden');
  layoutFuels(); // fresh random fuel spots every race (5 tanks spread across the lap)
  boostActive = false; boostTimeLeft = 0; boostLevelActive = 0; maxBoostLevel = 1;
  trauma = 0; traumaT = 0; hitStopT = 0; fovKick = 0; finished = false; zoneIndex = -1;
  chunks.forEach((c, i) => { c.baseDist = i * CHUNK_LEN - 80; });
  layoutChunks();
  steerSmooth = 0; camXSmooth = null; camHeadingSmooth = null; camYSmooth = null; camZSmooth = null; lookXSmooth = null; lookYSmooth = null; lookZSmooth = null; airCamBlend = 0; camAirBlend = 0; timeScale = 1; raceCamBlend = 0;
  driveLevel = 1;
  steerSmooth = 0; turnHold = 0; carHeading = trackPoint(0, 0).yaw; yawRateSmooth = 0; playerLatVel = 0; yawSpinVel = 0; spinAngle = 0; airSpinAngle = 0; spinSettleTarget = null; flightTurnAccum = 0; driftYawSmooth = 0; driftLatVel = 0; driftTime = 0;
  carAbsY = roadY(0); vy = 0; grounded = true; airTime = 0; landTimer = 0; playerHitCd = 0;
  const startHeading = trackPoint(0, 0).yaw; // one shared heading for the whole grid (loop tangent at the start line)
  car.rotation.set(0, startHeading, 0); // straight on the start line (not the angled menu showcase pose)
  const tpStart = trackPoint(0, playerX); car.position.set(tpStart.x, carAbsY, tpStart.z);
  playerTailMat.emissiveIntensity = 1.3;
  resetGroupOpacity(car);
  refreshCarMats(playerGhost);
  playerGhost.ghostT = 0;
  if (!mpMode) { playerParts.bodyMat.color.setHex(MP_SEAT_COLORS[0]); if (playerParts.plate) playerParts.plate.material = plateMaterial('1'); } // single-player red #1
  totalDeducted = 0; offroadDrainAcc = 0; isOffroad = false;
  $('offroadWarn').classList.add('hidden');
  $('offroadDeducted').textContent = '0';
  faders.length = 0;
  finishCounter = 0;
  competitors.forEach((c, ci) => {
    c.state = 'racing'; c.finished = false; c.finishRank = 0; c.crashT = 0;
    c.latVel = 0; c.yaw = 0; c.yawVel = 0; c.vy = 0; c.boostT = 0; c.grounded = true; c.airTime = 0; c.landTimer = 0; c.flyT = 0; c.approachStriker = null; c.prevLanePos = null;  
    c.nextBoostIn = 0.8 + Math.random() * 1.4; c.hitCd = 0; c.braking = false; c.countedPass = false; c.ghostT = 0; c.respawnAt = 0;
    c.aggression = c.baseAggression || 1; // per-driver personality (the level table drives skill, not aggression)
    c.speed = 0; c.baseSpeed = botTopSpeed() * (c.tierFactor || 1); c.accelMeter = 0; c.boostCharge = 0; c.boostMul = 0; c.thirdTimer = 0; c.thirdBoostUsed = false; c.airSpinAngle = 0; c.yaw = 0; c.avoidNow = true; c.laneThinkT = null; c.infected = false; c.infectedOnce = false; c.infectionT = 0; c.lastPlaceT = 0; c.infectedSavedColor = null; // rivals reset (incl. their infection state)
    resetGroupOpacity(c.group);
    refreshCarMats(c);
    if (c.glowMat) c.glowMat.opacity = 0;
    if (c.flameMat) c.flameMat.opacity = 0;
    c.tailMat.emissiveIntensity = 1.3;
    c.group.rotation.set(0, 0, 0);
    c.group.scale.setScalar(CAR_SCALE); // keep rivals big across resets
    c.bodyMat.color.setHex(COMPETITOR_COLORS[ci]); // restore single-player rival colours/plates after any MP race
    if (c.plateMesh) c.plateMesh.material = plateMaterial(String(ci + 2));
    c.mpHuman = false; c.mpSeat = -1;
    if (c.mpTag) { c.mpTag.removeFromParent(); c.mpTag = null; }
    c.group.visible = true;
  });
  const gridSlots = [[12, 0], [12, 1], [12, 2], [12, 3], [12, 4], [22, 1]]; // 6 rivals: front row across all 5 lanes, one behind-left (player fills back-centre) -- one entry per bot, same grid in every environment
  competitors.forEach((c, i) => {
    c.dist = gridSlots[i][0]; c.laneIdx = gridSlots[i][1]; c.lanePos = LANE_X[c.laneIdx];
    c.absY = roadY(c.dist);
    const tpCPos = trackPoint(c.dist, c.lanePos); c.group.position.set(tpCPos.x, c.absY, tpCPos.z);
    c.group.rotation.set(0, startHeading, 0); // every rival straight and parallel on the start line
  });
  speedLines.classList.remove('active');
  boostTimerWrap.classList.remove('on');
  boostBtn.disabled = false;
  keys.accel = keys.brake = keys.left = keys.right = false;
}
function showPanel(el) { el.classList.remove('hidden'); }
function hidePanel(el) { el.classList.add('hidden'); }

function startRace() {
  if (finishRedirectTimer) { clearTimeout(finishRedirectTimer); finishRedirectTimer = null; }
  tryLandscapeLock(); // phones: first START tap tries fullscreen + landscape lock (silent if unavailable)
  safeStore.set(RACED_KEY, '1'); // from now on SINGLE PLAYER races in one tap
  initAudio();
  resetRace();
  state = 'countdown';
  countdownT = 3.4;
  lastCountNum = -1;
  const cd = $('countdown');
  cd.textContent = '3';
  cd.classList.remove('go', 'pop', 'hidden');
  hidePanel(mainMenu); hidePanel(howTo); hidePanel(pauseMenu); hidePanel(endMenu);
  hud.classList.remove('hidden');
}
function updateCountdown(dt) {
  countdownT -= dt;
  playerTailMat.emissiveIntensity = keys.brake ? 4.5 : 1.3; // brake lights live during the countdown too
  const el = $('countdown');
  let num;
  if (countdownT > 2.4) num = 3;
  else if (countdownT > 1.4) num = 2;
  else if (countdownT > 0.4) num = 1;
  else num = 0; // GO!
  if (num !== lastCountNum) {
    lastCountNum = num;
    el.textContent = num === 0 ? 'GO!' : String(num);
    el.classList.toggle('go', num === 0);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    countdownBeep(num);
  }
  if (countdownT <= -0.4) {
    el.classList.add('hidden');
    state = 'playing';
    showTutorial('start'); // first-timers: pause right at GO and animate what to press
  }
}

// ---------- First-time tutorial (animated hints; pauses the race, RETURN TO GAME resumes) ----------
// ONE combined card on the first race, then never again (persisted), never in multiplayer.
const TUTORIAL_KEY = 'extremeBoostRacingTutorialDone';
let tutorialDone = safeStore.get(TUTORIAL_KEY) === '1';
const tutorialShown = { start: false, spin: false, drift: false };
function tutorialKey(main, sub, cls) { return '<span class="tkey ' + (cls || '') + '"><b>' + main + '</b><i>' + sub + '</i></span>'; }
function showTutorial(step) {
  if (tutorialDone || mpMode || tutorialShown[step] || state !== 'playing') return;
  tutorialShown[step] = true;
  state = 'tutorial'; // freezes the race sim (animate only steps physics in 'playing'); music keeps playing
  const title = $('tutorialTitle'), keysEl = $('tutorialKeys'), note = $('tutorialNote');
  if (step === 'start') {
    title.textContent = 'READY TO RACE';
    if (isTouchMode()) { // phone: show the on-screen buttons by their real labels, not keyboard keys
      keysEl.innerHTML = tutorialKey('ACCEL', 'HOLD', 'green') + tutorialKey('\u2039 \u203A', 'STEER', 'turn') + tutorialKey('BRAKE', 'DRIFT', 'brake') + tutorialKey('&#128640;', 'BOOST', '');
      note.textContent = 'Drift (BRAKE + steer) or spin in the air to charge BOOST \u2014 the rocket button spends it.';
    } else {
      keysEl.innerHTML = tutorialKey('W', '&uarr; ACCEL', 'green') + tutorialKey('A D', '&larr; &rarr; STEER', 'turn') + tutorialKey('S', '&darr; BRAKE \u00b7 DRIFT', 'brake') + tutorialKey('SPACE', 'BOOST', '');
      note.textContent = 'Drift (BRAKE + steer) or spin in the air to charge BOOST \u2014 SPACE spends it.';
    }
  } else if (step === 'spin') {
    title.textContent = 'UPHILL AHEAD \u2014 SPIN!';
    keysEl.innerHTML = tutorialKey('S', '&darr; BRAKE', 'brake') + tutorialKey('A', '&larr; / &rarr;', 'turn') + '<span class="tspin-ring">\u21BB</span>';
    note.textContent = 'Off the ramp you fly: hold BRAKE + a turn key in the air to SPIN the car - one full turn, then you drop back to the road.';
  } else if (step === 'drift') {
    title.textContent = 'CORNER AHEAD \u2014 DRIFT!';
    keysEl.innerHTML = tutorialKey('S', '&darr; BRAKE', 'brake') + tutorialKey('A', '&larr; / &rarr;', 'turn') + '<span class="tskid"></span>';
    note.textContent = 'Near any turn: hold BRAKE + steer together to DRIFT \u2014 the slide earns boost fast, and 20 units of drift = +1 level.';
  }
  showPanel($('tutorialOverlay'));
}
function closeTutorial() {
  hidePanel($('tutorialOverlay'));
  if (state !== 'tutorial') return;
  state = 'playing'; // resume the race exactly where it froze
  tutorialDone = true; safeStore.set(TUTORIAL_KEY, '1'); // one combined card = onboarding complete: no mid-race pauses after this
}
function pauseRace() {
  if (mpMode) { // multiplayer races never pause: ESC toggles the Resume/Leave menu only
    const m = $('mpPauseMenu');
    if (m) { if (m.classList.contains('hidden')) showPanel(m); else hidePanel(m); }
    return;
  }
  if (state !== 'playing') return;
  state = 'paused'; showPanel(pauseMenu);
  if (audioCtx) audioCtx.suspend(); // silence everything instantly while paused (no boost/wind/engine tails)
}
function resumeRace() {
  if (mpMode) { const m = $('mpPauseMenu'); if (m) hidePanel(m); return; }
  if (state !== 'paused') return;
  state = 'playing'; hidePanel(pauseMenu);
  if (audioCtx) audioCtx.resume();
}
function toMenu() {
  if (finishRedirectTimer) { clearTimeout(finishRedirectTimer); finishRedirectTimer = null; }
  resetRace();
  state = 'menu';
  hidePanel(howTo); hidePanel(pauseMenu); hidePanel(endMenu);
  $('countdown').classList.add('hidden');
  hud.classList.add('hidden');
  refreshTouchUi();
  showPanel(mainMenu);
}
function spStandings() {
  const rows = [{ name: (racerName || 'RACER').toUpperCase(), isMe: true, dist: playerDist }];
  competitors.forEach((c, i) => { if (c.state !== 'idle') rows.push({ name: 'CAR #' + (i + 2), isMe: false, dist: c.dist }); });
  rows.sort((a, b) => b.dist - a.dist);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}
function currentStandings() {
  if (mpMode && window.MP && MP.standings) { const st = MP.standings(); if (st.length) return st; }
  return spStandings();
}
function renderReport(rank, authoritative) { // final REPORT panel: standings only (1st - Name, 2nd - Name, ...), me highlighted
  const rows = currentStandings();
  const mine = rows.find((r) => r.isMe);
  // Provisional label = sorted position (finish order, then distance). ONLY an authoritative
  // rank (captain's final standings / last-player-standing win) overrides it (and re-sorts):
  // the distance-based rank at your own finish cannot see rivals whose snapshots froze at
  // the line, which used to stamp a last-place finisher as '1st' until/unless a final arrived.
  if (authoritative && rank && mine) { mine.rank = rank; rows.sort((a, b) => a.rank - b.rank); }
  const ul = $('reportStandings');
  if (!ul) return;
  ul.innerHTML = '';
  rows.forEach((row) => {
    const li = document.createElement('li');
    if (row.isMe) li.className = 'me';
    const a = document.createElement('span'); a.className = 'st-rank'; a.textContent = ordinal(row.rank);
    const b = document.createElement('span'); b.className = 'st-name'; b.textContent = row.name;
    li.appendChild(a); li.appendChild(b); ul.appendChild(li);
  });
}
function endRace(victory) {
  if (boostActive) stopBoost();
  const rank = 1 + competitors.filter((c) => c.state !== 'idle' && c.dist > playerDist).length; // no score is calculated: the race result is the rank
  $('endTitle').textContent = victory ? 'REPORT' : 'GAME OVER';
  if (victory && !mpMode && gameLevel < 8) {
    gameLevel++; // completing a stage advances the selector: Enter/Restart now starts the NEXT stage
    safeStore.set(LEVEL_KEY, String(gameLevel));
    refreshMenuLevel();
  }
  refreshTouchUi();
  boostBtn.disabled = true;
  renderReport(); // provisional standings (finish order + distance); MP final/local-win patches re-render authoritatively
  showPanel(endMenu);
}
function finishRace() {
  if (finished) return;
  finished = true;
  state = 'over';
  speedLines.classList.remove('active');
  finishFanfare();
  endRace(true);
}

function activateBoost() {
  if (state !== 'playing' || boostActive) return;
  if (accelCharge < 1) { flashDeduction('shake'); beep(160, 0.08, 'square', 0.06); return; } // boost unlocks only once acceleration is full
  if (boostCharge < 1) { flashDeduction('shake'); beep(160, 0.08, 'square', 0.06); return; } // need one WHOLE level banked (fractions alone do not fire)
  const lvl = boostLevel();
  boostCharge = 0; // entire charge incl. fractional fuel is spent on the burst
  boostActive = true;
  boostLevelActive = lvl;
  boostTimeLeft = BOOST_TIME[lvl];
  maxBoostLevel = Math.max(maxBoostLevel, lvl);
  speed = Math.max(speed, levelTop(3) * BOOST_MUL[lvl] * 0.9); // instant surge: the click pays off NOW, not after a ramp - even mid-air
  speedLines.classList.add('active');
  boostTimerWrap.classList.add('on');
  boostLaunchSound();
  updateRocketGauge(true);
}
function stopBoost() {
  boostActive = false;
  speedLines.classList.remove('active');
  boostTimerWrap.classList.remove('on');
  updateRocketGauge(true);
}

// ---------- Input ----------
window.addEventListener('keydown', (e) => {
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return; // typing a name/code, not driving (S/A must reach the field)
  const c = e.code;
  if (c === 'KeyA' || c === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
  else if (c === 'KeyD' || c === 'ArrowRight') { keys.right = true; e.preventDefault(); }
  else if (c === 'KeyW' || c === 'ArrowUp') { keys.accel = true; e.preventDefault(); }
  else if (c === 'KeyS' || c === 'ArrowDown') { keys.brake = true; e.preventDefault(); }
  else if (c === 'Space') { e.preventDefault(); if (!e.repeat) activateBoost(); }
  else if (c === 'Escape' || c === 'KeyP') {
    if (state === 'playing') pauseRace(); else if (state === 'paused') resumeRace();
  } else if (c === 'Enter') {
    if (state === 'menu') {
      if (!$('levelSelect').classList.contains('hidden')) { pendingRaceStart = true; $('levelContinueBtn').click(); }
      else if (!$('difficultySelect').classList.contains('hidden')) { openWorldSelect(true); }
      else openStartFlow();
    }
    else if (state === 'over') startRace();
  }
});
window.addEventListener('keyup', (e) => {
  const c = e.code;
  if (c === 'KeyA' || c === 'ArrowLeft') keys.left = false;
  else if (c === 'KeyD' || c === 'ArrowRight') keys.right = false;
  else if (c === 'KeyW' || c === 'ArrowUp') keys.accel = false;
  else if (c === 'KeyS' || c === 'ArrowDown') keys.brake = false;
});
// Premium click on EVERY button (delegated + capture: covers menu, world select, lobby and dynamically created buttons).
// Gameplay controls keep their own sounds: boost fires its own, held touch pedals would machine-gun a click.
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (!b || b.disabled) return;
  if (b.id === 'boostBtn' || b.id.startsWith('touch')) return;
  initAudio(); // unlock audio on the very first click, so even that click sounds
  uiClickSound();
}, true);
window.addEventListener('blur', () => { keys.accel = keys.brake = keys.left = keys.right = false; clearTouchControls(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { keys.accel = keys.brake = keys.left = keys.right = false; if (state === 'playing') pauseRace(); }
});

$('startBtn').addEventListener('click', () => openStartFlow()); // SINGLE PLAYER: straight into a race after the first run, else LEVEL map -> world grid
$('howBtn').addEventListener('click', () => { initAudio(); showPanel(howTo); });
$('howCloseBtn').addEventListener('click', () => hidePanel(howTo));
$('soundBtn').addEventListener('click', () => { initAudio(); toggleSound(); });
$('pauseBtn').addEventListener('click', pauseRace);
$('resumeBtn').addEventListener('click', resumeRace);
$('restartBtnP').addEventListener('click', startRace);
$('menuBtnP').addEventListener('click', toMenu);
function endMenuToLobby() { hidePanel(endMenu); hud.classList.add('hidden'); if (window.MP && MP.onFinishRedirect) MP.onFinishRedirect(); }
$('restartBtnE').addEventListener('click', () => { if (mpMode) endMenuToLobby(); else startRace(); }); // MP: rematch setup lives in the lobby
$('menuBtnE').addEventListener('click', () => { if (mpMode) endMenuToLobby(); else toMenu(); });
$('hudSoundBtn').addEventListener('click', () => { initAudio(); toggleSound(); });
boostBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); activateBoost(); });
boostBtn.addEventListener('click', (e) => { e.preventDefault(); activateBoost(); });

// MULTIPLAYER swap: mouse users get it on hover (CSS); touch/keyboard users toggle it with a tap.
{ const mpWrapEl = $('mpWrap');
  if (mpWrapEl) {
    $('mpMultiBtn').addEventListener('click', () => {
      if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) return; // desktop: hover already shows the pair
      mpWrapEl.classList.toggle('mp-open');
    });
    ['mpCreateBtn', 'mpJoinBtn'].forEach((id) => { const el = $(id); if (el) el.addEventListener('click', () => mpWrapEl.classList.remove('mp-open')); });
    document.addEventListener('pointerdown', (e) => { if (!mpWrapEl.contains(e.target)) mpWrapEl.classList.remove('mp-open'); });
  }
}

// ---------- Mobile touch controls, landscape lock & rotate overlay ----------
// Touch is an input method only: the buttons below feed the same `keys` object as the
// keyboard, so physics, drift, sounds and multiplayer behaviour are identical on phone.
const coarsePointerMq = window.matchMedia('(pointer: coarse)');
function isTouchMode() {
  if (coarsePointerMq.matches) return true;
  return navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) <= 520; // small-screen touch fallback
}
let landscapeLockTried = false;
function isNativeApp() {
  try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; }
}
function tryLandscapeLock() {
  if (isNativeApp()) return; // native app is already fullscreen + landscape-locked (Info.plist); element-fullscreen/orientation APIs can crash WKWebView on iOS
  if (landscapeLockTried || !isTouchMode()) return;
  if (typeof wrap.requestFullscreen !== 'function') return; // no element fullscreen (e.g. iPhone Safari): the rotate overlay is the mechanism
  landscapeLockTried = true;
  const doLock = () => { if (screen.orientation && screen.orientation.lock) { const p = screen.orientation.lock('landscape'); if (p && p.catch) p.catch(() => {}); } };
  try {
    const fs = wrap.requestFullscreen ? wrap.requestFullscreen({ navigationUI: 'hide' }) : null;
    if (fs && fs.then) fs.then(doLock).catch(() => {});
    else doLock();
  } catch (err) { try { doLock(); } catch (e) {} } // iOS Safari & friends: silent, the rotate overlay covers portrait
}
const activeTouchPointers = new Map(); // pointerId -> keys flag name, so multi-touch chords work
function clearTouchControls() {
  activeTouchPointers.clear();
  keys.accel = keys.brake = keys.left = keys.right = false; // neutral inputs: no stuck keys after rotation
  document.querySelectorAll('.touch-btn.active').forEach((b) => b.classList.remove('active'));
}
function releaseTouchControl(el, key, e) {
  if (e.pointerId != null && activeTouchPointers.get(e.pointerId) !== key) return;
  if (e.pointerId != null) activeTouchPointers.delete(e.pointerId);
  el.classList.remove('active');
  let stillHeld = false;
  activeTouchPointers.forEach((k) => { if (k === key) stillHeld = true; });
  if (!stillHeld) keys[key] = false; // releasing one finger never cancels another control
}
function bindTouchControl(id, key) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (window.innerHeight > window.innerWidth) return; // rotate overlay is up: no driving input in portrait
    if (!audioCtx) initAudio(); // first touch unlocks audio (same gesture as the START tap)
    else if (audioCtx.state === 'suspended' && state !== 'paused') audioCtx.resume();
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    activeTouchPointers.set(e.pointerId, key);
    keys[key] = true; // steering still ramps through steerSmooth, exactly like the keyboard
    el.classList.add('active');
  });
  const release = (e) => releaseTouchControl(el, key, e);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
// iOS gesture zoom (pinch/double-tap) must never trigger inside the game frame:
// WebKit honours gesturestart cancellation in Safari and WKWebView alike.
['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));
document.addEventListener('dblclick', (e) => { if (isTouchMode()) e.preventDefault(); });
bindTouchControl('touchLeft', 'left');
bindTouchControl('touchRight', 'right');
bindTouchControl('touchBrake', 'brake');
bindTouchControl('touchAccel', 'accel');
// Multiplayer entry taps are qualifying gestures too (lock once, from the first one)
['mpMultiBtn', 'mpCreateBtn', 'mpJoinBtn', 'mpJoinGoBtn', 'mpReadyBtn'].forEach((id) => { const el = $(id); if (el) el.addEventListener('click', tryLandscapeLock); });
wrap.addEventListener('pointerdown', () => { if (!isTouchMode()) return; if (!audioCtx) initAudio(); else if (audioCtx.state === 'suspended' && state !== 'paused') audioCtx.resume(); });

let touchUiShown = false;
function refreshTouchUi() {
  const el = $('touchControls');
  if (!el) return;
  const portrait = window.innerHeight > window.innerWidth;
  const driving = state === 'countdown' || state === 'playing' || state === 'respawning' || state === 'flyingoff' || state === 'fallingoff' || state === 'mpready';
  const show = isTouchMode() && driving && !portrait && !hud.classList.contains('hidden');
  el.classList.toggle('hidden', !show);
  if (touchUiShown && !show) clearTouchControls();
  touchUiShown = show;
}
function refreshMobileUi() {
  const touch = isTouchMode();
  document.body.classList.toggle('touch-mode', touch); // every mobile CSS rule is scoped under this class
  const portrait = window.innerHeight > window.innerWidth;
  const overlay = $('rotateOverlay');
  if (overlay) {
    overlay.classList.toggle('hidden', !(touch && portrait)); // rotate-overlay-only portrait handling (user decision)
    if (touch && portrait) {
      const sub = $('rotateSubtext');
      if (sub) sub.textContent = (mpMode && (state === 'playing' || state === 'countdown'))
        ? 'The multiplayer race is live — rotate back to landscape to keep driving.'
        : 'Rocket Drift is played in landscape';
      clearTouchControls();
      if (!mpMode && state === 'playing') pauseRace(); // SP auto-pauses; MP races never pause, the overlay only covers the view
    }
  }
  resize();
  refreshTouchUi();
}
window.addEventListener('orientationchange', () => setTimeout(refreshMobileUi, 60));
window.addEventListener('resize', refreshMobileUi);
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { resize(); refreshTouchUi(); }); // mobile URL-bar show/hide
if (coarsePointerMq.addEventListener) coarsePointerMq.addEventListener('change', refreshMobileUi);
refreshMobileUi();


// ---------- Environment ----------
function applyZone(idx) {
  const z = ZONES[idx];
  scene.background.setHex(z.sky);
  if (scene.fog) { scene.fog.color.setHex(z.sky); scene.fog.far = z.fogFar; }
  hemi.color.setHex(z.hemiSky); hemi.groundColor.setHex(z.hemiGnd);
  sun.color.setHex(z.sun);
  sunDisc.material.color.setHex(idx === 7 ? 0xdfe8ff : z.sun); // Neon Night: pale moon instead of a sun disc
  sunDisc.scale.setScalar(idx === 7 ? 1.5 : 1);
  stars.visible = idx === 7; // starfield only in Neon Night
  headlightSpots.forEach((l) => { l.intensity = idx >= 6 ? 55 : (idx === 1 ? 38 : 20); }); // headlights in ALL worlds (strongest at night, stronger in Forest shade)
  roadMat.map = roadTextureFor(z.road || 'asphalt'); roadMat.needsUpdate = true; // per-world road surface (dirt village track, city asphalt, sand, snow...)
  roadMat.roughness = idx === 7 ? 0.42 : 0.95; roadMat.metalness = idx === 7 ? 0.18 : 0.0; // Neon Night wet-asphalt sheen under the lights
  hudZone.textContent = z.name;
}

// ---------- HUD ----------
let lastGaugeKey = '';
function updateRocketGauge(force) {
  // ONE live meter: banked charge (0..5, fractions included - so turning/spinning shows
  // the fill climbing mid-level, not only when a whole level completes) plus, while a
  // burst is running, the draining active boost ON TOP of any banked charge. Nothing
  // earned is hidden inside the bar, so the sidebar always shows the true total rising
  // (directed driving) and falling (spending / off-road drain / hits).
  const banked = Math.max(0, Math.min(BOOST_MAX, boostCharge));
  let activeLeft = 0;
  if (boostActive && boostLevelActive > 0) activeLeft = boostLevelActive * Math.max(0, Math.min(1, (boostTimeLeft || 0) / (BOOST_TIME[boostLevelActive] || 1)));
  const total = Math.min(BOOST_MAX, banked + activeLeft);
  const ready = banked >= 1; // one whole level banked = boost can fire
  const key = Math.round(total * 200) + '|' + (boostActive ? boostLevelActive : Math.round(banked * 10)) + '|' + (boostActive ? 1 : 0) + '|' + (ready ? 1 : 0); // fine steps: meter reacts instantly
  if (!force && key === lastGaugeKey) return;
  lastGaugeKey = key;
  const fillEl = $('boostFill');
  if (fillEl) fillEl.style.height = (total / BOOST_MAX * 100).toFixed(1) + '%';
  boostBtn.style.setProperty('--charge', (total / BOOST_MAX).toFixed(3)); // mobile charge ring around BOOST (0..1)
  $('rocketLevelLabel').textContent = boostActive ? 'LV ' + boostLevelActive : 'LV ' + (Math.round(banked * 10) / 10); // LV 2.4-style readout: the part-filled amount is visible, not just whole levels
  $('rocketState').textContent = boostActive ? 'BOOSTING!' : (accelCharge < 1 ? 'ACCELERATE' : (ready ? 'READY' : 'GET FUEL'));
  $('rocketGauge').classList.toggle('boosting', boostActive);
  boostBtn.disabled = boostActive || !ready || accelCharge < 1;
}
function playInfectSound(kind) {
  if (kind === 'start') { beep(110, 0.45, 'sawtooth', 0.12); setTimeout(() => beep(165, 0.4, 'sawtooth', 0.10), 120); setTimeout(() => beep(220, 0.45, 'square', 0.10), 250); }
  else if (kind === 'tick') beep(880, 0.07, 'square', 0.06);
  else if (kind === 'end') { beep(440, 0.15, 'triangle', 0.10); setTimeout(() => beep(220, 0.35, 'triangle', 0.10), 140); }
}
function startInfection() {
  infectedOnce = true; // one car gets infected at most once per race
  infectedState = true;
  infectionT = 3;
  infectTick = -1;
  infectedSavedBoost = boostCharge; // what was banked before the infection comes back after it
  if (playerParts.bodyMat) infectedSavedColor = playerParts.bodyMat.color.getHex();
  const el = $('infectCountdown');
  if (el) el.classList.remove('hidden');
  playInfectSound('start');
  updateRocketGauge(true);
}
function endInfection() {
  infectedState = false;
  infectionT = 0;
  lastPlaceT = 0;
  boostCharge = Math.max(0, Math.min(BOOST_MAX, infectedSavedBoost)); // the infection's full boost does not carry over
  updateRocketGauge(true);
  if (playerParts.bodyMat && infectedSavedColor != null) playerParts.bodyMat.color.setHex(infectedSavedColor);
  if (playerParts.glowMat) playerParts.glowMat.color.setHex(0x00d4ff);
  if (playerFlameMat) playerFlameMat.color.setHex(0xffd75e);
  const el = $('infectCountdown');
  if (el) el.classList.add('hidden');
  playInfectSound('end');
}
function updateLastPlace(dt) {
  if (state !== 'playing') return;
  const racing = competitors.filter((c) => c.state === 'racing');
  if (!racing.length) return;
  const minDist = Math.min(playerDist, ...racing.map((c) => c.dist));
  const playerIsLast = !finished && Math.abs(playerDist - minDist) < 1e-6;

  // ---- player: 5s last -> 3s infected (full boost), once ----
  if (!infectedOnce) {
    if (playerIsLast) {
      lastPlaceT += dt;
      if (lastPlaceT >= 5) startInfection();
    } else {
      lastPlaceT = 0;
    }
  }
  if (infectedState) {
    infectionT -= dt;
    boostCharge = BOOST_MAX; // full boost for the whole 3-second window
    maxBoostLevel = BOOST_MAX;
    if (playerFlameMat) playerFlameMat.opacity = Math.max(playerFlameMat.opacity, 0.9); // green fire stays lit
    if (playerParts.bodyMat) playerParts.bodyMat.color.setHex(0x39ff14); // total green infected look
    if (playerFlameMat) playerFlameMat.color.setHex(0x39ff14);
    if (playerParts.glowMat) playerParts.glowMat.color.setHex(0x39ff14);
    const sec = Math.max(0, Math.ceil(infectionT));
    if (sec !== infectTick) {
      infectTick = sec;
      const el = $('infectCountdown');
      if (el) el.textContent = 'INFECTED ' + sec;
      if (sec > 0) playInfectSound('tick');
    }
    if (infectionT <= 0) endInfection();
  }

  // ---- every rival: same rule (5s last -> 3s infected full boost), once each ----
  racing.forEach((c) => {
    if (mpMode && c.mpHuman) return; // remote humans are simulated by their own client - no local infection of someone else's car
    if (!c.infectedOnce) {
      const isLast = Math.abs(c.dist - minDist) < 1e-6;
      if (isLast) {
        c.lastPlaceT = (c.lastPlaceT || 0) + dt;
        if (c.lastPlaceT >= 5) {
          c.infectedOnce = true;
          c.infected = true;
          c.infectionT = 3;
          c.infectedSavedColor = c.bodyMat ? c.bodyMat.color.getHex() : null;
        }
      } else {
        c.lastPlaceT = 0;
      }
    }
    if (c.infected) {
      c.infectionT -= dt;
      c.boostCharge = 5; // full boost for 3 seconds
      if (c.bodyMat) c.bodyMat.color.setHex(0x39ff14);
      if (c.flameMat) { c.flameMat.color.setHex(0x39ff14); c.flameMat.opacity = Math.max(c.flameMat.opacity, 0.75); }
      if (c.infectionT <= 0) {
        c.infected = false;
        if (c.bodyMat && c.infectedSavedColor != null) c.bodyMat.color.setHex(c.infectedSavedColor);
        if (c.flameMat) c.flameMat.color.setHex(0xffd75e);
      }
    }
  });
}
function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Vertical minimap (left): the road ahead as it turns + every car's position, player arrow near the bottom
function drawMiniMap() {
  const cv = $('miniMap');
  if (!cv || !cv.getContext) return;
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const BACK = 140, FWD = 460; // units shown behind / ahead
  const scale = H / (BACK + FWD);
  const cx = W / 2, cy = H - BACK * scale;
  const ch = carHeading;
  const fx = -Math.sin(ch), fz = -Math.cos(ch); // car forward
  const rx = fz, rz = -fx;                      // car right
  const toMap = (wx, wz) => {
    const dx = wx - car.position.x, dz = wz - car.position.z;
    const f = dx * fx + dz * fz, r = dx * rx + dz * rz;
    return [cx + r * scale, cy - f * scale];
  };
  const pts = [];
  for (let d = playerDist - BACK; d <= playerDist + FWD; d += 20) {
    const tp = trackPoint(d, 0);
    pts.push(toMap(tp.x, tp.z));
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = 'rgba(190, 215, 255, .30)';
  g.lineWidth = Math.max(6, ROAD_WIDTH * scale);
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.strokeStyle = 'rgba(255, 215, 94, .5)';
  g.lineWidth = 1.5;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  competitors.forEach((c, i) => { // every car on its number
    if (c.state !== 'racing' && c.state !== 'finished') return;
    const [x, y] = toMap(c.group.position.x, c.group.position.z);
    if (x < -14 || x > W + 14 || y < -14 || y > H + 14) return;
    g.beginPath();
    g.arc(x, y, 7, 0, Math.PI * 2);
    g.fillStyle = '#' + COMPETITOR_COLORS[i % COMPETITOR_COLORS.length].toString(16).padStart(6, '0');
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 8px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(c.number || i + 2), x, y + 0.5);
  });
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3); g.lineTo(-6.5, 7);
  g.closePath();
  g.fillStyle = '#ff5030'; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
  g.restore();
}

function updateHUD() {
  refreshTouchUi();
  const miles = Math.min(TOTAL_MILES, playerDist / METERS_PER_MILE);
  hudSpeed.textContent = Math.round(speed * 2.4);
    hudDist.textContent = miles.toFixed(2) + ' / ' + TOTAL_MILES + ' MI';
  $('hudPosNow').textContent = ordinal(1 + competitors.filter((c) => c.state !== 'idle' && c.dist > playerDist).length);
  progressFill.style.width = (miles / TOTAL_MILES * 100).toFixed(2) + '%';
  drawMiniMap();
  updateRocketGauge();
  if (boostActive) {
    const total = BOOST_TIME[boostLevelActive] || 1;
    boostTimerFill.style.width = Math.max(0, (boostTimeLeft / total) * 100) + '%';
  }
}

// ---------- Resize ----------
function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------- Main loop ----------
const clock = new THREE.Clock();
const camTargetFov = { v: 68 };

function addBoostCharge(amount, cap) {
  // The ONLY way boost is earned (driving sources, fuel cans, hits): adds to the single
  // continuous meter. cap limits this source's reach (driving sources pass 2.5; fuel/hits
  // default to the absolute BOOST_MAX 5). At/above the cap -> nothing more; fractions kept.
  const lim = cap == null ? BOOST_MAX : cap;
  if (boostCharge >= lim || !(amount > 0)) return;
  boostCharge = Math.min(lim, boostCharge + amount);
  const wholeLvl = Math.floor(boostCharge);
  if (wholeLvl > maxBoostLevel) maxBoostLevel = wholeLvl;
}

function flashDeduction(cls) {
  const el = $('rocketGauge');
  const c = cls || 'deduct-hit';
  el.classList.remove(c);
  void el.offsetWidth;
  el.classList.add(c);
}

function isDrifting() { return grounded && keys.brake && Math.abs(steerSmooth) > 0.35 && speed > 8; } // brake + side turn slide (README §9); engages easier than before (was >12)
function settleAirSpin(total) { // landing rule: settle to the NEAREST whole turn - whichever side the car is already more inclined toward
  const TAU = Math.PI * 2;
  return Math.round(total / TAU) * TAU;
}

function updateCar(dt) {
  if (landTimer > 0) landTimer -= dt;
  if (playerHitCd > 0) playerHitCd -= dt;
  const pxBefore = playerX;
  // Smooth steering: ease the input (more filtering at speed) and cap lateral
  // velocity so high-speed/boost driving stays controllable, not twitchy
  const steerTarget = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  const steerRate = 9 - Math.min(2, speed * 0.008); // smooth, weighty steering: eases in, holds the angle, eases out (no 0/1 flip)
  steerSmooth += (steerTarget - steerSmooth) * dampFactor(steerRate, dt);
  // The steering wheel angle HOLDS: release the key and the car keeps its angle and keeps
  // moving that way - the driver must steer the other way to straighten it (only the 360
  // spin settle is automatic). No decay when there is no input.
  if (steerTarget !== 0) {
    // Linear wheel movement (a real wheel turns at a steady rate while you hold it) - no exponential
    // kick-then-crawl. Reversing direction crosses faster so corrections still feel responsive.
    const turnSpeed = 1.6; // full lock after ~0.6s of holding
    const rate = (turnHold * steerTarget < 0) ? turnSpeed * 1.8 : turnSpeed;
    turnHold += steerTarget * rate * dt;
  }
  turnHold = Math.max(-1, Math.min(1, turnHold));
  // Self-centering (like a real steering wheel) + gentle road re-alignment when no key is held.
  // Without it every tap left a PERMANENT heading bias: car drifted to one wall, the correction overshot to the other.
  if (steerTarget === 0) {
    turnHold *= Math.exp(-2.5 * dt);
    if (grounded && !isDrifting()) {
      const tpC = trackPoint(playerDist, 0);
      let diff = tpC.yaw - carHeading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      carHeading += diff * dampFactor(2.0, dt); // gentle: tracks the road curve without yanking the car back ("magic" feel)
    }
  }
  const controlFactor = 1 - Math.min(0.7, Math.abs(yawSpinVel) * 0.18); // spinning out: steering authority drops until recovered
  const airDriftingNow = !grounded && keys.brake && Math.abs(steerSmooth) > 0.35 && speed > 12; // air-drift spin (see charge block)
  // ---- free heading: the held wheel angle turns the CAR; the motion is then projected onto the track ----
  // Heading turns at a speed-dependent rate; position still resolves to (playerDist, playerX) so every
  // track system (laps, standings, chunks, HUD, elevation) keeps working untouched.
  const yawRateTarget = -turnHold * 1.4 * Math.min(1, Math.abs(speed) / 30) * Math.pow(60 / Math.max(60, Math.abs(speed)), 0.7); // authority falls with speed: controllable at 400, still nimble at 60
  yawRateSmooth += (yawRateTarget - yawRateSmooth) * dampFactor(8, dt); // low-pass: no sudden rate jumps (speed/ramp changes)
  if (!airDriftingNow) carHeading += yawRateSmooth * dt;
  const fwdX = -Math.sin(carHeading), fwdZ = -Math.cos(carHeading);
  const tpF = trackPoint(playerDist, 0);
  const alongMove = (fwdX * tpF.tx + fwdZ * tpF.tz) * speed * dt;
  const latMove = (fwdX * tpF.nx + fwdZ * tpF.nz) * speed * dt;
  playerDist += alongMove; // forward motion along the heading
  playerX += Math.max(-22 * dt, Math.min(22 * dt, latMove)); // lateral slip capped: the car stays steerable in the middle at any speed
  playerX += playerLatVel * dt;
  if (isDrifting()) {
    const slideTargetVel = steerSmooth * Math.min(speed, 120) * 0.08; // capped, gentle slide: not far, not twitchy
    driftLatVel += (slideTargetVel - driftLatVel) * dampFactor(5, dt);
  } else {
    driftLatVel *= Math.exp(-2.5 * dt); // inertia: the slide carries on briefly after brake/turn is released
  }
  playerX += driftLatVel * dt;
  playerLatVel *= Math.exp(-(grounded ? 3 : 0.8) * dt);
  if (boostActive && grounded) playerX *= Math.exp(-2.6 * dt); // boost assist: the car is pulled toward the centre line instead of into a wall
  if (grounded) {
    playerX = Math.max(-(ROAD_HALF + 2.4), Math.min(ROAD_HALF + 2.4, playerX));
    { // wall contact: physical deflection - the wall stops the outward motion and bounces the car
      // back; the driver keeps full steering authority to turn away from it.
      const lim = ROAD_HALF + 2.4;
      if (Math.abs(playerX) > lim - 0.05) {
        const out = Math.sign(playerX);
        playerX = out * (lim - 0.05);
        playerLatVel = -out * Math.max(4, Math.abs(playerLatVel) * 0.5); // inward rebound, not a hard stop
        driftLatVel *= Math.exp(-4 * dt);
        turnHold *= Math.exp(-0.8 * dt); // barely relaxes: you can still turn out
      }
    }
  } else {
    playerX = Math.max(-60, Math.min(60, playerX)); // airborne: the road edge never blocks - spin freely like in the sky
  }

  // Tunnel deck state (this frame): 2 = roof deck, 1 = mid glass ledge, 0 = road. Elevated decks are exempt from cliff/splash/off-road rules and earn bonus boost.
  const surfNow = tunnelSurfacesAt(playerDist, ZONES[zoneAt(playerDist)], playerX);
  const elevLevelNow = grounded && surfNow ? (surfNow.roof != null && carAbsY >= surfNow.roof - 0.5 ? 2 : (surfNow.mid != null && carAbsY >= surfNow.mid - 0.5 ? 1 : 0)) : 0;
  const onRoofNow = elevLevelNow > 0;

  // First-time hints, triggered by the situation: drift near a turn, spin before an uphill ramp
  if (isDrifting()) showTutorial('drift');
  { const nextRamp = JUMPS.find((c) => { const dd = c - lapFloat(playerDist); return dd > 20 && dd < 90; }); if (nextRamp != null && grounded && speed > 15) showTutorial('spin'); }
  if (state !== 'playing') return; // a tutorial just paused the race: freeze this frame here

  // Mountain hillside cliff (left edge): grounded past the edge line = off the hill, tumble down and respawn behind (never while on a tunnel roof)
  if (grounded && !onRoofNow && ZONES[zoneAt(playerDist)].layout === 'mountain' && playerX < -CLIFF_EDGE + 0.3) { startPlayerFall(); return; }
  // Water ravine: grounded in the river itself (flight fell short) = splash, tumble and respawn before the lip ramp
  if (grounded && !onRoofNow && inSplashZone(playerDist)) { startPlayerFall(playerDist - 38); return; }

  // Off-road shoulder: past the outer lane edge drains boost power in real time (a tunnel roof is a surface, not a shoulder; flying is above it all)
  isOffroad = !onRoofNow && Math.abs(playerX) > ROAD_HALF - 0.9;
  // No off-road penalty (owner rule): the shoulder is free to drive on - the red pill is only information.
  // Instead it ASSISTS: the further out you are, the faster you're eased back toward the road.
  offroadDrainAcc = 0;
  if (isOffroad && grounded) playerX -= Math.sign(playerX) * Math.min(Math.abs(playerX), (6.5 + Math.abs(playerX) * 0.35) * dt); // strong shoulder assist: back onto the road fast (ground only)
  if ($('offroadWarn').firstChild) $('offroadWarn').firstChild.nodeValue = (ZONES[zoneAt(playerDist)].layout === 'mountain' && playerX < 0) ? '\u26A0 CLIFF EDGE \u2014 TURN BACK OR FALL!' : '\u26A0 OFF-ROAD'; // mountain left shoulder is a cliff edge, warn by name
  $('offroadWarn').classList.toggle('hidden', !isOffroad);
  $('offroadDeducted').textContent = totalDeducted;

  // NOTE: no third-place boost for the human player (owner direction) - that rule is BOTS-ONLY (see updateCompetitors).

  // Controlled driving charges boost: accelerating, braking, and turning all add energy.
  // README §10: shoulder penalties take priority -- driving charge must not offset the drain while off-road.
  if (!isOffroad) {
    // Fuel is the ONLY boost source (owner rule). Driving fills the ACCELERATION meter instead: speed-driven, drift bursts it.
    accelCharge = Math.min(1, accelCharge + (0.02 + 0.20 * Math.min(1, speed / speedCapacity()) + (isDrifting() ? 0.5 : 0)) * dt);
    if (isDrifting()) driftTime += dt; else driftTime = 0;
    if (airDriftingNow && Math.abs(airSpinAngle) < Math.PI * 2) { // ONE turn max in the air
      const spinRate = Math.min(9, Math.max(3, speed * 0.14)); // slower, weightier spin: a flying car, not a top
      const spinDelta = -steerSmooth * spinRate * dt; // AIR DRIFT: pure yaw spin (tyres stay down), direction follows steer; forward momentum unchanged
      airSpinAngle = Math.max(-Math.PI * 2, Math.min(Math.PI * 2, airSpinAngle + spinDelta));
      addBoostCharge(Math.abs(spinDelta) / SPIN_RAD_PER_LEVEL, SPIN_CHARGE_CAP); // 3 full rounds = +1 boost level (owner rule)
    }
  }

  // The acceleration meter drives the three speed stages: full meter = top stage (and boost unlocked)
  driveLevel = 1 + Math.min(2, Math.floor(accelCharge * 3 - 1e-6));

  let target;
  if (keys.brake) target = speed > 1 ? 0 : -8; // brake to a stop, then reverse (back and forth freely)
  else if (boostActive) target = levelTop(3) * BOOST_MUL[boostLevelActive];
  else if (keys.accel) target = levelTop(driveLevel);
  else target = 0; // foot off the accelerator: natural coast-down (below), not an immediate stop
  // Responsive build-up when accelerating; braking stays responsive (90/s), but
  // releasing the accelerator coasts down naturally at 16/s instead of stopping dead (README §9)
  let rate;
  if (speed < target) rate = boostActive ? 48 : LEVEL_RATES[driveLevel]; // same acceleration in every environment
  else rate = keys.brake ? (speed > 0 ? ((isDrifting() || steerTarget !== 0) ? 14 : 90) : 25) : (keys.accel ? 55 : 16); // reverse engages gently after the stop
  if (speed < target) speed = Math.min(target, speed + rate * dt);
  else speed = Math.max(target, speed - rate * dt);

  const edgeBlend = Math.max(0, Math.min(1, (Math.abs(playerX) - (ROAD_HALF - 1)) / 1.6));
  const surfAt = (d) => { const ts = tunnelSurfacesAt(d, ZONES[zoneAt(d)], playerX); let best = roadY(d) - 0.18 * edgeBlend; if (ts) { if (ts.mid != null && carAbsY >= ts.mid - 0.5) best = Math.max(best, ts.mid); if (ts.roof != null && carAbsY >= ts.roof - 0.5) best = Math.max(best, ts.roof); } return best; }; // highest glass deck at/below the car (pass-through from below, solid from above - the magic glass)
  const slopeNow = (surfAt(playerDist + 3) - surfAt(playerDist - 6)) / 9; // slope of the SURFACE BEING DRIVEN (road or glass deck - never the road hidden under a roof), wider baseline vs crest jitter
  if (grounded) {
    // Gravity along the slope: downhills gain speed automatically, uphills lose it
    speed -= slopeNow * 14 * dt;
    const speedCap = (boostActive ? levelTop(3) * BOOST_MUL[boostLevelActive] : levelTop(driveLevel)) * 1.3;
    speed = Math.max(-8, Math.min(speedCap, speed)); // reverse is allowed (down to -8)
  }
  if (isDrifting() && keys.accel && speed < 20) speed = 20; // arcade drift sustain: holding accel through the slide floors engagement speed instead of dying to a stop

  collectFuelPlayer(); // fuel canister pickup: instant full meter (checked after moving, before surface physics)

  const tpNow = trackPoint(playerDist, playerX);
  const surfFront = surfAt(playerDist + 2.2), surfRear = surfAt(playerDist - 2.2); // axle samples (wheelbase ±2.2u)
  const surfNose = surfAt(playerDist + 3.8), surfTail = surfAt(playerDist - 3.8); // body-extreme samples: while SPINNING the long body can point along the road, so ride height must clear its full length (was overlapping the uphill road during spins)
  const surfY = Math.max(surfAt(playerDist), surfFront, surfRear, surfNose, surfTail); // ride height from the HIGHEST sample: the long body bridges crests/valleys instead of digging nose/tail in
  if (grounded) {
    const sAhead = surfAt(playerDist), sBehind = surfAt(playerDist - 5);
    // A deck edge / cliff is NOT a launch slope: mixing roof and road samples gave slope ~-2.2,
    // launch vy ~-180 and SNAPPED the car to the road in one frame (the unsmooth tunnel landing).
    // Treat a large surface discontinuity as flat and let the edge-drop branch start a clean ballistic fall.
    const slopeBackNow = Math.abs(sAhead - sBehind) > 1.5 ? 0 : (sAhead - sBehind) / 5; // BACKWARD slope of the driven surface (road/deck)
    // Launch only once the ramp stops RISING ahead of the car. Launching at the foot of the
    // uphill let the flight sink into the still-climbing road (the car disappeared inside the
    // ramp, worst at the road edge). While climbing, stay glued; the crest itself gives the jump.
    const stillClimbing = surfAt(playerDist + 6) > sAhead + 0.03;
    vy = slopeBackNow * Math.max(speed, 0) * 1.3; // launch factor: faster car = noticeably higher/longer flight (was bare slope*speed)
    flightLevel = flightLevelForSpeed(speed); // flight tier by launch speed: slow = LV1, medium = LV2, fast = LV3
    if (vy > FLIGHT_LEVELS[flightLevel].vyCap) vy = FLIGHT_LEVELS[flightLevel].vyCap; // HARD flight cap: launch vy (hence max rise) can never exceed this tier - LV3 is the highest flight possible
    carAbsY += vy * dt;
    if (!stillClimbing && carAbsY > surfY + 0.02 && vy > 0.5) {
      grounded = false; airTime = 0; flightTurnAccum = 0; // launched: fresh flight-turn accounting
      if (vy > 6) jumpSound(); // a real ramp launch, not a tiny crest hop
    } else if (surfY < carAbsY - 0.5) {
      grounded = false; airTime = 0; flightTurnAccum = 0; vy = Math.min(vy, 0); // drove off a sharp edge (tunnel roof exit / far lip): become airborne and fall, never snap down
    } else {
      carAbsY = surfY;
    }
  } else {
    airTime += dt;
    flightTurnAccum += Math.abs(steerSmooth) * dt; // turning effort this flight (gates the landing ladder)
    vy -= 28 * dt; // quicker landings: the high speed already carries the car far, no need to float
    carAbsY += vy * dt;
    if (carAbsY < surfY) carAbsY = surfY; // climbing flight: never sink into the road/ramp from below (ride its surface instead)
    if (carAbsY <= surfY && vy <= 0) { // descending only: rising through a roof plane must not snap-land
      carAbsY = surfY; grounded = true; landTimer = 0.3;
      if (airSpinAngle) { // landed mid-spin: keep the partial angle, decide ONCE which whole turn it settles to - eased below, never a snap
        spinAngle += airSpinAngle;
        airSpinAngle = 0;
        spinSettleTarget = settleAirSpin(spinAngle);
      }
      flightTurnAccum = 0;
      if (airTime > 0.25) landSound();
      if (airTime > 0.9) addShake(Math.min(0.3, airTime * 0.16)); // hard landing thump (small tier, scaled by airtime)
      landDipVel = -Math.min(1.4, 0.35 + Math.abs(vy) * 0.05); // suspension compresses with the impact
      airTime = 0; vy = 0;
    }
  }
  car.position.set(tpNow.x, carAbsY, tpNow.z);
  landDipVel += (-landDip * 70 - landDipVel * 9) * dt; // damped suspension spring after landing
  landDip = Math.max(-0.3, Math.min(0.1, landDip + landDipVel * dt));
  if (Math.abs(landDip) > 0.0005 || Math.abs(landDipVel) > 0.0005) car.position.y = carAbsY + landDip; // compress, then settle
  const slopeAxle = (surfFront - surfRear) / 4.4; // axle-to-axle slope: pitch matches the ground under BOTH axles exactly (was: slope sampled behind the car ×0.8, so ends dug in on crests/slope breaks)
  const targetPitch = grounded
    ? Math.atan(slopeAxle) + (keys.accel ? 0.012 : keys.brake ? -0.02 : 0) // YXZ: +pitch = nose UP on uphill at every heading (accel squat up, brake dive down)
    : Math.atan2(vy, Math.max(speed, 1)) * 0.85;
  car.rotation.x += (targetPitch - car.rotation.x) * dampFactor(16, dt); // snappier pitch follow (was 10: lag on crests let the nose dig in)
  spinAngle += yawSpinVel * dt;
  yawSpinVel *= Math.exp(-(grounded ? 2.2 : 0.7) * dt);
  if (grounded && Math.abs(yawSpinVel) < 0.3) {
    if (spinSettleTarget === null) spinSettleTarget = settleAirSpin(spinAngle); // 45-deg rule decided once, then eased - a visible wheel-straighten
    spinAngle += (spinSettleTarget - spinAngle) * dampFactor(6, dt);
    if (Math.abs(spinSettleTarget - spinAngle) < 0.01) { spinAngle = spinSettleTarget; spinSettleTarget = null; }
  } else {
    spinSettleTarget = null;
  }
  const headingNow = tpNow.yaw;
  const driftTargetYaw = isDrifting() ? -steerSmooth * 0.55 : 0; // arcade slide angle, smoother and less extreme
  driftYawSmooth += (driftTargetYaw - driftYawSmooth) * dampFactor(2.2, dt); // eases out slowly: the car keeps its angle after the slide instead of snapping back
  const targetRoll = -turnHold * (isDrifting() ? 0.2 : 0.08) - Math.max(-0.05, Math.min(0.05, driftLatVel * 0.003)) + (!grounded ? Math.sin(airSpinAngle) * 0.35 : 0); // airborne: the spin also ROLLS the body - a tumbling car, not a flat pirouette
  car.rotation.z += (targetRoll - car.rotation.z) * dampFactor(8, dt);
  car.rotation.y = carHeading + spinAngle + driftYawSmooth + airSpinAngle; // the car's own heading (free turning), plus spin/slide visuals
  playerLatVelNow = dt > 0 ? (playerX - pxBefore) / dt : 0;
  const driftingNow = isDrifting();
  if (driftingNow && !prevDrifting) fovKick = Math.max(fovKick, 2.4); // drift-entry FOV punch
  prevDrifting = driftingNow;
  dropSkidMarks(dt); // leave slide scratches while brake+turn drifting
  const spin = Math.min(0.45, (speed * dt) / 0.42); // capped: at full speed the uncapped spin aliases to a static-looking wheel on 60fps screens
  wheels.forEach((w) => { w.rotation.x -= spin; });
  const wheelSteerP = turnHold * 0.45; // front wheels stay visibly turned with the held steering angle
  if (wheels[0]) { wheels[0].rotation.y = wheelSteerP; wheels[1].rotation.y = wheelSteerP; }
  playerTailMat.emissiveIntensity = keys.brake ? 4.5 : 1.3;

  // Boost visuals
  const glowTarget = boostActive ? 0.55 : 0;
  boostGlowMat.opacity += (glowTarget - boostGlowMat.opacity) * dampFactor(10, dt);
  boostLight.intensity += ((boostActive ? 2.2 : 0) - boostLight.intensity) * dampFactor(8, dt);
  if (playerFlameMat) { // exhaust fire: yellow for a small boost, red for a big one
    playerFlameMat.color.setHex(boostLevelActive >= 3 ? 0xff3b2a : 0xffd75e);
    playerFlameMat.opacity += ((boostActive ? 0.95 : 0) - playerFlameMat.opacity) * dampFactor(14, dt);
  }
  speedLines.classList.toggle('active', boostActive || (!grounded && speed > speedCapacity() * 0.8)); // rushing-air effect at high speed too
  camTargetFov.v = boostActive ? 68.5 : (airDriftingNow ? 72.5 : 66); // small boost punch only (large FOV swings read as zoom)

  if (boostActive) {
    boostTimeLeft -= dt;
    if (boostTimeLeft <= 0) stopBoost();
  }
}

// Fade-in for freshly spawned obstacles: visible before it can be reached, never pops in solid
function startFadeIn(obj) {
  obj.fadeInT = 0.9;
  obj.group.traverse((o) => {
    if (o.isMesh) {
      if (!o.userData.origMat) o.userData.origMat = o.material;
      o.material = o.userData.origMat.clone();
      o.material.transparent = true;
      o.material.opacity = 0.25;
    }
  });
  refreshCarMats(obj);
}
function updateFadeIn(obj, dt) {
  if (!obj.fadeInT) return;
  obj.fadeInT -= dt;
  const p = 1 - Math.max(0, obj.fadeInT) / 0.9;
  const op = 0.25 + 0.75 * p;
  obj.group.traverse((o) => { if (o.isMesh) o.material.opacity = op; });
  if (obj.fadeInT <= 0) {
    obj.fadeInT = 0;
    resetGroupOpacity(obj.group);
    refreshCarMats(obj);
  }
}

function updateWorld(dt) {
  // Recycle road chunks behind the player
  chunks.forEach((chunk) => {
    if (chunk.baseDist + CHUNK_LEN < playerDist - 400) { // 400 units of road kept behind: the view backwards works too
      chunk.baseDist += CHUNK_COUNT * CHUNK_LEN;
      rebuildChunk(chunk);
    }
  });

  // Environment by distance (every 5 miles)
  const zi = zoneAt(playerDist);
  if (zi !== zoneIndex && state !== 'over') { zoneIndex = zi; applyZone(zi); } // freeze the raced palette behind the results screen (selector may already have advanced)

  if (state !== 'playing') return;

  updateCompetitors(dt); // no pickups any more: boost comes from driving, flight and hits
  updateSkidMarks();

  if (!finished && playerDist >= TOTAL_DIST) finishRace();
}

function updateCamera(dt, t) {
  if (state === 'menu') {
    const a = Math.sin(t * 0.25) * 0.6;
    const tp0 = trackPoint(0, 0);
    camera.position.set(tp0.x + Math.sin(a) * 7, tp0.y + 2.6, tp0.z + 7);
    camera.lookAt(tp0.x, tp0.y + 0.9, tp0.z - 2);
    if (Math.abs(camera.fov - 60) > 0.1) { camera.fov = 60; camera.updateProjectionMatrix(); }
    return;
  }
  let menuBlend = 1;
  if (state === 'countdown' && raceCamBlend < 1) {
    raceCamBlend = Math.min(1, raceCamBlend + dt / 2.6);
    menuBlend = raceCamBlend * raceCamBlend * (3 - 2 * raceCamBlend); // smoothstep sweep: menu camera -> chase camera
  }
  const tpCam = trackPoint(playerDist, playerX);
  const cy = roadY(playerDist);
  const airDriftingCam = !grounded && keys.brake && Math.abs(steerSmooth) > 0.35 && speed > 12;
  airCamBlend += (((airDriftingCam) ? 1 : 0) - airCamBlend) * dampFactor(5, dt); // eased air-drift framing blend
  const backDist = 9.2 - 1.8 * Math.min(1, speed / speedCapacity()) + camAirBlend * 2.5 + airCamBlend * 2.4 - (boostActive && boostLevelActive > 2 ? 1.4 : 0); // pulls IN as speed rises, and tighter still at big boost: the car stays close
  // Stable follow at ANY speed: smooth the HEADING angle (an angle never jitters), then place the camera
  // rigidly at that heading - the camera is ALWAYS behind the car, never front/side.
  if (camHeadingSmooth === null) camHeadingSmooth = carHeading;
  const camHeadingRate = 10 - 2.5 * Math.min(1, speed / speedCapacity()); // slightly slower view rotation at high speed, but never laggy in sharp turns
  { let dh = carHeading - camHeadingSmooth; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); camHeadingSmooth += dh * dampFactor(camHeadingRate, dt); } // always behind the car: the front road stays in view, boosts included
  const camDirX = -Math.sin(camHeadingSmooth), camDirZ = -Math.cos(camHeadingSmooth);
  const targetCamX = tpCam.x - camDirX * backDist, targetCamZ = tpCam.z - camDirZ * backDist;
  camXSmooth = targetCamX; camZSmooth = targetCamZ; // rigid: the heading smoothing above already removes jitter
  let camX = camXSmooth, camZ = camZSmooth;
  // Follow the car into the air: raise the camera with its height while airborne
  const clearance = Math.max(0, carAbsY - cy);
  camAirBlend += (Math.min(1, clearance / 4) - camAirBlend) * dampFactor(5, dt);
  const targetCamY = carAbsY + 3.2 + airCamBlend * 0.8; // anchored to the CAR (not the road below): the camera never dips to the ground or lurches back up
  camYSmooth = camYSmooth === null ? targetCamY : camYSmooth + (targetCamY - camYSmooth) * dampFactor(5 + Math.min(35, speed * 0.1) + (grounded ? 0 : 25), dt); // tightens with speed AND while airborne: no lag on the fast descent
  let camY = camYSmooth;
  // No wall clamp: the camera ignores the road edge and stays rigidly at a fixed distance from the car
  // (clamping the position near a wall made it swing/jitter at high speed). Brief prop overlap at the
  // extreme edge is preferred over an unstable view.
  { // keep the camera-to-car distance FIXED - no zoom in/out when turning or hugging a wall
    const offX = camX - car.position.x, offZ = camZ - car.position.z;
    const offLen = Math.hypot(offX, offZ) || 1;
    const k = backDist / offLen;
    camX = car.position.x + offX * k;
    camZ = car.position.z + offZ * k;
  }
  { // SOFT BOOM against the prop line: at the extreme edge shorten the boom instead of swinging the
    // view sideways - the angle never jumps, the distance eases in and back out.
    const offX = camX - tpCam.x, offZ = camZ - tpCam.z;
    const lat = offX * tpCam.nx + offZ * tpCam.nz;
    const lim = ROAD_HALF + 4.7;
    const latC = Math.max(-lim - playerX, Math.min(lim - playerX, lat));
    if (latC !== lat && Math.abs(lat) > 0.01) {
      const k = latC / lat;
      camX = tpCam.x + offX * k;
      camZ = tpCam.z + offZ * k;
    }
  }
  let camRollShake = 0;
  if (trauma > 0) { // trauma-based shake: trauma^2 staging, summed sines (no per-frame random buzz), decays on REAL dt so it settles during hit-stop
    trauma = Math.max(0, trauma - dt * 1.4);
    traumaT += dt * 30;
    const sh = trauma * trauma * Math.max(0.2, 1 - speed / 350); // shake fades at high speed: the fast view must stay readable
    camX += Math.sin(traumaT * 1.7) * 0.55 * sh;
    camY += Math.sin(traumaT * 2.3 + 1.3) * 0.4 * sh;
    camRollShake = Math.sin(traumaT * 1.1) * 0.05 * sh;
  }
  const lookAhead = 18 + Math.min(26, speed * 0.07); // look-ahead grows with speed: more road visible the faster you go
  const tpAhead = { x: car.position.x + camDirX * lookAhead, z: car.position.z + camDirZ * lookAhead }; // look where the car points
  // Smoothed look target (camera-systems: eased look-ahead, no whip/jitter when the target flips);
  // while air-drifting, blend the look point toward the car itself so the spin stays framed.
  const rawLookX = tpAhead.x + (car.position.x - tpAhead.x) * airCamBlend * 0.55;
  const rawLookZ = tpAhead.z + (car.position.z - tpAhead.z) * airCamBlend * 0.55;
  const rawLookY = carAbsY + 1.2 + airCamBlend * 0.4;
  if (lookXSmooth === null) { lookXSmooth = rawLookX; lookYSmooth = rawLookY; lookZSmooth = rawLookZ; }
  else { const lk = dampFactor(11, dt); lookXSmooth += (rawLookX - lookXSmooth) * lk; lookYSmooth += (rawLookY - lookYSmooth) * lk; lookZSmooth += (rawLookZ - lookZSmooth) * lk; }
  let lookX = lookXSmooth, lookY = lookYSmooth, lookZ = lookZSmooth;
  if (menuBlend < 1) {
    const ma = Math.sin(t * 0.25) * 0.6;
    const tp0b = trackPoint(0, 0);
    const mx = tp0b.x + Math.sin(ma) * 7, my = tp0b.y + 2.6, mz = tp0b.z + 7; // menu showcase pose (closer, matching chase framing)
    camera.position.set(mx + (camX - mx) * menuBlend, my + (camY - my) * menuBlend, mz + (camZ - mz) * menuBlend);
    camera.lookAt(tp0b.x + (lookX - tp0b.x) * menuBlend, (tp0b.y + 1) + (lookY - (tp0b.y + 1)) * menuBlend, (tp0b.z - 2) + (lookZ - (tp0b.z - 2)) * menuBlend);
  } else {
    camera.position.set(camX, camY, camZ);
    camera.lookAt(lookX, lookY, lookZ);
  }
  camera.rotation.z += camRollShake; // shake roll only: the camera never rolls on its own during a slide
  fovKick = Math.max(0, fovKick - dt * 6);
  if (Math.abs(camera.fov - (camTargetFov.v + fovKick)) > 0.1) {
    camera.fov += ((camTargetFov.v + fovKick) - camera.fov) * dampFactor(2.5, dt); // slow FOV easing: never reads as a zoom snap
    camera.updateProjectionMatrix();
  }
  // Keep the shadow light centred on the action
  const sunTexel = (sun.shadow.camera.right - sun.shadow.camera.left) / Math.max(1, sun.shadow.mapSize.x);
  const snapSunV = (v) => Math.round(v / sunTexel) * sunTexel; // texel-snapped shadow centre: kills shadow crawl/shimmer while following
  sun.target.position.set(snapSunV(tpAhead.x), cy, snapSunV(tpAhead.z));
  sun.position.set(snapSunV(tpAhead.x) + 35, cy + 55, snapSunV(tpAhead.z) + 25);
  sun.target.updateMatrixWorld();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  frameMsAcc += dt * 1000; frameMsCount++; // dynamic resolution: hold the frame budget by stepping pixel ratio
  if (frameMsCount >= 30) {
    const avgMs = frameMsAcc / frameMsCount; frameMsAcc = 0; frameMsCount = 0;
    if (avgMs > 20 && dynPR > dynPRMin) { dynPR = Math.max(dynPRMin, dynPR - 0.15); renderer.setPixelRatio(dynPR); renderer.setSize(wrap.clientWidth, wrap.clientHeight, false); }
    else if (avgMs < 11 && dynPR < dynPRMax) { dynPR = Math.min(dynPRMax, dynPR + 0.1); renderer.setPixelRatio(dynPR); renderer.setSize(wrap.clientWidth, wrap.clientHeight, false); }
  }
  const t = clock.elapsedTime;
  // Cinematic slow motion while airborne (eases in/out)
  if (hitStopT > 0) hitStopT -= dt; // hit-stop counts down in REAL time (not scaled), so the freeze always ends on schedule
  let targetTimeScale = 1;
  if (state === 'flyingoff' || state === 'fallingoff') targetTimeScale = 0.45; // slow-mo only for the scripted fly-off / fall: air spins run at full road speed
  else if (state === 'playing' && isDrifting()) targetTimeScale = 0.75; // cinematic slow-motion while sliding (deeper = the slide reads as a moment)
  if (hitStopT > 0) targetTimeScale = Math.min(targetTimeScale, 0.22); // impact freeze frame (game-feel medium/large tiers)
  timeScale += (targetTimeScale - timeScale) * dampFactor(6, dt);
  if (hitStopT > 0) timeScale = Math.min(timeScale, 0.22); // snap down instantly for the freeze frame (eases back up after)
  const simDt = dt * timeScale;

  if (state === 'countdown') {
    updateCountdown(dt);
  } else if (state === 'playing') {
    // Sub-step the physics so movement per step stays ~1.5 units max:
    // at boost speed a single frame can jump 8+ units and tunnel through
    // collision windows (pass through cars without ever overlapping them)
    const steps = Math.min(14, Math.max(1, Math.ceil((simDt * speed) / 1.2))); // finer substeps (was 1.5u/max10): relative closing speeds at boost now step ~1u - no tunnelling through the 5u hit window (physics-tuning: keep speed/tick below thinnest target)
    const subDt = simDt / steps;
    for (let i = 0; i < steps && state === 'playing'; i++) {
      updateCar(subDt);
      updateWorld(subDt);
    }
    updateLastPlace(simDt);
  } else if (state === 'flyingoff') {
    updatePlayerFlyOff(dt);
  } else if (state === 'fallingoff') {
    updatePlayerFall(dt);
  } else if (state === 'respawning') {
    respawnTimer += dt;
    speed = Math.max(0, speed - 60 * dt);
    if (speed > 0) {
      playerDist += speed * dt;
      const tpAnimPos = trackPoint(playerDist, playerX); car.position.set(tpAnimPos.x, roadY(playerDist), tpAnimPos.z);
    }
    if (respawnTimer >= 1.35) respawnPlayer();
  } else if (state === 'over') {
    // Coast to a stop after crash/finish
    speed = Math.max(0, speed - 55 * dt);
    if (speed > 0) {
      playerDist += speed * dt;
      const slide = keys.left ? -1 : keys.right ? 1 : 0;
      playerX += slide * 4 * dt;
      const tpAnimPos = trackPoint(playerDist, playerX); car.position.set(tpAnimPos.x, roadY(playerDist), tpAnimPos.z);
    }
    boostGlowMat.opacity = Math.max(0, boostGlowMat.opacity - dt * 2);
    boostLight.intensity = Math.max(0, boostLight.intensity - dt * 6);
  } else if (state === 'menu') {
    const tpMenu = trackPoint(0, 0);
    car.position.set(tpMenu.x, tpMenu.y, tpMenu.z);
    car.rotation.set(0, tpMenu.yaw + 0.4, 0);
    wheels.forEach((w) => { w.rotation.x = 0; });
  }

  if (window.MP && MP.frame) MP.frame(simDt, t); // multiplayer interpolation/hit detection/broadcast
  if (state === 'over') updateWorld(simDt); // (playing already stepped above)
  if (playerGhost.ghostT > 0) updateGhost(playerGhost, simDt);
  updateSkyObjects(dt);
  updatePlane(dt);
  updateCrowd(dt, t); // roadside crowd cheering (recycles ahead of the player)
  updateDriftSmoke(simDt); // drift smoke puffs follow sim time (slow-mo coherent)
  updateFuels(dt, t); // spin/bob/pulse the fuel canisters
  updateInfield(dt); // infield park: strolling people, playing monkeys, circling riders
  waterTex.offset.y -= dt * 0.05; // river flow: scroll the water texture along the ravine
  if (state !== 'paused') updateFaders(simDt); // animations follow the same time scale as physics
  updateCamera(dt, t);
  if (state === 'playing' || state === 'paused' || state === 'countdown' || state === 'respawning' || state === 'flyingoff' || state === 'fallingoff' || state === 'mpready') updateHUD();
  scheduleMusicTick(); // music lookahead scheduling (audio-clock based, runs in every screen/state)
  updateAudio();
  renderer.render(scene, camera);
}

// ---------- Difficulty map (SINGLE PLAYER entry): 5 levels on a zigzag map, then the world grid ----------
function refreshDifficultyMap() {
  const map = $('diffMap');
  if (map && !map.childElementCount) { // render the 5 level nodes from the real table (labels can never drift from the balance)
    map.innerHTML = DIFFICULTIES.map((cfg, i) => {
      const n = i + 1;
      const pips = DIFFICULTIES.map((_, k) => '<span class="' + (k < n ? 'on' : '') + '"></span>').join('');
      return '<button class="diff-node" type="button" data-difficulty="' + n + '">' +
        '<span class="diff-badge">LV ' + n + '</span>' +
        '<b>' + cfg.name + '</b>' +
        '<i>' + cfg.desc + '</i>' +
        '<span class="diff-pips" aria-hidden="true">' + pips + '</span>' +
        '</button>';
    }).join('');
    map.querySelectorAll('.diff-node').forEach((b) => {
      b.addEventListener('click', () => { selectDifficulty(parseInt(b.dataset.difficulty, 10)); openWorldSelect(true); }); // every level contains all worlds
    });
  }
  document.querySelectorAll('.diff-node').forEach((b) => b.classList.toggle('selected', parseInt(b.dataset.difficulty, 10) === difficulty));
  const title = $('worldSelectTitle');
  if (title) title.textContent = 'SELECT YOUR WORLD \u00b7 LEVEL ' + difficulty;
}
// ---------- Quick start: returning players race in one tap ----------
const RACED_KEY = 'extremeBoostRacingRaced';
function hasRacedBefore() { return safeStore.get(RACED_KEY) === '1'; }
function refreshQuickPick() {
  const b = $('quickPickBtn');
  if (!b) return;
  const zone = ZONES[(gameLevel - 1) % ZONES.length];
  const world = String(zone.name || ('WORLD ' + gameLevel)).toUpperCase();
  b.innerHTML = '<span class="qp-icon">&#127937;</span>' +
    '<span class="qp-body"><span class="qp-kicker">NEXT RACE</span><span class="qp-value">LV ' + difficulty + ' &middot; ' + world + '</span></span>' +
    '<span class="qp-action">CHANGE &#9656;</span>';
}
function openStartFlow() {
  if (!hasRacedBefore()) { openDifficultyMap(); return; } // very first time: pick level + world once
  hidePanel(mainMenu);
  zoneIndex = zoneAt(0); applyZone(zoneIndex); // honour any world change made since the last race
  startRace();
}
$('quickPickBtn').addEventListener('click', () => openDifficultyMap()); // CHANGE: reopen the level map

function openDifficultyMap() {
  hidePanel(mainMenu);
  showPanel($('difficultySelect'));
  refreshDifficultyMap();
}
function selectDifficulty(n) {
  difficulty = Math.min(DIFFICULTIES.length, Math.max(1, n));
  safeStore.set(DIFFICULTY_KEY, String(difficulty));
  refreshDifficultyMap();
  refreshQuickPick();
}
// (level-node click listeners are attached when refreshDifficultyMap renders them)
$('diffBackBtn').addEventListener('click', () => { hidePanel($('difficultySelect')); showPanel(mainMenu); });

// ---------- World select (opened from the level map; BACK returns there) ----------
function openWorldSelect(forRace) {
  levelBeforeSelect = gameLevel;
  pendingRaceStart = !!forRace;
  hidePanel(mainMenu); hidePanel($('difficultySelect'));
  showPanel($('levelSelect'));
}
function refreshMenuLevel() {
  // No per-world photo background: every page shares the same glass card (the world thumbnails carry the imagery).
  document.querySelectorAll('.level-btn').forEach((b) => {
    b.classList.toggle('selected', parseInt(b.dataset.level, 10) === gameLevel);
  });
}
function selectLevel(n) {
  gameLevel = Math.min(8, Math.max(1, n));
  safeStore.set(LEVEL_KEY, String(gameLevel));
  refreshMenuLevel();
  refreshQuickPick();
}
document.querySelectorAll('.level-btn').forEach((b) => {
  b.addEventListener('click', () => selectLevel(parseInt(b.dataset.level, 10)));
});
$('levelContinueBtn').addEventListener('click', () => {
  hidePanel($('levelSelect'));
  zoneIndex = zoneAt(0);
  applyZone(zoneIndex);
  if (pendingRaceStart) { pendingRaceStart = false; startRace(); } // SINGLE PLAYER path: CONTINUE races
  else showPanel(mainMenu); // select opened without START: CONTINUE just returns to the mode menu
});
$('levelBackBtn').addEventListener('click', () => {
  gameLevel = levelBeforeSelect; // BACK discards any world change made on this screen
  refreshMenuLevel(); refreshQuickPick();
  safeStore.set(LEVEL_KEY, String(gameLevel));
  refreshMenuLevel();
  zoneIndex = zoneAt(0);
  applyZone(zoneIndex);
  pendingRaceStart = false;
  hidePanel($('levelSelect'));
  showPanel($('difficultySelect')); // parent screen of the world grid is the level map
  refreshDifficultyMap();
});

// ---------- Racer name (first visit) ----------
function refreshRacerLabels() {
  const label = racerName ? racerName.toUpperCase() : ''; // name only, auto-capitalised (no 'RACER:' prefix)
  $('menuRacer').textContent = label;
  $('hudName').textContent = label;
  const eb = $('mpEditNameBtn');
  if (eb) eb.textContent = '\u270E EDIT: ' + (racerName ? racerName.toUpperCase() : 'RACER'); // lobby button shows the current name
}
function saveRacerName() {
  const input = $('racerNameInput');
  const value = input.value.trim() || 'RACER'; // empty is fine: default name, never a dead end before the menu
  racerName = value;
  try {
    safeStore.set(NAME_KEY, racerName); // never throws (see safeStore) - but keep the transition unconditional regardless
    refreshRacerLabels();
  } finally {
    hidePanel($('namePrompt'));
    showPanel(mainMenu); // mode menu (single/multiplayer) comes BEFORE world selection
  }
}
$('saveNameBtn').addEventListener('click', saveRacerName);
$('racerNameInput').addEventListener('keydown', (e) => {
  if (e.code === 'Enter') { e.preventDefault(); saveRacerName(); }
});

// ---------- Edit racer name (any time before racing: main menu + multiplayer lobby) ----------
function openNameEdit() {
  const inp = $('nameEditInput');
  inp.value = racerName || '';
  inp.placeholder = 'e.g. Sagar';
  showPanel($('nameEdit'));
  setTimeout(() => inp.focus(), 50);
}
function saveNameEdit() {
  const v = $('nameEditInput').value.trim();
  if (!v) { $('nameEditInput').placeholder = 'Please enter a name!'; $('nameEditInput').focus(); return; }
  racerName = v;
  safeStore.set(NAME_KEY, v);
  refreshRacerLabels();
  if (window.MP && MP.setName) MP.setName(v); // multiplayer: syncs the new name to captain/room
  hidePanel($('nameEdit'));
}
$('tutorialBackBtn').addEventListener('click', closeTutorial);
$('editNameBtn').addEventListener('click', openNameEdit);
$('mpEditNameBtn').addEventListener('click', openNameEdit);
$('nameEditSaveBtn').addEventListener('click', saveNameEdit);
$('nameEditCancelBtn').addEventListener('click', () => hidePanel($('nameEdit')));
$('nameEditInput').addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.preventDefault(); saveNameEdit(); } });

// ---------- Init ----------
resetRace();
if (racerName) {
  hidePanel($('namePrompt'));
  hidePanel($('levelSelect'));
  showPanel(mainMenu);
} else {
  showPanel($('namePrompt'));
  hidePanel(mainMenu);
  $('racerNameInput').focus();
}
refreshRacerLabels();
refreshMenuLevel();
refreshQuickPick();
refreshDifficultyMap();
zoneIndex = zoneAt(0);
applyZone(zoneIndex);
refreshSoundButtons();
updateHUD();
{ const bt = $('buildTag'); if (bt) bt.textContent = 'build v96 ✓ game loaded'; } // diagnostic: only reachable if this exact game.js executed fully (stale cached shells stay on "loading…")
animate();
