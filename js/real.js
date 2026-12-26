/* How surfaces look: procedural noise turned into normal and roughness maps, light through thin things, edge light,
   soft sun shadows, flat mirrors and corner shading. Nothing here changes how the drone flies. */
(function (g) {
'use strict';
const T = () => g.THREE, V = (x, y, z) => new (T().Vector3)(x, y, z);

/* ---------- noise ---------- */
function rng(s) { return () => { let t = s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* Smooth noise that repeats after px by py steps, from -1 to 1. */
function lattice(seed) { const r = rng(seed), G = new Float32Array(65536); for (let i = 0; i < 65536; i++) G[i] = r() * 2 - 1; const s = t => t * t * t * (t * (t * 6 - 15) + 10); return (x, y, px, py) => { const a = Math.floor(x), b = Math.floor(y), u = s(x - a), v = s(y - b), at = (i, j) => G[(((i % px) + px) % px) * 251 + (((j % py) + py) % py) * 1021 + px * 17 & 65535], p = at(a, b), q = at(a, b + 1); return p + (at(a + 1, b) - p) * u + (q + (at(a + 1, b + 1) - q) * u - p - (at(a + 1, b) - p) * u) * v; }; }
function fbm(n, u, v, fu, fv, oct) { let s = 0, a = 1, w = 0; for (let i = 0; i < oct; i++) { s += a * n(u * fu, v * fv, fu, fv); w += a; a *= 0.5; fu *= 2; fv *= 2; } return s / w; }
/* Lays many small shapes on top of each other, for leaves and grass. */
function pile(N, count, seed, shape) { const h = new Float32Array(N * N), r = rng(seed); for (let k = 0; k < count; k++) { const { l, w, a } = shape(r), cx = r() * N, cy = r() * N, c = Math.cos(a), s = Math.sin(a), R = Math.ceil(Math.max(l, w)), z = 0.25 + 0.6 * k / count + r() * 0.1; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = (i * c + j * s) / l, v = (-i * s + j * c) / w, d = u * u + Math.abs(v) ** 1.6; if (d >= 1) continue; const x = ((cx + i | 0) % N + N) % N, y = ((cy + j | 0) % N + N) % N, q = z + 0.16 * (1 - Math.abs(v)) - 0.12 * u * u; if (q > h[y * N + x]) h[y * N + x] = q; } } return h; }
const KIND = {
  grain: [256, (n, u, v) => 0.5 + 0.42 * fbm(n, u, v, 24, 24, 3)],
  stone: [512, (n, u, v) => { const a = fbm(n, u, v, 6, 6, 6), p = n(u * 60 + 9, v * 60 + 4, 60, 60); return 0.55 + 0.38 * a - (p > 0.62 ? (p - 0.62) * 0.9 : 0); }],
  metal: [256, (n, u, v) => 0.5 + 0.3 * n(u * 3, v * 120, 3, 120) + 0.16 * fbm(n, u, v, 48, 48, 2)],
  bark: [256, (n, u, v) => { const w = 0.06 * fbm(n, u, v, 4, 4, 3), a = Math.abs(fbm(n, u + w, v, 14, 3, 4)); return 0.18 + 1.5 * Math.min(0.5, a) + 0.1 * n(u * 60, v * 60, 60, 60); }],
  cloth: [256, (n, u, v) => { const a = Math.sin(u * Math.PI * 80) * 0.5 + 0.5, b = Math.sin(v * Math.PI * 80) * 0.5 + 0.5, k = (Math.floor(u * 40) + Math.floor(v * 40)) % 2; return 0.3 + 0.35 * (k ? a : b) + 0.14 * fbm(n, u, v, 5, 5, 3); }],
  wave: [512, (n, u, v) => 0.5 + 0.45 * fbm(n, u, v, 5, 5, 5)],
  leaf: [512, null, (N) => pile(N, 2600, 7, r => ({ l: 13 + r() * 10, w: 5 + r() * 4, a: r() * 6.3 }))],
  grass: [512, null, (N) => pile(N, 5200, 11, r => ({ l: 14 + r() * 16, w: 1.6 + r() * 1.2, a: r() * 6.3 }))],
};
const maps = {};
/* One picture for each kind of surface. Red and green: which way it slopes. Blue: height. Alpha: how rough. */
function surface(k) {
  if (maps[k]) return maps[k]; const Q = T(), [N, f, make] = KIND[k], n = lattice(k.length * 97 + k.charCodeAt(0)), d = new Uint8Array(N * N * 4); let h = make ? make(N) : new Float32Array(N * N); if (f) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = f(n, i / N, j / N);
  let sum = 0; for (const x of h) sum += x; const mean = sum / h.length, dev = 0.17 / Math.sqrt(h.reduce((a, x) => a + (x - mean) ** 2, 0) / h.length + 1e-9), at = (i, j) => h[((j + N) % N) * N + (i + N) % N]; let e = 0; const S = new Float32Array(N * N * 2); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = at(i + 1, j) - at(i - 1, j), b = at(i, j + 1) - at(i, j - 1); S[(j * N + i) * 2] = a; S[(j * N + i) * 2 + 1] = b; e += a * a + b * b; } const q = 0.42 / Math.sqrt(e / h.length + 1e-12), c = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < N * N; i++) { const u = i % N / N, v = (i / N | 0) / N; d[i * 4] = c(128 + S[i * 2] * q * 127); d[i * 4 + 1] = c(128 + S[i * 2 + 1] * q * 127); d[i * 4 + 2] = c((0.5 + (h[i] - mean) * dev) * 255); d[i * 4 + 3] = c((0.5 + 0.5 * fbm(n, u, v, 4, 4, 5)) * 255); }
  const t = new Q.DataTexture(d, N, N, Q.RGBAFormat); t.wrapS = t.wrapT = Q.RepeatWrapping; t.magFilter = Q.LinearFilter; t.minFilter = Q.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return maps[k] = t;
}
/* Normal map from a drawing where white is high. */
function normals(canvas, strength) {
  const Q = T(), w = canvas.width, h = canvas.height, s = canvas.getContext('2d').getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), o = x.createImageData(w, h), at = (i, j) => s[(((j + h) % h) * w + (i + w) % w) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (at(i - 1, j) - at(i + 1, j)) * strength, b = (at(i, j + 1) - at(i, j - 1)) * strength, l = Math.hypot(a, b, 1), k = (j * w + i) * 4; o.data[k] = (a / l * 0.5 + 0.5) * 255; o.data[k + 1] = (b / l * 0.5 + 0.5) * 255; o.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; o.data[k + 3] = 255; }
  x.putImageData(o, 0, 0); const t = new Q.CanvasTexture(c); t.wrapS = t.wrapT = Q.RepeatWrapping; t.anisotropy = 8; return t;
}

