/* Things you can put in the world: how they look, how they collide, how they move.
   World axes: z up. Needs window.THREE only for the looks. */
(function (g) {
const rad = d => d * Math.PI / 180;
const box = (x, y, z, pos, rot) => ({ k: 'box', s: [x, y, z], pos: pos || [0, 0, z / 2], rot });
const cyl = (r, h, pos, rot) => ({ k: 'cyl', r, h, pos: pos || [0, 0, h / 2], rot });
const ball = (r, pos) => ({ k: 'ball', r, pos });
const SHIRTS = ['#b8352c', '#2f5d9b', '#e0b12e', '#e8e6df', '#3d7a4c', '#26282c', '#d9662b', '#7d4a86', '#6aa7c4', '#8a8f94'], PANTS = ['#2b3446', '#3c3a36', '#6b5d49', '#1f2023', '#50606e'], SKIN = ['#f0c6a4', '#d9a077', '#a86f48', '#7a4a2e', '#51301f'], HAIR = ['#22180f', '#4a3018', '#0f0f10', '#8a6a3a', '#777777'], CARS = ['#a92a24', '#d8dbdd', '#23272b', '#2f5f93', '#8f969b', '#d6a021', '#37614a'];
const pick = (a, r) => a[Math.floor((r || Math.random)() * a.length) % a.length];

const TYPES = {
  person: { name: 'Person', group: 'Living', move: true, props: { pose: 'stand', path: 'none', speed: 1.3, reach: 5, shirt: '#b8352c', pants: '#2b3446', skin: '#a86f48', hair: '#22180f' },
    col: o => o.props.pose === 'lie' ? [box(1.75, 0.45, 0.28)] : o.props.pose === 'sit' ? [box(0.75, 0.45, 0.9)] : [cyl(0.24, 1.75)] },
  dog: { name: 'Dog', group: 'Living', move: true, props: { path: 'none', speed: 1.8, reach: 5, coat: '#8a5a33' }, col: () => [box(0.85, 0.26, 0.6)] },
  tree: { name: 'Tree', group: 'Nature', props: { kind: 'leafy', leaf: '#4c7a37' }, col: o => o.props.kind === 'pine' ? [cyl(0.16, 1.4), cyl(1.1, 2.2, [0, 0, 2.2]), cyl(0.6, 2.4, [0, 0, 4.4])] : [cyl(0.18, 2.4), ball(1.5, [0, 0, 3.5]), ball(1.0, [0.8, 0.5, 2.9]), ball(1.0, [-0.7, -0.5, 3.0])] },
  hill: { name: 'Hill', group: 'Nature', props: { color: '#5f7f45' }, col: () => [{ k: 'dome', r: 8, h: 2.2 }] },
  building: { name: 'Building', group: 'Structures', props: { color: '#b9a48c', w: 8, d: 6, floors: 2 }, col: o => [box(o.props.w, o.props.d, Math.round(o.props.floors) * 3 + 0.3)] },
  wall: { name: 'Wall', group: 'Structures', props: { color: '#a7a29a' }, col: () => [box(4, 0.2, 2.2)] },
  pole: { name: 'Lamp post', group: 'Structures', props: { on: true }, col: () => [cyl(0.07, 5), box(1.1, 0.1, 0.1, [0.5, 0, 4.95])] },
  gate: { name: 'Race gate', group: 'Structures', props: { color: '#e4572e' }, col: () => [box(0.12, 0.2, 2.0, [0, 0.95, 1]), box(0.12, 0.2, 2.0, [0, -0.95, 1]), box(0.12, 2.1, 0.2, [0, 0, 2.1])] },
  ramp: { name: 'Ramp', group: 'Structures', props: { color: '#8c8377' }, col: () => [{ k: 'wedge', s: [3, 2, 1.2] }] },
  car: { name: 'Car', group: 'Vehicles', move: true, props: { path: 'none', speed: 5, reach: 15, color: '#2f5f93' }, col: () => [box(4.2, 1.75, 0.75, [0, 0, 0.62]), box(2.2, 1.5, 0.55, [-0.2, 0, 1.22])] },
  crate: { name: 'Crate', group: 'Loose objects', mass: 4, props: { grams: 4000, color: '#a57a48' }, col: () => [box(0.6, 0.6, 0.6)] },
  barrel: { name: 'Barrel', group: 'Loose objects', props: { grams: 9000, color: '#2f6f8f' }, mass: 9, col: () => [cyl(0.29, 0.88)] },
  ball: { name: 'Ball', group: 'Loose objects', props: { grams: 430, color: '#e8e6df' }, mass: 0.43, col: () => [ball(0.11, [0, 0, 0.11])] },
  carton: { name: 'Light carton', group: 'Loose objects', props: { grams: 60, color: '#c69c6d' }, mass: 0.06, col: () => [box(0.3, 0.22, 0.2)] },
  fan: { name: 'Wind machine', group: 'Effects', props: { wind: 9, reach: 12 }, col: () => [box(0.6, 1.8, 2.1)] },
  pad: { name: 'Start pad', group: 'Effects', only: true, props: {}, col: () => [cyl(0.6, 0.03)] },
};
let n = 1;
function make(type, pos, over) { const t = TYPES[type]; return { id: 'o' + Date.now().toString(36) + (n++).toString(36), type, name: t.name, pos: pos || [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], props: Object.assign({}, t.props, over) }; }
function randomise(o, r) {
  r = r || Math.random; const p = o.props;
  if (o.type === 'person') { p.shirt = pick(SHIRTS, r); p.pants = pick(PANTS, r); p.skin = pick(SKIN, r); p.hair = pick(HAIR, r); }
  if (o.type === 'car') p.color = pick(CARS, r); if (o.type === 'dog') p.coat = pick(['#8a5a33', '#2a2420', '#d8c3a0', '#b98a55', '#e9e4da'], r);
  if (o.type === 'tree') p.leaf = pick(['#4c7a37', '#5f8a3a', '#3a6636', '#87933f', '#b8772f'], r); if (o.type === 'building') p.color = pick(['#b9a48c', '#a85c45', '#d2cdc2', '#7f8a90', '#c9b26a'], r);
  return o;
}

/* Where a moving thing is after t seconds. */
function pose(o, t) {
  const p = o.props, yaw0 = rad(o.rot[2]); if (!TYPES[o.type].move || !p.path || p.path === 'none' || !(p.speed > 0)) return { pos: o.pos, yaw: yaw0, moving: false };
  const R = Math.max(0.5, p.reach);
  if (p.path === 'block') { // round a square, starting along the way it faces and turning left, with rounded corners
    const c = Math.min(5, R / 4), l = R - 2 * c, q = c * Math.PI / 2, d = (p.speed * t) % (4 * (l + q)), n = Math.floor(d / (l + q)), e = d - n * (l + q); let x, y, h; if (e < l) { x = c + e; y = 0; h = 0; } else { h = (e - l) / c; x = R - c + c * Math.sin(h); y = c - c * Math.cos(h); }
    for (let i = 0; i < n; i++) [x, y] = [R - y, x]; const C = Math.cos(yaw0), S = Math.sin(yaw0); return { pos: [o.pos[0] + x * C - y * S, o.pos[1] + x * S + y * C, o.pos[2]], yaw: yaw0 + n * Math.PI / 2 + h, moving: true };
  }
  if (p.path === 'circle') { const a = p.speed * t / R; return { pos: [o.pos[0] + R * (Math.cos(yaw0 + a) - Math.cos(yaw0)), o.pos[1] + R * (Math.sin(yaw0 + a) - Math.sin(yaw0)), o.pos[2]], yaw: yaw0 + a + Math.PI / 2, moving: true }; }
  const T = 2 * R / p.speed, k = (t % T) / T, f = k < 0.5 ? k * 2 : 2 - k * 2; return { pos: [o.pos[0] + Math.cos(yaw0) * R * f, o.pos[1] + Math.sin(yaw0) * R * f, o.pos[2]], yaw: k < 0.5 ? yaw0 : yaw0 + Math.PI, moving: true };
}
/* Wind from wind machines, as a widening jet. */
function fanWind(objs, p) {
  const w = [0, 0, 0];
  for (const o of objs) { if (o.type !== 'fan') continue; const a = rad(o.rot[2]), dx = p[0] - o.pos[0], dy = p[1] - o.pos[1], f = dx * Math.cos(a) + dy * Math.sin(a), s = -dx * Math.sin(a) + dy * Math.cos(a), z = p[2] - o.pos[2] - 1.1 * o.scale[2]; if (f < 0 || f > o.props.reach * 1.5) continue; const r = 0.75 * o.scale[1] + 0.12 * f, q = (s * s + z * z) / (r * r); if (q > 4) continue; const u = o.props.wind * Math.exp(-q) * Math.min(1, 0.75 * o.scale[1] * 2.4 / r) * Math.min(1, Math.max(0, (o.props.reach * 1.5 - f) / (o.props.reach * 0.5))); w[0] += u * Math.cos(a); w[1] += u * Math.sin(a); }
  return w;
}
/* Rapier shapes for one object. */
function colliders(R, o) {
  const [sx, sy, sz] = o.scale, sr = Math.max(sx, sy), out = [];
  for (const c of TYPES[o.type].col(o)) {
    let d; const q = c.pos || [0, 0, 0];
    if (c.k === 'box') d = R.ColliderDesc.cuboid(c.s[0] * sx / 2, c.s[1] * sy / 2, c.s[2] * sz / 2);
    else if (c.k === 'ball') d = R.ColliderDesc.ball(c.r * Math.max(sr, sz));
    else if (c.k === 'cyl') d = R.ColliderDesc.cylinder(c.h * sz / 2, c.r * sr).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
    else if (c.k === 'wedge') { const [a, b, h] = [c.s[0] * sx / 2, c.s[1] * sy / 2, c.s[2] * sz]; d = R.ColliderDesc.convexHull(new Float32Array([-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0, a, -b, h, a, b, h])); }
    else if (c.k === 'dome') { const pts = []; for (let i = 0; i <= 5; i++) for (let j = 0; j < 20; j++) { const e = i / 5 * Math.PI / 2, a = j / 20 * 2 * Math.PI; pts.push(c.r * sx * Math.cos(e) * Math.cos(a), c.r * sy * Math.cos(e) * Math.sin(a), c.h * sz * Math.sin(e)); } d = R.ColliderDesc.convexHull(new Float32Array(pts)); }
    if (d) out.push(d.setTranslation(q[0] * sx, q[1] * sy, q[2] * sz));
  }
  return out;
}

/* ---------- looks ---------- */
const mats = new Map();
function mat(color, o) { const k = color + JSON.stringify(o || 0); if (!mats.has(k)) { const { look, ...q } = o || {}; mats.set(k, g.Real.dress(new g.THREE[q.clearcoat ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial'](Object.assign({ color, roughness: 0.85, metalness: 0 }, q)), Object.assign(q.metalness > 0.25 ? { kind: 'metal', size: 0.5, bump: 0.1, rough: 0.4, tint: 0.06, rim: 0.2 } : { kind: 'stone', size: 0.7, bump: 0.25, rough: 0.3, tint: 0.14, rim: 0.12 }, look))); } return mats.get(k); }
const geos = new Map(); function geo(k, f) { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); }
const G = {
  box: (x, y, z) => geo(`b${x},${y},${z}`, () => new g.THREE.BoxGeometry(x, y, z)),
  cyl: (r1, r2, h, s) => geo(`c${r1},${r2},${h},${s}`, () => new g.THREE.CylinderGeometry(r1, r2, h, s || 14).rotateX(Math.PI / 2)),
  ball: (r, d) => geo(`s${r},${d}`, () => d ? new g.THREE.IcosahedronGeometry(r, d - 1) : new g.THREE.SphereGeometry(r, 16, 12)),
  cap: (r, l) => geo(`p${r},${l}`, () => new g.THREE.CapsuleGeometry(r, l, 4, 10).rotateX(Math.PI / 2)),
};
function mesh(gm, m, pos, rot) { const x = new g.THREE.Mesh(gm, m); if (pos) x.position.set(...pos); if (rot) x.rotation.set(...rot); x.castShadow = x.receiveShadow = true; return x; }
function group(...c) { const x = new g.THREE.Group(); c.flat(9).forEach(k => k && x.add(k)); return x; }
function limb(r, l, m, pos) { const j = new g.THREE.Group(); j.position.set(...pos); j.add(mesh(G.cap(r, l - 2 * r), m, [0, 0, -l / 2])); return j; }

const LOOK = {
  person(p) {
    const cl = { kind: 'cloth', size: 0.12, bump: 0.35, rough: 0.2, tint: 0.2, rim: 0.2 }, s = mat(p.shirt, { look: cl }), t = mat(p.pants, { look: cl }), k = mat(p.skin, { roughness: 0.55, look: { kind: 'grain', size: 0.06, bump: 0.1, tint: 0.04, sss: 0.7, thick: 0.12, rim: 0.2 } }), h = mat(p.hair, { roughness: 0.6, look: { kind: 'bark', size: 0.12, bump: 0.5, rim: 0.2 } }), shoe = mat('#26211d');
    const leg = y => { const j = limb(0.085, 0.46, t, [0, y, 0.90]), n = limb(0.07, 0.46, t, [0, 0, -0.43]); n.add(mesh(G.box(0.25, 0.10, 0.08), shoe, [0.05, 0, -0.44])); j.add(n); j.userData.knee = n; return j; };
    const arm = y => { const j = limb(0.055, 0.32, s, [0, y, 1.42]), e = limb(0.045, 0.30, k, [0, 0, -0.29]); e.add(mesh(G.ball(0.05), k, [0, 0, -0.31])); j.add(e); j.userData.elbow = e; return j; };
    const lL = leg(0.1), lR = leg(-0.1), aL = arm(0.24), aR = arm(-0.24), torso = mesh(G.cap(0.155, 0.28), s, [0, 0, 1.19]); torso.scale.set(0.82, 1.2, 1);
    const hips = mesh(G.cap(0.135, 0.04), t, [0, 0, 0.93]); hips.scale.set(0.9, 1.15, 1);
    const head = mesh(G.ball(0.115), k, [0.01, 0, 1.63]); head.scale.set(1, 0.88, 1.15); const hair = mesh(G.ball(0.122), h, [-0.018, 0, 1.665]); hair.scale.set(1, 0.92, 1.02);
    const body = group(lL, lR, aL, aR, torso, hips, mesh(G.cyl(0.05, 0.055, 0.12), k, [0, 0, 1.49]), head, hair), r = group(body); r.userData.rig = { body, lL, lR, aL, aR }; personPose(r, p.pose, 0, false); return r;
  },
  dog(p) {
    const c = mat(p.coat, { look: { kind: 'bark', size: 0.16, bump: 0.45, rim: 0.3 } }), leg = (x, y) => limb(0.035, 0.32, c, [x, y, 0.33]), L = [leg(0.24, 0.08), leg(0.24, -0.08), leg(-0.24, 0.08), leg(-0.24, -0.08)];
    const b = mesh(G.cap(0.13, 0.38), c, [0, 0, 0.42], [0, Math.PI / 2, 0]), h = mesh(G.ball(0.10), c, [0.40, 0, 0.60]), n = mesh(G.box(0.13, 0.08, 0.07), c, [0.50, 0, 0.57]), ne = mesh(G.cap(0.07, 0.14), c, [0.32, 0, 0.51], [0, 0.7, 0]);
    const tail = mesh(G.cap(0.025, 0.22), c, [-0.40, 0, 0.52], [0, -0.8, 0]), e = [0.055, -0.055].map(y => mesh(G.box(0.03, 0.05, 0.09), mat('#3a2a1c'), [0.38, y * 1.3, 0.70])); const r = group(L, b, h, n, ne, tail, e, mesh(G.ball(0.022), mat('#141414'), [0.57, 0, 0.59])); r.userData.legs = L; return r;
  },
  car(p) {
    const c = mat(p.color, { roughness: 0.45, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, look: { kind: 'grain', size: 0.4, bump: 0.02, rough: 0.2, tint: 0.03, rim: 0.2 } }), gl = mat('#1b262e', { roughness: 0.06, metalness: 0.2, look: { bump: 0, rough: 0, rim: 0.3 } }), w = mat('#18191b'), rim = mat('#b4b8bb', { metalness: 0.6, roughness: 0.4 });
    const wheels = [[1.3, 0.78], [1.3, -0.78], [-1.3, 0.78], [-1.3, -0.78]].map(([x, y]) => group(mesh(G.cyl(0.33, 0.33, 0.2, 18), w, [x, y, 0.33], [Math.PI / 2, 0, 0]), mesh(G.cyl(0.18, 0.18, 0.215, 10), rim, [x, y, 0.33], [Math.PI / 2, 0, 0])));
    const cab = mesh(geo('cab', () => { const q = new g.THREE.BoxGeometry(2.3, 1.55, 0.6), a = q.attributes.position; for (let i = 0; i < a.count; i++) if (a.getZ(i) > 0) { a.setX(i, a.getX(i) * 0.68); a.setY(i, a.getY(i) * 0.86); } q.computeVertexNormals(); return q; }), gl, [-0.25, 0, 1.19]);
    return group(mesh(G.box(4.2, 1.75, 0.42), c, [0, 0, 0.62]), mesh(G.box(3.9, 1.65, 0.16), c, [-0.05, 0, 0.88]), cab, mesh(G.box(1.5, 1.32, 0.05), c, [-0.25, 0, 1.50]), wheels, [0.6, -0.6].map(y => mesh(G.box(0.04, 0.32, 0.13), mat('#fff6d8', { emissive: '#fff1c4', emissiveIntensity: 0.6 }), [2.1, y, 0.70])), [0.6, -0.6].map(y => mesh(G.box(0.04, 0.32, 0.12), mat('#7c1512', { emissive: '#a01b15', emissiveIntensity: 0.5 }), [-2.1, y, 0.72])));
  },
  tree(p) {
    const l = mat(p.leaf, { look: { kind: 'leaf', size: 1.6, bump: 0.9, tint: 0.7, sss: 0.8, thick: 1.6, rim: 0.1 } }), t = mat('#5e4632');
    if (p.kind === 'pine') return group(mesh(G.cyl(0.10, 0.18, 1.6, 8), t, [0, 0, 0.8]), [[1.35, 2.0, 2.1], [1.05, 1.8, 3.2], [0.7, 1.7, 4.4]].map(([r, h, z]) => mesh(G.cyl(0.02, r, h, 9), l, [0, 0, z])));
    return group(mesh(G.cyl(0.13, 0.20, 2.6, 8), t, [0, 0, 1.3]), [[1.5, 0, 0, 3.5], [1.0, 0.8, 0.5, 2.9], [1.0, -0.7, -0.5, 3.0], [0.9, 0.1, -0.7, 4.2]].map(([r, x, y, z], i) => { const m = mesh(G.ball(r, 2), l, [x, y, z]); m.rotation.set(i, i * 2, 0); return m; }));
  },
  hill: p => { const m = mesh(geo('hill', () => new g.THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2)), mat(p.color)); m.scale.set(8, 8, 2.2); return group(m); },
  building(p) {
    const n = Math.round(p.floors), H = n * 3, r = group(mesh(G.box(p.w, p.d, H), mat(p.color), [0, 0, H / 2]), mesh(G.box(p.w + 0.3, p.d + 0.3, 0.3), mat('#5d5650'), [0, 0, H + 0.15])), gl = mat('#35454f', { roughness: 0.2, metalness: 0.3 }), fr = mat('#ece7de');
    const nx = Math.max(1, Math.floor(p.w / 2)), ny = Math.max(1, Math.floor(p.d / 2));
    for (let f = 0; f < n; f++) for (const s of [-1, 1]) {
      for (let i = 0; i < nx; i++) { const x = (i + 0.5) * p.w / nx - p.w / 2; if (f === 0 && s < 0 && i === Math.floor(nx / 2)) { r.add(mesh(G.box(1.0, 0.1, 2.1), mat('#5a3b28'), [x, s * p.d / 2, 1.05])); continue; } r.add(mesh(G.box(1.1, 0.06, 1.3), fr, [x, s * p.d / 2, f * 3 + 1.7]), mesh(G.box(0.94, 0.1, 1.14), gl, [x, s * p.d / 2, f * 3 + 1.7])); }
      for (let i = 0; i < ny; i++) { const y = (i + 0.5) * p.d / ny - p.d / 2; r.add(mesh(G.box(0.06, 1.1, 1.3), fr, [s * p.w / 2, y, f * 3 + 1.7]), mesh(G.box(0.1, 0.94, 1.14), gl, [s * p.w / 2, y, f * 3 + 1.7])); }
    }
    return r;
  },
  wall: p => group(mesh(G.box(4, 0.2, 2.1), mat(p.color), [0, 0, 1.05]), mesh(G.box(4.08, 0.3, 0.1), mat('#77726b'), [0, 0, 2.15])),
  pole(p) { const m = mat('#4d5256', { metalness: 0.5, roughness: 0.5 }), r = group(mesh(G.cyl(0.05, 0.08, 5, 10), m, [0, 0, 2.5]), mesh(G.box(1.1, 0.07, 0.07), m, [0.5, 0, 4.95]), mesh(G.box(0.45, 0.2, 0.08), p.on ? mat('#fff0c8', { emissive: '#ffdf9a', emissiveIntensity: 1.6 }) : mat('#999'), [0.95, 0, 4.88])); if (p.on) { const l = new g.THREE.SpotLight('#ffdca0', 0, 16, 1.05, 0.6, 1.4); l.position.set(0.95, 0, 4.8); l.target.position.set(0.95, 0, 0); r.add(l, l.target); r.userData.lamp = l; } return r; },
  gate: p => { const m = mat(p.color), w = mat('#f4f1ea'); return group([-1, 1].map(s => [mesh(G.box(0.12, 0.2, 2.0), m, [0, s * 0.95, 1.0]), mesh(G.box(0.125, 0.205, 0.35), w, [0, s * 0.95, 0.9])]), mesh(G.box(0.12, 2.1, 0.2), m, [0, 0, 2.1]), mesh(G.box(0.125, 0.5, 0.205), w, [0, 0, 2.1]), [-1, 1].map(s => mesh(G.box(0.6, 0.3, 0.06), mat('#333'), [0, s * 0.95, 0.03]))); },
  ramp: p => group(mesh(geo('wedge', () => { const s = new g.THREE.Shape([[-1.5, 0], [1.5, 0], [1.5, 1.2]].map(a => new g.THREE.Vector2(...a))); return new g.THREE.ExtrudeGeometry(s, { depth: 2, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 1, 0); }), mat(p.color))),
  crate: p => { const wd = { kind: 'bark', size: 0.5, bump: 0.3, tint: 0.3 }, d = mat('#6d4d2b', { look: wd }); return group(mesh(G.box(0.56, 0.56, 0.56), mat(p.color, { look: wd }), [0, 0, 0.3]), [-1, 1].flatMap(a => [-1, 1].flatMap(b => [mesh(G.box(0.07, 0.07, 0.6), d, [a * 0.265, b * 0.265, 0.3]), mesh(G.box(0.6, 0.07, 0.07), d, [0, a * 0.265, 0.3 + b * 0.265]), mesh(G.box(0.07, 0.6, 0.07), d, [a * 0.265, 0, 0.3 + b * 0.265])]))); },
  barrel: p => { const m = mat(p.color, { metalness: 0.3, roughness: 0.5 }); return group(mesh(G.cyl(0.28, 0.28, 0.88, 20), m, [0, 0, 0.44]), [0.03, 0.3, 0.58, 0.85].map(z => mesh(G.cyl(0.295, 0.295, 0.04, 20), m, [0, 0, z]))); },
  ball: p => group(mesh(G.ball(0.11), mat(p.color), [0, 0, 0.11]), mesh(G.cyl(0.111, 0.111, 0.02, 16), mat('#26282c'), [0, 0, 0.11])),
  carton: p => group(mesh(G.box(0.3, 0.22, 0.2), mat(p.color), [0, 0, 0.1]), mesh(G.box(0.302, 0.05, 0.202), mat('#e4d3b0'), [0, 0, 0.1])),
  fan() { const m = mat('#d2912a'), d = mat('#2b2f33'), hub = group([0, 1, 2, 3].map(i => { const b = mesh(G.box(0.04, 0.2, 0.75), mat('#b9bec2'), [0, 0, 0]); b.geometry = geo('blade', () => new g.THREE.BoxGeometry(0.03, 0.22, 0.72).translate(0, 0, 0.42)); b.rotation.set(i * Math.PI / 2, 0, 0); return b; }), mesh(G.cyl(0.12, 0.12, 0.2), d, [0, 0, 0], [0, Math.PI / 2, 0])); hub.position.set(0.05, 0, 1.15); const ring = mesh(geo('ring', () => new g.THREE.TorusGeometry(0.86, 0.06, 8, 32).rotateY(Math.PI / 2)), m, [0.05, 0, 1.15]), ring2 = mesh(ring.geometry, m, [-0.25, 0, 1.15]); const r = group(hub, ring, ring2, mesh(G.box(0.7, 1.5, 0.1), d, [-0.1, 0, 0.05]), mesh(G.box(0.12, 0.12, 0.4), d, [-0.1, 0.5, 0.25]), mesh(G.box(0.12, 0.12, 0.4), d, [-0.1, -0.5, 0.25]), mesh(G.box(0.35, 0.3, 0.3), d, [-0.25, 0, 1.15])); r.userData.hub = hub; return r; },
  pad: () => group(mesh(G.cyl(0.6, 0.6, 0.03, 32), mat('#33383d'), [0, 0, 0.015]), mesh(geo('padr', () => new g.THREE.RingGeometry(0.47, 0.53, 40)), mat('#f0b429'), [0, 0, 0.032]), mesh(G.box(0.08, 0.42, 0.004), mat('#f0b429'), [-0.13, 0, 0.032]), mesh(G.box(0.08, 0.42, 0.004), mat('#f0b429'), [0.13, 0, 0.032]), mesh(G.box(0.2, 0.08, 0.004), mat('#f0b429'), [0, 0, 0.032])),
};
function personPose(r, kind, t, moving, speed) {
  const k = r.userData.rig; if (!k) return; const { body, lL, lR, aL, aR } = k, set = (j, a, b) => { j.rotation.set(0, a, 0); const c = j.userData.knee || j.userData.elbow; c.rotation.set(0, b, 0); };
  body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); aL.rotation.x = aR.rotation.x = 0;
  if (kind === 'lie' && !moving) { body.rotation.y = -Math.PI / 2; body.position.set(0.85, 0, 0.14); set(lL, 0.08, 0); set(lR, 0, 0.1); set(aL, 0, 0); set(aR, 0, 0); aL.rotation.x = 0.5; aR.rotation.x = -0.7; return; }
  if (kind === 'sit' && !moving) { body.position.set(-0.2, 0, -0.77); set(lL, -1.25, 1.05); set(lR, -1.3, 1.2); set(aL, -0.6, -0.4); set(aR, -0.6, -0.4); return; }
  if (moving) { const a = Math.sin(t * (speed || 1.3) * 3.6), A = 0.45 + 0.08 * (speed || 1.3); set(lL, -a * A, Math.max(0, -Math.cos(t * (speed || 1.3) * 3.6)) * 0.7); set(lR, a * A, Math.max(0, Math.cos(t * (speed || 1.3) * 3.6)) * 0.7); set(aL, a * A * 0.8, -0.35); set(aR, -a * A * 0.8, -0.35); body.position.z = -0.02; return; }
  set(lL, 0, 0); set(lR, 0, 0); set(aL, 0.04, -0.12); set(aR, 0.04, -0.12); aL.rotation.x = 0.1; aR.rotation.x = -0.1;
  if (kind === 'wave') { const w = Math.sin(t * 7) * 0.3; aR.rotation.set(-2.7 + w, 0, 0); aL.rotation.set(2.7 - w, 0, 0); }
}
function build(o) { const r = LOOK[o.type](o.props); r.name = o.name; return r; }
function animate(r, o, t, st) {
  if (o.type === 'person') personPose(r, o.props.pose, t, st.moving, o.props.speed);
  if (r.userData.legs) r.userData.legs.forEach((l, i) => { l.rotation.y = st.moving ? Math.sin(t * 9 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : 0; });
  if (r.userData.hub) r.userData.hub.rotation.x = t * 22;
}
const api = { TYPES, make, randomise, pose, fanWind, colliders, build, animate, personPose, mat, G, mesh, group, SHIRTS, pick, rad };
g.World = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
