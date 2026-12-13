/* EXTREME BOOST RACING - 10 MILES (2 LAPS, CIRCULAR CIRCUIT)
   Lightweight Three.js arcade racer: procedural road, 8 environments,
   obstacle/boost/scoring systems, HTML HUD. Delta-time based. */

// ---------- Constants ----------
const TOTAL_MILES = 10;
const METERS_PER_MILE = 400;              // arcade scale: race length = TOTAL_MILES * METERS_PER_MILE units
const TOTAL_DIST = TOTAL_MILES * METERS_PER_MILE;
const LAP_DIST = 2000; // one lap = 5 miles; the race is 2 laps = 10 miles on a closed circular circuit
const ROAD_WIDTH = 25;
const ROAD_HALF = ROAD_WIDTH / 2;
const LANE_X = [-10, -5, 0, 5, 10]; // 5 wide racing lanes (5 units apart) -- roomy, not narrow/congested
const CHUNK_LEN = 40;
const CHUNK_COUNT = 24;
const LEVEL_RATES = [0, 36, 50, 62];       // acceleration rate per speed level (snappy but still progressive)
function speedCapacity() { return 62; } // FIXED top speed for EVERY car (player + all rivals) in EVERY environment -- speed never depends on the selected world or the car
const LEVEL_FRACTIONS = [0, 0.6, 0.8, 1];  // player drive stages: 60% / 80% / 100% of the fixed 62 top speed
function levelTop(dl) { return speedCapacity() * (LEVEL_FRACTIONS[dl] || 1); }
const BOOST_MUL = [0, 1.25, 1.45, 1.65, 1.85, 2.05];   // boost multipliers for levels 1..5 (controllable, not extreme)
const BOOST_TIME = [0, 2, 3, 5, 6, 8];           // seconds per boost level 1..5
const BOOST_MAX = 5;                             // the one boost limit: the meter is a single continuous value in [0, 5] (fractions included), clamped here - NO source (spin/drift/accel/hits) can ever push past LV5
const SPIN_RAD_PER_LEVEL = Math.PI * 4;          // air-spin calibration: 1 full round (2π rad) = +0.5 level, so 10 rounds total = LV5
const DRIFT_DIST_PER_LEVEL = 20;                 // drift calibration: 1 level per 20 units drifted (speed*dt while sliding), so 100 units of drift = LV5
const ACCEL_CHARGE_BASE = 0.08;                  // accelerator charging is EXPONENTIAL: rate starts here (per s) ...
const ACCEL_CHARGE_DOUBLE_S = 0.9;               // ... doubles every 0.9s of continuous accelerator hold ...
const ACCEL_CHARGE_MAX = 1.6;                    // ... up to this per-s cap (lifting off resets the ramp; ~6s flat-out fills the meter)
const SOUND_KEY = 'extremeBoostRacingSound';
const NAME_KEY = 'extremeBoostRacingName';
const LEVEL_KEY = 'extremeBoostRacingLevel';

// Every stage level gets ALL scenery features; the stage only selects sky/fog/lighting/ground palette (README §2/§3).
// ("Level" inside boost rules means BOOST level LV1-LV3 -- never gate a feature behind a stage level.)
const ALL_PROPS = ['tree', 'treeDark', 'treeWhite', 'mountain', 'mountainSnow', 'rock', 'sandRock', 'cactus', 'bush', 'building', 'building2', 'neonCyan', 'neonPink', 'neonYellow'];
function zoneProps(signature) { // signature types dominate (clean, readable identity); every other type still appears occasionally in every stage
  const props = [];
  signature.forEach((k) => { props.push(k, k, k); });
  ALL_PROPS.forEach((k) => { if (!signature.includes(k)) props.push(k); });
  return props;
}
const ZONES = [ // stage order: 1 Countryside, 2 Forest, 3 Desert, 4 Mountain, 5 Snow, 6 Tropical, 7 Sunset City, 8 Neon Night
  // road = surface texture style ('asphalt' paved, 'city' city asphalt, 'dirt' unpaved village track, 'sand', 'snow'); layout = roadside arrangement in rebuildChunk ('village' fences/fields, 'city' building rows, 'mountain' hillside cliff fall zone, 'sparse')
  { name: 'Countryside', sky: 0x87ceeb, ground: 0x58b368, hemiSky: 0xbfe3ff, hemiGnd: 0x5a8f5a, sun: 0xfff2d9, fogFar: 420, road: 'dirt', layout: 'village', props: zoneProps(['tree', 'rock', 'bush']) },
  { name: 'Forest', sky: 0x7fbfa5, ground: 0x2e7d46, hemiSky: 0xbfe8d2, hemiGnd: 0x1f4d2a, sun: 0xeaffea, fogFar: 300, road: 'dirt', layout: 'village', props: zoneProps(['treeDark', 'tree', 'bush']) },
  { name: 'Desert', sky: 0xffd27a, ground: 0xe0b56a, hemiSky: 0xffe6b0, hemiGnd: 0xc9a25e, sun: 0xffdf9e, fogFar: 400, road: 'sand', layout: 'sparse', props: zoneProps(['cactus', 'sandRock', 'rock']) },
  { name: 'Mountain', sky: 0x9db8d9, ground: 0x8a7f72, hemiSky: 0xcfe0f5, hemiGnd: 0x6b6259, sun: 0xffffff, fogFar: 330, road: 'asphalt', layout: 'mountain', props: zoneProps(['mountain', 'rock', 'treeDark']) },
  { name: 'Snow', sky: 0xdfeef7, ground: 0xf2f7fa, hemiSky: 0xffffff, hemiGnd: 0xdfe8f0, sun: 0xffffff, fogFar: 430, road: 'snow', layout: 'sparse', props: zoneProps(['treeWhite', 'mountainSnow', 'rock']) },
  { name: 'Tropical', sky: 0x63d6c5, ground: 0x2fae72, hemiSky: 0xd2ffe9, hemiGnd: 0x3d8b5f, sun: 0xfff6c9, fogFar: 380, road: 'asphalt', layout: 'sparse', props: zoneProps(['tree', 'bush', 'sandRock']) },
  { name: 'Sunset City', sky: 0xf7a35c, ground: 0x6b6f78, hemiSky: 0xffc98a, hemiGnd: 0x4a5262, sun: 0xffb36b, fogFar: 390, road: 'city', layout: 'city', props: zoneProps(['building', 'building2', 'neonYellow']) },
  { name: 'Neon Night', sky: 0x120826, ground: 0x232733, hemiSky: 0x6a5acd, hemiGnd: 0x1b1035, sun: 0x9d7bff, fogFar: 430, road: 'city', layout: 'city', props: zoneProps(['neonCyan', 'neonPink', 'building2']) }
];

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const wrap = $('gameWrap');
const hud = $('hud');
const hudSpeed = $('hudSpeed'), hudLevel = $('hudLevel'), hudDist = $('hudDist'), hudZone = $('hudZone');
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
let boostActive = false, boostTimeLeft = 0, boostLevelActive = 0, maxBoostLevel = 1;
let trauma = 0, traumaT = 0, hitStopT = 0, fovKick = 0, prevDrifting = false; // game-feel juice state (trauma shake / hit-stop / fov kicks)
function addShake(a) { trauma = Math.max(0, Math.min(1, trauma + a)); } // hits add trauma, they don't reset it
function hitStop(dur) { hitStopT = Math.max(hitStopT, dur); } // brief timescale freeze; longest wins (real-time countdown in animate)
function impactFlash() { crashFlash.classList.remove('hit'); void crashFlash.offsetWidth; crashFlash.classList.add('hit'); }
let zoneIndex = -1;
let soundOn = localStorage.getItem(SOUND_KEY) !== 'off';
let racerName = localStorage.getItem(NAME_KEY) || '';
let gameLevel = Math.min(8, Math.max(1, parseInt(localStorage.getItem(LEVEL_KEY) || '1', 10) || 1));
const keys = { accel: false, brake: false, left: false, right: false };
let steerSmooth = 0;
let playerLatVel = 0, yawSpinVel = 0, spinAngle = 0;
let airSpinAngle = 0; // accumulated yaw from air-drift spins in flight (folded into spinAngle on landing)
let flightTurnAccum = 0; // integrated |steer| this flight: landing ladder only pays if you actually turned in the air
let playerLatVelNow = 0; // actual lateral velocity this step (steering + slide), used to decide who steered into whom
let mpMode = false; // true while a multiplayer race/lobby is active (set by multiplayer.js)
let mpHumanCount = 0;
const MP_SEAT_COLORS = [0xff5030, 0x2f7de1, 0xf4d03f, 0x28b463, 0xaf7ac5, 0xf39c12]; // seats: 1 red, 2 blue, 3 yellow, 4 green, 5 purple, 6 orange
let mpFly = null; // local fly-off state when an MP opponent hits you (see startPlayerFlyOff)
let fallFly = null; // local cliff-fall state in the Mountain world (drove off the hillside edge, see startPlayerFall)
let accelHoldTimer = 0; // continuous accelerator-hold time: the accelerator charge rate grows exponentially (doubling) with it, reset on lift-off / boost spend
let driftYawSmooth = 0; // smoothed visual slide yaw while brake+turn drifting
let driftLatVel = 0; // inertia: sideways slide momentum (builds in a drift, decays after release)
let camXSmooth = null;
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
let driveLevel = 1, levelTimer = 0;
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
  const ld = lapFloat(d);
  const a = (ld / LAP_DIST) * Math.PI * 2;
  return 0.9 * Math.sin(2 * a) + 0.35 * Math.sin(4 * a + 0.8) + jumpBump(ld) + downhillBump(ld);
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
const JUMPS = [300, 800, 1300, 1800]; // just 4 ramp uphills per lap, 500 apart (repeat every lap): uphill ramp -> flight -> ~445 units of long flat straight to spend boost on
const GAP_RAMPS = [300, 1300]; // ramps whose crest launches over a WATER RAVINE (no bridge): road plunges to -12 with a river at WATER_Y, far side resumes - fly across on speed, too slow lands in the water (splash respawn)
const WATER_Y = -10.6; // river surface height in the ravines (absolute y; ravine floor ~-12 plus swell)
const DOWNHILLS = [500, 1500]; // downhill stretches: drop 8 over 70 units (car pitches ~8deg nose-down, gravity feeds speed - prime boosting ground), then a long gentle 400-unit rise back
const TUNNEL_RANGES = [[620, 740], [1420, 1540]]; // city-world tunnel sections (lap-local, 120 long = 4 chunks / 160u covered): building rows connect overhead with a roof slab + ceiling light strip
function inTunnelRange(d) { const ld = lapFloat(d); return TUNNEL_RANGES.some(([a, b]) => ld >= a && ld <= b); }
function inGapCore(d) { const ld = lapFloat(d); return GAP_RAMPS.some((c) => ld >= c + 3 && ld <= c + 52); } // road surface hidden below water here
function inSplashZone(d) { const ld = lapFloat(d); return GAP_RAMPS.some((c) => ld >= c + 16 && ld <= c + 39); } // grounded here = landed in the river itself
// ---------- Flight levels (3 tiers by launch speed; a car can NEVER fly above its tier) ----------
// Launch vertical speed is capped per tier, which caps the rise (vy^2 / (2*36) with gravity 36):
//   LV1 slow    (speed < 32):  vyCap 7  -> rises ~0.7 units, short hop
//   LV2 medium  (speed < 52):  vyCap 13 -> rises ~2.3 units
//   LV3 very high (speed >=52): vyCap 20 -> rises ~5.6 units (the maximum flight in the game)
const FLIGHT_LEVELS = [null, { vyCap: 7 }, { vyCap: 13 }, { vyCap: 20 }];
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
  const R = 318 + 48 * Math.sin(2 * a + 0.7) + 28 * Math.sin(3 * a + 2.1) + 12 * Math.sin(5 * a + 4.0); // mean radius scaled so lap circumference ~= LAP_DIST (2000)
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
function boostLevelForCharge(p) { return Math.max(1, Math.min(5, Math.floor(p || 0))); } // activation level = WHOLE levels held (a 2.4 charge bursts at LV2)
function dampFactor(rate, dt) { return 1 - Math.exp(-rate * dt); } // smooth, frame-rate independent easing
function seededRand(seed) {
  let s = seed >>> 0 || 1;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------- Three.js setup ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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

const scene = new THREE.Scene();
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
function makeBuildingTextures() {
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
  const map = new THREE.CanvasTexture(mapC); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(emC); emissiveMap.colorSpace = THREE.SRGBColorSpace; emissiveMap.anisotropy = maxAniso;
  return { map, emissiveMap };
}
const buildingTex = makeBuildingTextures();
const buildingMat1 = new THREE.MeshStandardMaterial({ map: buildingTex.map, emissive: 0xffffff, emissiveMap: buildingTex.emissiveMap, emissiveIntensity: 0.55, roughness: 0.85 });
const buildingMat2 = new THREE.MeshStandardMaterial({ map: buildingTex.map, emissive: 0xffffff, emissiveMap: buildingTex.emissiveMap, emissiveIntensity: 0.45, color: 0x8296b5, roughness: 0.85 });

// ---------- Prop library ----------
const std = (color, opts) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9 }, opts || {}));
const pinePts = [[0.18, 0], [0.18, 0.8], [1.05, 1.0], [0.55, 1.35], [0.9, 1.8], [0.42, 2.25], [0.62, 2.8], [0.26, 3.3], [0.28, 3.9], [0.02, 4.4]]
  .map((p) => new THREE.Vector2(p[0], p[1]));