/* ---------- surfaces ---------- */
let blank = null; const U = {}; // shared by every surface
function uniforms() { if (U.rRimC) return U; const Q = T(); blank = new Q.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true; Object.assign(U, { rRimC: { value: new Q.Color(1, 1, 1) }, rSun: { value: V(0, 0, 1) }, rFar: { value: 60 }, rAxX: { value: V(1, 0, 0) }, rAxY: { value: V(0, 1, 0) }, rSoft: { value: V(0.05, 0.01, 12) }, rTime: { value: 0 }, rMir: { value: blank }, rMirM: { value: new Q.Matrix4() }, rMirOn: { value: 0 }, rEye: { value: V(0, 0, 0) }, rSA: { value: null }, rSB: { value: null }, rSI: { value: blank }, rSM: { value: new Q.Matrix4() }, rSN: { value: new Q.Matrix4() }, rGr: { value: V(0, 0, 0) }, rSW: { value: new Q.Vector4(124, 440, 0.035, 16) }, rSD: { value: new Q.Vector4(48, 240, 0.03, 0) } }); return U; }
/* o.kind: surface from KIND. size: metres for one picture. bump, rough, tint: how strong. world: the pattern stays still in the world (else it moves with the thing).
   flat: lies on the ground. kind2 + mask: a second surface, chosen by colour. calm: where the surface is smooth paint, chosen by colour. sss: light that comes through. thick: metres of thickness. rim: edge light. mirror: 'water' or 'mat'. */
