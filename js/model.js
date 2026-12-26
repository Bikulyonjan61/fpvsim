/* The drones in 3D, drawn from their parts at true size, and the repair mat they stand on in the workshop. */
(function (g) {
'use strict';
const P = g.Parts, mm = v => v / 1000, MATS = new Map(), PI = Math.PI;
const T = () => g.THREE;
function mat(c, o) { const k = c + JSON.stringify(o || 0); let m = MATS.get(k); if (!m) { const Q = T(); const { look, ...rest } = o || {}, metal = rest.metalness > 0.45; m = new Q[rest.clearcoat ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial'](Object.assign({ color: c, roughness: 0.55, metalness: 0 }, rest)); g.Real.dress(m, Object.assign(metal ? { kind: 'metal', size: 0.014, bump: 0.12, rough: 0.55, tint: 0.05, rim: 0.35 } : { kind: 'grain', size: 0.009, bump: 0.16, rough: 0.35, tint: 0.05, rim: 0.3 }, look)); MATS.set(k, m); } return m; }
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new (T().CanvasTexture)(c); t.colorSpace = T().SRGBColorSpace; t.anisotropy = 8; return t; };
let twill = null; function carbon() { // woven carbon plate
  if (!twill) { const Q = T(), n = 8, C = 32, R = g.Real.rng(3), each = f => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) f(i, j, (i + j) % 4 < 2); };
    const t = canvas(256, 256, x => each((i, j, up) => { for (let k = 0; k < C; k++) { const v = (up ? 40 : 27) + R() * 9 | 0; x.fillStyle = `rgb(${v},${v + 2},${v + 4})`; up ? x.fillRect(i * C, j * C + k, C, 1) : x.fillRect(i * C + k, j * C, 1, C); } })); // fibres run one way in one bundle and across in the next
    const high = document.createElement('canvas'); high.width = high.height = 256; const y = high.getContext('2d'); each((i, j, up) => { for (let k = 0; k < C; k++) { const v = 90 + 120 * Math.sin((k + 0.5) / C * PI) + R() * 14 | 0; y.fillStyle = `rgb(${v},${v},${v})`; up ? y.fillRect(i * C, j * C + k, C, 1) : y.fillRect(i * C + k, j * C, 1, C); } });
    const rough = canvas(256, 256, x => each((i, j, up) => { for (let k = 0; k < C; k++) { const v = (up ? 150 : 205) + R() * 40 | 0; x.fillStyle = `rgb(${v},${v},${v})`; up ? x.fillRect(i * C, j * C + k, C, 1) : x.fillRect(i * C + k, j * C, 1, C); } })); rough.colorSpace = Q.NoColorSpace; const nm = g.Real.normals(high, 1.1); for (const q of [t, rough, nm]) { q.wrapS = q.wrapT = Q.RepeatWrapping; q.repeat.set(62, 62); }
    twill = g.Real.dress(new Q.MeshPhysicalMaterial({ map: t, normalMap: nm, normalScale: new Q.Vector2(0.55, 0.55), roughnessMap: rough, roughness: 0.6, metalness: 0.2, clearcoat: 0.35, clearcoatRoughness: 0.32 }), { kind: 'grain', size: 0.02, bump: 0.04, rough: 0.25, tint: 0.03, rim: 0.4 }); twill.userData.tone = new Q.Color('#25282b'); } return twill;
}
function mesh(geo, m, p, r) { const x = new (T().Mesh)(geo, m); if (p) x.position.set(...p); if (r) x.rotation.set(...r); x.castShadow = x.receiveShadow = true; return x; }
const box = (x, y, z) => new (T().BoxGeometry)(x, y, z), cyl = (a, b, h, n) => { const c = new (T().CylinderGeometry)(a, b, h, n || 28); c.rotateX(PI / 2); return c; }; // stands along z
function rounded(w, h, r) { const s = new (T().Shape)(), x = w / 2, y = h / 2; r = Math.min(r, x, y); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, 1.5 * PI); return s; }
const hole = (x, y, r) => { const p = new (T().Path)(); p.absarc(x, y, r, 0, 2 * PI, true); return p; };
const plate = (shape, t, bevel) => new (T().ExtrudeGeometry)(shape, { depth: t, bevelEnabled: !!bevel, bevelSize: bevel || 0, bevelThickness: bevel || 0, bevelSegments: 2, curveSegments: 14 });
const slab = (x, y, z, r) => { const b = Math.min(x, y, z) * 0.12, q = plate(rounded(x - 2 * b, y - 2 * b, r || b * 2), z - 2 * b, b); q.translate(0, 0, -z / 2 + b); return q; };

/* A twisted blade: narrow at the hub, widest a third of the way out, thin at the tip. */
function blade(R, wide, pitch, dir) {
  const Q = T(), n = 14, v = [], idx = []; for (let i = 0; i <= n; i++) {
    const t = i / n, r = R * (0.09 + 0.91 * t), c = wide * (0.42 + 1.55 * t - 1.95 * t * t + 0.42 * t ** 6) * (t > 0.93 ? 1 - ((t - 0.93) / 0.07) ** 2 * 0.75 : 1), a = Math.min(0.75, Math.atan(pitch / (2 * PI * r))), th = 0.0007 + 0.0009 * (1 - t), sw = -wide * 0.12 * t * t;
    for (const [u, w] of [[-0.42, 0], [0, th], [0.58, 0], [0, -th * 0.4]]) { const y = (u * c + sw), z = w - y * Math.tan(a) * 1; v.push(r, y * dir * Math.cos(a), z * Math.cos(a) + (w ? 0 : 0)); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4, c = a + 4, d = b + 4; idx.push(a, c, b, b, c, d); }
  const q = new Q.BufferGeometry(); q.setAttribute('position', new Q.Float32BufferAttribute(v, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
}


/* ---------- the simulator's own drones ---------- */
const GEO = new Map(), geo = (k, f) => { let q = GEO.get(k); if (!q) GEO.set(k, q = f()); return q; }; // a shape is made once and shared, because a drone is drawn anew after every change
const BELL = { m1404: 18.5, m2306: 28.5, m2207_1950: 28.5, m2207_1750: 28.5, t2207_1950: 27.8, t2207_1750: 27.8, m2806: 33.5, m3115: 37.5 }; // outside width in mm
const dark = () => mat('#26292c', { metalness: 0.5, roughness: 0.4 }), steel = () => mat('#8f979d', { metalness: 0.75, roughness: 0.35 }), chip = () => mat('#0f1113', { roughness: 0.35 }), blk = () => mat('#15181a'), gold = () => mat('#c49a3a', { metalness: 0.7, roughness: 0.35 });

function motor(key, h, tint) { // stands on z = 0, h is the height of the propeller
  const Q = T(), r = mm(BELL[key] || 28) / 2, G = new Q.Group(), al = mat(tint || '#c8352b', { metalness: 0.65, roughness: 0.3 }), k = key + h, cu = mat('#b0622f', { metalness: 0.7, roughness: 0.35 });
  G.add(mesh(geo('m0' + k, () => cyl(r * 0.8, r * 0.86, h * 0.14)), dark(), [0, 0, h * 0.07])); for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI; G.add(mesh(geo('m1' + k, () => box(r * 0.42, r * 0.3, h * 0.3)), cu, [Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, h * 0.3], [0, 0, a])); }
  G.add(mesh(geo('m2' + k, () => new Q.CylinderGeometry(r, r, h * 0.42, 40, 1, true).rotateX(PI / 2)), mat('#3a3e42', { metalness: 0.7, roughness: 0.3, side: Q.DoubleSide }), [0, 0, h * 0.45]), mesh(geo('m3' + k, () => cyl(r * 0.96, r, h * 0.07, 40)), al, [0, 0, h * 0.69]));
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; G.add(mesh(geo('m4' + k, () => box(r * 0.75, r * 0.2, h * 0.05)), al, [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, h * 0.75], [0, 0, a])); } G.add(mesh(geo('m5' + k, () => cyl(r * 0.34, r * 0.4, h * 0.16)), al, [0, 0, h * 0.79])); return G;
}
function propeller(md, dir, c) {
  const Q = T(), R = md.d * 0.0127, G = new Q.Group(), blades = new Q.Group(), wide = R * (md.d < 4 ? 0.34 : md.d > 9 ? 0.21 : 0.23), k = [md.d, md.pitch, dir].join(), m = mat(c, { roughness: 0.28, transparent: true, opacity: 0.9, side: Q.DoubleSide, look: { sss: 0.8, thick: 0.004, bump: 0.06, rim: 0.45 } }), hub = Math.max(0.0028, R * 0.09), small = md.d < 4;
  for (let i = 0; i < md.blades; i++) blades.add(mesh(geo('p0' + k, () => blade(R, wide, md.pitch * 0.0254, dir)), m, null, [0, 0, i * 2 * PI / md.blades])); blades.add(mesh(geo('p1' + k, () => cyl(hub, hub, small ? 0.0036 : 0.0055)), m), mesh(geo('p2' + small, () => small ? cyl(0.0022, 0.0022, 0.005, 6) : cyl(0.0045, 0.0045, 0.005, 6)), mat('#d5d9dc', { metalness: 0.7, roughness: 0.3 }), [0, 0, small ? 0.003 : 0.0046]));
  const disc = new Q.Mesh(geo('p3' + k, () => cyl(R, R, 0.0006, 48)), new Q.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false })); G.add(blades, disc); G.userData = { blades, disc, dir }; return G;
}
function frame(key, f, motors, od, tint) {
  const Q = T(), G = new Q.Group(), [L, W, H] = f.body, cf = carbon(), big = f.arm / 0.114, tA = mm(big > 1.3 ? 7 : big < 0.7 ? 3.4 : 6), pad = od / 2 * 0.98 + 0.001, k = key + od, len = f.arm;
  const arm = () => { const w = 0.0045 + 0.0038 * big, s = new Q.Shape(); s.moveTo(L * 0.05, -w * 1.25); s.lineTo(len - pad * 0.95, -w * 0.72); s.absarc(len, 0, pad, -PI * 0.72, PI * 0.72); s.lineTo(L * 0.05, w * 1.25); s.closePath(); if (big > 0.7) { const c = new Q.Path(), x0 = Math.max(len * 0.42, L * 0.4), x1 = len - pad * 1.35, e = w * 0.34; if (x1 > x0 + 0.004) { c.moveTo(x0, -e); c.lineTo(x0, e); c.lineTo(x1, e * 0.7); c.lineTo(x1, -e * 0.7); c.closePath(); s.holes.push(c); } } return plate(s, tA - 0.0006, 0.0003); };
  motors.forEach(m => G.add(mesh(geo('f0' + k, arm), cf, [0, 0, -tA / 2 + 0.0003], [0, 0, Math.atan2(m.y, m.x)])));
  G.add(mesh(geo('f1' + k, () => { const s = rounded(L * 0.96, W * 0.92, 0.006); for (const i of [-1, 1]) for (const j of [-1, 1]) s.holes.push(hole(i * L * 0.4, j * W * 0.3, 0.0016)); s.holes.push(hole(0, 0, 0.005)); return plate(s, 0.0022); }), cf, [0, 0, tA / 2]));
  G.add(mesh(geo('f2' + k, () => { const s = rounded(L * 0.98, W * 0.78, 0.007); for (let i = -2; i <= 2; i++) s.holes.push(new Q.Path(rounded(L * 0.11, W * 0.34, 0.003).getPoints(5).map(v => new Q.Vector2(v.x + i * L * 0.165, v.y)).reverse())); return plate(s, 0.002); }), tint ? mat(tint, { roughness: 0.4, metalness: 0.15 }) : cf, [0, 0, H]));
  const post = mat(tint || '#c8352b', { metalness: 0.7, roughness: 0.3 }), h0 = tA / 2 + 0.0022; for (const x of [-0.42, -0.12, 0.2, 0.43]) for (const y of [-1, 1]) G.add(mesh(geo('f3' + k, () => cyl(0.0024, 0.0024, H - h0, 6)), post, [x * L, y * W * 0.32, (H + h0) / 2])); return G;
}
/* The label of a battery. */
const labels = new Map(); function label(key, t, w, h) {
  const k = [key, w, h].join(); let m = labels.get(k); if (m) return m; const ion = t.chem === 'liion', ink = '#f0f3f5', map = canvas(512, Math.max(64, Math.round(512 * h / w)), (x, W, H) => { x.fillStyle = ion ? '#2f5f93' : '#20262c'; x.fillRect(0, 0, W, H); x.fillStyle = '#f0b429'; x.fillRect(0, 0, W * 0.045, H); x.fillStyle = ink; x.textBaseline = 'middle'; const s = Math.min(H * 0.42, 84); x.font = `600 ${s}px Barlow,Arial,sans-serif`; x.fillText(t.mah + ' mAh', W * 0.09, H * 0.34); x.font = `500 ${s * 0.6}px Barlow,Arial,sans-serif`; x.fillText(ion ? 'Li-ion' : 'LiPo ' + t.c + 'C', W * 0.09, H * 0.74); x.font = `600 ${s * 1.15}px Barlow,Arial,sans-serif`; x.textAlign = 'right'; x.fillText(t.cells + 'S', W * 0.95, H * 0.52); });
  m = g.Real.dress(new (T().MeshStandardMaterial)({ map, roughness: 0.42 }), { size: 0.03, bump: 0.12, rough: 0.4, tint: 0.03, rim: 0.3 }); m.userData.tone = new (T().Color)(ion ? '#2f5f93' : '#20262c'); labels.set(k, m); return m;
}
function part(p) {
  const Q = T(), s = P.partSize(p), [x, y, z] = s, G = new Q.Group(), add = (...m) => G.add(...m.flat(9)), id = p.type + s.join(), S = (a, b, c, m, pos, rot, r) => mesh(geo(['s', a, b, c, r].join(), () => slab(a, b, c, r)), m, pos, rot), B = (a, b, c, m, pos, rot) => mesh(geo(['b', a, b, c].join(), () => box(a, b, c)), m, pos, rot), C = (a, b, h, m, pos, rot, n) => mesh(geo(['c', a, b, h, n].join(), () => cyl(a, b, h, n)), m, pos, rot), ahead = [0, PI / 2, 0];
  const pcb = mat('#20603f', { roughness: 0.5 }), black = mat('#1b2024', { roughness: 0.5 }), glass = () => mat('#0c1a2b', { roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, look: { bump: 0, rough: 0, rim: 0.5 } }), sheet = (a, b, t, m, pos, r) => mesh(geo(['h', a, b, t, r].join(), () => plate(rounded(a, b, r || 0.002), t)), m, pos);
  const lens = (r, X) => [mesh(geo(['l0', r].join(), () => new Q.CylinderGeometry(r, r * 0.92, r * 1.1, 28).rotateZ(-PI / 2)), blk(), [X, 0, 0]), mesh(geo(['l1', r].join(), () => new Q.SphereGeometry(r * 0.78, 24, 16).scale(0.45, 1, 1)), glass(), [X + r * 0.5, 0, 0])];
  switch (p.type) {
    case 'battery': {
      const t = P.spec(p), ion = t.chem === 'liion', at = (w, h, pos, rot) => { const q = mesh(geo(['q', w, h].join(), () => new Q.PlaneGeometry(w, h)), label(p.model, t, w, h), pos); q.rotation.set(...rot, 'XYZ'); q.castShadow = false; return q; }, e = 0.016, yl = mat('#f2b81c', { roughness: 0.5 });
      add(S(x, y, z, mat(ion ? '#2f5f93' : '#20262c', { roughness: 0.5 }), null, null, 0.003), at(x * 0.9, y * 0.84, [0, 0, z / 2 + 0.0002], [0, 0, 0]), at(x * 0.9, z * 0.8, [0, -y / 2 - 0.0002, 0], [PI / 2, 0, 0]), at(x * 0.9, z * 0.8, [0, y / 2 + 0.0002, 0], [PI / 2, PI, 0]));
      const wire = (c, o) => mesh(geo(id + 'w' + o, () => new Q.TubeGeometry(new Q.CatmullRomCurve3([[-x / 2, o, z * 0.2], [-x / 2 - e * 0.5, o * 1.3, z * 0.28], [-x / 2 - e * 0.9, o, z * 0.12]].map(v => new Q.Vector3(...v))), 12, 0.0021, 10)), mat(c, { roughness: 0.4 })); add(wire('#c12f24', 0.0035), wire('#17191b', -0.0035), S(0.015, e, 0.008, yl, [-x / 2 - e * 1.3, 0, z * 0.1], null, 0.0016)); break; }
    case 'fc': { const one = (a, h, big) => { add(sheet(a, a * (big ? 1.03 : 1), 0.0016, black, [0, 0, h], 0.004), B(a * 0.24, a * 0.24, 0.0014, chip(), [a * 0.05, 0, h + 0.0023], [0, 0, big ? 0 : PI / 4])); for (let i = 0; i < 4; i++) { const w = i * PI / 2; add(B(a * 0.22, 0.003, 0.0026, i % 2 ? mat('#e6e3d8') : chip(), [Math.cos(w) * a * 0.4, Math.sin(w) * a * 0.4, h + 0.0028], [0, 0, w + PI / 2])); } if (big) for (const i of [-1, 1]) for (let j = -2; j <= 2; j++) add(B(0.005, 0.0045, 0.0013, chip(), [i * a * 0.28, j * 0.0072, h + 0.0022])); };
      const a = Math.min(x, y); one(a, -z / 2 + 0.002, true); one(a * 0.86, z / 2 - 0.006); for (const i of [-1, 1]) for (const j of [-1, 1]) add(C(0.0014, 0.0014, z, gold(), [i * 0.01525, j * 0.01525, 0])); break; }
    case 'fpvcam': { const r = y * 0.34; add(S(x * 0.55, y, z, mat('#2b3035', { roughness: 0.45 }), [-x * 0.2, 0, 0], null, 0.002), lens(r, x * 0.18), mesh(geo('ring' + r, () => new Q.TorusGeometry(r * 0.98, r * 0.1, 10, 36).rotateY(PI / 2)), mat('#c23b2e', { metalness: 0.5, roughness: 0.35 }), [x * 0.18 + r * 0.5, 0, 0])); break; }
    case 'vtx': add(sheet(x, y, 0.0014, black, [0, 0, -z / 2], 0.003), B(x * 0.7, y * 0.6, z * 0.4, steel(), [0, 0, 0]), [-3, -2, -1, 0, 1, 2, 3].map(i => B(x * 0.05, y * 0.58, z * 0.4, steel(), [i * x * 0.098, 0, z * 0.32]))); break;
    case 'vant': add(C(0.0012, 0.0012, 0.036, blk(), [0, 0, -0.007], null, 10), mesh(geo('vcap', () => new Q.CapsuleGeometry(0.0062, 0.005, 6, 24).rotateX(PI / 2)), mat('#c23b2e', { roughness: 0.4, look: { sss: 0.3, thick: 0.006 } }), [0, 0, 0.017])); break;
    case 'rx': add(sheet(x, y, 0.0012, pcb, [0, 0, 0], 0.001), B(x * 0.3, y * 0.42, 0.0014, chip(), [x * 0.1, 0, 0.002]), C(0.0007, 0.0007, 0.05, blk(), [-x / 2, 0, 0.001], [PI / 2, 0, 0], 8)); break;
    case 'cap': add(C(0.00625, 0.00625, x, mat('#26303f', { roughness: 0.4 }), null, ahead), C(0.0056, 0.0056, 0.0006, steel(), [x / 2, 0, 0], ahead)); break;
    case 'lead': add(S(0.015, 0.016, 0.009, mat('#f2b81c', { roughness: 0.5 }), [-0.0125, 0, 0], null, 0.0016), C(0.0021, 0.0021, 0.026, mat('#c12f24', { roughness: 0.4 }), [0.008, 0.004, 0], ahead, 12), C(0.0021, 0.0021, 0.026, mat('#17191b', { roughness: 0.4 }), [0.008, -0.004, 0], ahead, 12)); break;
    case 'strap': add(S(0.070, 0.034, 0.002, mat('#2c3035', { roughness: 0.9, look: { kind: 'cloth', size: 0.016, bump: 0.5, rough: 0.2, tint: 0.2 } }), null, null, 0.004)); break;
    case 'gps': add(S(x, y, z, mat('#e4e0d4', { roughness: 0.6 }), null, null, 0.002), S(x * 0.72, y * 0.72, z * 0.3, mat('#b49a63', { roughness: 0.5 }), [0, 0, z * 0.45], null, 0.001), C(x * 0.06, x * 0.06, 0.0012, steel(), [0, 0, z * 0.62])); break;
    case 'range': add(S(x, y, z, black, null, null, 0.002), [-1, 1].map(i => C(0.006, 0.006, 0.003, mat('#7a1f3a', { roughness: 0.1, clearcoat: 1 }), [x / 2, i * 0.009, 0], ahead))); break;
    case 'light': add(C(0.0095, 0.007, x, steel(), null, ahead), [-1, 0, 1].map(i => C(0.0108, 0.0108, 0.0016, steel(), [i * 0.004 - 0.003, 0, 0], ahead)), C(0.0085, 0.0085, 0.002, mat('#fff6d8', { emissive: '#fff0c0', emissiveIntensity: 0.7 }), [x / 2, 0, 0], ahead)); break;
    case 'flow': add(sheet(x, y, 0.0016, pcb, null, 0.001), C(0.004, 0.004, 0.005, blk(), [0, 0, -0.003]), C(0.0028, 0.0028, 0.0006, glass(), [0, 0, -0.0057])); break;
    case 'depth': add(S(x, y, z, mat('#2b2f36', { roughness: 0.35, metalness: 0.3 }), null, null, 0.004), B(0.0006, y * 0.9, z * 0.62, mat('#0a0c0f', { roughness: 0.12, clearcoat: 1 }), [x / 2, 0, 0]), [-1, 0, 1].map(i => C(0.0062, 0.0062, 0.0014, glass(), [x / 2 + 0.0006, i * y * 0.357, 0], ahead))); break;
    case 'lidar': add(S(x, y, 0.010, black, [0, 0, -z / 2 + 0.005], null, 0.003), C(0.0165, 0.0175, z - 0.010, mat('#1a1c20', { roughness: 0.25 }), [0, 0, 0.005]), C(0.0170, 0.0170, 0.008, mat('#4a1626', { roughness: 0.12, clearcoat: 1 }), [0, 0, 0.004])); break;
    case 'tof': add(B(0.0016, y, z, pcb), B(0.003, 0.007, 0.004, blk(), [0.002, 0, 0])); break;
    default: add(S(x, y, z, mat('#6b57a8')));
  }
  return G;
}
/* The whole drone, with its own colour. userData.parts: the group of each part, by its id. */
function drone(d) {
  const Q = T(), f = P.FRAMES[d.frame], md = P.PROPS[d.prop], tint = /^#[0-9a-f]{6}$/i.test(d.color || '') ? d.color : null, root = new Q.Group(), base = new Q.Group(), motors = P.motorLayout(d), props = [], parts = {}, od = mm(BELL[d.motor] || 28), R = md.d * 0.0127, foot = f.arm < 0.09 ? 0.0017 : f.arm > 0.15 ? 0.0035 : 0.003; base.userData.part = 'frame'; root.add(base); base.add(frame(d.frame, f, motors, od, tint));
  motors.forEach(m => { const q = motor(d.motor, m.z - foot, tint); q.position.set(m.x, m.y, foot); base.add(q); const p = propeller(md, m.dir, m.x > 0 ? tint || '#e8872e' : '#4a5157'); p.position.set(m.x, m.y, m.z + 0.001); p.userData.blades.rotation.z = m.dir * 0.5; props.push(p); base.add(p); });
  if (d.parts.some(p => p.type === 'guards')) motors.forEach(m => { const pl = mat('#e4b43c', { roughness: 0.5, look: { sss: 0.35, thick: 0.004 } }), a = Math.atan2(m.y, m.x), G = new Q.Group(); G.position.set(m.x, m.y, m.z); G.add(mesh(geo('g0' + R, () => new Q.LatheGeometry([[1.07, -0.006], [1.09, -0.0065], [1.1, 0], [1.125, 0.006], [1.1, 0.0068], [1.07, 0.0055], [1.07, -0.006]].map(([r, z]) => new Q.Vector2(R * r, z)), 56).rotateX(PI / 2)), pl)); // a duct round each propeller, on three thin struts
    for (let i = 0; i < 3; i++) { const w = a + PI + i * 2 * PI / 3; G.add(mesh(geo('g1' + R, () => box(R * 1.08, 0.0022, 0.0024)), pl, [Math.cos(w) * R * 0.54, Math.sin(w) * R * 0.54, -0.0062], [0, 0, w])); } G.traverse(q => { q.userData.part = 'guards'; }); base.add(G); });
  d.parts.forEach(p => { if (p.type === 'guards') return; const m = part(p); m.position.set(...p.pos); m.rotation.set(...p.rot.map(v => v * PI / 180), 'ZYX'); m.userData.part = p.id; parts[p.id] = m; root.add(m); }); root.userData = { props, parts, base, reach: Math.max(f.arm + R, f.body[0] / 2) }; return root;
}