const lampPts = [[0.16, 0], [0.10, 0.3], [0.07, 2.5], [0.17, 2.85], [0.21, 3.1], [0.02, 3.35]]
  .map((p) => new THREE.Vector2(p[0], p[1]));
const peakPts = [[4.6, 0], [3.4, 0.9], [3.9, 1.5], [2.6, 2.4], [3.0, 3.0], [1.9, 3.9], [2.2, 4.4], [1.1, 5.2], [0.02, 6.0]]
  .map((p) => new THREE.Vector2(p[0], p[1])); // jagged faceted peak silhouette (replaces the smooth cone)
const GEO = {
  cone: new THREE.ConeGeometry(1.7, 4.4, 7),
  pine: new THREE.LatheGeometry(pinePts, 7),
  lamp: new THREE.LatheGeometry(lampPts, 8),
  peak: new THREE.LatheGeometry(peakPts, 9),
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
  warn:        { geo: 'box',  mat: std(0x3a2410, { emissive: 0xff8c1a, emissiveIntensity: 1.3 }), kind: 'warn' } // orange cliff-edge warning post (mountain layout)
};

function placeProp(mesh, key, dist, side, lateral, rng, align) {
  const e = PROP_LIB[key];
  mesh.geometry = GEO[e.geo];
  mesh.material = e.mat;
  const gy = roadY(dist) - 0.2;
  let yOff = 1;
  let radius = 1.5; // footprint radius: prop is pushed out so it never overlaps the road
  let clear = 3.5; // extra clearance beyond the footprint (small for edge-hugging props: lamps, fences, cliff posts)
  // Sizes are balanced against the car (~7.1u long, ~2.2u tall at CAR_SCALE 1.55; 1 unit ≈ 0.74m at car scale):
  // trees 9–19u tall (real 7–14m), lamps ~7.5u (5.5m), buildings 12–32u (3–8 storeys), peaks 35–95u on the horizon.
  if (e.kind === 'pine') { const s = 1.9 + rng() * 1.4; mesh.scale.set(s, s * (0.95 + rng() * 0.5), s); yOff = 0; radius = 1.05 * s; }
  else if (e.kind === 'cone') { const s = 0.9 + rng() * 0.9; mesh.scale.set(s, s, s); yOff = 2.2 * s; radius = 1.7 * s; }
  else if (e.kind === 'mountain') { const s = 7 + rng() * 9; mesh.scale.set(s, s * (0.8 + rng() * 0.5), s); yOff = 0; radius = 4.6 * mesh.scale.x; } // huge faceted peaks (lathe base at y=0); clearance pushes them far out on the horizon
  else if (e.kind === 'rock') { const s = 1.1 + rng() * 1.9; mesh.scale.set(s, s * 0.8, s); yOff = 1.05 * s; radius = 1.5 * s; }
  else if (e.kind === 'cyl') { const s = 1.8 + rng() * 1.3; mesh.scale.set(s, s, s); yOff = 1.45 * s; radius = 0.55 * s; } // desert cacti tower like real saguaros
  else if (e.kind === 'bush') { mesh.scale.set(1.1 + rng() * 0.7, 0.45, 1.1 + rng() * 0.7); yOff = 0.6; radius = 1.5 * mesh.scale.x; }
  else if (e.kind === 'building') { const sy = 12 + rng() * 20; mesh.scale.set(6 + rng() * 4, sy, 9 + rng() * 6); yOff = sy / 2; radius = Math.max(mesh.scale.x, mesh.scale.z) / 2; } // wide frontage (local Z, along road when aligned) so rows read CONNECTED; 12–32u tall towers
  else if (e.kind === 'lamp') { const s = 2.0 + rng() * 0.5; mesh.scale.set(s, s, s); yOff = 0; radius = 0.22 * s; clear = 2.2; }
  else if (e.kind === 'fence') { mesh.scale.set(0.18, 1.25, 7 + rng() * 4); yOff = 0.62; radius = 0.25; clear = 2.6; } // long axis along local Z = along the road when aligned
  else if (e.kind === 'hay') { mesh.scale.set(1.2 + rng() * 0.5, 0.78, 1.2 + rng() * 0.5); yOff = 0.95; radius = 1.4; }
  else if (e.kind === 'warn') { mesh.scale.set(0.5, 1.9, 0.5); yOff = 0.95; radius = 0.3; clear = 1.1; } // cliff-edge post sits right at the edge line
  else { const sy = 2.5 + rng() * 3.5; mesh.scale.set(2 + rng() * 1.5, sy, 1.0); yOff = sy / 2; radius = Math.max(mesh.scale.x, mesh.scale.z) / 2; } // neon signs sit ON the ground (was floating +1.2)
  const lat = Math.max(Math.abs(lateral), ROAD_HALF + radius + clear); // keep clear of the road surface (city buildings keep the full 3.5 sidewalk gap)
  const tpProp = trackPoint(dist, side * lat);
  mesh.position.set(tpProp.x, gy + yOff, tpProp.z);
  mesh.rotation.set(0, align ? tpProp.yaw : rng() * Math.PI, 0); // aligned props (buildings, fences) face along the road; full reset so recycled meshes never inherit a tilt
  mesh.visible = true;
}