function dress(m, o) {
  o = Object.assign({ kind: 'grain', size: 0.012, bump: 0.25, rough: 0.25, tint: 0.06, rim: 0.1, sss: 0, thick: 0.01 }, o); const u = uniforms(), own = { rT: { value: surface(o.kind) }, rA: { value: new (T().Vector4)(1 / o.size, o.bump, o.rough, o.tint) }, rB: { value: V(o.sss, o.rim, o.thick) }, rT2: { value: o.kind2 ? surface(o.kind2) : null } }, was = m.onBeforeCompile;
  const pick = (t, s) => o.flat ? `texture2D(${t}, rP.xy*${s})` : `triSample(${t}, rP*${s}, rw)`; m.userData.dress = o;
  m.onBeforeCompile = (p, r) => {
    was && was.call(m, p, r); Object.assign(p.uniforms, u, own); const rep = (f, a, b) => { if (!p[f].includes(a)) throw new Error('Simulator: the 3D engine changed, missing ' + a); p[f] = p[f].replace(a, b); };
    rep('vertexShader', '#include <common>', `#include <common>
varying vec3 rP; varying vec3 rN; varying vec3 rWp; varying vec4 rThru; uniform vec3 rSun; uniform vec3 rB;`);
    rep('vertexShader', '#include <shadowmap_vertex>', `#include <shadowmap_vertex>
vec4 rW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
rW = instanceMatrix * rW;
#endif
rW = modelMatrix * rW; rWp = rW.xyz; rThru = vec4(0.0);
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
rThru = directionalShadowMatrix[0] * (rW + vec4(rSun * rB.z, 0.0));
#endif
${o.world ? 'rP = rW.xyz; rN = inverseTransformDirection(transformedNormal, viewMatrix);' : 'rP = transformed; rN = objectNormal;'}`);
    rep('fragmentShader', '#include <common>', `#include <common>
varying vec3 rP; varying vec3 rN; varying vec3 rWp; varying vec4 rThru; uniform sampler2D rT; ${o.kind2 ? 'uniform sampler2D rT2;' : ''} uniform vec4 rA; uniform vec3 rB, rRimC, rSun, rAxX, rAxY; uniform float rTime, rFar;
${o.mirror ? 'uniform sampler2D rMir; uniform mat4 rMirM; uniform float rMirOn;' : ''}
#ifndef USE_NORMALMAP_OBJECTSPACE
uniform mat3 normalMatrix;
#endif
struct Tri { vec3 g; float h; float r; };
Tri triSample(sampler2D t, vec3 p, vec3 w) { vec3 dx = dFdx(p), dy = dFdy(p); Tri o = Tri(vec3(0.0), 0.0, 0.0); vec4 c; // most places face one way and need only one of the three pictures
if (w.x > 0.0) { c = textureGrad(t, p.yz, dx.yz, dy.yz); o.g += vec3(0.0, c.xy*2.0-1.0)*w.x; o.h += c.z*w.x; o.r += c.w*w.x; }
if (w.y > 0.0) { c = textureGrad(t, p.xz, dx.xz, dy.xz); c.xy = c.xy*2.0-1.0; o.g += vec3(c.x, 0.0, c.y)*w.y; o.h += c.z*w.y; o.r += c.w*w.y; }
if (w.z > 0.0) { c = textureGrad(t, p.xy, dx.xy, dy.xy); o.g += vec3(c.xy*2.0-1.0, 0.0)*w.z; o.h += c.z*w.z; o.r += c.w*w.z; } return o; }
Tri flatSample(sampler2D t, vec2 p) { vec4 c = texture2D(t, p); return Tri(vec3(c.xy*2.0-1.0,0.0), c.z, c.w); }
vec2 axS = vec2(0.0);
${AXSUN}`);
    if (o.leaves) rep('fragmentShader', '#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); // both sides of a leaf are lit the same way
    const get = (t, s) => o.flat ? `flatSample(${t}, rP.xy*${s})` : `triSample(${t}, rP*${s}, rw)`;
    rep('fragmentShader', '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec3 rw = abs(normalize(rN)); rw *= rw; rw *= rw; rw = max(rw / (rw.x + rw.y + rw.z) - 0.07, 0.0); rw /= rw.x + rw.y + rw.z; float rMask = 1.0, rCalm = 1.0;
{ vec3 rn = inverseTransformDirection(normal, viewMatrix); float nl = max(dot(rn, rSun), 0.22); axS = vec2(dot(rn, rAxX), dot(rn, rAxY)) / nl;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
rSlope = axS;
#endif
}
${o.mirror === 'water' ? `{ vec2 w = texture2D(rT, rP.xy*rA.x + vec2(rTime*0.012, rTime*0.007)).xy + texture2D(rT, rP.yx*rA.x*2.7 - vec2(rTime*0.016, rTime*0.011)).xy - 1.004; float far = 1.0 / (1.0 + length(vViewPosition)*0.03); normal = normalize(normal - mat3(viewMatrix) * vec3(w, 0.0) * rA.y * far); roughnessFactor = max(roughnessFactor, 0.05 + 0.12*(1.0 - far)); }` : `${o.world ? 'float rd = 1.0 - smoothstep(rFar * 0.55, rFar, length(vViewPosition)); if (rd > 0.0)' : 'const float rd = 1.0;'} { // fine detail, only as far as it can be seen
Tri rt = ${get('rT', 'rA.x')};
${o.kind2 ? `{ vec3 c = diffuseColor.rgb; rMask = ${o.mask}; if (rMask < 0.98) { Tri q = ${get('rT2', 'rA.x')}; rt.g = mix(q.g, rt.g, rMask); rt.h = mix(q.h, rt.h, rMask); rt.r = mix(q.r, rt.r, rMask); } }` : ''}
${o.calm ? `{ vec3 c = diffuseColor.rgb; rCalm = 1.0 - 0.88 * ${o.calm}; rt.g *= rCalm; rt.h = mix(0.5, rt.h, rCalm); rt.r = mix(0.5, rt.r, rCalm); }` : ''}
vec3 rg = ${o.world ? 'mat3(viewMatrix)' : 'normalMatrix'} * rt.g; rg -= normal * dot(rg, normal); normal = normalize(normal - rg * rA.y * rd${o.world ? '' : ' * faceDirection'});
roughnessFactor = clamp(roughnessFactor * (1.0 + rd * rA.z * 2.0 * (rt.r - 0.5)) + rd * rA.z * 0.2 * (0.5 - rt.h), 0.04, 1.0);
diffuseColor.rgb *= max(0.0, 1.0 + rd * rA.w * 2.0 * (rt.h - 0.5)); }
${o.world && o.macro !== 0 ? `{ float ma = ${o.flat ? 'texture2D(rT, rP.xy*rA.x*0.117).a + texture2D(rT, rP.yx*rA.x*0.0163).a' : '2.0 * texture2D(rT, (rP.xy + rP.zx * 0.7 + rP.yz * 0.3)*rA.x*0.117).a'}; diffuseColor.rgb *= 1.0 + ${(o.macro || 0.35).toFixed(3)} * rCalm * (ma - 1.0); }` : ''}
${o.after || ''}`}
{ vec3 dn = fwidth(normal); roughnessFactor = min(1.0, sqrt(roughnessFactor * roughnessFactor + min(0.3, 0.6 * dot(dn, dn)))); } // bumps too small to draw make a surface dull, not sparkling`);
    const LB = T().ShaderChunk.lights_fragment_begin, LA = 'getDirectionalLightInfo( directionalLight, directLight );'; if (!LB.includes(LA)) throw new Error('Simulator: the 3D engine changed, sun');
    rep('fragmentShader', '#include <lights_fragment_begin>', LB.replace(LA, LA + '\n#if NUM_DIR_LIGHT_SHADOWS == 0\nif (receiveShadow && (dot(geometryNormal, directLight.direction) > 0.0)) directLight.color *= axSun(rWp, axS);\n#endif\n'));
    rep('fragmentShader', '#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float nv = saturate(dot(normal, geometryViewDir)); float up = 0.5 + 0.5 * inverseTransformDirection(normal, viewMatrix).z;
#if NUM_DIR_LIGHTS > 0
if (rB.x > 0.0) { vec3 L = directionalLights[0].direction; float nl = dot(normal, L), open = 1.0;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
rSlope = vec2(0.0); open = receiveShadow ? getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1.0, -0.002, 1.0, rThru) : 1.0;
#else
open = axOne(rWp + rSun * rB.z);
#endif
float wrap = saturate((nl + 0.6) / 1.6) - saturate(nl), thru = pow(saturate(dot(geometryViewDir, -normalize(L + normal * 0.4))), 3.0);
vec3 deep = diffuseColor.rgb * (0.55 + 0.9 * diffuseColor.rgb / (max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 0.001));
reflectedLight.directDiffuse += directionalLights[0].color * deep * RECIPROCAL_PI * (wrap * 0.7 + thru * 1.4) * rB.x * rMask * open; }
#endif
${o.mirror ? `vec4 mq = rMirM * vec4(rWp, 1.0); vec3 wn = inverseTransformDirection(normal, viewMatrix); vec2 mu = mq.xy / mq.w; float F = ${o.mirror === 'water' ? '0.02 + 0.98' : '0.07 + 0.6'} * pow(1.0 - nv, ${o.mirror === 'water' ? '5.0' : '2.5'}); vec3 mc = vec3(0.0);
${o.mirror === 'water' ? 'mu += wn.xy * vec2(0.18, 0.3) / (1.0 + mq.w * 0.02); mc = texture2D(rMir, clamp(mu, 0.002, 0.998)).rgb;' : 'float an = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + 0.5) / 10.0) * 0.016, a = float(i) * 2.39996 + an; mc += texture2D(rMir, clamp(mu + wn.xy * 0.04 + r * vec2(cos(a), sin(a)), 0.002, 0.998), 1.5).rgb * 0.1; }'}
reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, mc * F, rMirOn);` : ''}
reflectedLight.indirectSpecular += rRimC * pow(1.0 - nv, 4.0) * rB.y * (0.3 + 0.7 * up); }`);
  };
  m.customProgramCacheKey = () => 'look' + [o.world, o.flat, o.kind2, o.mask, o.calm, o.mirror, o.macro, o.after, o.leaves, m.userData.key].join('|'); return m;
}

/* ---------- soft sun shadows ---------- */
/* The further a shadow falls, the softer its edge. The surface's own slope is taken into account, so it never shades itself in stripes. */
function patchShadows() {
  const C = T().ShaderChunk, k = 'shadowmap_pars_fragment', a = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', b = '#elif defined( SHADOWMAP_TYPE_VSM )', h = 'float getShadow('; let s = C[k]; if (s.includes('rSlope')) return; const i = s.indexOf(a), j = s.indexOf(b); if (i < 0 || j < i) throw new Error('Simulator: the 3D engine changed, shadows');
  s = s.slice(0, i) + a + `
float rn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), zs = 0.0, zn = 0.0, px = 1.0 / shadowMapSize.x; vec2 sl = rSlope * rSoft2;
for (int i = 0; i < 12; i++) { float r = (float(i) + 0.5) / 12.0; r *= r * rSoft.y; float t = float(i) * 2.39996; vec2 o = r * vec2(cos(t), sin(t)); float d = unpackRGBAToDepth(texture2D(shadowMap, shadowCoord.xy + o)); if (d < shadowCoord.z + dot(sl, o) - r * 0.02) { zs += d; zn += 1.0; } }
float rr = max(1.8 * px, zn > 0.0 ? min(rSoft.y, (shadowCoord.z - zs / zn) * rSoft.x) : 1.8 * px), su = 0.0, sn = 0.0;
bool same = zn < 0.5 || (zn > 11.5 && rr < rSoft.y * 0.9); // fully lit or fully dark: no need to look closer
for (int i = 0; i < 24; i++) { if (float(i) >= rSoft.z || same) break; float r = sqrt((float(i) + 0.5) / rSoft.z) * rr, t = float(i) * 2.39996 + rn; vec2 o = r * vec2(cos(t), sin(t)), q = (shadowCoord.xy + o) * shadowMapSize - 0.5, f = fract(q), c = (floor(q) + 0.5) / shadowMapSize; float z = shadowCoord.z + dot(sl, o);
su += mix(mix(texture2DCompare(shadowMap, c, z), texture2DCompare(shadowMap, c + vec2(px, 0.0), z), f.x), mix(texture2DCompare(shadowMap, c + vec2(0.0, px), z), texture2DCompare(shadowMap, c + vec2(px), z), f.x), f.y); sn += 1.0; }
shadow = sn > 0.0 ? su / sn : rSoft.z < 1.0 ? texture2DCompare(shadowMap, shadowCoord.xy, shadowCoord.z) : zn < 0.5 ? 1.0 : 0.0;
` + s.slice(j);
  C[k] = s.replace(h, 'uniform vec3 rSoft; uniform float rSoft2; vec2 rSlope = vec2(0.0);\n' + h);
}
/* Tells the shaders about the light of the picture that is drawn next. angle: how wide the sun looks, wider is softer. */
function light(sun, angle, rim, taps, widest) { const u = uniforms(), c = sun.shadow.camera, w = c.right - c.left, r = c.far - c.near; sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); const L = sun.position.clone().sub(sun.target.position).normalize(), up = c.up.clone().normalize(), X = up.cross(L); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); u.rSun.value.copy(L); u.rAxX.value.copy(X); u.rAxY.value.copy(L).cross(X); u.rSoft.value.set(r * angle / w, widest / w, taps); u.rSoft2 = u.rSoft2 || { value: 0 }; u.rSoft2.value = w / r; u.rRimC.value.copy(rim); }

/* Sun shadows of the worlds. Two pictures seen from the sun: one of everything that stands still, drawn again only after the viewer has moved some metres,
   and a small one of what moves (the drone, people, cars), drawn for every frame. A third, coarse picture holds the highest and lowest thing around each spot, so most places need one look only.
   The pattern of looks is the same everywhere, so shadow edges do not crawl. */
const AXSUN = `uniform highp sampler2DShadow rSA, rSB; uniform highp sampler2D rSI; uniform highp mat4 rSM, rSN; uniform highp vec3 rGr, rEye; uniform highp vec4 rSW, rSD;
float axOne(vec3 w) { vec3 c = (rSM * vec4(w, 1.0)).xyz; vec2 e = abs(c.xy - 0.5); return max(e.x, e.y) > 0.495 ? 1.0 : texture(rSA, vec3(c.xy, c.z - 0.05 / rSW.y)); }
float axSun(vec3 w, vec2 sl) { float lit = 1.0, far = smoothstep(43.0, 55.0, length(w.xy - rEye.xy));
if (far < 1.0) { vec3 c = (rSM * vec4(w, 1.0)).xyz; vec2 e = abs(c.xy - 0.5); if (max(e.x, e.y) < 0.49) { vec4 q = texture2D(rSI, c.xy); float d = c.z * rSW.y - (rGr.z + dot(rGr.xy, c.xy)), m = length(sl - rGr.xy / rSW.x) * 0.9, b = 0.045 + 0.02 * min(4.0, length(sl));
if (q.x >= d + m - b) lit = 1.0; else if (q.y < d - m - b) lit = 0.0; else { float r = clamp((d - q.x) * rSW.z, 0.05, 0.5), s = 0.0; for (int i = 0; i < 16; i++) { if (float(i) >= rSW.w) break; float t = float(i) * 2.39996; vec2 o = sqrt((float(i) + 0.5) / rSW.w) * r * vec2(cos(t), sin(t)); s += texture(rSA, vec3(c.xy + o / rSW.x, c.z + (dot(sl, o) - b) / rSW.y)); } lit = s / rSW.w; } } lit = mix(lit, 1.0, far); }
if (rSD.w > 0.0 && lit > 0.0) { vec3 c = (rSN * vec4(w, 1.0)).xyz; vec2 e = abs(c.xy - 0.5); float k = max(e.x, e.y); if (k < 0.49) { float r = length(e) * rSD.x < 1.5 ? rSD.z : 0.035, s = 0.0; for (int i = 0; i < 6; i++) { float t = float(i) * 2.39996; vec2 o = sqrt((float(i) + 0.5) / 6.0) * r * vec2(cos(t), sin(t)); s += texture(rSB, vec3(c.xy + o / rSD.x, min(1.0, c.z + (dot(sl, o) - 0.03) / rSD.y))); } lit *= mix(s / 6.0, 1.0, smoothstep(0.42, 0.49, k)); } }
return lit; }`;
class SunMaps {
  constructor(R, big, small) {
    const Q = T(), mk = (n, f) => { const t = new Q.WebGLRenderTarget(n, n, { format: f, type: Q.UnsignedByteType, minFilter: Q.NearestFilter, magFilter: Q.NearestFilter }), d = t.depthTexture = new Q.DepthTexture(n, n, Q.UnsignedIntType); d.compareFunction = Q.LessEqualCompare; d.minFilter = d.magFilter = Q.LinearFilter; return t; }, rg = () => new Q.WebGLRenderTarget(512, 512, { format: Q.RGBAFormat, type: Q.HalfFloatType, depthBuffer: false });
    this.R = R; this.a = mk(big, Q.RGBAFormat); this.b = mk(small, Q.RedFormat); this.i0 = rg(); this.i1 = rg(); this.cam = new Q.OrthographicCamera(); this.camB = new Q.OrthographicCamera(); this.at = null; const M = c => { const m = new Q.MeshDepthMaterial({ depthPacking: Q.RGBADepthPacking, side: Q.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 }); m.colorWrite = c; return m; }; this.mats = [M(true), M(true), M(false)]; // one for each group, so the engine never has to switch programs
    const S = (f, u) => new Q.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'precision highp sampler2D;\n' + f, uniforms: u, depthTest: false, depthWrite: false }); this.tri = new Q.Mesh(new Q.BufferGeometry().setAttribute('position', new Q.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.tri.frustumCulled = false; this.flat = new Q.OrthographicCamera(-1, 1, 1, -1, 0, 1); const k = big / 512 | 0;
    this.small = S(`#include <packing>
uniform sampler2D tD; uniform vec3 g; uniform float r; void main(){ ivec2 o = ivec2(gl_FragCoord.xy) * ${k}; vec2 m = vec2(1e4, -1e4); for (int i = 0; i < ${k}; i++) for (int j = 0; j < ${k}; j++) { ivec2 q = o + ivec2(i, j); float d = unpackRGBAToDepth(texelFetch(tD, q, 0)); d = d >= 1.0 ? 900.0 : d * r - g.z - dot(g.xy, (vec2(q) + 0.5) / ${big}.0); m = vec2(min(m.x, d), max(m.y, d)); } gl_FragColor = vec4(m, 0.0, 1.0); }`, { tD: { value: this.a.texture }, g: { value: V(0, 0, 0) }, r: { value: 1 } });
    this.grow = S('uniform sampler2D tI; void main(){ vec2 m = vec2(1e4, -1e4); for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { vec2 q = texelFetch(tI, clamp(ivec2(gl_FragCoord.xy) + ivec2(i, j), ivec2(0), ivec2(511)), 0).xy; m = vec2(min(m.x, q.x), max(m.y, q.y)); } gl_FragColor = vec4(m, 0.0, 1.0); }', { tI: { value: this.i0.texture } });
  }
  frame(cam, half, far, size, L, X, Y, p) { // looks along the sunlight at p, moved in whole dots
    const dot = 2 * half / size, q = V(p[0], p[1], p[2]); for (const a of [X, Y]) { const k = q.dot(a); q.addScaledVector(a, Math.round(k / dot) * dot - k); } cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = 0; cam.far = 2 * far; cam.position.copy(q).addScaledVector(L, far); cam.up.copy(Y); cam.lookAt(q); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); return q;
  }
  matrix(to, cam) { to.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); }
  shoot(scene, cam, to, groups) { const R = this.R, bg = scene.background, ov = scene.overrideMaterial, ac = R.autoClear; try { scene.background = null; R.setRenderTarget(to); const cc = R.getClearColor(new (T().Color)()), ca = R.getClearAlpha(); R.setClearColor(0xffffff, 1); R.clear(); R.setClearColor(cc, ca); R.autoClear = false; for (const [l, m] of groups) { cam.layers.set(l); scene.overrideMaterial = m; R.render(scene, cam); } } finally { R.autoClear = ac; scene.overrideMaterial = ov; scene.background = bg; R.setRenderTarget(null); } }
  /* p: the drone, eye: the viewer, agl: height of the drone above what is below it. */
  update(scene, dir, rim, eye, p, agl, taps, v) {
    const u = uniforms(), R = this.R, L = V(dir.x, dir.y, dir.z).normalize(), X = V(0, 0, 1).cross(L).normalize(), Y = L.clone().cross(X), big = this.a.width; u.rSun.value.copy(L); u.rAxX.value.copy(X); u.rAxY.value.copy(Y); u.rRimC.value.copy(rim); u.rEye.value.set(eye[0], eye[1], eye[2]); u.rSW.value.w = taps;
    const w = this.at; if (!w || Math.hypot(w[0] - eye[0], w[1] - eye[1]) > 14 || w[2] !== scene.userData.stamp || w[3].distanceTo(L) > 1e-6) { // one new picture of the still things
      // the middle lies a little ahead of a fast drone, so that the picture lasts longer
      const go = v ? Math.hypot(v[0], v[1]) : 0, k = go > 1 ? Math.min(12, go) / go : 0, cx = eye[0] + (k && v[0] * k), cy = eye[1] + (k && v[1] * k), half = 70, far = 220; this.at = [cx, cy, scene.userData.stamp, L]; this.frame(this.cam, half, far, big, L, X, Y, [cx, cy, 0]);
      this.shoot(scene, this.cam, this.a, [[3, this.mats[0]], [4, this.mats[1]]]); this.matrix(u.rSM.value, this.cam); u.rSW.value.x = 2 * half; u.rSW.value.y = 2 * far;
      const c = this.cam.position, W = 2 * half; u.rGr.value.set(W * X.z / L.z, W * Y.z / L.z, (c.z - half * (X.z + Y.z)) / L.z); this.small.uniforms.g.value.copy(u.rGr.value); this.small.uniforms.r.value = 2 * far; this.tri.material = this.small; R.setRenderTarget(this.i0); R.render(this.tri, this.flat); this.tri.material = this.grow; R.setRenderTarget(this.i1); R.render(this.tri, this.flat); R.setRenderTarget(null); u.rSI.value = this.i1.texture; u.rSA.value = this.a.depthTexture;
    }
    this.frame(this.camB, 24, 120, this.b.width, L, X, Y, p); this.shoot(scene, this.camB, this.b, [[5, this.mats[2]]]); this.matrix(u.rSN.value, this.camB); u.rSB.value = this.b.depthTexture; u.rSD.value.set(48, 240, Math.min(0.4, 0.012 + 0.035 * Math.max(0, agl) / Math.max(0.2, L.z)), 1);
  }
}

/* ---------- a flat mirror ---------- */
class Mirror {
  constructor() { const Q = T(); this.rt = new Q.WebGLRenderTarget(16, 16, { type: Q.HalfFloatType, generateMipmaps: true, minFilter: Q.LinearMipmapLinearFilter }); this.cam = new Q.PerspectiveCamera(); this.cam.matrixAutoUpdate = true; }
  size(w, h) { w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h)); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h); }
  render(R, scene, cam, z, hide, strength) {
    const Q = T(), u = uniforms(), v = this.cam, p = V().setFromMatrixPosition(cam.matrixWorld); u.rMirOn.value = 0; if (p.z <= z + 0.002) return false; const e = cam.matrixWorld.elements, f = V(-e[8], -e[9], e[10]).normalize(), up = V(e[4], e[5], -e[6]).normalize();
    v.position.set(p.x, p.y, 2 * z - p.z); v.up.copy(up); v.lookAt(v.position.x + f.x, v.position.y + f.y, v.position.z + f.z); v.layers.mask = 3; v.near = cam.near; v.far = cam.far; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    u.rMirM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const pl = new Q.Plane(V(0, 0, 1), -z).applyMatrix4(v.matrixWorldInverse), c = new Q.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = v.projectionMatrix.elements, q = new Q.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert(); // nothing below the mirror is drawn
    const old = R.getRenderTarget(), sh = R.shadowMap.autoUpdate, was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); R.shadowMap.autoUpdate = false; u.rMir.value = blank; try { R.setRenderTarget(this.rt); R.clear(); R.render(scene, v); } finally { R.setRenderTarget(old); R.shadowMap.autoUpdate = sh; hide.forEach((o, i) => { o.visible = was[i]; }); } u.rMir.value = this.rt.texture; u.rMirOn.value = strength == null ? 1 : strength; return true;
  }
  off() { const u = uniforms(); u.rMirOn.value = 0; u.rMir.value = blank; }
}

/* ---------- the finished picture: corner shading, then film colours ---------- */
const VS = 'varying vec2 v; void main(){ v = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = `uniform sampler2D tD; uniform mat4 iP; uniform vec2 px; varying vec2 v;
vec3 at(vec2 u){ vec4 q = iP * vec4(vec3(u, texture2D(tD, u).x)*2.0-1.0, 1.0); return q.xyz/q.w; }`;
class Picture {
  constructor(R) {
    const Q = T(); this.R = R; this.cam = new Q.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.tri = new Q.Mesh(new Q.BufferGeometry().setAttribute('position', new Q.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.tri.frustumCulled = false; const S = (f, u, o) => new Q.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }, o)), val = v => ({ value: v }), px = val(new Q.Vector2()), iP = val(new Q.Matrix4()), tD = val(null); this.u = { px, iP, tD };
    /* How much of the space above each point is blocked by things close to it. */
    this.ao = S(DEPTH + `uniform vec4 K; uniform float scale, taps; void main(){ float d = texture2D(tD, v).x; vec3 p = at(v); if (d >= 1.0 || p.z < -40.0) { gl_FragColor = vec4(1.0, d >= 1.0 ? 4000.0 : -p.z, 0.0, 1.0); return; } vec3 r = at(v+vec2(px.x,0.0))-p, l = p-at(v-vec2(px.x,0.0)), t = at(v+vec2(0.0,px.y))-p, b = p-at(v-vec2(0.0,px.y));
vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b)); float z = -p.z, R = clamp(z*K.x, K.y, K.z), sp = min(R*scale/z, 0.12), a = 6.2832*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056,0.00583715)))), s = 0.0, bias = 0.02*R + z*z*0.00004;
for (int i = 0; i < 16; i++) { if (float(i) >= taps) break; float q = (float(i)+0.5)/taps, w = a + float(i)*2.39996; vec2 o = sqrt(q)*sp*vec2(cos(w), sin(w))*vec2(px.x/px.y, 1.0), uu = v+o; if (uu.x<0.0||uu.y<0.0||uu.x>1.0||uu.y>1.0) continue; vec3 e = at(uu)-p; float vv = dot(e,e), f = max(1.0-vv/(R*R), 0.0); s += f*f*max(dot(e,n)-bias, 0.0)/sqrt(vv+0.0001*R*R); }
float ao = clamp(1.0 - s*K.w/taps, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(18.0, 40.0, z)); gl_FragColor = vec4(ao, z, 0.0, 1.0); }`, { tD, iP, px, K: val(new Q.Vector4(0.12, 0.004, 1.2, 2.6)), scale: val(1), taps: val(16) });
    this.blur = S(`uniform sampler2D tA; uniform vec2 dir; varying vec2 v; void main(){ vec4 c = texture2D(tA, v); float s = c.x*0.2, w = 0.2; for (int i = 1; i <= 4; i++) for (int j = -1; j <= 1; j += 2) { vec4 q = texture2D(tA, v+dir*float(i*j)); float k = (0.18-0.03*float(i))*max(0.0, 1.0-abs(q.y-c.y)/(0.03*c.y+0.002)); s += q.x*k; w += k; } gl_FragColor = vec4(s/w, c.y, 0.0, 1.0); }`, { tA: val(null), dir: val(new Q.Vector2()) });
    this.end = S(DEPTH + `uniform sampler2D tC, tA; uniform vec2 ap; uniform float on; void main(){ vec4 c = texture2D(tC, v); float ao = 1.0; if (on > 0.0 && texture2D(tD, v).x < 1.0) { float z = -at(v).z; vec2 q = v/ap-0.5, f = fract(q), b = (floor(q)+0.5)*ap; float s = 0.0, w = 0.0; for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) { vec4 a = texture2D(tA, b+vec2(float(i),float(j))*ap); float k = (i==0?1.0-f.x:f.x)*(j==0?1.0-f.y:f.y)/(0.02+abs(a.y-z)/z) + 0.00001; s += a.x*k; w += k; } ao = s/w; }
