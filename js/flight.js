/* Flight physics, flight controller, obstacle avoidance and stunts. No rendering, runs in Node for tests.
   World axes: z up. Body axes: x forward, y left, z up. SI units. */
(function (g) {
const P = g.Parts || require('./parts.js');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const Q = {
  rot: (q, v) => { const [x, y, z, w] = q, t = V.mul(V.cross([x, y, z], v), 2); return V.add(V.add(v, V.mul(t, w)), V.cross([x, y, z], t)); },
  inv: q => [-q[0], -q[1], -q[2], q[3]],
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  spin: (q, om, t) => { const d = [om[0] * t / 2, om[1] * t / 2, om[2] * t / 2, 1], r = Q.mul(q, d), n = Math.hypot(...r); return r.map(v => v / n); }, // q after turning at om (in its own axes) for a short time t
  yaw: q => Math.atan2(2 * (q[3] * q[2] + q[0] * q[1]), 1 - 2 * (q[1] * q[1] + q[2] * q[2])),
  mat: (x, y, z) => { const q = P.matQuat([[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]); return [q.x, q.y, q.z, q.w]; },
};
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2831853 * rnd());

function ocv(chem, s) { const t = P.OCV[chem]; s = clamp(s, 0, 1); for (let i = 1; i < t.length; i++) if (s <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (s - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[t.length - 1][1]; }

class DroneSim {
  /* R: Rapier module, world: Rapier world, start: {pos, yaw}, hooks: {wind(pos)} */
  constructor(R, world, drone, env, start, hooks) {
    this.R = R; this.world = world; this.env = env; this.hooks = hooks || {}; this.drone = drone;
    const b = this.b = P.analyse(drone, env), rt = b.rotor;
    const zl = Math.min(-b.frame.body[2] / 2, ...drone.parts.filter(p => p.type !== 'guards').map(p => p.pos[2] - P.partSize(p)[2] / 2)); this.belly = zl - Math.min(0.012, b.frame.arm * 0.06);
    const yaw = start.yaw || 0;
    this.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(start.pos[0], start.pos[1], start.pos[2] - this.belly + 0.002)
      .setRotation({ x: 0, y: 0, z: Math.sin(yaw / 2), w: Math.cos(yaw / 2) }).setCanSleep(false).setCcdEnabled(true).setLinearDamping(0).setAngularDamping(0));
    const v3 = a => ({ x: a[0], y: a[1], z: a[2] });
    this.body.setAdditionalMassProperties(b.mass, v3(b.com), v3(b.principal), b.principalQ, true);
    const col = (d) => world.createCollider(d.setDensity(0).setFriction(0.7).setRestitution(0.15), this.body), h = b.frame.body;
    this.colliders = [col(R.ColliderDesc.cuboid(h[0] / 2, h[1] / 2, (h[2] / 2 - this.belly) / 2).setTranslation(0, 0, (h[2] / 2 + this.belly) / 2))];
    const pad = b.frame.arm * 0.62; // landing legs, so it rests level
    const foot = Math.min(0.012, b.frame.arm * 0.12);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([i, j]) => this.colliders.push(col(R.ColliderDesc.ball(foot).setTranslation(i * pad, j * pad, this.belly + foot))));
    const pr = rt.R * (b.guard ? 1.08 : 0.95); // each propeller is a star of three rounded bars: a thin disc makes the physics engine throw the drone away now and then
    b.motors.forEach(m => [0, 1, 2].forEach(i => { const a = i * Math.PI / 6; this.colliders.push(col(R.ColliderDesc.capsule(pr - Math.min(0.008, rt.R * 0.13), Math.min(0.008, rt.R * 0.13)).setRotation({ x: 0, y: 0, z: Math.sin(a), w: Math.cos(a) }).setTranslation(m.x, m.y, m.z + 0.01))); }));
    drone.parts.forEach(p => { const s = P.partSize(p); if (s[0] * s[1] * s[2] > 3e-5) { const q = P.matQuat(P.eulerMat(p.rot || [0, 0, 0])); this.colliders.push(col(R.ColliderDesc.cuboid(s[0] / 2, s[1] / 2, s[2] / 2).setTranslation(...p.pos).setRotation(q))); } });
    const N = b.motors.length, E = b.principal, X = P.jacobi(b.inertia).vec; this.N = N; this.Ji = [0, 1, 2].map(i => [0, 1, 2].map(j => X[i][0] * X[j][0] / E[0] + X[i][1] * X[j][1] / E[1] + X[i][2] * X[j][2] / E[2])); // turns a twist into a change of spin
    this.w = new Float64Array(N); this.duty = new Float64Array(N); this.amps = new Float64Array(N); this.health = new Float64Array(N).fill(1); this.thrust = new Float64Array(N); this.des = new Float64Array(N);
    this.power = [0, 1, 2].map(i => i === 2 ? 250 : b.maxT * b.motors.reduce((a, m) => a + Math.abs(m[i ? 'x' : 'y']), 0) / 2 / b.inertia[i][i]); // the hardest the motors can turn it, rad/s2
    this.sx2 = b.motors.reduce((s, m) => s + m.x * m.x, 0); this.sy2 = b.motors.reduce((s, m) => s + m.y * m.y, 0);
    this.soc = 1; this.used = 0; this.vbat = b.bat ? b.bat.cells * ocv(b.bat.chem, 1) : 0; this.vmeas = this.vbat; this.ibat = 0; this.auxW = b.partsW;
    this.escA = b.has.fc ? P.spec(b.has.fc).escA : 0; this.armed = false; this.mode = 'hover'; this.auto = null; this.nav = null; this.lightOn = false; this.t = 0; this.airTime = 0;
    this.sp = { p: null, yaw }; this.iv = [0, 0, 0]; this.ir = [0, 0, 0]; this.wf = [0, 0, 0]; this.hs = 1;
    this.home = start.pos.slice(); this.err = [0, 0, 0]; this.gust = [0, 0, 0]; this.gustRaw = [gauss(), gauss(), gauss()]; this.agl = 0; this.front = Infinity; this.contact = false; this.lastV = [0, 0, 0]; this.predV = null; this.events = []; this.impact = 0; this.k = 0; this.ground = 1; this.vrs = 0; this.flip = 0; this.still = 0;
    this.input = { fwd: 0, left: 0, up: 0, yaw: 0, thr: null };
    const te = b.tau * 0.62 * Math.max(1, Math.sqrt(5 / env.gravity)), tu = drone.tune; this.kr = 0.5 / te * tu.p; this.ka = Math.min(9, 0.5 / te / 3); this.ki = this.kr * 1.2 * tu.i; this.kd = 0.12 * tu.d; this.rateMax = tu.rate ? tu.rate * Math.PI / 180 : 11; this.trk = null; this.spl = [0, 0, 0]; this.relax = Math.max(0.012, te); this.eddy = new Float64Array(N);
    this.vn = [0, 0]; this.vr = [0, 0]; this.er = [0, 0, 0]; this.af = [0, 0]; this.vc = null; this.ca = [0, 0]; this.stopping = false; this.avoid = new Avoider(this); this.read();
  }
  get avoiding() { return this.avoid.on && this.drone.tune.avoid !== false; }
  read() {
    const t = this.body.translation(), r = this.body.rotation(), v = this.body.linvel(), w = this.body.angvel();
    this.p = [t.x, t.y, t.z]; this.q = [r.x, r.y, r.z, r.w]; this.v = [v.x, v.y, v.z]; this.om = Q.rot(Q.inv(this.q), [w.x, w.y, w.z]);
    this.up = Q.rot(this.q, [0, 0, 1]); this.yaw = Q.yaw(this.q);
  }
  say(type, text) { this.events.push({ t: this.t, type, text }); }
  get estP() { return V.add(this.p, this.err); }
  get hasPosition() { return !!(this.b.has.gps || (this.b.has.flow && this.agl < 8)); }
  get cell() { return this.b.bat ? this.vbat / this.b.bat.cells : 0; }
  arm() {
    if (this.armed) return true;
    if (!this.b.canFly) { this.say('stop', this.b.warnings.find(w => w.level === 'stop').text); return false; }
    if (this.up[2] < 0.5) { this.say('stop', 'The drone is upside down. Reset it first.'); return false; }
    this.armed = true; this.iv = [0, 0, 0]; this.ir = [0, 0, 0]; this.sp = { p: this.estP.slice(), yaw: this.yaw }; this.say('info', 'Motors on'); return true;
  }
  disarm(why) { if (this.armed) { this.armed = false; this.trk = null; this.auto = null; this.nav = null; this.say('info', why || 'Motors off'); } }
  takeoff(h) { if (this.arm()) { this.mode = 'hover'; this.auto = { kind: 'takeoff', z: this.estP[2] + (h || 2) }; } }
  land() { if (this.armed) { this.trk = null; this.mode = 'hover'; this.auto = { kind: 'land' }; this.nav = null; } }
  /* One full turn by itself: 'front', 'back', 'left' or 'right'. Jump, spin, then catch level flight again. */
  trick(kind) {
    const T = { front: [1, 1, 'Front flip'], back: [1, -1, 'Back flip'], left: [0, -1, 'Left roll'], right: [0, 1, 'Right roll'] }[kind]; if (!T || this.trk) return false;
    const no = t => { this.say('warn', t); return false; };
    if (!this.armed) return no('Take off before you flip.'); if (this.b.twr < 2.5 || this.rateMax < 6) return no('This drone is too heavy to flip. Pick a lighter one.'); if (this.health.some(h => h < 1)) return no('A propeller is damaged. Reset before you flip.'); if (this.soc < 0.15) return no('Not enough battery to flip.');
    if (this.agl < 2.5) return no('Climb above 3 m before you flip.'); if (this.ray(this.p, [0, 0, 1], 5) < 5) return no('Something is overhead. Move away before you flip.');
    this.auto = null; this.nav = null; const r = Math.min(this.rateMax, 13); this.trk = { ax: T[0], s: T[1], name: T[2], r, ph: 0, t: 0, a: 0, vz: Math.min(4.5, 0.5 * this.env.gravity * (2 * Math.PI / r + 0.25) + 0.6) }; this.sp.yaw = this.yaw; this.turning = false; return true;
  }
  trickStep(dt) {
    const k = this.trk, G = this.env.gravity, w = this.b.mass * G, up = this.up[2]; k.t += dt; let sp, T;
    if (k.ph === 0) { sp = this.attitude([0, 0, 1], 0); T = Math.min(0.85 * this.b.maxT * this.N, 2.6 * w) / Math.max(0.5, up); if (this.v[2] >= k.vz || k.t > 1) { k.ph = 1; k.t = 0; } }
    else if (k.ph === 1) { sp = [0, 0, 0]; sp[k.ax] = k.s * k.r; T = w * (0.35 + 0.5 * Math.max(0, up)); k.a += this.om[k.ax] * k.s * dt; if (k.a > 2 * Math.PI - Math.max(0.7, k.r * 0.085) || k.t > 2.5) { k.ph = 2; k.t = 0; } }
    else { sp = this.attitude([0, 0, 1], 0); T = up > 0.4 ? w * clamp(1 - 0.6 * this.v[2], 0.4, 2.2) / up : 0.3 * w; if (k.t > 0.25 && up > 0.985 && Math.hypot(this.om[0], this.om[1]) < 0.8 || k.t > 1.5) { this.trk = null; const e = this.estP; this.sp.p = [e[0] + this.v[0] * 0.4, e[1] + this.v[1] * 0.4, e[2] + this.v[2] * 0.3]; this.vc = null; this.iv = [0, 0, 0]; this.af = [0, 0]; this.avoid.map.clear(); this.say('info', k.name + ' done'); } }
    return [sp, T];
  }
  goHome() { if (!this.armed) return; this.trk = null; if (!this.hasPosition) { this.say('warn', 'Cannot return home without GPS. Landing here.'); return this.land(); } const z = Math.max(this.estP[2], this.home[2] + 6, this.hooks.over ? this.hooks.over(this.p, this.home) + 6 : 0), up = z - this.estP[2]; // above everything on the way
    if (this.hooks.over && up > 0.5 && this.ray(this.p, [0, 0, 1], up) < up) return this.say('warn', 'Something is overhead. Fly into the open, then press Return home again.'); this.mode = 'hover'; this.nav = null; this.auto = { kind: 'home', z }; }

  ray(o, d, max) {
    const hit = this.world.castRay(new this.R.Ray({ x: o[0], y: o[1], z: o[2] }, { x: d[0], y: d[1], z: d[2] }), max, true, this.R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, this.body);
    return hit ? hit.timeOfImpact : Infinity;
  }
  sensors(dt) {
    const b = this.b, flow = b.has.flow && this.agl < 8, tau = flow ? 12 : 40, s = b.has.gps && !flow ? 0.7 : 0.12;
    for (let i = 0; i < 2; i++) { this.er[i] += -this.er[i] * dt / tau + s * Math.sqrt(2 * dt / tau) * gauss(); this.err[i] += (this.er[i] - this.err[i]) * dt; } // position is filtered against motion sensors, so its error creeps, never jumps
    for (let i = 0; i < 2; i++) { this.vr[i] += -this.vr[i] * dt / 2 + (flow ? 0.015 : 0.05) * Math.sqrt(2 * dt / 2) * gauss(); this.vn[i] += (this.vr[i] - this.vn[i]) * dt / 0.4; } // speed is measured smoothly, with a small slow error
    if (this.avoiding) this.avoid.scan();
    this.er[2] += -this.er[2] * dt / 30 + (flow ? 0.04 : 0.12) * Math.sqrt(2 * dt / 30) * gauss(); this.err[2] += (this.er[2] - this.err[2]) * dt * 2;
    if (this.k % 10 === 0) {
      this.agl = Math.max(0, Math.min(200, this.ray(this.p, [0, 0, -1], 200) + this.belly));
      if (b.has.range) { const p = b.has.range, d = Q.rot(this.q, [1, 0, 0]), reach = p.props.reach; const r = this.ray(V.add(this.p, Q.rot(this.q, p.pos)), d, reach); this.front = r < reach ? Math.max(0, r + 0.02 * gauss()) : Infinity; } else this.front = Infinity;
    }
  }
  outer(dt) { // position and speed loops: returns wanted thrust vector (N) and yaw rate
    const b = this.b, G = this.env.gravity, I = this.input, tune = this.drone.tune, e = this.estP, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), pos = this.hasPosition;
    const climb = tune.climb || 3; let vx = 0, vy = 0, vz = I.up * (I.up > 0 ? climb : Math.min(climb, 4)), yr = I.yaw * clamp(this.rateMax / 5.5, 1.2, 3.2), pilot = Math.abs(I.fwd) + Math.abs(I.left) > 0.05, fwd = I.fwd * tune.speed, left = I.left * tune.speed, sp = this.sp, vmax = tune.speed, hold = !pilot;
    if (!sp.p) sp.p = e.slice();
    const touched = pilot || Math.abs(I.up) > 0.05, a = this.auto;
    if (a && a.kind !== 'takeoff' && Math.abs(I.up) > 0.05 && a.kind !== 'failsafe') this.auto = null;
    const ho = this.turning || this.sp.yaw == null ? this.yaw : this.sp.yaw, ch = Math.cos(ho), sh = Math.sin(ho); vx = fwd * ch - left * sh; vy = fwd * sh + left * ch; // forward is the held heading, not every small swing of the nose
    let targetZ = null;
    if (a) {
      if (a.kind === 'takeoff') { targetZ = a.z; if (e[2] > a.z - 0.15) { this.auto = null; sp.p[2] = a.z; } }
      if (a.kind === 'home') { targetZ = a.z; if (e[2] > a.z - 0.6) { sp.p[0] = this.home[0]; sp.p[1] = this.home[1]; if (Math.hypot(e[0] - this.home[0], e[1] - this.home[1]) < 0.6 && Math.hypot(this.v[0], this.v[1]) < 0.5) this.auto = { kind: 'land' }; } }
      if (a.kind === 'land' || a.kind === 'failsafe') { vz = this.agl > 4 ? -1.6 : this.agl > 0.8 ? -0.8 : -0.4; }
    } else if (this.nav && !touched) {
      sp.p[0] = this.nav.p[0]; sp.p[1] = this.nav.p[1]; targetZ = this.nav.p[2]; vmax = Math.min(vmax, this.nav.speed || vmax);
      if (this.nav.yaw != null && Math.abs(I.yaw) < 0.05) yr = clamp(1.8 * wrap(this.nav.yaw - this.yaw), -1.4, 1.4);
    }
    const V0 = Math.hypot(this.v[0], this.v[1]); if (pilot) this.stopping = true; else if (a || this.nav || V0 < 0.35) this.stopping = false;
    if (hold && pos && this.stopping) { vx = vy = 0; sp.p[0] = e[0] + this.v[0] * 0.35; sp.p[1] = e[1] + this.v[1] * 0.35; } // stick let go: stop once, then hold the place where it stopped
    else if (hold && pos) {
      const ex = sp.p[0] - e[0], ey = sp.p[1] - e[1], d = Math.hypot(ex, ey), s = Math.min(vmax, 1.0 * d, Math.sqrt(2 * 2.2 * d)) / (d || 1);
      vx = ex * s; vy = ey * s;
      if (this.nav && this.nav.v) { vx += this.nav.v[0]; vy += this.nav.v[1]; }
    } else if (pos) { const l = Math.min(1.2, 0.25 * Math.hypot(this.v[0], this.v[1])); sp.p[0] = e[0] + this.v[0] * l; sp.p[1] = e[1] + this.v[1] * l; }
    if (this.avoiding) { // bend the move around obstacles, 50 times a second
      const auto = !!(a || this.nav) && !touched, gx = sp.p[0] - e[0], gy = sp.p[1] - e[1]; if (this.k % 10 === 0 || !this.vs) this.vs = this.avoid.plan([vx, vy], hold && pos ? [gx, gy] : null, targetZ != null ? clamp(1.4 * (targetZ - e[2]), -1.8, 2.8) : vz, auto); [vx, vy] = this.vs; this.braking = this.avoid.active || this.stopping && hold && this.avoid.near < 1.5 + V0 * V0 / 6;
      if (auto && Math.hypot(vx, vy) > 0.3 && Math.hypot(gx, gy) > 1.5 && (!this.nav || !this.nav.look) && !(a && a.kind === 'land')) yr = clamp(1.8 * wrap(this.avoid.dir - this.yaw), -1.6, 1.6);
    } else if (this.front < Infinity) { // brake for what is ahead
      const allow = Math.sqrt(2 * 2.5 * Math.max(0, this.front - 1.4)), f = vx * cy + vy * sy; this.braking = f > allow;
      if (this.braking) { const c = f - allow; vx -= c * cy; vy -= c * sy; if (this.front < 1.2) { vx -= 0.5 * cy; vy -= 0.5 * sy; } }
    } else this.braking = false;
    const lift = d => clamp(1.4 * d, -1.8, Math.min(2.8, Math.sqrt(0.8 * G * Math.abs(d)))); // only gravity can stop a climb
    if (targetZ != null) { sp.p[2] = targetZ; vz = lift(targetZ - e[2]); }
    else if (Math.abs(vz) > 0.05 || a) sp.p[2] = e[2] + this.v[2] * 0.3; else vz = lift(sp.p[2] - e[2]);
    const ca = this.ca; { // the wanted speed changes with a limited, smooth push, so the drone leans over and back in one sweep
      const c = this.vc || (this.vc = [this.v[0], this.v[1]]), T = this.braking ? 0.05 : 0.14, m = this.braking ? 9 : (this.stopping && hold ? 3.5 : 5) * Math.max(1, Math.tan(tune.tilt * Math.PI / 180) / 0.625);
      const K = pilot && !this.braking && Math.hypot(vx, vy) >= Math.hypot(c[0], c[1]) ? 1 : 2 * T; // speeding up eases into the wanted speed, so the drone does not dive forward and then snap level
      let wx = (vx - c[0]) / K, wy = (vy - c[1]) / K; const l = Math.hypot(wx, wy); if (l > m) { wx *= m / l; wy *= m / l; }
      ca[0] += (wx - ca[0]) * dt / T; ca[1] += (wy - ca[1]) * dt / T; c[0] += ca[0] * dt; c[1] += ca[1] * dt; vx = c[0]; vy = c[1];
    }
    const air = this.agl > 0.05 || !this.contact, lean = this.avoiding && this.avoid.flat ? Math.min(14, tune.tilt) : tune.tilt, at = Math.tan(lean * Math.PI / 180) * G; // a flat lidar looks into the ground when the drone leans far
    let ax, ay; const ez = vz - this.v[2]; if (air) this.iv[2] = clamp(this.iv[2] + 2.2 * ez * dt, -0.41 * G, 0.51 * G);
    if (pos) {
      const ex = vx - this.v[0] - this.vn[0], ey = vy - this.v[1] - this.vn[1];
      ax = 2.4 * ex + this.iv[0] + 0.8 * ca[0]; ay = 2.4 * ey + this.iv[1] + 0.8 * ca[1]; const m = Math.hypot(ax, ay);
      if (m > at) { ax *= at / m; ay *= at / m; } else if (air) { this.iv[0] += 0.9 * ex * dt; this.iv[1] += 0.9 * ey * dt; }
    } else { ax = vx / tune.speed * at * 0.6; ay = vy / tune.speed * at * 0.6; this.iv[0] = this.iv[1] = 0; }
    this.af[0] += (ax - this.af[0]) * Math.min(1, dt / 0.03); this.af[1] += (ay - this.af[1]) * Math.min(1, dt / 0.03); ax = this.af[0]; ay = this.af[1];
    if (pos && this.stopping && hold && V0 > 0.5) { // the push that was fighting air drag is not needed any more as the speed drops
      const ux = this.v[0] / V0, uy = this.v[1] / V0, al = this.iv[0] * ux + this.iv[1] * uy, f = Math.max(0, al) * Math.min(1, 1.5 * dt * Math.max(0, -(ca[0] * ux + ca[1] * uy)) / Math.max(1, V0)); this.iv[0] -= ux * f; this.iv[1] -= uy * f;
    }
    const az = clamp(4 * ez + this.iv[2], -0.7 * G, 1.2 * G);
    let zz = G + az; if (G < 5) { this.lift = (this.lift || 0) + (this.thrust.reduce((p, c) => p + c, 0) / b.mass - (this.lift || 0)) * dt / 0.08; zz = Math.max(zz, this.lift); } // where gravity is weak, keeping level lifts more than it should, so lean less
    return { F: [ax * b.mass, ay * b.mass, (G + az) * b.mass], z: V.norm([ax, ay, zz]), yr };
  }
  control(dt) {
    const b = this.b, I = this.input, rt = b.rotor, N = this.N, G = this.env.gravity; let T, sp;
    if (!this.armed) { this.des.fill(0); return; }
    if (this.k % 5 === 1 || !this.fullT) this.fullT = Math.max(0.02, P.steady(Object.assign({}, rt, { kQ: rt.kQ * (this.load || 1) }), this.vmeas, b.rho).T); // full power now: more when flying fast, because the propellers turn more easily, less as the battery empties
    const zb = this.up;
    if (this.trk) [sp, T] = this.trickStep(dt);
    else if (this.mode === 'hover') {
      const o = this.outer(dt), z = o.z; T = Math.max(0.1, V.dot(o.F, zb)); T = V.dot(z, zb) > 0 ? Math.min(T, V.len(o.F)) : 0.2 * b.mass * G;
      sp = this.attitude(z, o.yr);
    } else {
      const thr = I.thr != null ? I.thr * I.thr * this.fullT * N : b.mass * G * (1 + I.up * (I.up > 0 ? Math.max(0.2, Math.min(this.drone.tune.punch || 1.75, 0.9 * b.twr) - 1) : (this.drone.tune.punch || 0) > 2 ? 0.92 : 0.75));
      if (this.mode === 'level') { const m = this.drone.tune.tilt * Math.PI / 180, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), f = Math.tan(I.fwd * m), l = Math.tan(I.left * m); sp = this.attitude(V.norm([f * cy - l * sy, f * sy + l * cy, 1]), I.yaw * 3); T = I.thr != null ? thr : thr / Math.max(0.6, zb[2]); }
      else { sp = [-this.stickRate(I.left, this.rateMax), this.stickRate(I.fwd, this.rateMax), this.stickRate(I.yaw, 6)]; T = thr; }
      this.sp.p = this.estP.slice(); this.sp.yaw = this.yaw; this.iv = [0, 0, 0]; this.vc = null; this.af = [0, 0]; this.ca = [0, 0]; this.stopping = true;
    }
    const w = this.om, n = 0.01 * (1 + 25 * this.vibration), J = b.inertia, tau = [0, 0, 0], sat = [this.kr, this.kr, this.kr * 0.45], acc = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const m = w[i] + n * gauss(), e = sp[i] - m; this.spl[i] += (sp[i] - this.spl[i]) * Math.min(1, dt / this.relax); const calm = this.mode === 'acro' || this.trk ? Math.max(0, 1 - Math.abs(sp[i] - this.spl[i]) / 2.5) : 1; /* while the stick moves fast the slow part of the controller waits, as in Betaflight, or the drone would swing past and bounce back */ const old = this.wf[i]; this.wf[i] += (w[i] - old) * Math.min(1, dt / 0.006);
      const al = (this.wf[i] - old) / dt; if (!this.contact) { const k = this.duty.some(u => u > 0.995) && e * this.ir[i] > 0 ? 0 : 1; this.ir[i] = clamp(this.ir[i] + k * calm * this.ki * e * dt, -Math.max(40, 0.5 * this.power[i]), Math.max(40, 0.5 * this.power[i])); } else this.ir[i] *= 1 - dt * 4;
      acc[i] = clamp(sat[i] * e + this.ir[i] - this.kd * al, -Math.max(250, this.power[i]), Math.max(250, this.power[i]));
    }
    for (let i = 0; i < 3; i++) tau[i] = J[i][0] * acc[0] + J[i][1] * acc[1] + J[i][2] * acc[2];
    const c = rt.kQ / rt.kT, tm = this.fullT, lo = Math.min(0.015 * tm, 0.15 * b.mass * G / N); // idle speed; lower where gravity is weak, or the drone could never come down
    const rp = b.motors.map(m => tau[0] * m.y / this.sy2 - tau[1] * m.x / this.sx2), yw = b.motors.map(m => -tau[2] * m.dir / (N * c));
    const span = a => Math.max(...a) - Math.min(...a); let k = Math.min(1, (tm - lo) / (span(rp) || 1e-9)); const r2 = rp.map(v => v * k);
    const ymax = 0.25 * tm; k = Math.min(1, ymax / (Math.max(...yw.map(Math.abs)) || 1e-9)); let mix = r2.map((v, i) => v + yw[i] * k); const s2 = span(mix); if (s2 > tm - lo) mix = r2;
    const col = clamp(T / N, lo - Math.min(...mix), Math.max(lo, tm * (1 - b.keep) - Math.max(...mix))), rho = b.rho;
    for (let i = 0; i < N; i++) this.des[i] = Math.sqrt(clamp(col + mix[i], lo, tm) / (rho * rt.kT));
  }
  /* Betaflight's usual stick curve (Actual rates): 70 degrees a second at the middle, so small corrections are easy, and full speed only at the end. */
  stickRate(s, max) { const c = Math.min(max, 70 * Math.PI / 180); return c * s + (max - c) * s * Math.abs(s); }
  attitude(z, yawRate) {
    if (Math.abs(yawRate) > 0.02) { this.sp.yaw = wrap(this.yaw + clamp(yawRate * 0.18, -0.6, 0.6)); this.turning = true; } else if (this.turning) { this.sp.yaw = wrap(this.yaw + this.om[2] * 0.15); this.turning = false; }
    const h = [Math.cos(this.sp.yaw), Math.sin(this.sp.yaw), 0], y = V.norm(V.cross(z, h)), x = V.cross(y, z);
    // tilt first, heading second (as real autopilots do), so a weak yaw never makes the drone rock at high speed
    const e = Q.mul(Q.inv(this.q), Q.mat(x, y, z)), zb = Q.rot(Q.inv(this.q), z), c = Math.sqrt(Math.max(0, (1 + zb[2]) / 2)), n = Math.hypot(zb[0], zb[1]), k = n > 1e-6 ? Math.sqrt(Math.max(0, (1 - zb[2]) / 2)) / n : 0;
    const t = n > 1e-6 ? [-zb[1] * k, zb[0] * k, 0, c] : zb[2] < 0 ? [1, 0, 0, 0] : [0, 0, 0, 1], h2 = Q.mul(Q.inv(t), e), s = h2[3] < 0 ? -2 : 2;
    return [clamp(this.ka * 2 * t[0], -8, 8), clamp(this.ka * 2 * t[1], -8, 8), clamp(this.ka * 0.5 * s * h2[2] + yawRate * 0.55, -4, 4)];
  }
  windAt(p) { const w = this.hooks.wind ? this.hooks.wind(p, this.t) : [0, 0, 0], e = this.env, s = (e.gusts || 0) * 0.5;
    return [w[0] + this.gust[0] * s, w[1] + this.gust[1] * s, w[2] + this.gust[2] * s * 0.5]; }
  stepGust(dt) { // Dryden model near the ground: gusts are patches of air of a certain size that blow past (or that the drone flies through)
    const h = clamp(this.agl, 3, 300) / 0.3048, Lu = 0.3048 * h / (0.177 + 0.000823 * h) ** 1.2, U = Math.max(1.5, this.airspeed || 0);
    for (let i = 0; i < 3; i++) { const T = clamp((i < 2 ? Lu : 0.3048 * h) / U, 1, 60), g = this.gustRaw; g[i] += -g[i] * dt / T + Math.sqrt(2 * dt / T) * gauss(); this.gust[i] += (g[i] - this.gust[i]) * dt / 0.15; } // smaller than the drone averages out
    const s = (this.env.gusts || 0) * 0.5, a = 1.41 * this.b.frame.arm, T = clamp(a / U, 0.01, 0.2), k = s * 0.92 * Math.cbrt(a / Lu); for (let i = 0; i < this.N; i++) this.eddy[i] += -this.eddy[i] * dt / T + k * Math.sqrt(2 * dt / T) * gauss(); // small whirls hit each propeller a little differently (Kolmogorov), so wind makes a drone twitch
  }

  /* Is the drone touching something? The engine's list also holds shapes that are only near, so the real gap is checked. */
  touches() {
    let hit = false; const w = this.world;
    for (const c of this.colliders) { w.contactPairsWith(c, o => { if (!hit) w.contactPair(c, o, m => { for (let i = m.numContacts() - 1; i >= 0 && !hit; i--) hit = m.contactDist(i) < 0.005; }); }); if (hit) return true; } return false;
  }
  kinetic(v, om) { const J = this.b.inertia; let e = this.b.mass * V.dot(v, v); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) e += J[i][j] * om[i] * om[j]; return e / 2; }
  /* A crash can only take energy away. If the engine's answer has more than the drone brought (and nothing moving hit it), scale it back. */
  calm() {
    const m = this.b.mass, K = this.kinetic(this.v, this.om); let lim = this.predK * 1.005 + 0.003 * m; if (K <= lim) return; let u = 0;
    for (const c of this.colliders) this.world.contactPairsWith(c, o => { const b = o.parent(); if (b && !b.isFixed()) { const l = b.linvel(), a = b.angvel(); u = Math.max(u, Math.hypot(l.x, l.y, l.z) + Math.hypot(a.x, a.y, a.z)); } });
    if (u > 0.05) lim += 2 * m * u * (u + V.len(this.predV)); if (K <= lim) return;
    const k = Math.sqrt(lim / K), v = V.mul(this.v, k), w = V.mul(Q.rot(this.q, this.om), k); this.body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); this.body.setAngvel({ x: w[0], y: w[1], z: w[2] }, true); this.read(); this.calmed = (this.calmed || 0) + 1;
  }

  /* Call before each world.step(dt). */
  step(dt) {
    const b = this.b, rt = b.rotor, N = this.N, rho = b.rho; this.t += dt; this.k++; this.read(); this.stepGust(dt);
    this.contact = this.touches(); if (this.predK != null) this.calm();
    if (this.predV) { const j = V.len(V.sub(this.v, this.predV)); if (j > 0.6) this.hit(j); }
    this.sensors(dt); this.vibration = this.health.reduce((s, h) => s + (1 - h), 0) / N;
    if (b.has.fc && b.bat && this.vbat > b.bat.cells * 2.5) this.control(dt); else this.des.fill(0);
    const qi = Q.inv(this.q), wind = this.windAt(this.p), va = Q.rot(qi, V.sub(this.v, wind)); this.wind = wind; this.airspeed = V.len(va);
    // motors and battery
    const F = [0, 0, 0], M = [0, 0, 0], h = dt / 4; let Ib = 0; this.vmeas += (this.vbat - this.vmeas) * Math.min(1, dt / 0.05);
    // ground effect after Cheeseman and Bennett: height of the rotors themselves, and it fades with speed
    const near = Math.max(0.5 * rt.R, this.agl + b.motors[0].z - this.belly), v2 = (va[0] * va[0] + va[1] * va[1]) * 2 * rho * rt.A * N / (b.mass * this.env.gravity);
    this.ground = this.agl < 6 * rt.R && this.up[2] > 0.7 ? 1 / (1 - (rt.R / (4 * near)) ** 2 / (1 + v2)) : 1;
    let spin = 0, vrs = 0, load = 0;
    for (let i = 0; i < N; i++) {
      const m = b.motors[i], r = [m.x - b.com[0], m.y - b.com[1], m.z - b.com[2]], vr = V.add(va, V.cross(this.om, r)); vr[2] -= this.eddy[i]; let w = this.w[i];
      const n = w / (2 * Math.PI), J = n > 5 ? vr[2] / (n * rt.D) : 0, fT = clamp(1 - J / rt.j0, 0, 1.3), fQ = clamp(1 - 0.6 * J / rt.j0, 0.2, 1.25);
      let I = 0; load += fQ / N;
      const on = this.armed && this.vbat > b.bat?.cells * 2.7;
      for (let s = 0; s < 4; s++) {
        let u = 0; if (on) { const wd = this.des[i], i0 = rho * rt.kQ * wd * wd / rt.kt + rt.i0; u = clamp((wd / rt.kv + i0 * rt.r + 0.6 * (wd - w) / rt.kv) / this.vmeas, 0.02, 1); }
        I = on ? clamp((u * this.vbat - w / rt.kv) / rt.r, -0.5 * rt.maxA, Math.min(rt.maxA, this.escA)) : 0; this.duty[i] = u;
        const drag = rho * rt.kQ * fQ * w * w * this.health[i] + rt.kt * rt.i0 * Math.min(1, w / 20); w = Math.max(0, w + (rt.kt * I - drag) / rt.J * h);
      }
      M[2] -= m.dir * rt.J * (w - this.w[i]) / dt; // speeding a rotor up twists the frame the other way
      this.w[i] = w; this.amps[i] = I; Ib += Math.max(-2, this.duty[i] * I) * b.draw(this.thrust[i]);
      let T = rho * rt.kT * w * w * fT * this.health[i]; const vh = Math.sqrt(Math.max(1e-6, T) / (2 * rho * rt.A)), x = -vr[2] / vh, side = Math.hypot(vr[0], vr[1]);
      if (x > 0.5 && x < 1.7 && side < vh && T > 0.1) { const k = Math.sin(Math.PI * (x - 0.5) / 1.2) * (1 - side / vh); T *= 1 - k * (0.22 + 0.10 * gauss()); vrs = Math.max(vrs, k); }
      T *= this.ground; this.thrust[i] = T;
      const hd = 1.5 * T / Math.max(20, w * rt.R), f = [-hd * vr[0], -hd * vr[1], T]; const tq = V.cross(r, f);
      F[0] += f[0]; F[1] += f[1]; F[2] += f[2]; M[0] += tq[0]; M[1] += tq[1]; M[2] += tq[2] - m.dir * rho * rt.kQ * fQ * w * w * this.health[i]; spin += m.dir * w * rt.J;
      if (this.health[i] < 1 && w > 100) { const k = 0.04 * T * Math.sin(this.t * w); M[0] += k * b.frame.arm; M[1] += k * b.frame.arm; }
    }
    this.vrs = vrs; this.load = load;
    M[0] -= this.om[1] * spin; M[1] += this.om[0] * spin; // gyroscopic pull of the rotors
    const sp = V.len(va); for (let i = 0; i < 3; i++) F[i] -= 0.5 * rho * b.cda[i] * sp * va[i];
    for (let i = 0; i < 3; i++) M[i] -= 0.5 * rho * b.cda[2] * b.frame.arm ** 3 * Math.abs(this.om[i]) * this.om[i];
    // battery
    if (b.bat) {
      const aux = (this.auxW + (this.lightOn && b.has.light ? P.PARTS.light.watts : 0)) / 0.9 / Math.max(b.bat.cells * 2.5, this.vbat); this.ibat = Ib + aux;
      this.soc = Math.max(0, this.soc - this.ibat * dt / 3600 / (b.bat.mah / 1000)); this.used += this.ibat * dt / 3.6;
      const v = b.bat.cells * ocv(b.bat.chem, this.soc) - this.ibat * b.bat.r * (1 + 0.4 * Math.max(0, (15 - this.env.temperature) / 25)); this.vbat += (Math.max(0, v) - this.vbat) * Math.min(1, dt / 0.004);
      if (this.armed && this.soc < 0.1 && !this.lowSaid) { this.lowSaid = true; this.say('warn', 'Battery almost empty. Landing now.'); this.mode = 'hover'; this.nav = null; this.auto = { kind: 'failsafe' }; }
    }
    const Fw = Q.rot(this.q, F), Mw = Q.rot(this.q, M); this.force = Fw;
    this.body.resetForces(false); this.body.resetTorques(false); this.body.addForce({ x: Fw[0], y: Fw[1], z: Fw[2] }, true); this.body.addTorque({ x: Mw[0], y: Mw[1], z: Mw[2] }, true);
    this.predV = [this.v[0] + Fw[0] / b.mass * dt, this.v[1] + Fw[1] / b.mass * dt, this.v[2] + (Fw[2] / b.mass - this.env.gravity) * dt];
    this.predK = this.kinetic(this.predV, this.om.map((o, i) => o + V.dot(this.Ji[i], M) * dt));
    if (this.armed) this.airTime += dt;
    // landed or flipped
    const slow = V.len(this.v) < 0.25, down = this.auto && (this.auto.kind === 'land' || this.auto.kind === 'failsafe');
    this.still = this.contact && slow && down ? this.still + dt : 0;
    this.low = down ? Math.max(0, (this.low || 0) + (this.contact && this.agl < 0.06 && Math.abs(this.v[2]) < 0.3 ? dt : -dt)) : 0; // wind can keep a light drone sliding over the ground: that is landed too
    if (this.still > 0.5 || this.low > 1.2) { this.low = 0; this.disarm('Landed'); }
    this.flip = this.armed && this.contact && this.up[2] < 0.3 ? this.flip + dt : 0; if (this.flip > 1) { this.disarm('Flipped over. Motors off.'); this.crashed = true; }
  }
  hit(j) {
    this.bang = { n: (this.bang ? this.bang.n : 0) + 1, j };
    this.impact = Math.max(this.impact, j);
    if (this.t - (this.lastHit || -9) > 0.4) { this.lastHit = this.t; if (j > 1.2) this.say('hit', `Hit something at ${j.toFixed(1)} m/s`); }
    const d = Q.rot(Q.inv(this.q), V.sub(this.predV, this.v)), lim = (this.b.guard ? 5 : 2.4) * (d[2] < -0.85 * j ? 2 : 1); if (!this.env.damage || j < lim) return; // landing flat on its legs, the propellers touch nothing at first
    let bi = 0, bv = -9; this.b.motors.forEach((m, i) => { const s = m.x * d[0] + m.y * d[1]; if (s > bv) { bv = s; bi = i; } });
    if (this.health[bi] > 0.2) { this.health[bi] = j > lim * 1.8 ? 0 : 0.7; this.say('stop', this.health[bi] ? 'A propeller is chipped' : 'A propeller broke off'); }
  }
}