// ---------- Road chunks (recycled) ----------
const ROWS = 6; // segments of 8 units per 40-unit chunk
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

const tunnelRoofMat = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 1, side: THREE.DoubleSide }); // tunnel ceiling slab (city worlds, TUNNEL_RANGES only)
const tunnelLightMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 }); // tunnel ceiling light line
const waterTex = noiseTex.clone(); waterTex.needsUpdate = true; // own texture instance so the river flows without scrolling the ground
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2e7fb8, map: waterTex, transparent: true, opacity: 0.82, roughness: 0.18, metalness: 0.1 });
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
  const water = makeStrip(170, waterMat); water.visible = false; scene.add(water);
  const props = [];
  for (let s = 0; s < 10; s++) { // 10 props per chunk: dense, detailed roadside everywhere (city rows read connected at 5 per side per 40u)
    const m = new THREE.Mesh(GEO.pine, PROP_LIB.tree.mat);
    scene.add(m); props.push(m);
  }
  chunks.push({ road, ground, groundMat, props, baseDist: i * CHUNK_LEN - 80, seq: i, tunnelRoof, tunnelLight, water });
}
function rebuildChunk(chunk) {
  chunk.seq += 0; // seq carries the absolute index identity via baseDist
  const zone = ZONES[zoneAt(chunk.baseDist + CHUNK_LEN / 2)];
  updateStrip(chunk.road, ROAD_WIDTH, chunk.baseDist, 0, false, true); // hideGaps: road surface dives below the river inside ravines
  updateGroundStrip(chunk.ground, chunk.baseDist, zone); // terrain beside the road (Mountain: left side falls away as a hillside)
  const midDist = chunk.baseDist + CHUNK_LEN / 2;
  const inTunnel = zone.layout === 'city' && inTunnelRange(midDist);
  chunk.tunnelRoof.visible = inTunnel; chunk.tunnelLight.visible = inTunnel;
  if (inTunnel) { // buildings connect overhead: roof slab following the curve at +9.2, glowing ceiling light line beneath it
    updateStrip(chunk.tunnelRoof, ROAD_WIDTH + 18, chunk.baseDist, 9.2, false);
    updateStrip(chunk.tunnelLight, 1.4, chunk.baseDist, 9.0, false);
  }
  const nearWater = GAP_RAMPS.some((c) => { const cc = c + Math.floor(chunk.baseDist / LAP_DIST) * LAP_DIST; return chunk.baseDist < cc + 58 && chunk.baseDist + CHUNK_LEN > cc - 40; });
  chunk.water.visible = nearWater;
  if (nearWater) updateWaterStrip(chunk.water, chunk.baseDist);
  chunk.groundMat.color.setHex(zone.ground);
  if (zone.name === 'Snow') chunk.groundMat.color.multiplyScalar(1.35); // bright clean snowfield (the shared noise texture otherwise greys it)
  const rng = seededRand(Math.floor(chunk.baseDist) + 7);
  for (let s = 0; s < chunk.props.length; s++) {
    const dist = chunk.baseDist + rng() * CHUNK_LEN;
    const side = s % 2 === 0 ? -1 : 1;
    let key, lateral = ROAD_HALF + 6 + rng() * 30, align = false; // default: scattered nature, set well back
    const r = rng();
    if (zone.layout === 'city') {
      // Chicago-style street canyon: tall buildings in aligned rows both sides on the sidewalk, street lamps along the curb, neon accents where the world has them
      lateral = ROAD_HALF + 4 + rng() * 5;
      if (r < 0.55) { key = rng() < 0.5 ? 'building' : 'building2'; align = true; }
      else if (r < 0.78) { key = 'lamp'; lateral = ROAD_HALF + 4.5; }
      else { const neon = zone.props.filter((p) => p.startsWith('neon')); key = neon.length ? neon[Math.floor(rng() * neon.length)] : 'building'; align = key.startsWith('building'); }
    } else if (zone.layout === 'village') {
      // dirt-track village fields: fences along the road, hay bales in the fields, trees/rocks set back
      if (r < 0.30) { key = 'fence'; align = true; lateral = ROAD_HALF + 3.8 + rng() * 2.5; }
      else if (r < 0.45) { key = 'hay'; lateral = ROAD_HALF + 7 + rng() * 14; }
      else key = zone.props[Math.floor(rng() * zone.props.length)];
    } else if (zone.layout === 'mountain') {
      if (side < 0) { // cliff side (left): orange warning posts right on the edge line, sparse rocks out on the slope
        if (r < 0.72) { key = 'warn'; lateral = ROAD_HALF + 1.8; }
        else { key = 'rock'; lateral = ROAD_HALF + 9 + rng() * 16; }
      } else { // hillside bank (right): peaks and rocks rising above the road
        key = zone.props[Math.floor(rng() * zone.props.length)];
        lateral = ROAD_HALF + 5 + rng() * 15;
      }
    } else {
      key = zone.props[Math.floor(rng() * zone.props.length)];
    }
    placeProp(chunk.props[s], key, dist, side, lateral, rng, align);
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
  const c = document.createElement('canvas'); c.width = 128; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, 128, 80); // fully painted: plate is opaque (no transparent-border sorting shimmer)
  g.strokeStyle = '#14181f'; g.lineWidth = 6; g.strokeRect(9, 9, 110, 62);
  g.fillStyle = '#14181f'; g.font = '900 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 64, 44);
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
function buildCarMesh(color, isPlayer, variant, number) {
  const v = variant || {};
  const wid = v.wid || 1, hei = v.hei || 1, len = v.len || 1, wheelS = v.wheel || 1;
  const group = new THREE.Group();
  const wheelList = [];
  const bodyMat = isPlayer
    ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.25 })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.4 });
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
const competitors = [];
for (let i = 0; i < 9; i++) {
  const parts = buildCarMesh(COMPETITOR_COLORS[i], false, COMP_VARIANTS[i], String(i + 2));
  parts.group.visible = false;
  scene.add(parts.group);
  competitors.push({
    group: parts.group, wheels: parts.wheels, bodyMat: parts.bodyMat, tailMat: parts.tailMat, glowMat: parts.glowMat, plateMesh: parts.plate, mpHuman: false, mpSeat: -1, mpTag: null,
    number: i + 2,
    skill: 0.82 + Math.random() * 0.18, baseAggression: 0.7 + Math.random() * 0.6, aggression: 0.7, tierFactor: 1, thirdTimer: 0, thirdBoostUsed: false, // ALL rivals same top speed as the player (62): no slow tiers (owner direction: similar/equal speeds, skill is in driving/boost choices)
    state: 'idle', dist: 0, lanePos: 0, laneIdx: 2, speed: 0, baseSpeed: speedCapacity() * (i < 5 ? 1 : i < 8 ? 0.85 : 0.7), targetSpeed: 50,
    boostT: 0, boostCharge: 0, boostMul: 0, nextBoostIn: 3 + Math.random() * 5, braking: false, hitCd: 0, airSpinAngle: 0,
    crashT: 0, flyT: 0, latVel: 0, yaw: 0, yawVel: 0, vy: 0, absY: 0, grounded: true, airTime: 0,
    finished: false, finishRank: 0, leader: null, gap: Infinity, countedPass: false, ghostT: 0, respawnAt: 0, landTimer: 0, approachStriker: null, prevLanePos: null
  });
}

function vehAheadInfo(c, laneXPos) {
  let bestGap = Infinity, bestSpeed = 0, bestDist = Infinity, secondGap = Infinity, bestIsPlayer = false; // two cars immediately ahead
  const consider = (dist, x, spd, isPlayer) => {
    if (dist <= c.dist) return;
    if (Math.abs(x - laneXPos) > 2.6) return;
    const g = dist - c.dist;
    if (g < bestGap) { secondGap = bestGap; bestGap = g; bestSpeed = spd; bestDist = dist; bestIsPlayer = !!isPlayer; }
    else if (g < secondGap) secondGap = g;
  };
  competitors.forEach((o) => {
    if (o !== c && !o.ghostT && (o.state === 'racing' || o.state === 'crashed')) consider(o.dist, o.lanePos, o.speed, false);
  });
  if (playerDist > c.dist && !playerGhost.ghostT) consider(playerDist, playerX, speed, true);
  return { gap: bestGap, speed: bestSpeed, dist: bestDist, gap2: secondGap, leaderIsPlayer: bestIsPlayer };
}