float lum = dot(c.rgb, vec3(0.2126,0.7152,0.0722)); c.rgb *= pow(mix(ao, 1.0, 0.35*smoothstep(0.75, 0.98, lum)), 0.4545); gl_FragColor = vec4(c.rgb, 1.0); }`, { tC: val(null), tA: val(null), tD, iP, px, ap: val(new Q.Vector2()), on: val(1) }, { toneMapped: false });
    this.level = -1;
  }
  make(w, h, samples) { const Q = T(); this.main && (this.main.depthTexture.dispose(), this.main.dispose()); this.main = new Q.WebGLRenderTarget(w, h, { samples, colorSpace: Q.SRGBColorSpace, internalFormat: 'RGBA8' }); this.main.isXRRenderTarget = true; /* film colours are put on while drawing, so bright dots cannot flicker along edges */ this.main.depthTexture = new Q.DepthTexture(w, h, Q.UnsignedIntType); const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1), o = { type: Q.HalfFloatType, minFilter: Q.NearestFilter, magFilter: Q.NearestFilter, depthBuffer: false }; this.a && (this.a.dispose(), this.b.dispose()); this.a = new Q.WebGLRenderTarget(a, b, o); this.b = new Q.WebGLRenderTarget(a, b, o); this.samples = samples; }
  pass(m, to) { this.tri.material = m; this.R.setRenderTarget(to); this.R.render(this.tri, this.cam); }
  /* ao: [reach for each metre away, least reach, most reach, strength, looks], or null for none. scale: size of the picture compared with the canvas. */
  draw(scene, cam, ao, samples, scale) {
    const Q = T(), R = this.R, s = R.getDrawingBufferSize(new Q.Vector2()).multiplyScalar(scale || 1).floor(); if (!this.main || this.main.width !== s.x || this.main.height !== s.y || this.samples !== samples) this.make(s.x, s.y, samples); R.setRenderTarget(this.main); R.render(scene, cam);
    const { a, b } = this, u = this.u; u.tD.value = this.main.depthTexture; u.iP.value.copy(cam.projectionMatrixInverse); u.px.value.set(1 / s.x, 1 / s.y); this.end.uniforms.on.value = ao ? 1 : 0;
    if (ao) { this.ao.uniforms.K.value.set(ao[0], ao[1], ao[2], ao[3]); this.ao.uniforms.taps.value = ao[4] || 16; this.ao.uniforms.scale.value = cam.projectionMatrix.elements[5] * 0.5; this.pass(this.ao, a); const d = this.blur.uniforms; d.tA.value = a.texture; d.dir.value.set(1 / a.width, 0); this.pass(this.blur, b); d.tA.value = b.texture; d.dir.value.set(0, 1 / a.height); this.pass(this.blur, a); }
    this.end.uniforms.tC.value = this.main.texture; this.end.uniforms.tA.value = a.texture; this.end.uniforms.ap.value.set(1 / a.width, 1 / a.height); this.pass(this.end, null);
  }
}
g.Real = { surface, normals, dress, light, SunMaps, Mirror, Picture, uniforms, lattice, fbm, rng, init() { uniforms(); U.rSoft2 = { value: 1 }; patchShadows(); } };
})(window);