/* Obstacle avoidance. Sensor rays fill a small 3D map around the drone, and every wanted move is bent around what is in it.
   The map lives in the drone's own idea of where it is, as it would on the real one. */
const VOX = 0.25;
class Avoider {
  constructor(sim) {
    this.s = sim; const h = sim.b.has; this.units = ['depth', 'lidar', 'tof'].filter(k => h[k]).map(k => ({ kind: k, part: h[k], q: (m => [m.x, m.y, m.z, m.w])(P.matQuat(P.eulerMat(h[k].rot || [0, 0, 0]))), next: 0, a: 0 }));
    this.map = new Map(); this.empty = new Map(); this.on = this.units.length > 0; this.flat = this.units.length > 0 && this.units.every(u => u.kind === 'lidar'); this.R = sim.b.frame.arm + sim.b.rotor.R + 0.18; this.out = null; this.active = false; this.near = Infinity; this.side = 0; this.lastDir = null; this.k = 0; this.path = null;
    const e = sim.env, up = Math.sin(Math.PI * ((e.hour == null ? 13 : e.hour) - 6) / 12); this.lux = up > 0 ? 100000 * up * (1 - 0.85 * (e.cloud || 0)) : 2; this.fog = 1 - 0.7 * (e.fog || 0);
  }
  reach(kind) { // metres, for the light there is now
    const L = this.lux, k = this.fog; if (kind === 'lidar') return k * (L < 30000 ? 12 : 12 - 7 * clamp((L - 30000) / 70000, 0, 1)); if (kind === 'tof') return k * (L < 100 ? 4 : L < 5000 ? 4 - 2.45 * L / 5000 : 1.55 - 0.65 * clamp((L - 5000) / 95000, 0, 1));
    return k * (L > 50 ? 10 : this.s.lightOn ? 3.5 : 0.8);
  }
  get range() { return Math.max(...this.units.map(u => this.reach(u.kind))); }
  sees(a) { const s = this.s; return this.units.some(u => { const v = P.PARTS[u.kind].view; return v >= 360 || Math.abs(wrap(a - s.yaw - (u.part.rot ? u.part.rot[2] : 0) * Math.PI / 180)) < v / 2 * Math.PI / 180 - 0.03; }); }
  scan() {
    const t = this.s.t; for (const u of this.units) {
      if (t < u.next) continue; if (u.kind === 'lidar') { u.next = t + 0.01; for (let i = 0; i < 36; i++) { u.a += Math.PI / 180; this.cast(u, [Math.cos(u.a), Math.sin(u.a), 0], 0.01); } u.a %= 2 * Math.PI; }
      else { u.next = t + 1 / 15; const d = u.kind === 'depth', nx = d ? 48 : 8, ny = d ? 12 : 8, tx = Math.tan((d ? 73 : 45) * Math.PI / 360), ty = Math.tan((d ? 58 : 45) * Math.PI / 360); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) this.cast(u, V.norm([1, ((i + rnd()) / nx * 2 - 1) * tx, ((j + rnd()) / ny * 2 - 1) * ty]), d ? -1 : 0.02); }
    }
    if (++this.k % 200 === 0) for (const [k, c] of this.map) if (t - c.t > 180) this.map.delete(k); // long enough to remember the tree behind it
    if (this.k % 9000 === 0) for (const [k, u] of this.empty) if (t - u > 90) this.empty.delete(k);
  }
  cast(u, dir, noise) {
    const s = this.s, o = V.add(s.p, Q.rot(s.q, u.part.pos)), d = Q.rot(s.q, Q.rot(u.q, dir)), max = this.reach(u.kind); let r = s.ray(o, d, max); const hit = r < max, e = s.err; if (hit && u.kind === 'depth' && r < 0.4) return;
    if (this.k++ % 3 === 0) for (let m = 0.5; m < Math.min(hit ? r : max, max) - 0.4; m += VOX) { const X = o[0] + e[0] + d[0] * m, Y = o[1] + e[1] + d[1] * m, Z = o[2] + e[2] + d[2] * m; if (Math.abs(Z - s.p[2] - e[2]) < 0.6) this.empty.set(this.cell(X, Y), s.t); const k = this.key(X, Y, Z), c = this.map.get(k); if (c && --c.n <= 0) this.map.delete(k); }
    if (!hit) return; r = Math.max(0.05, r + (noise < 0 ? r * (r < 4 ? 0.012 : r < 7 ? 0.025 : 0.04) : noise) * gauss()); const p = [o[0] + e[0] + d[0] * r, o[1] + e[1] + d[1] * r, o[2] + e[2] + d[2] * r]; if (p[2] < s.estP[2] - s.agl + 0.2) return; // that is the ground
    const k = this.key(p[0], p[1], p[2]), c = this.map.get(k); if (c) { c.n = Math.min(12, c.n + 3); c.t = s.t; c.p = p; } else this.map.set(k, { p, n: 3, t: s.t });
  }
  cell(x, y) { return (Math.floor(x * 2) + 8192) * 16384 + Math.floor(y * 2) + 8192; }
  /* Has the air this way been seen empty, at about this height? Used before moving where no sensor points. */
  known(a, far) { const e = this.s.estP, w = this.R, ux = Math.cos(a), uy = Math.sin(a); for (let m = 0.8; m <= far; m += 0.4) { let ok = 0; for (const q of [-w, 0, w]) { const x = e[0] + ux * m - uy * q, y = e[1] + uy * m + ux * q; if (this.empty.has(this.cell(x, y))) ok++; } if (ok < 2) return m - 0.8; } return far; }
  solid(x, y, z) { const c = this.map.get(this.key(x, y, z)); return !!c && c.n >= 3; }
  key(x, y, z) { return (Math.floor(x / VOX) + 4096) * 67108864 + (Math.floor(y / VOX) + 4096) * 8192 + Math.floor(z / VOX) + 4096; }
  /* Shortest way round everything on the map, on a grid of 0.4 m squares. Places not seen yet count as open. Returns points relative to the drone. */
  route(obs, R, gx, gy) {
    const N = 81, C = 0.4, h = 40, occ = this.occ || (this.occ = new Uint8Array(N * N)), cost = this.cost || (this.cost = new Float32Array(N * N)), from = this.from || (this.from = new Int32Array(N * N)); occ.fill(0); cost.fill(1e9);
    for (const [x, y] of obs) { const w = R + 0.6, a = Math.max(0, Math.ceil((x - w) / C) + h), b = Math.min(N - 1, Math.floor((x + w) / C) + h), c = Math.max(0, Math.ceil((y - w) / C) + h), d = Math.min(N - 1, Math.floor((y + w) / C) + h); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const q = Math.hypot((i - h) * C - x, (j - h) * C - y); if (q < R) occ[i * N + j] = 2; else if (q < w && !occ[i * N + j]) occ[i * N + j] = 1; } }
    const l = Math.max(Math.abs(gx), Math.abs(gy)), k = l > 15.6 ? 15.6 / l : 1, ti = Math.round(gx * k / C) + h, tj = Math.round(gy * k / C) + h, H = (i, j) => { const a = Math.abs(i - ti), b = Math.abs(j - tj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const heap = [], put = (f, n) => { let i = heap.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, take = () => { const o = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; const a = 2 * i + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (a + 1 < heap.length && heap[a + 1][0] < heap[m][0]) m = a + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return o; };
    const st = h * N + h; cost[st] = 0; from[st] = -1; put(H(h, h), st); let end = st, eh = H(h, h);
    while (heap.length) {
      const [f, n] = take(), i = n / N | 0, j = n % N, c0 = cost[n], hh = H(i, j); if (f > c0 + hh + 1e-3) continue; if (hh < eh) { eh = hh; end = n; } if (hh < 1) break;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= N || y >= N) continue; const m = x * N + y; if (occ[m] === 2 && Math.hypot(x - h, y - h) * C > 0.9) continue; const c = c0 + (a && b ? 1.414 : 1) * (occ[m] === 1 ? 1.7 : 1); if (c < cost[m] - 1e-6) { cost[m] = c; from[m] = n; put(c + H(x, y), m); } }
    }
    const path = []; for (let n = end; n !== st && n >= 0; n = from[n]) path.push([((n / N | 0) - h) * C, (n % N - h) * C]); return path.reverse();
  }
  /* Find small things that move by themselves (people, mostly): group what was sensed just now, seven times a second, and compare with the time before. */
  track(lo, hi) {
    const s = this.s, e = s.estP; if (s.t - (this.wt || -9) < 0.14) return; this.wt = s.t; const g = [];
    for (const c of this.map.values()) { if (s.t - c.t > 0.16 || c.p[2] < lo || c.p[2] > hi || Math.hypot(c.p[0] - e[0], c.p[1] - e[1]) > 9) continue; const near = g.filter(b => c.p[0] > b.x0 - 0.6 && c.p[0] < b.x1 + 0.6 && c.p[1] > b.y0 - 0.6 && c.p[1] < b.y1 + 0.6); const m = { x0: c.p[0], x1: c.p[0], y0: c.p[1], y1: c.p[1], sx: c.p[0], sy: c.p[1], n: 1 }; for (const b of near) { m.x0 = Math.min(m.x0, b.x0); m.x1 = Math.max(m.x1, b.x1); m.y0 = Math.min(m.y0, b.y0); m.y1 = Math.max(m.y1, b.y1); m.sx += b.sx; m.sy += b.sy; m.n += b.n; g.splice(g.indexOf(b), 1); } g.push(m); }
    const old = this.tracks || []; this.tracks = [];
    for (const b of g) {
      if (b.x1 - b.x0 > 1.3 || b.y1 - b.y0 > 1.3) continue; const x = b.sx / b.n, y = b.sy / b.n; let o = null, od = 1.1; for (const k of old) { const dt = s.t - k.t, d = Math.hypot(x - k.x - k.vx * dt, y - k.y - k.vy * dt); if (d < od) { od = d; o = k; } }
      if (!o) { this.tracks.push({ x, y, vx: 0, vy: 0, t: s.t, h: [[s.t, x, y]] }); continue; } old.splice(old.indexOf(o), 1); const h = o.h.concat([[s.t, x, y]]).slice(-6), a = h[0], dt = s.t - a[0], vx = (x - a[1]) / dt, vy = (y - a[2]) / dt, sp = Math.hypot(vx, vy);
      let ok = h.length >= 4 && sp > 0.5 && sp < 6; if (ok) for (let i = 1; i < h.length; i++) if ((h[i][1] - h[i - 1][1]) * vx + (h[i][2] - h[i - 1][2]) * vy < 0.25 * sp * sp * (h[i][0] - h[i - 1][0])) ok = false; // it has to keep going the same way
      this.tracks.push({ x, y, vx, vy, t: s.t, h, moving: ok, seen: ok ? s.t : o.seen });
    }
    for (const k of old) if (k.moving && s.t - k.t < 1.5) this.tracks.push(k); // out of sight for a moment
  }
  /* The wanted speed, or the closest one that keeps clear of moving things over the next 3 seconds. */
  dodge(x, y, free, R) {
    const s = this.s, e = s.estP, mv = (this.tracks || []).filter(k => k.moving).map(k => ({ x: k.x + k.vx * (s.t - k.t) - e[0], y: k.y + k.vy * (s.t - k.t) - e[1], vx: k.vx, vy: k.vy })).filter(k => Math.hypot(k.x, k.y) < 8); this.movers = mv.length; if (!mv.length) { this.dv = null; return [x, y]; }
    const need = R + 0.45, miss = (vx, vy) => { let m = 9; for (const k of mv) { const px = k.x, py = k.y, rx = k.vx - vx, ry = k.vy - vy, t = clamp(-(px * rx + py * ry) / (rx * rx + ry * ry + 1e-6), 0, 3); m = Math.min(m, Math.hypot(px + rx * t, py + ry * t)); } return m; };
    if (miss(x, y) >= need) { this.dv = null; return [x, y]; }
    let best = [x, y], bc = Infinity; for (const q of [0, 0.8, 1.6, 2.6, 3.5]) for (let i = 0; i < (q ? 20 : 1); i++) { const a = i * Math.PI / 10, vx = Math.cos(a) * q, vy = Math.sin(a) * q, f = q ? this.sees(a) ? free(a) : Math.min(free(a), this.known(a, 2.8)) : 9; let c = Math.hypot(vx - x, vy - y) + 7 * Math.max(0, need - miss(vx, vy)) + (q ? 6 * Math.max(0, 1 - f / (q * q / 6 + q * 0.5)) : 0) + (q && !this.sees(a) ? 0.3 * q : 0); if (this.dv) c += 0.5 * Math.hypot(vx - this.dv[0], vy - this.dv[1]); if (c < bc) { bc = c; best = [vx, vy]; } }
    this.dv = best; this.active = true; return best;
  }
  /* want: wanted ground speed [vx, vy]. goal: [x, y] from here to the target, or null for a pilot. vz: climb rate. Returns a safe speed. */
  plan(want, to, vz, auto) {
    const s = this.s, e = s.estP, R = this.R + (s.drone.tune.margin == null ? 0.4 : s.drone.tune.margin), lo = e[2] - 0.5 + Math.min(0, vz) * 0.7, hi = e[2] + 0.5 + Math.max(0, vz) * 0.7, obs = []; let near = Infinity, nx = 0, ny = 0;
    for (const c of this.map.values()) { if (c.n < 3 || c.p[2] < lo || c.p[2] > hi) continue; const x = c.p[0] - e[0], y = c.p[1] - e[1], r = Math.hypot(x, y); if (r > 22) continue; obs.push([x, y, r]); if (r < near) { near = r; nx = x / (r || 1); ny = y / (r || 1); } }
    this.near = near; const v = Math.hypot(want[0], want[1]), goal = to ? Math.hypot(to[0], to[1]) : Infinity;
    const push = (near < R ? 1.6 * (R - near) + 0.15 : 0); this.active = false;
    const free = a => { const ux = Math.cos(a), uy = Math.sin(a); let f = 9; for (const [x, y, r] of obs) { const al = x * ux + y * uy; if (al <= 0) continue; const pe = Math.abs(x * uy - y * ux), rr = Math.min(R, Math.max(0.3, r - 0.05)); if (pe < rr) { const d = al - Math.sqrt(rr * rr - pe * pe); if (d < f) f = Math.max(0, d); } } return f; };
    this.track(lo, hi); const done = (x, y) => this.dodge(x, y, free, R);
    if (v < 0.05) { this.side = 0; this.lastDir = null; if (push) this.active = true; return push ? done(-nx * push, -ny * push) : done(want[0], want[1]); }
    let th = Math.atan2(want[1], want[0]), look = Math.min(5, goal + 0.2);
    if (auto && goal > 1.2 && goal < 1e6) { // plan a way round, then steer for a point a little along it
      if (s.t - (this.pt || -9) > 0.3) { this.pt = s.t; this.path = free(th) >= Math.min(goal, 12) ? null : this.route(obs, R, to[0], to[1]).map(p => [p[0] + e[0], p[1] + e[1]]); }
      if (this.path && this.path.length) { let g = null, gl = 0; for (const p of this.path) { const x = p[0] - e[0], y = p[1] - e[1], l = Math.hypot(x, y); if (l > 4) break; if (l < 0.5) { g = g || p; continue; } if (g && free(Math.atan2(y, x)) < l - 0.1 && gl > 0.7) break; g = p; gl = l; } if (g) { const x = g[0] - e[0], y = g[1] - e[1]; if (Math.hypot(x, y) > 0.2) { this.active = Math.abs(wrap(Math.atan2(y, x) - th)) > 0.2; th = Math.atan2(y, x); look = Math.min(look, Math.max(0.8, Math.hypot(x, y))); } } }
    } else this.path = null;
    const ahead = free(th); let best = th, bf = ahead; if (ahead >= look) { this.open = (this.open || 0) + 1; if (this.open > 40) this.side = 0; } else this.open = 0;
    if (ahead < look) {
      let bc = Infinity; for (let i = 0; i <= 34; i++) { const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 17, f = free(th + off); let c = Math.abs(off) + 3.2 * (1 - Math.min(1, f / look)); if (this.lastDir != null) c += 0.35 * Math.abs(wrap(th + off - this.lastDir)); if (this.side && Math.abs(off) > 0.1 && Math.sign(off) !== this.side) c += 1.8; if (auto && !this.sees(th + off)) c += 0.25; if (c < bc) { bc = c; best = th + off; bf = f; } }
      const d = wrap(best - th); if (!this.side && Math.abs(d) > 0.15) this.side = Math.sign(d); this.active = true;
    }
    this.lastDir = best; let cap = Math.sqrt(2 * (this.flat ? 1.5 : 2) * Math.max(0, bf - 0.1)); if (auto) { cap = Math.min(cap, Math.max(1.2, Math.sqrt(2 * (this.flat ? 1.1 : 2) * Math.max(0, this.range - R - 0.5)))); if (!this.sees(best)) cap = Math.min(cap, s.nav && s.nav.look ? Math.min(near < 5 ? 2 : 3.5, 1.4 * this.known(best, 2.8)) : 1); } else cap = Math.min(cap, Math.max(1.2, Math.sqrt(2 * (this.flat ? 1.6 : 3.5) * Math.max(0, this.range - R - 0.3)))); if (near < R + 0.8) cap = Math.min(cap, Math.max(0.6, 0.8 + 2.2 * (near - R)));
    const sp = Math.min(v, cap); if (sp < v * 0.8) this.active = this.active || obs.length > 0; this.dir = best; return done(Math.cos(best) * sp - nx * push, Math.sin(best) * sp - ny * push);
  }
}

const api = { Avoider, DroneSim, V, Q, ocv, clamp, wrap, gauss };
g.Flight = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