// ---------- Hit rules (README §5) ----------
// Player hits a rival: player gains a first-level boost (+1), rival disappears and reappears.
// Rival hits the player: rival gains a second-level boost (+2, activates LV2+), player loses one boost.
// Rival hits rival: striker gains one full boost level; the victim does NOT lose its boost charge.
function gainPlayerBoost() {
  addBoostCharge(1); // +1 level on the one continuous meter (clamped at BOOST_MAX; any fraction already held is kept)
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
  playerX = hitLaneX;
  speed = speedCapacity() * 0.6; vy = 0; grounded = true; airTime = 0;
  carAbsY = roadY(playerDist);
  steerSmooth = 0; playerLatVel = 0; yawSpinVel = 0; spinAngle = 0; airSpinAngle = 0; flightTurnAccum = 0; driftYawSmooth = 0; driftLatVel = 0;
  camXSmooth = null; camYSmooth = null; camZSmooth = null; lookXSmooth = null; lookYSmooth = null; lookZSmooth = null; airCamBlend = 0; camAirBlend = 0; timeScale = 1;
  car.rotation.set(0, 0, 0);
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
    c.speed = 0; c.baseSpeed = speedCapacity(); c.tierFactor = 1;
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
  if (fallFly.t >= 0.8 && !fallFly.faded) { fallFly.faded = true; startFade(car, 0.3, () => { car.visible = false; }); } // vanish before respawning behind the edge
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
      o.material.opacity = 0.3;
    }
  });
  refreshCarMats(obj);
}
function updateGhost(obj, dt) {
  if (!obj.ghostT) return;
  obj.ghostT -= dt;
  const p = 1 - Math.max(0, obj.ghostT) / 3;
  const op = 0.3 + 0.7 * p;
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
    c.speed = (c.baseSpeed || speedCapacity()) * 0.55; c.boostT = 0; c.boostMul = 0; c.nextBoostIn = 1.5 + Math.random() * 2.5; c.hitCd = 0; c.braking = false; // stored boostCharge survives: hit rivals do not lose it (README §5)
    c.latVel = 0; c.yaw = 0; c.yawVel = 0; c.vy = 0; c.respawnAt = 0; c.grounded = true; c.airTime = 0; c.landTimer = 0; c.flyT = 0; c.approachStriker = null; c.prevLanePos = null; c.airSpinAngle = 0;
    resetGroupOpacity(c.group); refreshCarMats(c);
    if (c.glowMat) c.glowMat.opacity = 0;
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
      c.wheels.forEach((w) => { w.rotation.x -= (c.speed * dt) / 0.42; });
      c.tailMat.emissiveIntensity = 1.3;
      if (c.flyT > 0.8) { c.crashDist = c.dist; c.state = 'idle'; c.group.visible = false; c.respawnAt = clock.elapsedTime + 0.1; }
      return;
    }

    if (c.state !== 'racing') return;

    // --- AI: pick a lane with room, then drive it smoothly (on a human reaction cadence, not every frame) ---
    const own = vehAheadInfo(c, c.lanePos);
    c.laneThinkT = c.laneThinkT == null ? Math.random() * 0.3 : c.laneThinkT - dt;
    if (c.laneThinkT <= 0 && own.gap < 30 && !(own.leaderIsPlayer && speed < speedCapacity() * 0.65)) { // boxed in behind a slow player: hold the line and rear-end it (README §5.3); otherwise lane-change to overtake
      c.laneThinkT = 0.22 + Math.random() * 0.18;
      let bestLane = c.laneIdx, bestGap = own.gap - Math.max(0, 18 - (own.gap2 || Infinity)) * 0.5; // lane score weighs BOTH cars ahead
      [-1, 1, -2, 2].forEach((off) => {
        const nl = c.laneIdx + off;
        if (nl < 0 || nl >= LANE_X.length) return;
        // Never merge into an occupied lane (car alongside, not just ahead)
        const sideBlocked = competitors.some((o) => o !== c && o.state !== 'idle' && Math.abs(o.dist - c.dist) < 12 && Math.abs(o.lanePos - LANE_X[nl]) < 2.8)
          || (Math.abs(playerDist - c.dist) < 12 && Math.abs(playerX - LANE_X[nl]) < 2.8);
        if (sideBlocked) return;
        const infoN = vehAheadInfo(c, LANE_X[nl]); const g = infoN.gap - Math.max(0, 18 - (infoN.gap2 || Infinity)) * 0.5;
        if (g > bestGap + (Math.abs(off) * 3) / c.aggression) { bestGap = g; bestLane = nl; }
      });
      c.laneIdx = bestLane;
    }

    let target = c.baseSpeed; // this rival's fixed tier top speed -- same in every environment, and the SAME 62 as the player (no curve ease-off: the old -6..12% curve cut on this ever-curving circuit held rivals at ~56-58 while the player held 62, and follow-the-leader logic cascaded that through the pack - rivals looked slow)

    if (c.boostT > 0) { c.boostT -= dt; target *= (c.boostMul || BOOST_MUL[3]); } // same boost multipliers as the player (fallback mid-tier if mul missing)
    // --- Human-like boost: charge from driving (brake/turn/slide/flight, mirroring the player), bank it, spend with intent ---
    if (c.boostGreed == null) { c.boostGreed = 0.3 + Math.random() * 0.7; c.boostThinkT = Math.random() * 0.3; }
    {
      const laneDeltaPre = LANE_X[c.laneIdx] - c.lanePos;
      const hardTurn = Math.abs(laneDeltaPre) > 1.5;
      if (c.braking && c.speed > 20) c.boostCharge = Math.min(5, (c.boostCharge || 0) + dt * 0.08); // braking charges
      if (hardTurn && c.speed > 15) c.boostCharge = Math.min(5, (c.boostCharge || 0) + dt * 0.1); // turning charges
      if (c.grounded && c.braking && hardTurn && c.speed > 12) // slide charging while boxed-in lane-changing behind traffic: DISTANCE-based like the player's (1 level per 20 units drifted)
        c.boostCharge = Math.min(5, (c.boostCharge || 0) + (c.speed * dt) / DRIFT_DIST_PER_LEVEL);
      if (c.grounded && c.speed > c.baseSpeed * 0.92) c.boostCharge = Math.min(5, (c.boostCharge || 0) + dt * 0.18); // committed racing pace banks boost steadily (rival analogue of the player's exponential accelerator charge - was 0.075/s, rivals burst far too rarely vs the player)
      if (own.gap < 45 && c.speed > c.baseSpeed * 0.85) c.boostCharge = Math.min(5, (c.boostCharge || 0) + dt * 0.05); // attacking the car ahead: hunting charges boost
      if (own.gap < 25 && c.speed > c.baseSpeed * 0.85) c.boostCharge = Math.min(5, (c.boostCharge || 0) + dt * 0.09); // nose-to-tail fighting: close-quarters hunting charges boost faster (fight for the booster)
    }
    c.boostThinkT -= dt; // spend decisions on a staggered human cadence
    if (c.boostThinkT <= 0) {
      c.boostThinkT = 0.2 + Math.random() * 0.15;
      const chargeC = c.boostCharge || 0;
      if (c.boostT <= 0 && chargeC >= 1 && c.grounded) { // humans bank boost in the air and spend it on touchdown
        const clearAhead = own.gap > 14;
        const overtake = own.gap < 42 && own.gap > 7;
        const justLanded = (c.landTimer || 0) > 0;
        const chasingPlayer = c.dist < playerDist && (playerDist - c.dist) < 60;
        const threatened = competitors.some((o) => o !== c && o.state === 'racing' && o.dist < c.dist && (c.dist - o.dist) < 11 && o.speed > c.speed + 2)
          || (playerDist < c.dist && (c.dist - playerDist) < 11 && speed > c.speed + 2);
        const holdFor = c.boostGreed > 0.66 ? 2 : 1; // patient bots bank to LV2+ before spending (unless escaping)
        const finalPush = playerDist > LAP_DIST && chargeC >= 2 && clearAhead;
        if (threatened || justLanded || finalPush || (clearAhead && chargeC >= 3) || (overtake && chargeC >= holdFor) || (chasingPlayer && clearAhead && chargeC >= holdFor)) {
          activateCompetitorBoost(c);
          c.laneThinkT = 0; // commit to the pass: re-evaluate lane immediately
        }
      }
    }
    if (c.glowMat) c.glowMat.opacity += ((c.boostT > 0 ? 0.55 : 0) - c.glowMat.opacity) * dampFactor(8, dt);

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

    if (own.gap < 16 && !own.leaderIsPlayer) target = Math.min(target, own.speed);
    if (own.gap < 9 && !own.leaderIsPlayer) target = Math.min(target, own.speed * 0.85); // (when the leader is the PLAYER, this rival may close in and hit it from behind if boxed in -- README §5.3)
    c.braking = target < c.speed - 2 || own.gap < 13;
    const rateC = target > c.speed ? 62 : 48; // rivals gain speed fast (they read as slow next to the player otherwise), firm braking
    c.speed = target > c.speed ? Math.min(target, c.speed + rateC * dt) : Math.max(target, c.speed - rateC * dt);
    c.tailMat.emissiveIntensity = c.braking ? 4.2 : 1.3;

    const laneDelta = LANE_X[c.laneIdx] - c.lanePos;
    const latCapC = 13 * dt * (c.grounded ? 1 : 0.7); // rivals change lanes more freely now (was 9)
    c.lanePos += Math.max(-latCapC, Math.min(latCapC, laneDelta * dt * 4.5));
    c.lanePos += (c.latVel || 0) * dt;
    c.latVel *= Math.exp(-3 * dt);

    // Same jump physics as the player: launch off crests, fly, land, slope gravity
    if (c.landTimer > 0) c.landTimer -= dt;
    const slopeBackC = (roadY(c.dist + 3) - roadY(c.dist - 6)) / 9; // wider baseline like the player: smoother rival speed on crests
    if (c.grounded) {
      const capC = c.baseSpeed * (c.boostT > 0 ? (c.boostMul || BOOST_MUL[3]) : 1) * 1.3; // fallback mid-tier mul if unset
      c.speed = Math.max(0, Math.min(capC, c.speed - slopeBackC * 14 * dt));
    }
    const prevDistC = c.dist;
    c.dist += c.speed * dt;
    if (own.dist !== Infinity && own.gap < 9 && !own.leaderIsPlayer) c.dist = Math.max(prevDistC, Math.min(c.dist, own.dist - 9)); // never rear-end a rival leader (and never snap backwards); player leader: closing in is allowed and resolved as a hit below
    if (c.grounded) {
      c.vy = slopeBackC * Math.max(c.speed, 0) * 1.3; // same launch factor as the player
      c.flightLevel = flightLevelForSpeed(c.speed); // same 3 flight tiers by launch speed (slow/medium/very high)
      if (c.vy > FLIGHT_LEVELS[c.flightLevel].vyCap) c.vy = FLIGHT_LEVELS[c.flightLevel].vyCap; // hard flight cap like the player: never above its tier, LV3 max
      c.absY += c.vy * dt;
      const surfC = roadY(c.dist);
      if (c.absY > surfC + 0.02 && c.vy > 0.5) { c.grounded = false; c.airTime = 0; }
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
        c.airSpinAngle = (c.airSpinAngle || 0) + spinDeltaC;
        c.boostCharge = Math.min(5, (c.boostCharge || 0) + Math.abs(spinDeltaC) / SPIN_RAD_PER_LEVEL); // +0.5 level per full round like the player: 10 rounds = LV5 (direct accumulate; periodic activation spends it later)
      }
      const surfC = roadY(c.dist);
      if (c.absY <= surfC) {
        c.absY = surfC; c.grounded = true; c.landTimer = 0.3; c.vy = 0; c.airTime = 0;
        if (c.airSpinAngle) { c.yaw = (c.yaw || 0) + c.airSpinAngle; c.yaw -= Math.round(c.yaw / (Math.PI * 2)) * Math.PI * 2; c.airSpinAngle = 0; } // fold spin into yaw settle on landing
      }
    }
    const tpRace = trackPoint(c.dist, c.lanePos);
    const dy = (roadY(c.dist + 4) - roadY(c.dist - 4)) / 8;
    c.group.position.set(tpRace.x, c.absY, tpRace.z);
    c.yaw = (c.yaw || 0) * Math.exp(-2 * dt);
    const latVelVisC = dt > 0 && c._posePrevLane != null ? (c.lanePos - c._posePrevLane) / dt : 0;
    c._posePrevLane = c.lanePos;
    const yawVisC = -Math.max(-0.38, Math.min(0.38, Math.atan2(latVelVisC, Math.max(c.speed, 12)))) * 0.85; // nose follows velocity in lane changes
    c.group.rotation.y = tpRace.yaw + c.yaw + yawVisC + (c.airSpinAngle || 0); // + air-drift spin while flying
    const wheelSteerC = Math.max(-1, Math.min(1, latVelVisC / 14)) * 0.45;
    if (c.wheels[0]) { c.wheels[0].rotation.y = wheelSteerC; c.wheels[1].rotation.y = wheelSteerC; }
    const targetPitchC = c.grounded ? -Math.atan(dy) : Math.atan2(c.vy, Math.max(c.speed, 1)) * 0.8;
    c.group.rotation.x += (targetPitchC - c.group.rotation.x) * dampFactor(10, dt);
    c.wheels.forEach((w) => { w.rotation.x -= (c.speed * dt) / 0.42; });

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
let audioCtx = null, engineOsc = null, engineGain = null, noiseGain = null, windGain = null, passGain = null, skidGain = null;
function initAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  engineGain = audioCtx.createGain(); engineGain.gain.value = 0;
  engineOsc = audioCtx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
  engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(audioCtx.destination);
  engineOsc.start();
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
  engineOsc.frequency.setTargetAtTime(50 + speed * 1.5, t, 0.1);
  engineGain.gain.setTargetAtTime(soundLive && (state === 'playing' || state === 'countdown' || state === 'respawning' || state === 'over') ? 0.045 : 0, t, 0.12);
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
const MUS_BPM = 112;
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
function scheduleMusicStep(step, time) {
  const chord = MUS_CHORDS[Math.floor(step / 16) % MUS_CHORDS.length];
  const s16 = step % 16;
  if (s16 % 4 === 0) musKick(time);
  if (s16 % 2 === 0) musTone(chord.root * Math.pow(2, MUS_BASS_PAT[(s16 / 2) | 0] / 12), time, 0.24, 'sawtooth', 0.5, 650); // driving bass 8ths
  const arpSemi = chord.tones[MUS_ARP_PAT[step % 8]];
  musTone(chord.arp * Math.pow(2, arpSemi / 12), time, 0.13, 'triangle', 0.16); // bright 16th arpeggio
  if (s16 % 4 === 2) musHat(time, 0.16); else if (s16 % 2 === 1) musHat(time, 0.05); // hats: offbeats + ghost 16ths
}
function startMusic() {
  if (!audioCtx || musicTimer) return;
  if (!musicGain) { musicGain = audioCtx.createGain(); musicGain.gain.value = 0.35; musicGain.connect(audioCtx.destination); }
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
function refreshSoundButtons() {
  $('soundBtn').innerHTML = (soundOn ? '&#128266;' : '&#128263;') + ' SOUND: ' + (soundOn ? 'ON' : 'OFF');
  $('hudSoundBtn').innerHTML = soundOn ? '&#128266;' : '&#128263;';
}
function toggleSound() {
  soundOn = !soundOn;
  localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
  refreshSoundButtons();
}

// ---------- Race flow ----------
function boostLevel() { return boostLevelForCharge(boostCharge); }

function resetRace() {
  skidMarks.forEach((m) => { m.dist = -9999; m.mesh.visible = false; });
  playerDist = 0; playerX = LANE_X[2]; speed = 0; // middle lane of 5
  obstaclesCrossed = 0; boostCharge = 0;
  boostActive = false; boostTimeLeft = 0; boostLevelActive = 0; maxBoostLevel = 1;
  trauma = 0; traumaT = 0; hitStopT = 0; fovKick = 0; finished = false; zoneIndex = -1;
  chunks.forEach((c, i) => { c.baseDist = i * CHUNK_LEN - 80; });
  layoutChunks();
  steerSmooth = 0; camXSmooth = null; camYSmooth = null; camZSmooth = null; lookXSmooth = null; lookYSmooth = null; lookZSmooth = null; airCamBlend = 0; camAirBlend = 0; timeScale = 1; raceCamBlend = 0;
  driveLevel = 1; levelTimer = 0;
  playerLatVel = 0; yawSpinVel = 0; spinAngle = 0; airSpinAngle = 0; flightTurnAccum = 0; driftYawSmooth = 0; driftLatVel = 0; accelHoldTimer = 0;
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
    c.nextBoostIn = 1.5 + Math.random() * 2.5; c.hitCd = 0; c.braking = false; c.countedPass = false; c.ghostT = 0; c.respawnAt = 0;
    c.aggression = c.baseAggression || 1; // per-driver personality, identical in every environment
    c.speed = 0; c.baseSpeed = speedCapacity() * (c.tierFactor || 1); c.boostCharge = 0; c.boostMul = 0; c.thirdTimer = 0; c.thirdBoostUsed = false; c.airSpinAngle = 0; c.yaw = 0; // every car (player + all rivals) has the same 62 top speed in every environment
    resetGroupOpacity(c.group);
    refreshCarMats(c);
    if (c.glowMat) c.glowMat.opacity = 0;
    c.tailMat.emissiveIntensity = 1.3;
    c.group.rotation.set(0, 0, 0);
    c.group.scale.setScalar(CAR_SCALE); // keep rivals big across resets
    c.bodyMat.color.setHex(COMPETITOR_COLORS[ci]); // restore single-player rival colours/plates after any MP race
    if (c.plateMesh) c.plateMesh.material = plateMaterial(String(ci + 2));
    c.mpHuman = false; c.mpSeat = -1;
    if (c.mpTag) { c.mpTag.removeFromParent(); c.mpTag = null; }
    c.group.visible = true;
  });
  const gridSlots = [[12, 0], [12, 1], [12, 2], [12, 3], [12, 4], [22, 0], [22, 1], [22, 3], [22, 4]]; // two straight, spaced-out rows across the 5 wide lanes (player fills back-centre) -- same grid in every environment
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
    beep(num === 0 ? 880 : 440, num === 0 ? 0.35 : 0.16, 'square', 0.12);
  }
  if (countdownT <= -0.4) {
    el.classList.add('hidden');
    state = 'playing';
  }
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
  if (boostActive) stopBoost(); // race over: kill the boost loop so its noise can't drone behind results/lobby
  const rank = 1 + competitors.filter((c) => c.state !== 'idle' && c.dist > playerDist).length; // no score is calculated: the race result is the rank
  $('endTitle').textContent = victory ? 'REPORT' : 'GAME OVER';
  if (victory && !mpMode && gameLevel < 8) {
    gameLevel++; // completing a stage advances the selector: Enter/Restart now starts the NEXT stage
    localStorage.setItem(LEVEL_KEY, String(gameLevel));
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
  endRace(true);
}

