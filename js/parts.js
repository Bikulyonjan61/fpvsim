/* Part catalogue and build maths. No rendering here, so it also runs in Node for tests.
   Units are SI. Body axes: x forward, y left, z up.
   "src" says where the numbers come from: "data" = manufacturer test table, "est" = typical value. */
(function (g) {
const IN = 0.0254, RPM = 2 * Math.PI / 60, RHO0 = 1.225, G0 = 9.81;

const FRAMES = {
  micro3: { name: '3 inch micro', motors: 4, arm: 0.075, mass: 0.045, body: [0.09, 0.035, 0.03], maxProp: 3.2, cda: [0.0035, 0.004, 0.008] },
  mini3: { name: '3 inch indoor', motors: 4, arm: 0.075, mass: 0.040, body: [0.09, 0.035, 0.024], maxProp: 3.2, cda: [0.0035, 0.004, 0.008] },
  race5: { name: '5 inch racing', motors: 4, arm: 0.105, mass: 0.074, body: [0.12, 0.036, 0.024], maxProp: 5.2, cda: [0.0042, 0.0060, 0.013] },
  freestyle5: { name: '5 inch freestyle', motors: 4, arm: 0.113, mass: 0.118, body: [0.15, 0.045, 0.035], maxProp: 5.2, cda: [0.006, 0.0075, 0.016] },
  long7: { name: '7 inch long range', motors: 4, arm: 0.158, mass: 0.165, body: [0.19, 0.05, 0.035], maxProp: 7.5, cda: [0.008, 0.010, 0.024] },
  lifter10: { name: '10 inch lifter', motors: 4, arm: 0.214, mass: 0.32, body: [0.24, 0.07, 0.04], maxProp: 10.5, cda: [0.013, 0.015, 0.04] },
  hex10: { name: '10 inch hexacopter', motors: 6, arm: 0.30, mass: 0.52, body: [0.26, 0.10, 0.045], maxProp: 10.5, cda: [0.018, 0.018, 0.055] },
};
// r is the effective resistance fitted to loaded test data, not the bare winding value.
const MOTORS = {
  m1404: { name: '1404 4600 KV', kv: 4600, r: 0.21, i0: 0.6, mass: 0.0095, jBell: 4e-7, maxA: 14, volts: 16.8, src: 'est' },
  m2306: { name: '2306 2550 KV (4S)', kv: 2550, r: 0.137, i0: 1.95, mass: 0.032, jBell: 2.6e-6, maxA: 40, volts: 16.8, src: 'data' },
  m2207_1950: { name: '2306 1950 KV (6S)', kv: 1950, r: 0.207, i0: 1.2, mass: 0.032, jBell: 2.6e-6, maxA: 42, volts: 25.2, src: 'data' },
  m2207_1750: { name: '2306 1750 KV (6S)', kv: 1750, r: 0.199, i0: 0.85, mass: 0.032, jBell: 2.6e-6, maxA: 38, volts: 25.2, src: 'data' },
  t2207_1950: { name: '2207 1950 KV (6S)', kv: 1950, r: 0.169, i0: 1.5, mass: 0.0344, jBell: 2.8e-6, maxA: 47, volts: 25.2, src: 'data' },
  t2207_1750: { name: '2207 1750 KV (6S)', kv: 1750, r: 0.21, i0: 1.2, mass: 0.0344, jBell: 2.8e-6, maxA: 42, volts: 25.2, src: 'est' },
  m2806: { name: '2806.5 1300 KV (6S)', kv: 1300, r: 0.15, i0: 1.3, mass: 0.048, jBell: 7e-6, maxA: 45, volts: 25.2, src: 'est' },
  m3115: { name: '3115 900 KV (6S)', kv: 900, r: 0.10, i0: 1.6, mass: 0.105, jBell: 2.2e-5, maxA: 60, volts: 25.2, src: 'est' },
};
const PROPS = {
  p3: { name: '3 x 2.5, 3 blades', d: 3.0, pitch: 2.5, blades: 3, ct: 0.150, cp: 0.090, mass: 0.0013, src: 'est' },
  p51: { name: '5.1 x 4.3, 3 blades', d: 5.1, pitch: 4.3, blades: 3, ct: 0.166, cp: 0.093, mass: 0.0042, src: 'data' },
  p5: { name: '5 inch tri-blade (5.1 x 4.3)', d: 5.1, pitch: 4.3, blades: 3, ct: 0.143, cp: 0.0895, mass: 0.0042, src: 'data' },
  p7: { name: '7 x 4, 3 blades', d: 7.0, pitch: 4.0, blades: 3, ct: 0.135, cp: 0.066, mass: 0.0085, src: 'est' },
  p10: { name: '10 x 5, 3 blades', d: 10, pitch: 5, blades: 3, ct: 0.130, cp: 0.060, mass: 0.019, src: 'est' },
};
const BATTERIES = {
  lipo4s850: { name: '4S 850 mAh LiPo', cells: 4, mah: 850, r: 0.030, c: 75, mass: 0.098, size: [0.058, 0.030, 0.030], chem: 'lipo' },
  lipo4s1500: { name: '4S 1500 mAh LiPo', cells: 4, mah: 1500, r: 0.016, c: 100, mass: 0.180, size: [0.074, 0.036, 0.034], chem: 'lipo' },
  lipo6s1100: { name: '6S 1100 mAh LiPo', cells: 6, mah: 1100, r: 0.030, c: 130, mass: 0.198, size: [0.078, 0.038, 0.031], chem: 'lipo' },
  lipo6s1300: { name: '6S 1300 mAh LiPo', cells: 6, mah: 1300, r: 0.026, c: 120, mass: 0.215, size: [0.078, 0.038, 0.045], chem: 'lipo' },
  lipo6s4000: { name: '6S 4000 mAh LiPo', cells: 6, mah: 4000, r: 0.013, c: 60, mass: 0.590, size: [0.135, 0.045, 0.050], chem: 'lipo' },
  lipo6s6000: { name: '6S 6000 mAh LiPo', cells: 6, mah: 6000, r: 0.010, c: 60, mass: 0.840, size: [0.150, 0.052, 0.054], chem: 'lipo' },
  liion6s8000: { name: '6S 8000 mAh Li-ion', cells: 6, mah: 8000, r: 0.060, c: 9, mass: 0.880, size: [0.140, 0.066, 0.045], chem: 'liion' },
};
const OCV = {
  lipo: [[0, 3.3], [0.05, 3.5], [0.1, 3.62], [0.2, 3.71], [0.5, 3.82], [0.8, 4.0], [1, 4.2]],
  liion: [[0, 2.8], [0.05, 3.05], [0.1, 3.2], [0.2, 3.4], [0.5, 3.65], [0.8, 3.95], [1, 4.15]],
};
const FCS = {
  f405_55: { name: 'F405 with 55 A ESC', escA: 55, mass: 0.034, from: 'SpeedyBee F405 V4 stack' },
  f7_55: { name: 'F7 with 55 A ESC', escA: 55, mass: 0.036, from: 'estimate' },
  f405_45: { name: 'F405 with 45 A ESC', escA: 45, mass: 0.032, from: 'estimate' },
  f7_45: { name: 'F7 with 45 A ESC', escA: 45, mass: 0.034, from: 'estimate' },
};
const FPVCAMS = {
  combo: { name: 'Camera with built-in video link', mass: 0.030, size: [0.022, 0.020, 0.020], watts: 6, hfov: 112, link: true },
  analog19: { name: 'Analog 19 mm micro', mass: 0.0045, size: [0.017, 0.019, 0.019], watts: 0.8, hfov: 125, link: false, from: 'Foxeer Razer Micro' },
};
const VTXW = { 25: 3, 200: 4.5, 500: 7.5, 800: 10 }; // estimated battery draw for each radio power
// watts: what the part draws from the battery.
const PARTS = {
  battery: { name: 'Battery', group: 'Power', models: BATTERIES, def: 'lipo6s1300', one: true, about: 'Slide it forward or back to balance the drone.' },
  fc: { name: 'Flight controller and ESC', group: 'Power', models: FCS, def: 'f405_55', one: true, size: [0.0456, 0.044, 0.020], watts: 1.0, about: 'Keeps the drone level and drives the motors. Needed to fly.' },
  cap: { name: 'Capacitor', group: 'Power', one: true, mass: 0.005, size: [0.025, 0.0125, 0.0125], from: 'estimate', about: '1000 uF, low ESR. On the real drone it protects the ESC from voltage spikes. Here it only adds weight.' },
  lead: { name: 'XT60 battery lead', group: 'Power', one: true, mass: 0.016, size: [0.040, 0.016, 0.009], from: 'estimate for 10 cm of 12 AWG', about: 'Joins the battery to the ESC. Here it only adds weight.' },
  strap: { name: 'Battery straps and pad', group: 'Power', one: true, mass: 0.020, size: [0.030, 0.046, 0.003], from: 'estimate', about: 'Holds the battery on. Here it only adds weight.' },
  fpvcam: { name: 'FPV camera', group: 'Pilot link', models: FPVCAMS, def: 'combo', one: true, about: 'Live view for the pilot.' },
  vtx: { name: 'Video transmitter', group: 'Pilot link', one: true, mass: 0.0068, size: [0.036, 0.036, 0.005], props: { mw: 500 }, from: 'RushFPV Tank', about: 'Analog 5.8 GHz. More power gives a clear picture further away and uses more battery.' },
  vant: { name: 'Video antenna', group: 'Pilot link', one: true, mass: 0.008, size: [0.014, 0.014, 0.050], from: 'estimate', about: 'Sends the picture. A real transmitter can burn out if it runs without one.' },
  rx: { name: 'ELRS receiver', group: 'Pilot link', one: true, mass: 0.002, size: [0.018, 0.012, 0.004], watts: 0.4, from: 'estimate', about: 'Your radio link, 2.4 GHz with its antenna.' },
  gps: { name: 'GPS and compass', group: 'Sensors', one: true, mass: 0.010, size: [0.022, 0.022, 0.009], watts: 0.3, about: 'Lets the drone hold its place and fly routes outdoors.' },
  flow: { name: 'Optical flow sensor', group: 'Sensors', one: true, mass: 0.0045, size: [0.029, 0.0165, 0.015], watts: 0.5, from: 'MicoAir MTF-01', about: 'Looks at the ground to hold position. Below 8 m it is much steadier than GPS and also works without it.' },
  depth: { name: 'Depth camera', group: 'Obstacle sensors', one: true, mass: 0.061, size: [0.0175, 0.091, 0.028], watts: 3.5, view: 73, from: 'OAK-D Lite, estimate', about: 'Two cameras that measure distance ahead, 73 degrees wide, to about 10 m. Works in full sun. Needs light, so it is nearly blind at night.' },
  lidar: { name: 'Spinning lidar', group: 'Obstacle sensors', one: true, mass: 0.047, size: [0.0386, 0.0386, 0.0335], watts: 0.9, view: 360, from: 'LDROBOT LD19, estimate', about: 'Sees all around in one flat slice, up to 12 m, 10 times a second. Works in the dark. Strong sun shortens its range, and it misses things above or below the slice.' },
  tof: { name: 'Small distance sensor', group: 'Obstacle sensors', one: true, mass: 0.002, size: [0.006, 0.018, 0.013], watts: 0.3, view: 45, from: 'VL53L8CX board, estimate', about: 'Very light and cheap. Sees 4 m ahead indoors, but only about 1 m in daylight.' },
  range: { name: 'Front rangefinder', group: 'Obstacle sensors', one: true, mass: 0.011, size: [0.015, 0.035, 0.018], watts: 0.6, props: { reach: 12 }, about: 'Brakes before the drone hits what is ahead.' },
  light: { name: 'Spotlight', group: 'Extras', one: true, mass: 0.018, size: [0.018, 0.022, 0.022], watts: 8, about: 'Lights the ground at night.' },
  guards: { name: 'Prop guards', group: 'Extras', one: true, mass: 0, size: [0, 0, 0], fixed: true, about: 'Protect propellers in a bump. They add weight and drag.' },
  custom: { name: 'Custom part', group: 'Extras', props: { grams: 50, sx: 40, sy: 30, sz: 20, watts: 0 }, about: 'Any part of yours: set its weight, size and power.' },
};

const spec = p => { const d = PARTS[p.type]; return d.models ? Object.assign({}, d, d.models[p.model] || d.models[d.def]) : d; };
const partMass = p => p.type === 'custom' ? Math.max(0, p.props.grams) / 1000 : (spec(p).mass || 0);
const partSize = p => p.type === 'custom' ? [p.props.sx, p.props.sy, p.props.sz].map(v => Math.max(1, v) / 1000) : spec(p).size;
const partWatts = p => p.type === 'custom' ? Math.max(0, p.props.watts) : p.type === 'vtx' ? VTXW[p.props.mw] || 5 : (spec(p).watts || 0);

function eulerMat(r) { // degrees, applied x then y then z
  const [a, b, c] = r.map(v => v * Math.PI / 180), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [[cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa], [sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa], [-sb, cb * sa, cb * ca]];
}
function motorLayout(drone) {
  const f = FRAMES[drone.frame], out = [];
  for (let i = 0; i < f.motors; i++) {
    const a = (f.motors === 4 ? 45 + 90 * i : 30 + 60 * i) * Math.PI / 180;
    out.push({ x: f.arm * Math.cos(a), y: f.arm * Math.sin(a), z: 0.022, dir: i % 2 ? -1 : 1 });
  }
  return out;
}
function rotor(drone) {
  const m = MOTORS[drone.motor], p = PROPS[drone.prop], D = p.d * IN, kvR = m.kv * RPM;
  return { D, R: D / 2, A: Math.PI * D * D / 4, pitch: p.pitch * IN,
    kT: p.ct * D ** 4 / (4 * Math.PI ** 2), // times air density
    kQ: p.cp * D ** 5 / (8 * Math.PI ** 3),
    kv: kvR, kt: 1 / kvR, r: m.r, i0: m.i0, maxA: m.maxA, J: m.jBell + p.mass * D * D / 24,
    j0: 1.05 * p.pitch / p.d + 0.15 };
}
function steady(rt, volts, rho) { // speed at which motor torque equals propeller drag
  const a = rho * rt.kQ, b = rt.kt * rt.kt / rt.r, c = -rt.kt * (volts / rt.r - rt.i0);
  let w = volts * rt.kv <= 0 ? 0 : (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  w = Math.max(0, w); let i = Math.max(0, (volts - w / rt.kv) / rt.r);
  if (i > rt.maxA) { i = rt.maxA; w = Math.sqrt(rt.kt * (i - rt.i0) / a); }
  return { w, i, T: rho * rt.kT * w * w };
}
function dutyFor(rt, T, rho) { // volts needed for a thrust
  const w = Math.sqrt(Math.max(0, T) / (rho * rt.kT)), i = rho * rt.kQ * w * w / rt.kt + rt.i0;
  return { w, i, v: w / rt.kv + i * rt.r };
}
function jacobi(M) { // symmetric 3x3: eigenvalues and eigenvectors (columns)
  const a = M.map(r => r.slice()), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let s = 0; s < 40; s++) {
    let p = 0, q = 1;
    if (Math.abs(a[0][2]) > Math.abs(a[p][q])) { p = 0; q = 2; }
    if (Math.abs(a[1][2]) > Math.abs(a[p][q])) { p = 1; q = 2; }
    if (Math.abs(a[p][q]) < 1e-14) break;
    const t0 = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (t0 < 0 ? -1 : 1) / (Math.abs(t0) + Math.sqrt(t0 * t0 + 1)), c = 1 / Math.sqrt(t * t + 1), sn = t * c;
    for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - sn * y; a[k][q] = sn * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - sn * y; a[q][k] = sn * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - sn * y; v[k][q] = sn * x + c * y; }
  }
  const det = v[0][0] * (v[1][1] * v[2][2] - v[1][2] * v[2][1]) - v[0][1] * (v[1][0] * v[2][2] - v[1][2] * v[2][0]) + v[0][2] * (v[1][0] * v[2][1] - v[1][1] * v[2][0]);
  if (det < 0) for (let k = 0; k < 3; k++) v[k][2] *= -1;
  return { val: [a[0][0], a[1][1], a[2][2]], vec: v };
}
function matQuat(m) {
  const t = m[0][0] + m[1][1] + m[2][2]; let x, y, z, w, s;
  if (t > 0) { s = 2 * Math.sqrt(t + 1); w = s / 4; x = (m[2][1] - m[1][2]) / s; y = (m[0][2] - m[2][0]) / s; z = (m[1][0] - m[0][1]) / s; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { s = 2 * Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]); w = (m[2][1] - m[1][2]) / s; x = s / 4; y = (m[0][1] + m[1][0]) / s; z = (m[0][2] + m[2][0]) / s; }
  else if (m[1][1] > m[2][2]) { s = 2 * Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]); w = (m[0][2] - m[2][0]) / s; x = (m[0][1] + m[1][0]) / s; y = s / 4; z = (m[1][2] + m[2][1]) / s; }
  else { s = 2 * Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]); w = (m[1][0] - m[0][1]) / s; x = (m[0][2] + m[2][0]) / s; y = (m[1][2] + m[2][1]) / s; z = s / 4; }
  return { x, y, z, w };
}
function airDensity(env) { return 101325 * Math.exp(-env.altitude / 8434) / (287.05 * (env.temperature + 273.15)); }

