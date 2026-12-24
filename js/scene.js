/* The 3D stage: renderer, sky, light, ground, drone model and the big worlds. */
(function (g) {
const W = g.World, P = g.Parts, rad = W.rad;
const GROUND = { grass: ['#6f8a4b', '#5d7a3e', '#83985a'], concrete: ['#9b9a95', '#8b8a86', '#a9a8a2'], sand: ['#c9ae7f', '#bb9f70', '#d6bd92'], snow: ['#e6ebee', '#d6dee3', '#f3f6f7'], dirt: ['#a08e6c', '#968463', '#a79573'], forest: ['#4f5a33', '#434d2b', '#5a5a36'] };
function groundTexture(kind, n) {
  const T = g.THREE, c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), k = GROUND[kind] || GROUND.grass; x.fillStyle = k[0]; x.fillRect(0, 0, 512, 512); let m = 3; const r = () => { let t = m += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let i = 0; i < 5200; i++) { x.globalAlpha = 0.10 + r() * 0.22; x.fillStyle = k[1 + (r() * 2 | 0)]; const d = 1 + r() * (i < 160 ? 46 : 7); x.beginPath(); const a = r() * 512, b = r() * 512; for (const dx of [0, a < 60 ? 512 : a > 452 ? -512 : 0]) for (const dy of [0, b < 60 ? 512 : b > 452 ? -512 : 0]) { x.closePath(); x.moveTo(a + dx, b + dy); x.ellipse(a + dx, b + dy, d, d * 0.8, 0, 0, 7); } x.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(n, n); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
class Sky { // sky dome, sun, ambient light and fog, from the hour of day
  constructor(scene, shadow) {
    const T = g.THREE; this.scene = scene; this.uni = { top: { value: new T.Color() }, low: { value: new T.Color() }, sun: { value: new T.Vector3(0, 0, 1) }, glow: { value: new T.Color() } };
    this.dome = new T.Mesh(new T.SphereGeometry(900, 24, 16), new T.ShaderMaterial({ uniforms: this.uni, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 top,low,sun,glow;varying vec3 d;void main(){vec3 n=normalize(d);float h=clamp(n.z,0.,1.);vec3 c=mix(low,top,pow(h,.55));float s=max(dot(n,sun),0.);c+=glow*(pow(s,8.)*.25+pow(s,400.)*2.);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.sun = new T.DirectionalLight('#fff', 3); this.hemi = new T.HemisphereLight('#bcd4ea', '#6b6a55', 1); this.far = 70; scene.add(this.dome, this.sun, this.sun.target, this.hemi);
    if (shadow) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(shadow, shadow); const c = this.sun.shadow.camera; c.left = c.bottom = -32; c.right = c.top = 32; c.near = 1; c.far = 160; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; }
  }
  set(e) {
    const T = g.THREE, h = ((e.hour % 24) + 24) % 24, el = Math.sin((h - 6) / 12 * Math.PI), az = (h - 6) / 12 * Math.PI, day = Math.max(0, Math.min(1, el * 3.2 + 0.18)), dusk = Math.max(0, 1 - Math.abs(el) * 3.2), mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k);
    const cloud = e.cloud || 0; this.el = el; this.day = day; this.uni.top.value.copy(mix('#0a1220', '#3f7cc0', day)).lerp(new T.Color('#8f9aa3').multiplyScalar(0.12 + 0.88 * day), cloud * 0.8); const low = mix('#16202e', '#c4d9e6', day).lerp(new T.Color('#e39a62'), dusk * 0.6 * Math.min(1, day * 3) * (1 - cloud)).lerp(new T.Color('#a9b1b6').multiplyScalar(0.12 + 0.88 * day), cloud * 0.7); this.uni.low.value.copy(low);
    const night = el < 0.02, L = new T.Vector3(Math.cos(az), -0.45, Math.max(0.12, Math.abs(el) * 1.3)).normalize(); this.dir = L; this.uni.sun.value.copy(L); this.uni.glow.value.copy(night ? new T.Color('#404a58') : mix('#ffb070', '#fff4dc', Math.min(1, el * 2))).multiplyScalar(1 - cloud * 0.9);
    this.sun.color.copy(night ? new T.Color('#8fa6cc') : mix('#ff9d5c', '#fff3e0', Math.min(1, el * 2.2))); this.sun.intensity = (night ? 0.10 : 0.4 + 2.9 * Math.min(1, el * 2)) * (1 - cloud * 0.75); this.hemi.intensity = 0.14 + 1.07 * day + cloud * 0.4 * day; this.level = 0.03 + 0.97 * day;
    this.hemi.color.copy(mix('#5d6f8d', '#c6dbee', day)); const f = e.fog || 0, haze = this.haze || 0.002; this.scene.fog = f > 0.01 ? new T.FogExp2(low.clone(), f * f * 0.09 + haze) : new T.FogExp2(low.clone(), haze + 0.0002); this.follow([0, 0, 0]);
  }
  /* Shadows reach further in big worlds, so that towers throw theirs. */
  reach(r, far, haze) { this.haze = haze; const c = this.sun.shadow.camera; this.far = far; c.left = c.bottom = -r; c.right = c.top = r; c.far = far * 2 + 20; c.updateProjectionMatrix(); this.sun.shadow.normalBias = r / 1000; }
  /* The shadow picture moves with the viewer only in whole steps of its own dots, so shadow edges stay still on the ground. */
  follow(p) {
    const d = this.dir, c = this.sun.shadow.camera, dot = (c.right - c.left) / this.sun.shadow.mapSize.x, l = Math.hypot(d.x, d.y), ax = [-d.y / l, d.x / l, 0], ay = [-d.z * ax[1], d.z * ax[0], l], q = [p[0], p[1], 0];
    for (const a of [ax, ay]) { const k = p[0] * a[0] + p[1] * a[1], off = k - Math.round(k / dot) * dot; for (let i = 0; i < 3; i++) q[i] -= a[i] * off; }
    this.sun.target.position.set(...q); this.sun.position.copy(this.sun.target.position).addScaledVector(d, this.far); this.dome.position.set(p[0], p[1], 0);
  }
}

/* ---------- drone model ---------- */
function droneModel(drone) {
  const T = g.THREE, { mesh, G, mat, group } = W, f = P.FRAMES[drone.frame], root = new T.Group(), carbon = mat('#25282b', { roughness: 0.55 }), tint = /^#[0-9a-f]{6}$/i.test(drone.color || '') ? drone.color : null, al = mat(tint || '#c8352b', { roughness: 0.35, metalness: tint ? 0.2 : 0.5 }), steel = mat('#aeb3b7', { roughness: 0.3, metalness: 0.7 });
  const base = new T.Group(); base.userData.part = 'frame'; root.add(base); const [bx, by, bz] = f.body; base.add(mesh(G.box(bx, by, 0.003), carbon, [0, 0, 0]), mesh(G.box(bx * 0.95, by * 0.85, 0.002), tint ? al : carbon, [0, 0, bz]));
  for (const x of [-1, 1]) for (const y of [-1, 1]) base.add(mesh(G.cyl(0.0022, 0.0022, bz, 8), al, [x * bx * 0.42, y * by * 0.34, bz / 2]));
  const props = [], md = P.PROPS[drone.prop], R = md.d * 0.0127, mr = 0.006 + P.MOTORS[drone.motor].mass ** (1 / 3) * 0.027, guard = drone.parts.some(p => p.type === 'guards');
  P.motorLayout(drone).forEach((m, i) => {
    const a = Math.atan2(m.y, m.x), arm = mesh(G.box(f.arm, 0.010 + f.arm * 0.03, 0.005), carbon, [m.x / 2, m.y / 2, 0], [0, 0, a]); base.add(arm, mesh(G.cyl(mr * 1.05, mr * 1.05, 0.004, 16), carbon, [m.x, m.y, 0.003]), mesh(G.cyl(mr, mr, 0.012, 18), steel, [m.x, m.y, 0.011]), mesh(G.cyl(mr * 0.9, mr, 0.004, 18), al, [m.x, m.y, 0.019]));
    const p = new T.Group(); p.position.set(m.x, m.y, m.z + 0.004); const pm = mat(m.x > 0 ? tint || '#e8872e' : '#3d4348', { roughness: 0.4 }), blades = new T.Group(); for (let b = 0; b < md.blades; b++) { const q = new T.Group(); q.rotation.z = b * 2 * Math.PI / md.blades; q.add(mesh(G.box(R * 0.9, R * 0.17, 0.0015), pm, [R * 0.52, 0, 0], [m.dir * 0.28, 0, 0])); blades.add(q); } blades.add(mesh(G.cyl(0.005, 0.005, 0.008, 10), steel));
    const disc = new T.Mesh(G.cyl(R, R, 0.001, 32), new T.MeshBasicMaterial({ color: m.x > 0 ? tint || '#e8872e' : '#565d63', transparent: true, opacity: 0, depthWrite: false })); p.add(blades, disc); p.userData = { blades, disc, dir: m.dir }; props.push(p); base.add(p);
    if (guard) { const r = new T.Mesh(new T.TorusGeometry(R * 1.1, 0.003, 6, 36), mat('#e4b43c')); r.position.copy(p.position); r.castShadow = true; r.userData.part = 'guards'; base.add(r); }
  });
  const parts = {}; drone.parts.forEach(p => { if (p.type === 'guards') return; const m = partModel(p); m.position.set(...p.pos); m.rotation.set(...p.rot.map(rad), 'ZYX'); m.userData.part = p.id; parts[p.id] = m; root.add(m); }); root.userData = { props, parts, base }; return root;
}
function partModel(p) {
  const { mesh, G, mat, group } = W, s = P.partSize(p), r = new g.THREE.Group(), add = (...m) => r.add(...m.flat(9)), pcb = mat('#1f6b43', { roughness: 0.6 }), blk = mat('#17191b'), chip = mat('#2d3033', { roughness: 0.4 }), sil = mat('#c3c7ca', { metalness: 0.6, roughness: 0.35 });
  const B = (x, y, z, m, pos) => mesh(G.box(x, y, z), m, pos || [0, 0, 0]);
  switch (p.type) {
    case 'battery': add(B(s[0], s[1], s[2], mat(P.spec(p).chem === 'liion' ? '#2f5f93' : '#22262b')), B(s[0] * 0.5, s[1] * 1.01, s[2] * 0.7, mat('#f0b429')), B(0.018, 0.016, 0.009, mat('#e4b43c'), [-s[0] / 2 - 0.012, 0, s[2] * 0.2])); break;
    case 'fc': add(B(s[0], s[1], 0.002, mat('#1d2a4d'), [0, 0, -0.005]), B(s[0], s[1], 0.002, mat('#1d2a4d'), [0, 0, 0.004]), B(0.010, 0.010, 0.002, chip, [0, 0, 0.006]), [-1, 1].map(i => [-1, 1].map(j => mesh(G.cyl(0.002, 0.002, 0.018, 8), sil, [i * 0.016, j * 0.016, 0])))); break;
    case 'fpvcam': { const r0 = s[1] * 0.28; add(B(s[0] * 0.5, s[1], s[2], mat('#c8352b'), [-s[0] * 0.2, 0, 0]), mesh(G.cyl(r0, r0 * 1.1, s[0] * 0.8, 16), blk, [s[0] * 0.25, 0, 0], [0, Math.PI / 2, 0]), mesh(G.ball(r0 * 0.75), mat('#26486b', { roughness: 0.1, metalness: 0.4 }), [s[0] * 0.52, 0, 0])); break; }
    case 'vtx': add(B(s[0], s[1], 0.0016, blk), B(0.018, 0.018, 0.003, sil, [0, 0, 0.002])); break;
    case 'vant': add(mesh(G.cyl(0.0016, 0.0016, 0.036, 8), blk, [0, 0, -0.007]), mesh(G.cyl(0.007, 0.007, 0.014, 18), mat('#c8352b'), [0, 0, 0.018])); break;
    case 'rx': add(B(s[0], s[1], 0.0012, pcb), B(0.006, 0.006, 0.002, chip, [0, 0, 0.0015]), B(0.0012, 0.050, 0.0012, blk, [-s[0] / 2, 0, 0.001])); break;
    case 'cap': add(mesh(G.cyl(0.00625, 0.00625, s[0], 18), mat('#26303f'), [0, 0, 0], [0, Math.PI / 2, 0]), mesh(G.cyl(0.0056, 0.0056, 0.0006, 18), sil, [s[0] / 2, 0, 0], [0, Math.PI / 2, 0])); break;
    case 'lead': add(B(0.015, 0.016, 0.009, mat('#e4b43c'), [-0.0125, 0, 0]), B(0.026, 0.004, 0.004, mat('#b3271e'), [0.008, 0.004, 0]), B(0.026, 0.004, 0.004, blk, [0.008, -0.004, 0])); break;
    case 'strap': add(B(0.070, 0.034, 0.002, mat('#3a3f45'))); break;
    case 'gps': add(B(s[0], s[1], s[2], mat('#d9d4c7')), B(s[0] * 0.7, s[1] * 0.7, s[2] * 1.1, mat('#b49a63'))); break;
    case 'range': add(B(s[0], s[1], s[2], blk), [-1, 1].map(i => mesh(G.cyl(0.006, 0.006, 0.003, 14), mat('#7a1f3a', { roughness: 0.2 }), [s[0] / 2, i * 0.009, 0], [0, Math.PI / 2, 0]))); break;
    case 'light': add(mesh(G.cyl(0.011, 0.008, s[0], 16), sil, [0, 0, 0], [0, Math.PI / 2, 0]), mesh(G.cyl(0.0095, 0.0095, 0.002, 16), mat('#fff6d8', { emissive: '#fff0c0', emissiveIntensity: 0.7 }), [s[0] / 2, 0, 0], [0, Math.PI / 2, 0])); break;
    case 'flow': add(B(s[0], s[1], 0.0016, pcb), mesh(G.cyl(0.004, 0.004, 0.005, 12), blk, [0, 0, -0.003])); break;
    case 'depth': add(B(s[0], s[1], s[2], mat('#2b2f36', { roughness: 0.4 })), [-1, 0, 1].map(i => mesh(G.cyl(0.0065, 0.0065, 0.003, 18), mat('#0c1730', { roughness: 0.15 }), [s[0] / 2, i * 0.0325, 0], [0, Math.PI / 2, 0]))); break;
    case 'lidar': add(B(s[0], s[1], 0.010, blk, [0, 0, -s[2] / 2 + 0.005]), mesh(G.cyl(0.0165, 0.0175, s[2] - 0.010, 26), mat('#1a1c20', { roughness: 0.25 }), [0, 0, 0.005]), mesh(G.cyl(0.0170, 0.0170, 0.008, 26), mat('#4a1626', { roughness: 0.2 }), [0, 0, 0.004])); break;
    case 'tof': add(B(0.0016, s[1], s[2], pcb), B(0.003, 0.007, 0.004, blk, [0.002, 0, 0])); break;
    default: add(B(s[0], s[1], s[2], mat('#6b57a8')));
  }
  return r;
}

/* A camera looks along -z. FIX turns it to look along the body's x axis. vfov: from the width of a lens to its height, in degrees. */
const Lens = { FIX: null, vfov: (h, aspect) => 2 * Math.atan(Math.tan(rad(h) / 2) / aspect) * 180 / Math.PI };

/* ---------- big worlds ---------- */
/* Draws the scenery from js/places.js in batches: one batch per shape in every 100 m square. */
const FLOOR = 6000, unit = {}, FACES = new Set(['win', 'glass', 'ribs']), SMALL = 2.6;
function unitShape(k, low) {
  const T = g.THREE, id = k + (low ? '-' : ''), P = g.Places; if (unit[id]) return unit[id]; let q;
  const hull = (pts, tri) => { for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = tri.slice(i, i + 3).map(k => pts[k]), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (n[0] * (a[0] + b[0] + c[0]) + n[1] * (a[1] + b[1] + c[1]) + n[2] * (a[2] + b[2] + c[2]) < 0) [tri[i + 1], tri[i + 2]] = [tri[i + 2], tri[i + 1]]; } // every face looks outwards
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(tri.flatMap(i => pts[i]), 3)); b.computeVertexNormals(); return b; };
  if (k === 'box' || k === 'glow') q = new T.BoxGeometry(1, 1, 1);
  else if (k === 'cyl') q = new T.CylinderGeometry(0.5, 0.5, 1, low ? 6 : 14).rotateX(Math.PI / 2);
  else if (k === 'cone') q = new T.ConeGeometry(0.5, 1, low ? 5 : 9).rotateX(Math.PI / 2);
  else if (k === 'blob') q = new T.IcosahedronGeometry(0.5, low ? 0 : 1);
  else if (k === 'dome') q = new T.SphereGeometry(0.5, low ? 12 : 28, low ? 5 : 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 2).translate(0, 0, -0.5);
  else if (k === 'prism') q = hull(P.HULL.prism, [0, 2, 4, 1, 5, 3, 0, 5, 1, 0, 4, 5, 2, 3, 5, 2, 5, 4, 0, 1, 3, 0, 3, 2]);
  else if (k === 'bow') q = hull(P.HULL.bow, [0, 4, 5, 0, 5, 2, 1, 3, 5, 1, 5, 4, 2, 5, 3, 0, 1, 4]);
  else if (k === 'cab') { q = new T.BoxGeometry(1, 1, 1); const a = q.attributes.position; for (let i = 0; i < a.count; i++) if (a.getZ(i) > 0) { a.setX(i, a.getX(i) * 0.68); a.setY(i, a.getY(i) * 0.86); } q.computeVertexNormals(); }
  else if (k === 'vault') q = new T.CylinderGeometry(0.5, 0.5, 1, P.VN * 2, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 2);
  else if (k === 'link') q = new T.PlaneGeometry(1, 1).rotateX(Math.PI / 2);
  else if (/disc$|^disc/.test(k)) q = new T.CircleGeometry(0.5, 28); else q = new T.PlaneGeometry(1, 1);
  if (k === 'vault') { q.computeBoundingBox(); const b = q.boundingBox; q.translate(0, -(b.min.y + b.max.y) / 2, -0.5 - b.min.z); }
  return unit[id] = q;
}
/* The ground: small squares near the middle and larger ones further out. One huge square makes graphics chips round badly, and the ground then trembles. */
function groundSheet() {
  const T = g.THREE, at = [0]; for (let d = 10, x = 0; x < FLOOR / 2; d *= 1.5) { x = Math.min(FLOOR / 2, x + Math.round(d / 10) * 10); at.push(x); at.unshift(-x); }
  const n = at.length, v = [], nor = [], uv = [], idx = []; for (const y of at) for (const x of at) { v.push(x, y, 0); nor.push(0, 0, 1); uv.push(x / FLOOR, y / FLOOR); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(v, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setIndex(idx); return q;
}
function paint(w, h, f, rep) { const T = g.THREE, c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new T.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
const layer = k => k.endsWith('b') ? -0.5 : +k.slice(-1); // see Kit.flat in places.js
const skins = {};
function skin(k) { // one material for every kind of shape
  if (skins[k]) return skins[k]; const T = g.THREE, M = o => skins[k] = new T.MeshStandardMaterial(Object.assign({ roughness: 0.88 }, o)); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  if (k === 'win' || k === 'glass') { // 4 windows by 4 floors, white wall that takes the colour of the building
    const win = k === 'win', lit = []; const map = paint(512, 512, x => { x.fillStyle = win ? '#fff' : '#cfd8dc'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = i * 128, Y = j * 128; if (win) { x.fillStyle = '#efece6'; x.fillRect(X + 30, Y + 24, 68, 76); x.fillStyle = ['#33434d', '#3d4e58', '#2b3942'][r() * 3 | 0]; x.fillRect(X + 35, Y + 29, 58, 66); x.fillStyle = '#efece6'; x.fillRect(X + 62, Y + 29, 4, 66); x.fillStyle = '#0002'; x.fillRect(X + 26, Y + 100, 76, 5); lit.push([X + 35, Y + 29, 58, 66]); } else { x.fillStyle = ['#7f919b', '#8b9da6', '#74868f'][r() * 3 | 0]; x.fillRect(X + 3, Y + 3, 122, 92); x.fillStyle = '#55636b'; x.fillRect(X, Y + 98, 128, 27); lit.push([X + 3, Y + 3, 122, 92]); } } }, true);
    const glow = paint(512, 512, x => { x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); lit.forEach(a => { if (r() < 0.45) { x.fillStyle = ['#ffd896', '#ffe9c4', '#f2c67a'][r() * 3 | 0]; x.fillRect(...a); } }); }, true);
    return M({ map, emissiveMap: glow, emissive: '#ffffff', emissiveIntensity: 0, vertexColors: true, roughness: win ? 0.85 : 0.3, metalness: win ? 0 : 0.25 }); }
  if (k === 'ribs') return M({ map: paint(128, 16, x => { for (let i = 0; i < 128; i++) { const v = 205 + Math.round(48 * Math.sin(i / 128 * Math.PI * 16)); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, 16); } }, true), vertexColors: true, roughness: 0.6 });
  if (k === 'glow') { const m = M({ emissive: '#ffffff', emissiveIntensity: 0.35 }); m.onBeforeCompile = p => { p.fragmentShader = p.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif'); }; return m; }
  if (k === 'link') return M({ map: paint(256, 256, x => { x.fillStyle = '#ffffff04'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#fff'; x.lineWidth = 3; for (let i = -256; i <= 512; i += 21.33) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.moveTo(i, 0); x.lineTo(i - 256, 256); x.stroke(); } }), transparent: true, depthWrite: false, side: T.DoubleSide });
  if (/^flat|^disc/.test(k)) { const n = layer(k); return M({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -n - 1, polygonOffsetUnits: -8 * (n + 1) }); }
  if (k === 'water' || k === 'wdisc') return M({ roughness: 0.12, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 });
  if (k === 'pool') return skins[k] = new T.MeshBasicMaterial({ map: paint(128, 128, x => { const q = x.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#888'); q.addColorStop(1, '#000'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -40 });
  if (k === 'land') return M({ vertexColors: true, roughness: 1 });
  if (k === 'vault') return M({ side: T.DoubleSide }); if (k === 'blob' || k === 'cone') return M({ flatShading: true }); return M({});
}
class Scenery {
  constructor(key, ground) {
    const T = g.THREE, K = this.data = g.Places.data(key), CH = g.Places.CH; this.key = key; this.g = new T.Group(); this.g.name = 'scenery'; this.cells = new Map(); this.own = []; this.tris = 0; const bins = new Map();
    for (const it of K.items) {
      if (it.k === 'hit') continue; const far = Math.max(...it.s) > 120, cx = Math.floor(it.p[0] / CH), cy = Math.floor(it.p[1] / CH), small = !far && Math.max(...it.s) < SMALL && !/^(water|wdisc)/.test(it.k), id = (far ? 'far' : cx + ',' + cy) + '|' + it.k + '|' + (small ? 1 : 0); let b = bins.get(id); if (!b) bins.set(id, b = { k: it.k, cell: far ? null : cx + ',' + cy, small, l: [] }); b.l.push(it);
    }
    const m = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(), c = new T.Color();
    for (const b of bins.values()) {
      if (FACES.has(b.k)) { this.put(b, this.walls(b)); continue; } const mk = low => { const x = new T.InstancedMesh(unitShape(b.k, low), skin(b.k), b.l.length); if (!low) b.l.forEach((it, i) => { m.compose(p.set(...it.p), q.set(...it.q), s.set(...it.s)); x.setMatrixAt(i, m); x.setColorAt(i, c.set(it.c)); }); return x; };
      const hi = mk(false); hi.computeBoundingSphere(); let lo = null; if (/^(cyl|cone|blob|dome)$/.test(b.k) && !b.small && b.cell) { lo = mk(true); lo.instanceMatrix = hi.instanceMatrix; lo.instanceColor = hi.instanceColor; lo.boundingSphere = hi.boundingSphere; lo.visible = false; } this.put(b, hi, lo);
    }
    K.texts.forEach(t => { const tex = paint(512, Math.max(32, Math.round(512 * t.h / t.w)), x => { const w = x.canvas.width, h = x.canvas.height; if (t.bg) { x.fillStyle = t.bg; x.fillRect(0, 0, w, h); } x.fillStyle = t.c; x.textAlign = 'center'; x.textBaseline = 'middle'; let z = h * 0.86; x.font = `600 ${z}px Barlow, Arial, sans-serif`; const k = w * 0.94 / x.measureText(t.t).width; if (k < 1) x.font = `600 ${z * k}px Barlow, Arial, sans-serif`; x.fillText(t.t, w / 2, h * 0.54); }), mt = new T.MeshStandardMaterial({ map: tex, roughness: 0.9, transparent: !t.bg, depthWrite: !!t.bg, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -32 }), x = new T.Mesh(new T.PlaneGeometry(t.w, t.h), mt); x.position.set(...t.p); x.quaternion.set(...t.q); x.receiveShadow = true; this.own.push(tex, mt, x.geometry); this.cell(Math.floor(t.p[0] / CH) + ',' + Math.floor(t.p[1] / CH)).near.push(x); this.g.add(x); });
    if (K.land) this.hills(ground);
  }
  cell(id) { let c = this.cells.get(id); if (!c) { const [x, y] = id.split(',').map(Number), n = g.Places.CH; this.cells.set(id, c = { x: (x + 0.5) * n, y: (y + 0.5) * n, near: [], hi: [], lo: [], all: [] }); } return c; }
  put(b, m, lo) {
    const shade = !/^(flat|disc|water|wdisc|glow|link|pool)/.test(b.k); for (const x of [m, lo]) if (x) { x.castShadow = shade; x.receiveShadow = true; this.g.add(x); } if (/^flat|^disc/.test(b.k)) m.renderOrder = layer(b.k) * 0.1;
    if (!b.cell) return; const c = this.cell(b.cell); if (b.small) c.near.push(m); else if (lo) { c.hi.push(m); c.lo.push(lo); } else c.all.push(m);
  }
  walls(b) { // boxes with whole windows on every side, joined into one mesh
    const T = g.THREE, v = [], n = [], uv = [], col = [], idx = [], c = new T.Color(), P = g.Places, wins = b.k !== 'ribs';
    for (const it of b.l) { c.set(it.c); const [X, Y, Z] = it.s; for (const [a, h, d, w] of [[[1, 0, 0], [0, 1, 0], X, Y], [[-1, 0, 0], [0, -1, 0], X, Y], [[0, 1, 0], [-1, 0, 0], Y, X], [[0, -1, 0], [1, 0, 0], Y, X], ...(wins ? [] : [[[0, 0, 1], [0, 1, 0], Z, Y]])]) {
      const top = a[2], U = top ? [0, 1, 0] : h, O = top ? [-1, 0, 0] : [0, 0, 1], H = top ? X : Z, nn = P.turn(it.q, a), s0 = v.length / 3, u = wins ? Math.max(1, Math.round(w / 3)) / 4 : w / 4.4, t = wins ? Math.max(1, Math.round(Z / 3.2)) / 4 : 1;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const l = [0, 1, 2].map(k => a[k] * d / 2 + U[k] * i * w / 2 + O[k] * j * H / 2), z = P.turn(it.q, l); v.push(it.p[0] + z[0], it.p[1] + z[1], it.p[2] + z[2]); n.push(...nn); uv.push((i + 1) / 2 * u, (j + 1) / 2 * t); col.push(c.r, c.g, c.b); } idx.push(s0, s0 + 1, s0 + 2, s0, s0 + 2, s0 + 3); } }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(v, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setAttribute('color', new T.Float32BufferAttribute(col, 3)); q.setIndex(idx); q.computeBoundingSphere(); this.own.push(q); return new T.Mesh(q, skin(b.k));
  }
  hills(ground) {
    const T = g.THREE, K = this.data, CH = g.Places.CH, H = K.land.half / CH, mt = skin('land'); mt.map = ground; const base = new T.Color(GROUND.grass[0]), rel = c => { const k = new T.Color(c); return [k.r / base.r, k.g / base.g, k.b / base.b]; }, C = { grass: [1, 1, 1], wood: rel('#5d6f45'), rock: rel('#85827b'), snow: rel('#eef2f5') }, mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, c5 = K.land.cell;
    for (let i = -H; i < H; i++) for (let j = -H; j < H; j++) {
      const l = g.Places.landMesh(K, i, j); if (!l) continue; const n = l.v.length / 3, uv = new Float32Array(n * 2), col = new Float32Array(n * 3), nor = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { const x = l.v[k * 3], y = l.v[k * 3 + 1], z = l.v[k * 3 + 2], X = Math.round(x / c5), Y = Math.round(y / c5), dx = K.corner(X - 1, Y) - K.corner(X + 1, Y), dy = K.corner(X, Y - 1) - K.corner(X, Y + 1), L = Math.hypot(dx, dy, 2 * c5), up = 2 * c5 / L; nor.set([dx / L, dy / L, up], k * 3); uv[k * 2] = x / FLOOR; uv[k * 2 + 1] = y / FLOOR; const wob = 14 * Math.sin(x / 23) * Math.sin(y / 31); let c = mix(C.grass, C.wood, st(4, 40, z)); c = mix(c, C.rock, Math.max(st(0.87, 0.68, up), st(120, 170, z + wob))); c = mix(c, C.snow, st(150, 195, z + wob) * st(0.42, 0.62, up)); col.set(c, k * 3); }
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(l.v, 3)); q.setAttribute('normal', new T.BufferAttribute(nor, 3)); q.setAttribute('uv', new T.BufferAttribute(uv, 2)); q.setAttribute('color', new T.BufferAttribute(col, 3)); q.setIndex(new T.BufferAttribute(l.t, 1)); const m = new T.Mesh(q, mt); m.castShadow = m.receiveShadow = true; this.own.push(q); this.g.add(m); this.cell(i + ',' + j).all.push(m);
    }
  }
  /* Full detail near the viewer, simple shapes further off, nothing where the haze hides it. */
  look(x, y, z) { const p = this.at; if (p && Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 8) return; this.at = [x, y, z]; this.cells.forEach(c => { const d = Math.hypot(Math.max(0, Math.abs(c.x - x) - 50), Math.max(0, Math.abs(c.y - y) - 50), z * 0.7), on = d < 1150, hi = d < 90; c.near.forEach(m => { m.visible = d < 230; }); c.hi.forEach(m => { m.visible = on && hi; }); c.lo.forEach(m => { m.visible = on && !hi; }); c.all.forEach(m => { m.visible = on; }); }); }
  light(sky, ground) { const day = sky.day; if (this.data.land) skin('land').map = ground; const k = Math.max(0, Math.min(1, (0.5 - day) / 0.35)); skin('win').emissiveIntensity = k * 0.75; skin('glass').emissiveIntensity = k * 0.6; skin('glow').emissiveIntensity = 0.35 + k * 1.6; const p = skin('pool'); p.opacity = k * 0.4; p.visible = k > 0.02; sky.hemi.intensity += k * (g.Places.PLACES[this.key].glow || 0); }
  /* Draws everything once, very small, so that nothing has to be sent to the graphics chip in the middle of a flight. */
  warm(R, scene, cam) {
    if (this.ready) return; this.ready = true; const T = g.THREE, was = [], v = R.getViewport(new T.Vector4()), rt = new T.WebGLRenderTarget(4, 4);
    this.g.traverse(m => { if (m.isMesh) { was.push([m, m.visible, m.frustumCulled]); m.visible = true; m.frustumCulled = false; } });
    try { R.setViewport(0, 0, 4, 4); R.render(scene, cam); R.setRenderTarget(rt); R.render(scene, cam); } finally { R.setRenderTarget(null); R.setViewport(v); rt.dispose(); was.forEach(([m, a, b]) => { m.visible = a; m.frustumCulled = b; }); }
  }
  dispose() { this.g.removeFromParent(); this.g.traverse(m => { if (m.isInstancedMesh) m.dispose(); }); this.own.forEach(x => x.dispose()); }
}

g.Stage = { FLOOR, groundSheet, Scenery, Sky, Lens, droneModel, partModel, groundTexture, GROUND, init() { const T = g.THREE;
  const k = 'shadowmap_pars_fragment', a = 'return mix( 1.0, shadow, shadowIntensity );'; if (T.ShaderChunk && T.ShaderChunk[k].includes(a)) T.ShaderChunk[k] = T.ShaderChunk[k].replace(a, 'vec2 rim = abs( shadowCoord.xy * 2.0 - 1.0 ); return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.8, 1.0, max( rim.x, rim.y ) ) ) );'); // far shadows fade in, they do not pop up
  T.Object3D.DEFAULT_UP.set(0, 0, 1); Lens.FIX = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, 1), new T.Vector3(-1, 0, 0))); } };
})(window);