/* A blue silicone repair mat with a real centimetre grid, so the size of the drone is easy to see. */
function repairMat() {
  const Q = T(), W = 0.9, H = 0.6, k = 3000, G = new Q.Group();
  const t = canvas(W * k, H * k, (x, w, h) => {
    x.fillStyle = '#165079'; x.fillRect(0, 0, w, h); const cm = k / 100, m = cm * 3; const line = (a, b, c, d, lw, al) => { x.strokeStyle = `rgba(233,245,252,${al})`; x.lineWidth = lw; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
    for (let i = 0; i <= 84; i++) line(m + i * cm, m, m + i * cm, h - m, i % 10 ? i % 5 ? 1.5 : 3 : 5, i % 10 ? i % 5 ? 0.16 : 0.26 : 0.42); for (let j = 0; j <= 54; j++) line(m, h - m - j * cm, w - m, h - m - j * cm, j % 10 ? j % 5 ? 1.5 : 3 : 5, j % 10 ? j % 5 ? 0.16 : 0.26 : 0.42);
    for (let i = 0; i <= 840; i++) { const l = i % 10 ? i % 5 ? 0.22 : 0.36 : 0.55, a = m + i * cm / 10; line(a, h - m, a, h - m + l * cm, 1.6, 0.75); } for (let j = 0; j <= 540; j++) { const l = j % 10 ? j % 5 ? 0.22 : 0.36 : 0.55, a = h - m - j * cm / 10; line(m, a, m - l * cm, a, 1.6, 0.75); }
    x.fillStyle = 'rgba(240,248,253,.92)'; x.font = '600 38px Barlow,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'top'; for (let i = 0; i <= 80; i += 10) x.fillText(i ? i + ' cm' : '0', m + i * cm, h - m + 0.75 * cm); x.textAlign = 'right'; x.textBaseline = 'middle'; for (let j = 10; j <= 50; j += 10) x.fillText(j, m - 0.75 * cm, h - m - j * cm);
  });
  t.generateMipmaps = true; const s = rounded(W, H, 0.022), body = mesh(plate(s, 0.003, 0.0012), mat('#174d73', { roughness: 0.8, look: { size: 0.02, bump: 0.25 } }), [0, 0, -0.0044]); G.add(body); const top = new Q.Mesh(new Q.ShapeGeometry(s, 12), g.Real.dress(new Q.MeshStandardMaterial({ map: t, roughness: 0.72 }), { world: true, flat: true, kind: 'grain', size: 0.028, bump: 0.2, rough: 0.35, tint: 0.07, macro: 0.12, rim: 0.03, mirror: 'mat', after: 'roughnessFactor = mix(roughnessFactor, 0.42, smoothstep(0.25, 0.7, diffuseColor.r));' })); const uv = top.geometry.attributes.uv, ps = top.geometry.attributes.position; for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i) / W + 0.5, ps.getY(i) / H + 0.5); top.receiveShadow = true; G.add(top);
  const table = new Q.Mesh(new Q.CircleGeometry(6, 48), g.Real.dress(new Q.MeshStandardMaterial({ color: '#dfe5e8', roughness: 0.55 }), { world: true, flat: true, kind: 'stone', size: 0.5, bump: 0.03, rough: 0.4, tint: 0.04, macro: 0.08, rim: 0.03, mirror: 'mat' })); table.position.z = -0.0058; table.receiveShadow = true; G.add(table); return G;
}
g.Model = { drone, part, repairMat };
})(window);