/* Everything the simulator and the build sheet need to know about one drone. */
function analyse(drone, env) {
  env = env || { altitude: 0, temperature: 15, gravity: G0 };
  const f = FRAMES[drone.frame], mo = MOTORS[drone.motor], pr = PROPS[drone.prop], rho = airDensity(env), g = env.gravity;
  const bits = [], has = {}, motors = motorLayout(drone);
  drone.parts.forEach(p => { if (!has[p.type]) has[p.type] = p; });
  const armM = f.mass * 0.5 / f.motors;
  bits.push({ m: f.mass * 0.5, c: [0, 0, 0], s: f.body });
  const guard = !!has.guards, guardM = guard ? 0.006 * (pr.d / 5) ** 2 + 0.004 : 0;
  motors.forEach(k => {
    bits.push({ m: mo.mass + pr.mass + guardM, c: [k.x, k.y, 0.012], s: [0.028, 0.028, 0.02] });
    const L = f.arm; bits.push({ m: armM, c: [k.x / 2, k.y / 2, 0], s: [L, 0.012, 0.005], R: eulerMat([0, 0, Math.atan2(k.y, k.x) * 180 / Math.PI]) });
  });
  let cda = f.cda.slice(), partsW = 0;
  drone.parts.forEach(p => {
    const m = partMass(p), s = partSize(p);
    if (m > 0) bits.push({ m, c: p.pos, s, R: eulerMat(p.rot || [0, 0, 0]) });
    cda = [cda[0] + 0.55 * s[1] * s[2], cda[1] + 0.55 * s[0] * s[2], cda[2] + 0.4 * s[0] * s[1]];
    if (p.type !== 'light') partsW += partWatts(p);
  });
  if (guard) { const h = 0.012 * pr.d * IN * 1.1 * f.motors; cda = [cda[0] + h, cda[1] + h, cda[2] + h * 1.5]; }
  let mass = 0; const com = [0, 0, 0];
  bits.forEach(b => { mass += b.m; for (let i = 0; i < 3; i++) com[i] += b.m * b.c[i]; });
  for (let i = 0; i < 3; i++) com[i] /= mass;
  const I = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  bits.forEach(b => {
    const [x, y, z] = b.s, d = [b.m * (y * y + z * z) / 12, b.m * (x * x + z * z) / 12, b.m * (x * x + y * y) / 12], R = b.R || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const r = b.c.map((v, i) => v - com[i]), r2 = r[0] ** 2 + r[1] ** 2 + r[2] ** 2;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let s = 0; for (let k = 0; k < 3; k++) s += R[i][k] * d[k] * R[j][k];
      I[i][j] += s + b.m * ((i === j ? r2 : 0) - r[i] * r[j]);
    }
  });
  const e = jacobi(I), rt = rotor(drone), bat = has.battery ? spec(has.battery) : null;
  if (guard) rt.kT *= 0.96;
    const out = { mass, com, inertia: I, principal: e.val, principalQ: matQuat(e.vec), motors, rotor: rt, cda, has, bat, rho, partsW, guard, frame: f };
  const N = f.motors, hoverT = mass * g / N, warn = [];
  const full = bat ? bat.cells * (OCV[bat.chem][6][1]) : 0;
  let hv = dutyFor(rt, hoverT, rho), Ibat = 0, maxT = 0, maxI = 0;
  if (bat) {
    let V = bat.cells * 4.0;
    for (let k = 0; k < 25; k++) { const s = steady(rt, V, rho); maxT = s.T; maxI = s.i; V = Math.max(0, 0.5 * V + 0.5 * (bat.cells * 4.0 - N * s.i * bat.r)); }
    const v0 = bat.cells * (bat.chem === 'liion' ? 3.6 : 3.8);
    Ibat = (N * hv.v * hv.i + partsW / 0.9) / v0;
    out.hoverThrottle = hv.v / v0; out.hoverAmps = Ibat; out.minutes = 0.8 * bat.mah / 1000 / Ibat * 60; out.maxAmps = N * maxI;
  }
  out.maxT = maxT; out.twr = mass > 0 ? N * maxT / (mass * g) : 0; out.hoverW = hv.w;
  // motor time constant around hover
  out.tau = rt.J / (rt.kt * rt.kt / rt.r + 2 * rho * rt.kQ * hv.w);
  out.keep = Math.max(0.02, Math.min(0.16, out.tau * 2.4 - 0.02)); out.draw = () => 1; // keep: power kept back for steering at full throttle. draw: these motors are already fitted to loaded tests
  const stop = t => warn.push({ level: 'stop', text: t }), note = t => warn.push({ level: 'note', text: t });
  if (!bat) stop('Add a battery. Nothing has power yet.');
  if (!has.fc) stop('Add a flight controller. The motors cannot run without one.');
  if (pr.d > f.maxProp) stop(`${pr.d} inch propellers do not fit this frame. The largest that fits is ${f.maxProp} inch.`);
  if (bat && out.twr < 1.15) stop('This build is too heavy to fly. Use bigger motors and propellers, or remove weight.');
  else if (bat && out.twr < 1.8) note('Little spare thrust. The drone will feel slow and may drop in wind.');
  if (bat && full > mo.volts * 1.08) note(`These motors are rated for ${mo.volts} V and this battery gives ${full.toFixed(1)} V. Real ones would overheat.`);
  if (bat && N * maxI > bat.mah / 1000 * bat.c) note(`Full throttle asks for ${Math.round(N * maxI)} A. This battery can give about ${Math.round(bat.mah / 1000 * bat.c)} A.`);
  const off = Math.hypot(com[0], com[1]);
  if (off > f.arm * 0.12) note(`The weight sits ${Math.round(off * 1000)} mm off centre. Move the battery to balance it.`);
  if (!has.gps && !has.flow) note('No GPS or optical flow. The drone will drift with the wind.');
  if (!has.depth && !has.lidar && !has.tof) note('No obstacle sensor, so the drone will fly into things in its way.');
  if (has.fpvcam && !spec(has.fpvcam).link && !has.vtx) note('The FPV camera has no video transmitter, so there is no pilot view.');
  if (has.vtx && !has.vant) note('The video transmitter has no antenna. A real one can burn out.');
  if (!has.rx) note('No radio receiver. A real drone could not be flown without one.');
  out.warnings = warn; out.canFly = !warn.some(w => w.level === 'stop');
  return out;
}
let uid = 1;
const newId = () => 'p' + Date.now().toString(36) + (uid++).toString(36);
function makePart(type, pos, model, rot) {
  const d = PARTS[type]; const p = { id: newId(), type, name: d.name, pos: pos || [0, 0, 0.04], rot: rot || [0, 0, 0] };
  if (d.models) p.model = model || d.def; if (d.props) p.props = Object.assign({}, d.props); return p;
}
/* How a drone handles. rate: fastest spin in degrees a second. climb: fastest climb in Hover. punch: most lift the stick asks for in Self-level and Acro, as a multiple of the weight. */
const tune = o => Object.assign({ p: 1, i: 1, d: 1, tilt: 32, speed: 8, avoid: true, margin: 0.4, rate: 630, climb: 3, punch: 1.75 }, o);
/* The standard drone: a 5 inch freestyle build with a GPS, and sensors to avoid things and hold still. */
function fiveInch() {
  return { frame: 'freestyle5', motor: 't2207_1950', prop: 'p5', tune: tune(), parts: [
    makePart('battery', [0.004, 0, 0.0625], 'lipo6s1300'), makePart('strap', [0.004, 0, 0.0385]), makePart('lead', [-0.050, 0.012, 0.027], null, [0, 0, 0]), makePart('cap', [-0.046, -0.012, 0.024]),
    makePart('fc', [0, 0, 0.012], 'f405_55'), makePart('rx', [0.045, 0, 0.030]), makePart('fpvcam', [0.074, 0, 0.018], 'analog19', [0, -20, 0]), makePart('vtx', [-0.052, 0, 0.012]), makePart('vant', [-0.080, 0, 0.040], null, [0, -35, 0]),
    makePart('gps', [-0.058, 0, 0.042]), makePart('depth', [0.066, 0, 0.056]), makePart('flow', [-0.045, 0, -0.012])] };
}
function defaultDrone() {
  return { frame: 'long7', motor: 'm2806', prop: 'p7', tune: tune(), parts: [
    makePart('fc', [0, 0, 0.012]), makePart('battery', [-0.02, 0, -0.052], 'lipo6s4000'),
    makePart('fpvcam', [0.098, 0, 0.002], null, [0, -10, 0]),
    makePart('gps', [-0.092, 0, 0.040]), makePart('range', [0.100, 0, -0.022]), makePart('light', [0.080, 0, -0.030], null, [0, 35, 0]), makePart('rx', [0.050, 0, 0.026])] };
}
/* Ready-made drones. Weights and power come from the parts, handling from tune. */
const pilotKit = (x, z) => [makePart('fc', [0, 0, 0.012], 'f7_55'), makePart('rx', [x * 0.55, 0, z + 0.006]), makePart('fpvcam', [x, 0, 0.014], 'analog19', [0, -30, 0]), makePart('vtx', [-x * 0.72, 0, 0.012]), makePart('vant', [-x * 1.05, 0, 0.034], null, [0, -35, 0]), makePart('gps', [-x * 0.8, 0, z + 0.010]), makePart('lead', [-x * 0.6, 0.012, 0.027])];
function stunt() {
  return { color: '#8d6bf0', frame: 'freestyle5', motor: 't2207_1950', prop: 'p5', tune: tune({ tilt: 50, speed: 16, rate: 860, climb: 7, punch: 4.5, avoid: false }), parts: [
    ...pilotKit(0.074, 0.035), makePart('battery', [0.012, 0, 0.0600], 'lipo6s1300'), makePart('strap', [0.012, 0, 0.0365]), makePart('cap', [-0.046, -0.012, 0.024])] };
}
function racer() {
  return { color: '#f2d02c', frame: 'race5', motor: 'm2207_1950', prop: 'p51', tune: tune({ tilt: 68, speed: 32, rate: 720, climb: 10, punch: 6, avoid: false }), parts: [
    ...pilotKit(0.060, 0.024), makePart('battery', [0.012, 0, 0.0420], 'lipo6s1100'), makePart('strap', [0.012, 0, 0.0255])] };
}
function mini() {
  return { color: '#35c0b0', frame: 'mini3', motor: 'm1404', prop: 'p3', tune: tune({ tilt: 25, speed: 5, rate: 540, climb: 2, punch: 2.2, avoid: false }), parts: [
    makePart('fc', [0, 0, 0.012], 'f405_45'), makePart('rx', [0.030, 0, 0.026]), makePart('fpvcam', [0.045, 0, 0.012], 'analog19', [0, -10, 0]), makePart('vtx', [-0.030, 0, 0.012], null), makePart('vant', [-0.050, 0, 0.034], null, [0, -35, 0]), makePart('battery', [0.004, 0, 0.0410], 'lipo4s850'), makePart('flow', [-0.020, 0, -0.012]), makePart('gps', [-0.043, 0, 0.034]), makePart('guards')] };
}
function lifter() {
  return { color: '#dfe3e6', frame: 'hex10', motor: 'm3115', prop: 'p10', tune: tune({ tilt: 20, speed: 7, rate: 200, climb: 2 }), parts: [
    makePart('fc', [0, 0, 0.012], 'f7_55'), makePart('battery', [0, 0, -0.054], 'lipo6s6000'), makePart('fpvcam', [0.132, 0, 0.002], null, [0, -10, 0]),
    makePart('depth', [0.122, 0, 0.062]), makePart('flow', [-0.060, 0, -0.030]), makePart('gps', [-0.120, 0, 0.052]), makePart('light', [0.110, 0, -0.030], null, [0, 35, 0]), makePart('rx', [0.070, 0, 0.050])] };
}
const long7 = () => Object.assign(defaultDrone(), { color: '#4a90e0' });
const FLEET = {
  mine: { name: '5 inch all-rounder', short: 'All-rounder', about: 'Steady and quick. Senses obstacles and flies around them.', make: fiveInch },
  stunt: { name: 'Stunt drone', short: 'Stunt', about: 'Light and very quick to spin. Best for flips and rolls.', make: stunt },
  race: { name: 'Racing drone', short: 'Racer', about: 'The fastest. Leans hard and needs lots of room.', make: racer },
  mini: { name: 'Mini drone', short: 'Mini', about: 'Small and gentle, with prop guards. Good for learning.', make: mini },
  seven: { name: 'Long range drone', short: 'Long range', about: '7 inch propellers and a big battery. Flies the longest.', make: long7 },
  lifter: { name: 'Heavy lifter', short: 'Lifter', about: 'Six motors. Slow and steady, senses obstacles.', make: lifter },
};
const api = { FLEET, tune, FRAMES, MOTORS, PROPS, BATTERIES, OCV, PARTS, spec, partMass, partSize, partWatts, eulerMat, motorLayout, rotor, steady, dutyFor, jacobi, matQuat, airDensity, analyse, makePart, newId, defaultDrone, fiveInch, VTXW, G0, RHO0 };
g.Parts = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