function activateBoost() {
  if (state !== 'playing' || boostActive) return;
  if (boostCharge < 1) { flashDeduction('shake'); beep(160, 0.08, 'square', 0.06); return; } // need one WHOLE level banked (fractions alone do not fire)
  const lvl = boostLevel();
  boostCharge = 0; accelHoldTimer = 0; // entire charge incl. fractional fuel is spent on the burst; accelerator ramp restarts from zero
  boostActive = true;
  boostLevelActive = lvl;
  boostTimeLeft = BOOST_TIME[lvl];
  maxBoostLevel = Math.max(maxBoostLevel, lvl);
  speedLines.classList.add('active');
  boostTimerWrap.classList.add('on');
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
    if (state === 'menu') { if (!$('levelSelect').classList.contains('hidden')) { pendingRaceStart = true; $('levelContinueBtn').click(); } else openWorldSelect(true); }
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
window.addEventListener('blur', () => { keys.accel = keys.brake = keys.left = keys.right = false; clearTouchControls(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { keys.accel = keys.brake = keys.left = keys.right = false; if (state === 'playing') pauseRace(); }
});

$('startBtn').addEventListener('click', () => openWorldSelect(true)); // mode menu first: START opens world selection, CONTINUE races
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
  document.body.classList.toggle('web-ui', !isNativeApp()); // back-to-portfolio link shows on web/PWA, never in the native app
  document.body.classList.toggle('touch-mode', touch); // every mobile CSS rule is scoped under this class
  const portrait = window.innerHeight > window.innerWidth;
  const overlay = $('rotateOverlay');
  if (overlay) {
    overlay.classList.toggle('hidden', !(touch && portrait)); // rotate-overlay-only portrait handling (user decision)
    if (touch && portrait) {
      const sub = $('rotateSubtext');
      if (sub) sub.textContent = (mpMode && (state === 'playing' || state === 'countdown'))
        ? 'The multiplayer race is live — rotate back to landscape to keep driving.'
        : 'Extreme Boost Racing is played in landscape';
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
  sunDisc.material.color.setHex(z.sun);
  headlightSpots.forEach((l) => { l.intensity = idx >= 6 ? 55 : 20; }); // headlights available in ALL stage levels (stronger at dusk/night)
  roadMat.map = roadTextureFor(z.road || 'asphalt'); roadMat.needsUpdate = true; // per-world road surface (dirt village track, city asphalt, sand, snow...)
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
  $('rocketLevelLabel').textContent = boostActive ? 'LV ' + boostLevelActive : 'LV ' + (Math.round(banked * 10) / 10); // LV 2.4-style readout: the part-filled amount is visible, not just whole levels
  $('rocketState').textContent = boostActive ? 'BOOSTING!' : (ready ? 'READY' : 'CHARGE BOOST');
  $('rocketGauge').classList.toggle('boosting', boostActive);
  boostBtn.disabled = boostActive || !ready;
}
function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Live horizontal race map (right side): coloured dots for all 10 cars, updated every HUD frame
const raceMarkers = [];
(function buildRaceMap() {
  const track = $('raceMapTrack');
  if (!track) return;
  COMPETITOR_COLORS.forEach((col, i) => {
    const el = document.createElement('div');
    el.className = 'race-map-dot';
    el.style.background = '#' + col.toString(16).padStart(6, '0');
    track.appendChild(el);
    raceMarkers.push({ el, distFn: () => competitors[i].dist });
  });
  const me = document.createElement('div');
  me.className = 'race-map-dot player';
  me.style.background = '#ff5030';
  track.appendChild(me);
  raceMarkers.push({ el: me, distFn: () => playerDist });
})();
function updateRaceMap() {
  if (mpMode) raceMarkers.forEach((m, i) => { if (i < raceMarkers.length - 1) m.el.style.display = i < mpHumanCount - 1 ? '' : 'none'; }); // humans only
  const fill = $('raceMapFill');
  const pct = Math.max(0, Math.min(100, (playerDist / TOTAL_DIST) * 100));
  const horiz = true; // ONE map everywhere: long horizontal bar at the top, START left -> FINISH right (desktop included, per owner direction)
  if (fill) { if (horiz) { fill.style.width = pct.toFixed(1) + '%'; fill.style.height = '100%'; } else { fill.style.height = pct.toFixed(1) + '%'; fill.style.width = ''; } }
  const pctEl = $('raceMapPct');
  if (pctEl) pctEl.textContent = Math.round(pct) + '%';
  raceMarkers.forEach((m) => {
    const p = Math.max(0, Math.min(100, (m.distFn() / TOTAL_DIST) * 100));
    if (horiz) { m.el.style.left = p.toFixed(1) + '%'; m.el.style.top = '50%'; }
    else { m.el.style.top = (100 - p).toFixed(1) + '%'; m.el.style.left = ''; }
  });
}

function updateHUD() {
  refreshTouchUi();
  const miles = Math.min(TOTAL_MILES, playerDist / METERS_PER_MILE);
  hudSpeed.textContent = Math.round(speed * 2.4);
  hudLevel.textContent = driveLevel;
  hudDist.textContent = miles.toFixed(2) + ' / ' + TOTAL_MILES + ' MI';
  $('hudPosNow').textContent = ordinal(1 + competitors.filter((c) => c.state !== 'idle' && c.dist > playerDist).length);
  progressFill.style.width = (miles / TOTAL_MILES * 100).toFixed(2) + '%';
  updateRaceMap();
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

function addBoostCharge(amount) {
  // The ONLY way directed driving earns boost (accelerating, braking, turning, sliding,
  // air-spin rounds, hits): adds to the single continuous meter, clamped at BOOST_MAX.
  // Already full -> earns nothing more; fractions are kept as-is (never rounded/hidden).
  if (boostCharge >= BOOST_MAX || !(amount > 0)) return;
  boostCharge = Math.min(BOOST_MAX, boostCharge + amount);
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

function updateCar(dt) {
  if (landTimer > 0) landTimer -= dt;
  if (playerHitCd > 0) playerHitCd -= dt;
  const pxBefore = playerX;
  // Smooth steering: ease the input (more filtering at speed) and cap lateral
  // velocity so high-speed/boost driving stays controllable, not twitchy
  const steerTarget = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  const steerRate = 8.5 - Math.min(3, speed * 0.01); // snappier steering response at all speeds (was 7 - ...)
  steerSmooth += (steerTarget - steerSmooth) * dampFactor(steerRate, dt);
  const lateralSpeed = Math.min(27, 10 + speed * 0.13) * (boostActive ? 0.85 : 1); // freer lateral movement (was 9 + speed*0.1, boost x0.8)
  const controlFactor = 1 - Math.min(0.7, Math.abs(yawSpinVel) * 0.18); // spinning out: steering authority drops until recovered
  const airDriftingNow = !grounded && keys.brake && Math.abs(steerSmooth) > 0.35 && speed > 12; // air-drift spin (see charge block)
  playerX += steerSmooth * lateralSpeed * (grounded ? 1 : (airDriftingNow ? 0 : 0.75)) * controlFactor * dt; // while air-drifting the car keeps its forward momentum only - the spin adds no sideways/circular travel // more steering authority in the air too
  playerX += playerLatVel * dt;
  if (isDrifting()) {
    const slideTargetVel = steerSmooth * speed * 0.18; // momentum builds gently toward the turn direction (left turn -> slide left)
    driftLatVel += (slideTargetVel - driftLatVel) * dampFactor(6, dt);
  } else {
    driftLatVel *= Math.exp(-2.5 * dt); // inertia: the slide carries on briefly after brake/turn is released
  }
  playerX += driftLatVel * dt;
  playerLatVel *= Math.exp(-(grounded ? 3 : 0.8) * dt);
  playerX = Math.max(-(ROAD_HALF + 2.4), Math.min(ROAD_HALF + 2.4, playerX));

  // Mountain hillside cliff (left edge): grounded past the edge line = off the hill, tumble down and respawn behind
  if (grounded && ZONES[zoneAt(playerDist)].layout === 'mountain' && playerX < -CLIFF_EDGE + 0.3) { startPlayerFall(); return; }
  // Water ravine: grounded in the river itself (flight fell short) = splash, tumble and respawn before the lip ramp
  if (grounded && inSplashZone(playerDist)) { startPlayerFall(playerDist - 38); return; }

  // Off-road shoulder: past the outer lane edge drains boost power in real time
  isOffroad = Math.abs(playerX) > ROAD_HALF - 0.9;
  if (isOffroad) {
    // Drain 1 boost level per second off the same continuous meter - the sidebar fill
    // falls smoothly the whole time off-road (count a deduction per whole level crossed).
    const beforeLvl = Math.floor(boostCharge);
    boostCharge = Math.max(0, boostCharge - dt);
    const lost = beforeLvl - Math.floor(boostCharge);
    if (lost > 0) { totalDeducted += lost; flashDeduction(); }
  } else {
    offroadDrainAcc = 0;
  }
  if ($('offroadWarn').firstChild) $('offroadWarn').firstChild.nodeValue = (ZONES[zoneAt(playerDist)].layout === 'mountain' && playerX < 0) ? '\u26A0 CLIFF EDGE \u2014 TURN BACK OR FALL! \u2022 DEDUCTED: ' : '\u26A0 OFF-ROAD \u22121 LV/s \u2022 DEDUCTED: '; // mountain left shoulder is a cliff edge, warn by name
  $('offroadWarn').classList.toggle('hidden', !isOffroad);
  $('offroadDeducted').textContent = totalDeducted;

  // NOTE: no third-place boost for the human player (owner direction) - that rule is BOTS-ONLY (see updateCompetitors).

  // Controlled driving charges boost: accelerating, braking, and turning all add energy.
  // README §10: shoulder penalties take priority -- driving charge must not offset the drain while off-road.
  if (!isOffroad) {
    if (keys.accel) { // EXPONENTIAL accelerator charging: hold flat-out and the rate doubles every ~0.9s (0.08/s climbing to the 1.6/s cap - was a flat 0.015/s trickle); lifting off resets the ramp
      accelHoldTimer += dt;
      addBoostCharge(dt * Math.min(ACCEL_CHARGE_MAX, ACCEL_CHARGE_BASE * Math.pow(2, accelHoldTimer / ACCEL_CHARGE_DOUBLE_S)));
    } else accelHoldTimer = 0;
    if (keys.brake && speed > 20) addBoostCharge(dt * 0.15); // braking charges visibly
    if (Math.abs(steerSmooth) > 0.35 && speed > 15) addBoostCharge(dt * 0.30 * Math.abs(steerSmooth)); // TURNING the car charges in proportion to the turn - the sidebar fill climbs live while you steer
    if (isDrifting()) addBoostCharge((speed * dt) / DRIFT_DIST_PER_LEVEL); // DISTANCE-based drift charge: +1 level per 20 units drifted (20 units = LV1, 40 = LV2, ... 100 units = LV5 max, clamped at BOOST_MAX)
    if (airDriftingNow) {
      const spinRate = Math.min(17, Math.max(6, speed * 0.27)); // rad/s, scales with flight speed: fast flights ~3 rounds, average ~2, slow ~1
      const spinDelta = -steerSmooth * spinRate * dt; // AIR DRIFT: pure yaw spin (tyres stay down), direction follows steer; forward momentum unchanged
      airSpinAngle += spinDelta;
      addBoostCharge(Math.abs(spinDelta) / SPIN_RAD_PER_LEVEL); // boost grows WITH the rotation, every frame: +0.5 level per full round (10 rounds = LV5), shown on the gauge mid-round, clamped at BOOST_MAX
    }
  }

  // Three-level acceleration: hold the accelerator at the cap to step up a level
  if (keys.accel && driveLevel < 3 && speed >= levelTop(driveLevel) - 3) {
    levelTimer += dt;
    if (levelTimer >= 0.7) { driveLevel++; levelTimer = 0; }
  } else {
    levelTimer = 0;
  }
  if (driveLevel > 1 && speed < levelTop(driveLevel - 1) - 14) driveLevel--;

  let target;
  if (keys.brake) target = 0;
  else if (boostActive) target = levelTop(3) * BOOST_MUL[boostLevelActive];
  else if (keys.accel) target = levelTop(driveLevel);
  else target = 0; // foot off the accelerator: natural coast-down (below), not an immediate stop
  if (isOffroad && !keys.brake) target = Math.min(target, speedCapacity() * 0.85); // noticeable shoulder slow-down at every level
  // Responsive build-up when accelerating; braking stays responsive (90/s), but
  // releasing the accelerator coasts down naturally at 16/s instead of stopping dead (README §9)
  let rate;
  if (speed < target) rate = boostActive ? 48 : LEVEL_RATES[driveLevel]; // same acceleration in every environment
  else rate = keys.brake ? ((isDrifting() || steerTarget !== 0) ? 14 : 90) : (keys.accel ? 55 : 16); // brake+turn scrubs gently from the first moment (no 90/s speed crash while steering ramps up); plain straight braking stays responsive
  if (speed < target) speed = Math.min(target, speed + rate * dt);
  else speed = Math.max(target, speed - rate * dt);

  const slopeNow = (roadY(playerDist + 3) - roadY(playerDist - 6)) / 9; // wider sampling baseline: less crest yo-yo/jitter at speed
  if (grounded) {
    // Gravity along the slope: downhills gain speed automatically, uphills lose it
    speed -= slopeNow * 14 * dt;
    const speedCap = (boostActive ? levelTop(3) * BOOST_MUL[boostLevelActive] : levelTop(driveLevel)) * 1.3;
    speed = Math.max(0, Math.min(speedCap, speed));
  }
  if (isDrifting() && keys.accel && speed < 20) speed = 20; // arcade drift sustain: holding accel through the slide floors engagement speed instead of dying to a stop

  playerDist += speed * dt;

  const tpNow = trackPoint(playerDist, playerX);
  const edgeBlend = Math.max(0, Math.min(1, (Math.abs(playerX) - (ROAD_HALF - 1)) / 1.6));
  const surfY = roadY(playerDist) - 0.18 * edgeBlend;
  if (grounded) {
    const slopeBackNow = (roadY(playerDist) - roadY(playerDist - 5)) / 5; // BACKWARD slope (surface just travelled): keeps vy positive past a lip/crest so launches trigger reliably (centred sampling flipped negative at the lip and ate the launch)
    vy = slopeBackNow * Math.max(speed, 0) * 1.3; // launch factor: faster car = noticeably higher/longer flight (was bare slope*speed)
    flightLevel = flightLevelForSpeed(speed); // flight tier by launch speed: slow = LV1, medium = LV2, fast = LV3
    if (vy > FLIGHT_LEVELS[flightLevel].vyCap) vy = FLIGHT_LEVELS[flightLevel].vyCap; // HARD flight cap: launch vy (hence max rise) can never exceed this tier - LV3 is the highest flight possible
    carAbsY += vy * dt;
    if (carAbsY > surfY + 0.02 && vy > 0.5) {
      grounded = false; airTime = 0; flightTurnAccum = 0; // launched: fresh flight-turn accounting
    } else {
      carAbsY = surfY;
    }
  } else {
    airTime += dt;
    flightTurnAccum += Math.abs(steerSmooth) * dt; // turning effort this flight (gates the landing ladder)
    vy -= 36 * dt;
    carAbsY += vy * dt;
    if (carAbsY <= surfY) {
      carAbsY = surfY; grounded = true; landTimer = 0.3;
      if (airSpinAngle) { // landed mid-spin: fold into spinAngle normalised to [-pi, pi]; the grounded settle below unwinds any partial turn
        spinAngle += airSpinAngle;
        spinAngle -= Math.round(spinAngle / (Math.PI * 2)) * Math.PI * 2;
        airSpinAngle = 0;
      }
      if (airTime > 0.25 && flightTurnAccum >= 0.35) { // flight boost ladder (no uphill condition): a flight where you actually TURNED tops you one level above held (cap BOOST_MAX); a straight flight pays nothing here (air-drift rounds already charged during it)
        const topped = Math.min(BOOST_MAX, Math.floor(boostCharge) + 1); // one whole level above what is held - tops the fraction up, never discards it (e.g. holding 2.4 lands at 3.0)
        if (topped > boostCharge) { boostCharge = topped; maxBoostLevel = Math.max(maxBoostLevel, topped); updateRocketGauge(true); }
      }
      flightTurnAccum = 0;
      if (airTime > 0.25) landSound();
      if (airTime > 0.9) addShake(Math.min(0.3, airTime * 0.16)); // hard landing thump (small tier, scaled by airtime)
      airTime = 0; vy = 0;
    }
  }
  car.position.set(tpNow.x, carAbsY, tpNow.z);
  const targetRoll = -steerSmooth * (isDrifting() ? 0.2 : 0.08); // body rolls harder while sliding (exaggerated slide attitude)
  car.rotation.z += (targetRoll - car.rotation.z) * dampFactor(8, dt);
  const targetPitch = grounded
    ? -Math.atan(slopeNow) * 0.8 + (keys.accel ? -0.012 : keys.brake ? 0.02 : 0)
    : Math.atan2(vy, Math.max(speed, 1)) * 0.85;
  car.rotation.x += (targetPitch - car.rotation.x) * dampFactor(10, dt);
  spinAngle += yawSpinVel * dt;
  yawSpinVel *= Math.exp(-(grounded ? 2.2 : 0.7) * dt);
  if (grounded && Math.abs(yawSpinVel) < 0.3) {
    const nearest = Math.round(spinAngle / (Math.PI * 2)) * Math.PI * 2;
    spinAngle += (nearest - spinAngle) * dampFactor(4, dt);
  }
  const headingNow = tpNow.yaw;
  const driftTargetYaw = isDrifting() ? -steerSmooth * 0.72 : 0; // EXAGGERATED arcade slide angle (~41deg at full steer): rear steps right out like a real physics slide
  driftYawSmooth += (driftTargetYaw - driftYawSmooth) * dampFactor(5, dt); // eases in/out instead of snapping
  const latVelProxy = steerSmooth * lateralSpeed * (grounded ? 1 : 0.75) * controlFactor + driftLatVel + playerLatVel;
  const velYaw = Math.max(-0.38, Math.min(0.38, -Math.atan2(latVelProxy, Math.max(speed, 12)))) * (isDrifting() ? 0.35 : 0.85); // nose follows the actual velocity direction in lane changes (reduced while drifting: the slide angle dominates)
  car.rotation.y = headingNow - steerSmooth * 0.07 + velYaw + spinAngle + driftYawSmooth + airSpinAngle;
  playerLatVelNow = dt > 0 ? (playerX - pxBefore) / dt : 0;
  const driftingNow = isDrifting();
  if (driftingNow && !prevDrifting) fovKick = Math.max(fovKick, 2.4); // drift-entry FOV punch
  prevDrifting = driftingNow;
  dropSkidMarks(dt); // leave slide scratches while brake+turn drifting
  const spin = (speed * dt) / 0.42;
  wheels.forEach((w) => { w.rotation.x -= spin; });
  const wheelSteerP = steerSmooth * 0.45; // front wheels visibly turn with steering
  if (wheels[0]) { wheels[0].rotation.y = wheelSteerP; wheels[1].rotation.y = wheelSteerP; }
  playerTailMat.emissiveIntensity = keys.brake ? 4.5 : 1.3;

  // Boost visuals
  const glowTarget = boostActive ? 0.55 : 0;
  boostGlowMat.opacity += (glowTarget - boostGlowMat.opacity) * dampFactor(10, dt);
  boostLight.intensity += ((boostActive ? 2.2 : 0) - boostLight.intensity) * dampFactor(8, dt);
  camTargetFov.v = boostActive ? 73 : (airDriftingNow ? 74.5 : (isDrifting() ? 71.5 : 68)); // FOV punch while sliding / air-drifting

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
    if (chunk.baseDist + CHUNK_LEN < playerDist - 120) {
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
  const backDist = 9.2 + camAirBlend * 2.5 + (isDrifting() ? 1.6 : 0) + airCamBlend * 2.4; // chase distance along the track tangent (pulls back sliding/air-drifting) - closer than the old 11.5 so the car is big in frame
  const targetCamX = tpCam.x - tpCam.tx * backDist, targetCamZ = tpCam.z - tpCam.tz * backDist;
  camXSmooth = camXSmooth === null ? targetCamX : camXSmooth + (targetCamX - camXSmooth) * dampFactor(isDrifting() ? 5.5 : 8, dt); // longer lag while sliding = cinematic swing behind the car
  camZSmooth = camZSmooth === null ? targetCamZ : camZSmooth + (targetCamZ - camZSmooth) * dampFactor(isDrifting() ? 5.5 : 8, dt);
  let camX = camXSmooth, camZ = camZSmooth;
  // Follow the car into the air: raise the camera with its height while airborne
  const clearance = Math.max(0, carAbsY - cy);
  camAirBlend += (Math.min(1, clearance / 4) - camAirBlend) * dampFactor(5, dt);
  const targetCamY = cy + 3.5 - (isDrifting() ? 0.55 : 0) + clearance * 0.85 + airCamBlend * 1.1; // lower chase height than the old 4.9: less top-down toy view, props tower over the car instead
  camYSmooth = camYSmooth === null ? targetCamY : camYSmooth + (targetCamY - camYSmooth) * dampFactor(5, dt);
  let camY = camYSmooth;
  if (isOffroad && speed > 5) camY += Math.sin(performance.now() * 0.045) * 0.045;
  if (isDrifting()) { camX -= tpCam.nx * steerSmooth * 5.2; camZ -= tpCam.nz * steerSmooth * 5.2; } // slide viewpoint: camera swings wide against the turn along the track normal (outside of the slide)
  let camRollShake = 0;
  if (trauma > 0) { // trauma-based shake: trauma^2 staging, summed sines (no per-frame random buzz), decays on REAL dt so it settles during hit-stop
    trauma = Math.max(0, trauma - dt * 1.4);
    traumaT += dt * 30;
    const sh = trauma * trauma;
    camX += Math.sin(traumaT * 1.7) * 0.55 * sh;
    camY += Math.sin(traumaT * 2.3 + 1.3) * 0.4 * sh;
    camRollShake = Math.sin(traumaT * 1.1) * 0.05 * sh;
  }
  const tpAhead = trackPoint(playerDist + 24, playerX * 0.85 + driftLatVel * 0.2); // look gently into the slide direction
  // Smoothed look target (camera-systems: eased look-ahead, no whip/jitter when the target flips);
  // while air-drifting, blend the look point toward the car itself so the spin stays framed.
  const rawLookX = tpAhead.x + (car.position.x - tpAhead.x) * airCamBlend * 0.55;
  const rawLookZ = tpAhead.z + (car.position.z - tpAhead.z) * airCamBlend * 0.55;
  const rawLookY = cy + 1.35 + clearance * 0.75 + airCamBlend * 0.5;
  if (lookXSmooth === null) { lookXSmooth = rawLookX; lookYSmooth = rawLookY; lookZSmooth = rawLookZ; }
  else { const lk = dampFactor(11, dt); lookXSmooth += (rawLookX - lookXSmooth) * lk; lookYSmooth += (rawLookY - lookYSmooth) * lk; lookZSmooth += (rawLookZ - lookZSmooth) * lk; }
  const lookX = lookXSmooth, lookY = lookYSmooth, lookZ = lookZSmooth;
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
  camera.rotation.z += camRollShake + driftYawSmooth * 0.12; // shake roll + gentle camera roll into the slide (0.35 was a nauseating ~14deg+)
  fovKick = Math.max(0, fovKick - dt * 6);
  if (Math.abs(camera.fov - (camTargetFov.v + fovKick)) > 0.1) {
    camera.fov += ((camTargetFov.v + fovKick) - camera.fov) * dampFactor(4, dt);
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
  if ((state === 'playing' && !grounded) || state === 'flyingoff' || state === 'fallingoff' || (window.MP && MP.anyAirborne && MP.anyAirborne())) targetTimeScale = 0.45; // airborne slow-mo (MP: any airborne human slows everyone)
  else if (state === 'playing' && isDrifting()) targetTimeScale = 0.8; // mild cinematic slow-motion while sliding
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
  waterTex.offset.y -= dt * 0.05; // river flow: scroll the water texture along the ravine
  if (state !== 'paused') updateFaders(simDt); // animations follow the same time scale as physics
  updateCamera(dt, t);
  if (state === 'playing' || state === 'paused' || state === 'countdown' || state === 'respawning' || state === 'flyingoff' || state === 'fallingoff' || state === 'mpready') updateHUD();
  scheduleMusicTick(); // music lookahead scheduling (audio-clock based, runs in every screen/state)
  updateAudio();
  renderer.render(scene, camera);
}

// ---------- World select (opened from the mode menu; BACK returns there) ----------
function openWorldSelect(forRace) {
  levelBeforeSelect = gameLevel;
  pendingRaceStart = !!forRace;
  hidePanel(mainMenu);
  showPanel($('levelSelect'));
}
function refreshMenuLevel() {
  const card = document.querySelector('#levelSelect .menu-card');
  if (card) {
    const slug = ZONES[gameLevel - 1].name.toLowerCase().replace(/ /g, '-');
    card.style.backgroundImage = `linear-gradient(rgba(8,12,24,.62), rgba(8,12,24,.78)), url("images/worlds/${slug}.jpg")`;
    card.style.backgroundSize = 'cover';
    card.style.backgroundPosition = 'center';
  }
  document.querySelectorAll('.level-btn').forEach((b) => {
    b.classList.toggle('selected', parseInt(b.dataset.level, 10) === gameLevel);
  });
}
function selectLevel(n) {
  gameLevel = Math.min(8, Math.max(1, n));
  localStorage.setItem(LEVEL_KEY, String(gameLevel));
  refreshMenuLevel();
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
  localStorage.setItem(LEVEL_KEY, String(gameLevel));
  refreshMenuLevel();
  zoneIndex = zoneAt(0);
  applyZone(zoneIndex);
  pendingRaceStart = false;
  hidePanel($('levelSelect'));
  showPanel(mainMenu);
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
  const value = input.value.trim();
  if (!value) { input.placeholder = 'Please enter a name!'; input.focus(); return; }
  racerName = value;
  localStorage.setItem(NAME_KEY, racerName);
  refreshRacerLabels();
  hidePanel($('namePrompt'));
  showPanel(mainMenu); // mode menu (single/multiplayer) comes BEFORE world selection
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
  localStorage.setItem(NAME_KEY, v);
  refreshRacerLabels();
  if (window.MP && MP.setName) MP.setName(v); // multiplayer: syncs the new name to captain/room
  hidePanel($('nameEdit'));
}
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
zoneIndex = zoneAt(0);
applyZone(zoneIndex);
refreshSoundButtons();
updateHUD();
animate();
