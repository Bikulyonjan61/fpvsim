/* The editor: panels, 3D view and flying. */
(function (g) {
const P = g.Parts, W = g.World, F = g.Flight, S = g.Stage, L = g.Places, M = g.Model, Q3 = g.Real, $ = s => document.querySelector(s), rad = W.rad, KEY = 'fpvweb.v1';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o)), fix = (v, n) => Number(v).toFixed(n), pct = v => Math.round(v * 100) + '%';
let T, OC, TC, R = null;

/* ---------- project ---------- */
function sample() {
  const o = (t, p, rz, over, name) => { const x = W.make(t, p, over); x.rot[2] = rz || 0; if (name) x.name = name; return x; };
  return { v: 1, env: { hour: 14, cloud: 0, fog: 0, ground: 'grass', wind: 2, windDir: 40, gusts: 1, gravity: 9.81, temperature: 18, altitude: 0, damage: true }, drone: P.fiveInch(), pick: 'mine', fleet: {}, place: 'mine', places: {},
    objects: [o('pad', [0, 0, 0]), o('person', [9, 2.5, 0], 200, { pose: 'wave', shirt: '#b8352c' }, 'Person waving'), o('person', [15, -5, 0], 90, { path: 'circle', speed: 1.2, reach: 4, shirt: '#e0b12e', pants: '#3c3a36' }, 'Person walking'), o('person', [-8, 9, 0], -60, { pose: 'sit', shirt: '#2f5d9b' }, 'Person sitting'), o('dog', [11, 4.5, 0], 160), o('car', [6, -10, 0], 12, { color: '#d8dbdd' }),
      o('building', [22, 9, 0], -90, { w: 9, d: 7, floors: 2 }), o('tree', [5, 9, 0]), o('tree', [17, 1.5, 0], 40, { kind: 'pine' }), o('tree', [-6, -9, 0], 80), o('tree', [-13, 2, 0], 10, { kind: 'pine' }), o('tree', [12, -14, 0], 130, { leaf: '#5f8a3a' }), o('hill', [-20, -16, 0]),
      o('crate', [3.4, -3.2, 0], 15), o('crate', [4.1, -3.4, 0], 40), o('carton', [3.45, -3.2, 0.6], 25), o('carton', [2.1, 1.7, 0], 65), o('barrel', [2.5, -4.3, 0]), o('gate', [6, 0, 0]), o('fan', [0, 7, 0], -20), o('pole', [8, -4, 0], 90)] };
}
/* What a new visitor gets: the stunt drone at the training ground. */
const first = () => Object.assign(sample(), { base: 2, drone: P.FLEET.stunt.make(), pick: 'stunt', place: 'school', objects: L.objects('school'), env: clone(L.PLACES.school.env) });
const plain = p => JSON.stringify(p, (k, v) => k === 'id' ? undefined : v); // the same thing with other ids counts as the same
let proj, hist = [], hi = -1, tab = 'world', sel = { k: 'env' }, fly = null;
let own = null; // the player's own project, put aside while a race room has the simulator
let warned = false;
function keepBroken() { try { localStorage.setItem(KEY + '-broken', localStorage.getItem(KEY)); } catch (e) { /* no room for a copy */ } } // the old save stays there, in case someone wants to look at it
function store() { if (own) return; try { localStorage.setItem(KEY, JSON.stringify({ proj })); } catch (e) { if (!warned) { warned = true; toast('This browser could not keep your changes. Use File, Save project to a file.', 'bad', 7000); } } }
function commit() { if (own) return; const s = JSON.stringify(proj); if (hist[hi] === s) return; hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 80) hist.shift(); hi = hist.length - 1; store(); buttons(); }
function travel(d) { settle(); if (fly || own || !hist[hi + d]) return; hi += d; proj = JSON.parse(hist[hi]); if (sel.id && !byId(sel.id)) sel = { k: tab === 'drone' ? 'drone' : 'env' }; store(); refresh(true); }
const byId = id => proj.objects.find(o => o.id === id) || proj.drone.parts.find(p => p.id === id);
const buttons = () => { $('#undo').disabled = !!fly || !!own || hi <= 0; $('#redo').disabled = !!fly || !!own || hi >= hist.length - 1; $('#fly').textContent = fly ? 'Stop' : going ? 'Getting ready' : 'Fly'; $('#fly').className = fly ? 'stop' : 'go'; $('#fly').disabled = !R; const p = $('#pick'); if (!p.options.length) p.innerHTML = Object.entries(P.FLEET).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join(''); if (p.value !== proj.pick) p.value = proj.pick; const w = $('#where'); if (!w.options.length) w.innerHTML = Object.entries(L.PLACES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join(''); if (w.value !== proj.place) w.value = proj.place; };
const build = () => P.analyse(proj.drone, proj.env);
let told = { n: 0, text: '', bad: false }; function toast(t, c, ms) { told = { n: told.n + 1, text: t, bad: c === 'bad' }; const p = document.createElement('p'); p.textContent = t; if (c) p.className = c; $('#toasts').append(p); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); setTimeout(() => p.remove(), ms || 3200); }

/* ---------- 3D view ---------- */
let deck, benchSun, mirror, pic, suns, turf = null, floors = {}, stamps = 0; const RIM = { bench: null, air: null };
let ren, world, bench, camW, camD, orbW, orbD, gizW, gizD, sky, floor, gridW, meshes = new Map(), droneW, droneD, sigD = '', outline, scen = null, tool = 'translate', dirty = true, textures = {};
let studio = null, readyW, readyB, cold = true, heatNo = 0, going = false, benched = false, idle = 0; const HOMEVIEW = [[-7.5, -6.5, 4.6], [2.5, -0.5, 0.6]];
const lite = !!(g.Pocket && g.Pocket.touch), dots = () => Math.min(lite ? 1.5 : 2, devicePixelRatio || 1); // phones draw fewer dots and coarser shadows
/* The orange dots where the obstacle sensor has seen something. */
function newDots() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(9000), 3)); const d = new T.Points(g, new T.PointsMaterial({ color: '#ff9a3d', size: 0.07, transparent: true, opacity: 0.85 })); d.frustumCulled = false; d.layers.set(1); return d; }
function init3D() {
  S.init(); ren = new T.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' }); ren.debug.checkShaderErrors = /[?&]check/.test(location.search); /* asking for errors makes the browser wait */ ren.setPixelRatio(dots()); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05;
  world = new T.Scene(); sky = new S.Sky(world); suns = new Q3.SunMaps(ren, lite ? 2048 : 4096, lite ? 1536 : 3072); mirror = new Q3.Mirror(); pic = new Q3.Picture(ren); setPicture(); floor = new T.Mesh(S.groundSheet(), new T.MeshStandardMaterial()); floor.receiveShadow = true; world.add(floor);
  gridW = new T.Mesh(new T.PlaneGeometry(80, 80), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 at; varying float far; void main() { at = position.xy; vec4 v = modelViewMatrix * vec4(position, 1.0); far = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: 'varying vec2 at; varying float far; void main() { vec2 w = fwidth(at), d = abs(fract(at - 0.5) - 0.5) / max(w, vec2(1e-5)), l = (1.0 - min(d, 1.0)) * (1.0 - smoothstep(0.12, 0.45, w)); gl_FragColor = vec4(vec3(0.9), max(l.x, l.y) * 0.16 * (1.0 - smoothstep(20.0, 60.0, far))); }' })); gridW.position.z = 0.012; /* one metre squares that fade before they would shimmer */ gridW.layers.set(1); world.add(gridW); { const d = newDots(); d.visible = false; world.add(d); } // never shown: it lets the dots be made ready before a flight
  camW = new T.PerspectiveCamera(50, 1, 0.1, 4000); camW.position.set(...HOMEVIEW[0]); camW.layers.enable(1);
  /* The workshop: a repair mat on a bright table, under studio lamps. */
  bench = new T.Scene(); { const c = new T.Color('#eceeee').multiplyScalar(1.1), d = new T.DataTexture(new Float32Array([c.r, c.g, c.b, 1]), 1, 1, T.RGBAFormat, T.FloatType); d.needsUpdate = true; bench.background = d; bench.fog = new T.Fog('#fff', 1.6, 5); bench.fog.color.copy(c); }
  { const room = new T.Scene(), lamp = (x, y, z, w, h, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i * 1.02), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); }; room.background = new T.Color('#8f989d'); lamp(0, 0, 5, 5, 2.4, 9); lamp(5, 2, 2.5, 1.6, 3, 5); lamp(-4, -4, 2, 2, 2, 3); const pm = new T.PMREMGenerator(ren); studio = () => { bench.environment = pm.fromScene(room, 0.03).texture; }; bench.environmentIntensity = 0.5; }
  benchSun = new T.DirectionalLight('#fff3e2', 3.1); benchSun.position.set(0.62, 0.34, 1.02); benchSun.castShadow = true; benchSun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048); benchSun.shadow.camera.near = 0.05; benchSun.shadow.camera.far = 2.8; benchSun.shadow.bias = -0.0004; benchSun.shadow.normalBias = 0.0006; deck = new T.Group(); bench.add(benchSun, new T.HemisphereLight('#ffffff', '#9fb4c0', 0.12), deck);
  readyW = new g.Ready(ren, { scene: world, cam: camW, samples: () => LV[level].aa, mirror: () => level > 1 && !!scen && scen.waters.length > 0 });
  camD = new T.PerspectiveCamera(38, 1, 0.01, 30); camD.position.set(0.52, 0.46, 0.38); readyB = new g.Ready(ren, { scene: bench, cam: camD, samples: () => 4, mirror: () => quality !== '0' });
  const mk = (cam, tgt, min, max) => { const o = new OC(cam, ren.domElement); o.target.set(...tgt); o.minDistance = min; o.maxDistance = max; o.maxPolarAngle = 1.55; o.addEventListener('change', () => { dirty = true; }); o.update(); return o; }; orbW = mk(camW, HOMEVIEW[1], 0.4, 200); orbD = mk(camD, [0, 0, 0], 0.12, 4); orbD.maxPolarAngle = 3; orbD.enabled = false;
  const gz = (cam, scene, orb) => { const c = new TC(cam, ren.domElement), h = c.getHelper(); c.setSize(0.85); scene.add(h); c.addEventListener('dragging-changed', e => { orb.enabled = !e.value && (scene === world ? tab === 'world' : tab === 'drone') && !fly; if (!e.value) { pullGizmo(); commit(); panels(); } }); c.addEventListener('objectChange', () => { pullGizmo(); dirty = true; }); c.addEventListener('change', () => { dirty = true; }); return c; }; gizW = gz(camW, world, orbW); gizD = gz(camD, bench, orbD); gizD.setTranslationSnap(0.001); gizD.setRotationSnap(rad(1)); gizD.setSpace('world'); gizW.getRaycaster().layers.enableAll(); gizD.getRaycaster().layers.enableAll();
  outline = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: '#ff9a3d', depthTest: false, transparent: true })); outline.renderOrder = 5; outline.layers.enable(1); outline.visible = false;
  new ResizeObserver(resize).observe($('#view')); resize(); let dn = null; const c = ren.domElement; c.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY]; c.focus({ preventScroll: true }); }); c.addEventListener('pointerup', e => { if (dn && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 5 && e.button === 0) pickAt(e); dn = null; });
  c.addEventListener('webglcontextrestored', () => { suns.begin(); air = ''; if (benched) studio(); readyW.forget(); readyB.forget(); patterns = false; applyEnv(); heat(); }); requestAnimationFrame(loop);
}
/* Picture. Best: everything. Good: a little less sharp. Light: no mirrors, corner shading, grass blades or leaves. Fastest: for slow computers.
   dots for each screen point, smoothing of edges, looks for corner shading, looks for soft shadows, and how far away fine detail is drawn. */
const PICTURE = { auto: 'Automatic', 3: 'Best', 2: 'Good', 1: 'Light', 0: 'Fastest' }, LV = [{ dots: 0.75, aa: 0, ao: 0, sun: 8, far: 0.01 }, { dots: 1, aa: 4, ao: 0, sun: 8, far: 22 }, { dots: 1.25, aa: 4, ao: 8, sun: 10, far: 55 }, { dots: 1.75, aa: 4, ao: 16, sun: 16, far: 120 }];
const quality = new URLSearchParams(location.search).get('quality'), slow = { n: -40, t: 0, first: 0, done: false }; let level = 2, picture = 'auto', auto = null;
try { const k = JSON.parse(localStorage.getItem('fpvweb-picture')); if (k && Object.hasOwn(PICTURE, k.picture)) picture = k.picture; if (k && [0, 1, 2].includes(k.auto)) auto = Math.min(lite ? 1 : 2, k.auto + 1); } catch (e) { /* automatic */ } // each visit gives a better picture one more try
const keepPicture = () => { try { localStorage.setItem('fpvweb-picture', JSON.stringify({ picture, auto })); } catch (e) { /* not kept */ } };
function setPicture() { level = quality != null ? Math.max(0, Math.min(3, +quality || 0)) : picture !== 'auto' ? +picture : auto != null ? auto : lite ? 1 : 2; Object.assign(slow, { n: -40, t: 0, first: 0, done: false }); dirty = true; }
function choosePicture(v) { picture = String(v); if (picture === 'auto') auto = null; setPicture(); keepPicture(); }
/* On Automatic, a slow picture gets simpler one step at a time and stays there, also in later flights. If that does not help, the slowness has another cause and the good picture returns. */
function pace(ms) { if (quality != null || picture !== 'auto' || slow.done || ms > 500) return; if (++slow.n <= 0) return; slow.t += ms; if (slow.n < 40) return; const avg = slow.t / slow.n; slow.n = -15; slow.t = 0; if (fly) fly.fps = 1000 / avg; if (avg < 21) return; if (!slow.first) slow.first = avg; if (level > 0) { auto = --level; keepPicture(); } else { slow.done = true; if (avg > slow.first * 0.85) { auto = level = lite ? 1 : 2; keepPicture(); } } }
/* The workshop always gets a good picture, because it is drawn only when something changes. */
/* The table and its lamps are made the first time they are needed, or in a quiet moment before that. */
function setBench() { if (benched) return; benched = true; deck.add(M.repairMat()); studio(); }
function drawBench() {
  setBench();   if (!RIM.bench) RIM.bench = new T.Color('#dcecf6'); const low = quality === '0', v = ren.getDrawingBufferSize(new T.Vector2()), top = deck.position.z; camD.updateMatrixWorld(); deck.visible = camD.position.z > top + 0.002; ren.shadowMap.autoUpdate = true; Q3.uniforms().rFar.value = 99; Q3.light(benchSun, 0.16, RIM.bench, low ? 8 : 24, 0.05);
  if (!low && deck.visible) { mirror.size(v.x / 2, v.y / 2); const day = bench.background; bench.background = new T.Color('#56626a'); try { mirror.render(ren, bench, camD, top, [deck, outline, gizD.getHelper(), droneD.userData.cg, droneD.userData.fr]); } finally { bench.background = day; } } else mirror.off(); pic.draw(bench, camD, [0.05, 0.004, 0.03, 2.6, low ? 6 : 16], 4, 1);
}
const cone = { f: null, m: null }; function seesWater(c) { const f = cone.f || (cone.f = new T.Frustum()), m = cone.m || (cone.m = new T.Matrix4()); f.setFromProjectionMatrix(m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); return scen.wet.some(w => { if (w.isInstancedMesh && !w.boundingSphere) w.computeBoundingSphere(); return w.visible && f.intersectsObject(w); }); }
/* One picture of the world. eye: the spot around which shadows are drawn. p: the drone, agl its height above what is below it, v its speed. */
function drawWorld(c, eye, p, agl, v, t) {
  const q = LV[level], u = Q3.uniforms(), at = c.position; c.updateMatrixWorld(); if (scen) { scen.leafOn = level > 1; scen.look(at.x, at.y, at.z); } if (turf) { if (level > 1) turf.follow(at.x, at.y, at.z, t); else turf.mesh.visible = false; } u.rTime.value = t; sky.uni.tm.value = t; u.rFar.value = q.far;
  world.userData.stamp = proj.place + stamps; suns.update(world, sky.dir, RIM.air, eye, p, agl, q.sun, v); const w = level > 1 && scen ? scen.waterNear(at.x, at.y, 70) : null, s = Math.min(1, q.dots / ren.getPixelRatio());
  if (w && seesWater(c)) { const d = ren.getDrawingBufferSize(new T.Vector2()).multiplyScalar(s / 2), hide = [...scen.wet, gridW, outline, gizW.getHelper()]; if (turf) hide.push(turf.mesh); if (scen.leaves) hide.push(scen.leaves); if (fly && fly.dots) hide.push(fly.dots); mirror.size(d.x, d.y); mirror.render(ren, world, c, w.z, hide, w.k); } else mirror.off(); pic.draw(world, c, q.ao ? [0.1, 0.02, 1.1, 2.4, q.ao] : null, q.aa, s);
}
function drawEditor(now) { // the world or the workshop while nobody flies
  placeOutline(); if (tab === 'drone') return drawBench(); const o = orbW.target, p = [o.x, o.y, o.z]; follow(p); drawWorld(camW, p, p, 2, null, now / 1000);
}
function resize() { const r = $('#view').getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; ren.setPixelRatio(dots()); ren.setSize(r.width, r.height, false); for (const c of [camW, camD]) { c.aspect = r.width / r.height; c.updateProjectionMatrix(); } dirty = true; if (droneW && droneD && RIM.air && !cold) { if (fly) drawFlight(0); else { dirty = false; drawEditor(performance.now()); } } } // drawn at once: a canvas is empty after its size changes
/* Asks the browser to translate the surfaces that are in the picture now. Until they are there the last picture stays, but the page keeps working. */
async function heat() {
  const no = ++heatNo, r = tab === 'drone' && !fly ? readyB : readyW; if (tab === 'drone' && !fly) setBench(); r.ask(r.things(true)); if (r.waiting && !(fly && fly.t > 0) || !patterns) { cold = true; const first = !patterns; if (first) readyW.plans([...suns.plans(), ...pic.plans()]); await g.Noise.all(); patterns = true; await r.translated(15000); if (no !== heatNo) return; if (!first) { await r.run(() => false, true); if (no !== heatNo) return; } } cold = false; dirty = true; clearTimeout(idle); idle = setTimeout(quiet, 250);
}
/* In a quiet moment everything else is made ready too: first all that a flight in this world can show, then the workshop. */
let patterns = false, flight = null;
const prepare = () => { if (!flight || flight.no !== heatNo) { const n = flight = { no: heatNo }; n.core = new Promise(r => { n.all = readyW.run(null, false, () => r(true)).catch(e => { console.error(e); }).then(() => { r(false); if (flight === n) flight = null; }); }); } return flight; };
async function quiet() { if (cold) return; await prepare().all; if (fly || going || cold || flight) return; await g.Ready.tick(); setBench(); await readyB.run(() => !!fly || going || cold); }
/* Fly, as pressed by a person: the flight starts as soon as everything is ready, and the page never stops meanwhile. */
async function goFly() {
  if (fly || !R || own) return; if (going) { going = false; buttons(); return; } going = true; buttons(); const t = performance.now(); await g.Ready.tick();
  while (going && !fly && performance.now() - t < 12000 && (cold || !await Promise.race([prepare().core, g.Ready.tick()]))) await g.Ready.tick();
  if (!going) return; going = false; if (!fly) startFly(); buttons();
}
/* What the ground looks like close by: grass, slabs of concrete, or loose ground. */
function floorLook(k, map) {
  const soft = k === 'grass' || k === 'forest', m = floors[k] = floors[k] || Q3.dress(new T.MeshStandardMaterial({ roughness: soft ? 0.95 : k === 'snow' ? 0.8 : 0.9, color: soft ? S.TURF : { concrete: '#c4c1b9', snow: '#f2f4f6', sand: '#d8d2c6' }[k] || '#cdc7bb' }), soft ? { world: true, flat: true, kind: 'grass', size: 1.1, bump: 0.6, rough: 0.15, tint: 0.55, macro: 0.6, rim: 0 } : k === 'concrete' ? { world: true, flat: true, kind: 'stone', size: 1.6, bump: 0.18, rough: 0.25, tint: 0.16, macro: 0.18, rim: 0, after: S.SLABS + ' diffuseColor.rgb *= 1.0 - 0.45 * joint;' } : k === 'dirt' ? { world: true, flat: true, kind: 'stone', size: 1.2, bump: 0.55, rough: 0.2, tint: 0.4, macro: 0.4, rim: 0 } : { world: true, flat: true, kind: 'wave', size: k === 'sand' ? 1.3 : 2.4, bump: k === 'sand' ? 0.4 : 0.3, rough: 0.2, tint: k === 'sand' ? 0.16 : 0.06, macro: k === 'sand' ? 0.2 : 0.08, rim: 0 }); // one for each kind, so nothing is built twice
  m.map = map; floor.material = m; const id = soft ? proj.place + k : ''; if ((turf ? turf.id : '') !== id) { if (turf) turf.dispose(); turf = null; if (soft) { turf = new S.Turf(scen ? scen.data : { items: [], ground: () => 0 }, k === 'forest'); turf.id = id; world.add(turf.mesh); } } padClear();
}
const padClear = () => { if (turf) { const p = proj.objects.find(o => o.type === 'pad'); turf.clear(p ? p.pos : null); } };
let later = 0, air = ''; function applyEnv(quick) { // quick: while a slider moves, the reflections of the sky follow a moment later
  const e = proj.env; sky.set(e); textures[e.ground] = textures[e.ground] || S.groundTexture(e.ground, S.FLOOR / 10); if (scen) scen.light(sky, textures[e.ground]); floorLook(e.ground, textures[e.ground]); clearTimeout(later); const id = [e.hour, e.cloud, e.fog, e.ground, proj.place].join(), keep = !!sky.env && (quick || id === air); if (quick) later = setTimeout(applyEnv, 120); sky.surround(ren, S.GROUND[e.ground][0], keep); if (!keep) air = id; RIM.air = sky.uni.low.value.clone().multiplyScalar(0.5 + 0.5 * sky.level); meshes.forEach(m => { const l = m.g.userData.lamp; if (l) l.intensity = sky.day < 0.45 ? 70 : 0; }); stamps++; dirty = true;
}
function free(gr) { gr.traverse(m => { if (m.isLight) m.dispose && m.dispose(); }); gr.removeFromParent(); }
/* Swap the scenery when the project moves to another world. */
function syncPlace() {
  if ((scen ? scen.key : 'mine') === proj.place) return; if (scen) { scen.dispose(); scen = null; } const p = L.PLACES[proj.place]; if (p.make) { const k = proj.env.ground; textures[k] = textures[k] || S.groundTexture(k, S.FLOOR / 10); scen = new S.Scenery(proj.place, textures[k]); world.add(scen.g); }
  sky.reach(scen ? 0.0013 : 0.002); orbW.maxDistance = scen ? 600 : 200; const v = p.view || HOMEVIEW; camW.position.set(...v[0]); orbW.target.set(...v[1]); orbW.update(); applyEnv();
}
const groundAt = (x, y) => scen ? Math.round(scen.data.ground(x, y) * 100) / 100 : 0;
const follow = p => { sky.follow(p); floor.position.set(Math.round(p[0] / 10) * 10, Math.round(p[1] / 10) * 10, 0); }; // the ground repeats every 10 m, so it can move along unseen
function syncWorld() {
  syncPlace(); stamps++; padClear();
  const live = new Set(); let lampChange = false;
  for (const o of proj.objects) {
    live.add(o.id); const sig = o.type + JSON.stringify(o.props); let m = meshes.get(o.id);
    if (!m || m.sig !== sig) { if (m) { if (gizW.object === m.g) gizW.detach(); free(m.g); } m = { g: W.build(o), sig }; m.g.userData.id = o.id; if (W.TYPES[o.type].ghost) m.g.traverse(x => x.layers.set(1)); else { const mv = W.TYPES[o.type].mass != null || W.TYPES[o.type].move && o.props.path !== 'none' || /person|dog|fan/.test(o.type); m.g.traverse(x => { if (x.isMesh && x.castShadow) x.layers.enable(mv ? 5 : 4); }); } /* layer 4 throws still shadows, layer 5 moving ones */ world.add(m.g); meshes.set(o.id, m); lampChange = true; }
    m.o = o; m.g.visible = true; m.g.position.set(...o.pos); m.g.rotation.set(...o.rot.map(rad), 'ZYX'); m.g.scale.set(...o.scale);
  }
  meshes.forEach((m, id) => { if (!live.has(id)) { if (gizW.object === m.g) gizW.detach(); free(m.g); meshes.delete(id); } }); if (lampChange) applyEnv(); dirty = true;
}
function placeDrone(gr) { const pad = proj.objects.find(o => o.type === 'pad'), b = build(), low = Math.min(-b.frame.body[2] / 2, ...proj.drone.parts.filter(p => p.type !== 'guards').map(p => p.pos[2] - P.partSize(p)[2] / 2)) - Math.min(0.012, b.frame.arm * 0.06); const p = pad ? pad.pos : [0, 0, 0]; gr.position.set(p[0], p[1], p[2] + 0.03 - low); gr.rotation.set(0, 0, rad(pad ? pad.rot[2] : 0)); return low; }
function syncDrone() {
  const s = JSON.stringify([proj.drone.color, proj.drone.frame, proj.drone.motor, proj.drone.prop, proj.drone.parts.map(p => [p.id, p.type, p.model, p.type === 'custom' ? p.props : 0])]);
  if (s !== sigD) { sigD = s; gizD.detach(); droneW && free(droneW); droneD && free(droneD); droneW = M.drone(proj.drone); droneD = M.drone(proj.drone); droneW.traverse(m => { m.layers.set(1); if (m.isMesh && m.castShadow) m.layers.enable(5); }); droneW.userData.isDrone = true; const L = new T.SpotLight('#fff3d8', 0, 30, 0.5, 0.5, 1.4), lp = proj.drone.parts.find(p => p.type === 'light'); droneW.add(L, L.target); droneW.userData.lamp = L; world.add(droneW); bench.add(droneD); const cg = new T.Mesh(new T.SphereGeometry(0.006, 16, 12), new T.MeshBasicMaterial({ color: '#ffd23d', depthTest: false, transparent: true })); cg.renderOrder = 6; droneD.add(cg); droneD.userData.cg = cg; const fr = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: '#1f7fb5', transparent: true, opacity: 0.8 })); droneD.add(fr); droneD.userData.fr = fr; }
  for (const d of [droneW, droneD]) proj.drone.parts.forEach(p => { const m = d.userData.parts[p.id]; if (m) { m.position.set(...p.pos); m.rotation.set(...p.rot.map(rad), 'ZYX'); } });
  const lp = proj.drone.parts.find(p => p.type === 'light'), L = droneW.userData.lamp; if (lp) { L.position.set(...lp.pos); const q = new T.Vector3(1, 0, 0).applyEuler(new T.Euler(...lp.rot.map(rad), 'ZYX')); L.target.position.copy(L.position).add(q); }
  const b = build(); droneD.userData.cg.position.set(...b.com); placeDrone(droneW); { let low = 1; const t = new T.Box3(); droneD.position.set(0, 0, 0); droneD.updateMatrixWorld(true); [droneD.userData.base, ...Object.values(droneD.userData.parts)].forEach(q => { low = Math.min(low, t.setFromObject(q).min.z); }); deck.position.z = low; benchSun.position.set(0.62, 0.34, 1.02 + low); benchSun.target.position.set(0, 0, low); benchSun.target.updateMatrixWorld(); const c = benchSun.shadow.camera, q = Math.max(0.16, droneD.userData.reach * 1.6); c.left = c.bottom = -q; c.right = c.top = q; c.updateProjectionMatrix(); }
  const cam = proj.drone.parts.find(p => p.type === 'camera'), fr = droneD.userData.fr; fr.visible = !!cam; if (cam) { const h = Math.tan(rad(P.spec(cam).hfov) / 2) * 0.16, v = h * 0.75, c = [[0.16, h, v], [0.16, -h, v], [0.16, -h, -v], [0.16, h, -v]], a = []; c.forEach((x, i) => a.push(0, 0, 0, ...x, ...x, ...c[(i + 1) % 4])); fr.geometry.setAttribute('position', new T.Float32BufferAttribute(a, 3)); fr.position.set(...cam.pos); fr.rotation.set(...cam.rot.map(rad), 'ZYX'); }
  dirty = true;
}
function attach() {
  gizW.detach(); gizD.detach(); outline.removeFromParent(); outline.visible = false; if (fly) return;
  const scale1 = tool === 'scale'; let obj = null;
  if (tab === 'world' && sel.k === 'obj') { const m = meshes.get(sel.id); if (m) { obj = m.g; gizW.setMode(tool); gizW.attach(m.g); world.add(outline); } }
  if (tab === 'drone' && sel.k === 'part') { const m = droneD.userData.parts[sel.id]; if (m) { obj = m; gizD.setMode(scale1 ? 'translate' : tool); gizD.attach(m); droneD.add(outline); } }
  if (obj) { outline.visible = true; outline.userData.of = obj; } dirty = true;
}
function placeOutline() {
  const o = outline.userData.of; if (!outline.visible || !o || !o.parent) return; const sv = [o.position.clone(), o.quaternion.clone(), o.parent]; const inv = new T.Matrix4(), box = new T.Box3(), t = new T.Box3(); o.updateWorldMatrix(true, true); inv.copy(o.matrixWorld).invert(); o.traverse(m => { if (m.isMesh) { m.geometry.boundingBox || m.geometry.computeBoundingBox(); t.copy(m.geometry.boundingBox).applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld)); box.union(t); } }); if (box.isEmpty()) return;
  const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3()).multiplyScalar(1.04); o.updateMatrix(); outline.matrixAutoUpdate = false; outline.matrix.copy(o.matrix).multiply(new T.Matrix4().compose(c, new T.Quaternion(), s)); outline.matrixWorldNeedsUpdate = true;
}
const r3 = (v, n) => +v.toFixed(n);
function pullGizmo() {
  const gz = tab === 'drone' ? gizD : gizW, m = gz.object, o = m && byId(sel.id); if (!o) return; const n = tab === 'drone' ? 4 : 2, e = new T.Euler().setFromQuaternion(m.quaternion, 'ZYX');
  o.pos = [r3(m.position.x, n), r3(m.position.y, n), r3(m.position.z, n)]; o.rot = [e.x, e.y, e.z].map(v => r3(v * 180 / Math.PI, 1)); if (tab === 'world') o.scale = [m.scale.x, m.scale.y, m.scale.z].map(v => r3(Math.max(0.05, Math.abs(v)), 2)); if (tab === 'drone') syncDrone(); else { stamps++; if (o.type === 'pad') padClear(); } fillXYZ(); sheet();
}
const ray = () => rayc || (rayc = new T.Raycaster()); let rayc;
function pointer(e) { const r = ren.domElement.getBoundingClientRect(); return new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); }
function pickAt(e) {
  if (own) return;
  if (fly || g.Pocket && g.Pocket.on || (tab === 'drone' ? gizD : gizW).dragging) return; const rc = ray(); rc.layers.enableAll(); rc.setFromCamera(pointer(e), tab === 'drone' ? camD : camW);
  const roots = tab === 'drone' ? [droneD] : [...meshes.values()].map(m => m.g).concat(droneW), hit = rc.intersectObjects(roots, true).filter(h => h.object.isMesh && !(h.object.material.opacity === 0) && h.object !== droneD.userData.cg)[0]; let o = hit && hit.object, id = null, part = null;
  while (o) { if (o.userData.id) { id = o.userData.id; break; } if (o.userData.part) { part = o.userData.part; if (tab === 'drone') break; } if (o.userData.isDrone) { setTab('drone'); return; } o = o.parent; }
  if (tab === 'drone') select(part && byId(part) ? { k: 'part', id: part } : part === 'guards' ? { k: 'part', id: (proj.drone.parts.find(p => p.type === 'guards') || {}).id } : { k: 'drone' }); else select(id ? { k: 'obj', id } : { k: 'env' });
}
function select(s) { settle(); sel = s; attach(); panels(); }
function frameSel() { const drone = tab === 'drone', orb = drone ? orbD : orbW, cam = drone ? camD : camW, o = outline.visible && outline.userData.of; const b = o ? new T.Box3().setFromObject(o) : drone ? new T.Box3().setFromObject(droneD.userData.base) : new T.Box3().setFromObject(droneW), c = b.getCenter(new T.Vector3()), r = Math.max(drone ? 0.04 : 0.3, b.getSize(new T.Vector3()).length() / 2), d = cam.position.clone().sub(orb.target).normalize(); orb.target.copy(c); cam.position.copy(c).addScaledVector(d, r * 3.2); orb.update(); }
function viewFrom(d) { const drone = tab === 'drone', orb = drone ? orbD : orbW, cam = drone ? camD : camW, l = cam.position.distanceTo(orb.target); cam.position.copy(orb.target).add(new T.Vector3(...d).normalize().multiplyScalar(l)); orb.update(); }

/* ---------- flying ---------- */
const STEP = 1 / 500, MODES = { hover: 'Hover', level: 'Self-level', acro: 'Acro' }, VIEWS = ['chase', 'pilot', 'free'], VN = { chase: 'Behind', pilot: 'FPV', free: 'Free' };
const keys = new Set(), stick = { l: [0, 0], r: [0, 0], on: false };
function startFly() {
  if (!R || fly) return; going = false; settle(); const e = proj.env, rw = new R.World({ x: 0, y: 0, z: -e.gravity }); rw.timestep = STEP; rw.createCollider(R.ColliderDesc.cuboid(5000, 5000, 1).setTranslation(0, 0, -1).setFriction(0.8));
  const movers = [], loose = [], fans = proj.objects.filter(o => o.type === 'fan');
  proj.objects.forEach(o => {
    const t = W.TYPES[o.type], cs = W.colliders(R, o); if (!cs.length) return; const m = meshes.get(o.id), q = m.g.quaternion, moving = t.move && o.props.path !== 'none', isL = t.mass != null;
    const d = (isL ? R.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(0.2) : moving ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.fixed()).setTranslation(...o.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }), b = rw.createRigidBody(d);
    cs.forEach(c => { if (isL) c.setMass(Math.max(0.005, o.props.grams / 1000) / cs.length); rw.createCollider(c.setFriction(0.6).setRestitution(o.type === 'ball' ? 0.6 : 0.1), b); });
    if (moving) movers.push({ o, b, m }); if (isL) { const bb = new T.Box3().setFromObject(m.g), s = bb.getSize(new T.Vector3()); loose.push({ o, b, m, area: Math.max(0.01, (s.x * s.z + s.y * s.z) / 2), top: s.x * s.y }); } });
  const pad = proj.objects.find(o => o.type === 'pad'), solid = scen && new L.Solid(R, rw, scen.data), start = pad ? { pos: [pad.pos[0], pad.pos[1], pad.pos[2] + 0.03], yaw: rad(pad.rot[2]) } : { pos: [0, 0, 0.03], yaw: 0 }, wd = rad(e.windDir), wv = [Math.cos(wd) * e.wind, Math.sin(wd) * e.wind, 0];
  const wind = p => { const k = Math.min(1.25, Math.max(0.35, (Math.max(0.2, p[2]) / 10) ** 0.16)), f = fans.length ? W.fanWind(fans, p) : [0, 0, 0]; return [wv[0] * k + f[0], wv[1] * k + f[1], 0]; };
  const sim = new F.DroneSim(R, rw, clone(proj.drone), Object.assign({}, e), start, { wind, over: scen && ((a, z) => scen.data.roofs.over(a, z)) }), b = sim.b; if (solid) solid.near(start.pos);
  fly = { sim, rw, solid, movers, loose, wind, b, t: 0, acc: 0, last: performance.now(), paused: false, view: 'chase', log: [], rec: [], ev: 0, yawS: start.yaw, camP: null };
  if (!b.canFly) toast(b.warnings.find(w => w.level === 'stop').text, 'bad', 6000);
  fly.back = [camW.position.clone(), orbW.target.clone()]; gridW.visible = false; orbW.enabled = false; attach(); $('#hud').hidden = false; $('#sticks').hidden = !lite || g.Pocket.on; $('#boot') && $('#boot').remove(); showView(); suns.update(world, sky.dir, RIM.air, start.pos, start.pos, 0, 8); setPicture(); $('#map').hidden = !scen || !mapOn; g.Sound.start(); refresh(); ren.domElement.focus({ preventScroll: true }); heat();
}
function stopFly() { if (!fly) return; const f = fly; fly = null; g.Sound.stop(); f.rw.free(); if (f.dots) { world.remove(f.dots); f.dots.geometry.dispose(); f.dots.material.dispose(); } camW.position.copy(f.back[0]); orbW.target.copy(f.back[1]); orbW.enabled = true; orbW.update(); gridW.visible = true; $('#map').hidden = true; Object.assign(stick, { l: [0, 0], r: [0, 0], on: false, dl: 0, dr: 0 }); document.querySelectorAll('.stick i').forEach(i => { i.style.transform = ''; }); orbW.enabled = tab === 'world'; $('#hud').hidden = $('#sticks').hidden = $('#static').hidden = true; droneW.visible = true; keys.clear(); syncWorld(); droneW.userData.props.forEach(p => { p.userData.blades.visible = true; p.userData.disc.material.opacity = 0; }); droneW.userData.lamp.intensity = 0; droneW.rotation.order = 'XYZ'; syncDrone(); applyEnv(); refresh(); }
function resetFly() { if (own) return g.Racing.again(); const a = fly && { view: fly.view }; stopFly(); startFly(); if (a) { fly.view = a.view; panels(); } }
const v3 = a => new T.Vector3(a[0], a[1], a[2]), qt = a => new T.Quaternion(a[0], a[1], a[2], a[3]);
const mount = p => new T.Quaternion().setFromEuler(new T.Euler(...p.rot.map(rad), 'ZYX'));
function pad() {
  let a = null; try { a = [...navigator.getGamepads()].find(p => p && p.connected && p.axes.length >= 4); } catch (e) { return null; } if (!a) return null; const d = v => Math.abs(v) < 0.06 ? 0 : v, x = a.axes;
  return a.mapping === 'standard' ? { yaw: -d(x[0]), up: -d(x[1]), left: -d(x[2]), fwd: -d(x[3]), thr: null } : { left: -d(x[0]), fwd: d(x[1]), thr: (x[2] + 1) / 2, up: d(x[2]), yaw: -d(x[3]) };
}
function controls(dt) {
  const s = fly.sim, k = c => keys.has(c) ? 1 : 0, g0 = pad(), I = s.input; let t = { fwd: k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), left: k('KeyA') + k('ArrowLeft') - k('KeyD') - k('ArrowRight'), up: k('Space') - k('ShiftLeft') - k('ShiftRight'), yaw: k('KeyQ') - k('KeyE'), thr: null };
  const glass = g.Pocket && g.Pocket.sticks(); let hand = true; if (glass) t = glass; else if (stick.on) t = { yaw: -stick.l[0], up: -stick.l[1], left: -stick.r[0], fwd: -stick.r[1], thr: null }; else if (keys.size) { hand = false; if (g.Phone) g.Phone.handsOff(); } else if (g.Phone && g.Phone.sticks()) t = g.Phone.sticks(); else if (g0 && Math.abs(g0.fwd) + Math.abs(g0.left) + Math.abs(g0.yaw) + Math.abs(g0.up) > 0.02) t = g0; else hand = false;
  if (!hand && s.mode === 'acro') { t.fwd *= 0.55; t.left *= 0.55; t.yaw *= 0.6; } // a key is always a full stick, which is too much here
  ['fwd', 'left', 'up', 'yaw'].forEach(n => { const w = Math.max(-1, Math.min(1, t[n])), q = hand ? 0.02 : Math.abs(w) > Math.abs(I[n]) ? s.mode === 'hover' ? 0.12 : 0.1 : 0.06; /* sticks go through almost at once, like a real radio; keys ease in, so a tap is a small nudge */ I[n] += (w - I[n]) * (1 - Math.exp(-dt / q)); if (Math.abs(I[n]) < 0.004) I[n] = 0; }); I.thr = t.thr != null && s.mode !== 'hover' ? t.thr : null;
  if (!s.armed && I.up > 0.5 && !s.crashed && s.mode === 'hover' && fly.t > 0.2) s.takeoff(1.5);
}
function physics(dt) {
  const f = fly, s = f.sim; if (f.solid) { f.solid.near(s.p); f.loose.forEach(l => { const p = l.b.translation(), on = Math.hypot(p.x - s.p[0], p.y - s.p[1]) < 38; if (on !== l.b.isEnabled()) l.b.setEnabled(on); }); } f.acc = Math.min(0.1, f.acc + dt); let n = 0; const t0 = performance.now(); controls(dt);
  while (f.acc >= STEP) {
    f.acc -= STEP; f.t += STEP; n++;
    if (n % 4 === 1) f.movers.forEach(m => { const p = W.pose(m.o, f.t + 4 * STEP); m.b.setNextKinematicTranslation({ x: p.pos[0], y: p.pos[1], z: p.pos[2] }); m.b.setNextKinematicRotation({ x: 0, y: 0, z: Math.sin(p.yaw / 2), w: Math.cos(p.yaw / 2) }); });
    s.step(STEP);
    if (n % 2 === 0) looseForces(f, s);
    f.rw.step(); if (performance.now() - t0 > 70) { f.acc = 0; f.slow = 1; break; }
  }
  s.read(); if (scen) edges(f, s); if (!f.clear && f.t > 0.1) { f.clear = true; if (s.ray(s.p, [0, 0, 1], 0.3) < 0.01) note('Something stands on the start pad. Stop, then move it or the pad.', 'bad'); } if (f.t - (f.rt || 0) > 0.1) { f.rt = f.t; f.rec.push([f.t, s.p[0], s.p[1], s.p[2], V3(s.v), s.vbat, s.ibat, s.soc, s.mode]); if (f.rec.length > 9000) f.rec.shift(); }
  while (f.ev < s.events.length) { const e = s.events[f.ev++]; g.Sound.event(e.text, f.heard); note(e.text, e.type === 'stop' || e.type === 'hit' ? 'bad' : ''); }
  if (own) g.Racing.step(f, dt);
}
/* Water stops the drone, and the end of the scenery gives one warning. */
function edges(f, s) {
  if (!f.wet && s.p[2] < 0.25 && s.agl < 0.12 && scen.data.water(s.p[0], s.p[1])) { f.wet = true; s.disarm('The drone fell in the water. Reset to try again.'); s.crashed = true; panels(); }
  const e = L.PLACES[scen.key].edge, out = Math.abs(s.p[0]) > e[0] || Math.abs(s.p[1]) > e[1]; if (out && !f.out) note('You are leaving this world. Press H to fly home.', ''); f.out = out;
}
/* What the phone controller may do and see. */
const phoneApi = {
  toast, get picture() { return PICTURE[picture]; }, get racing() { return !!own; },
  letGo(why) { const f = fly; if (!f) return toast(why, 'bad'); const s = f.sim, held = s.armed; if (held && s.mode !== 'hover') { s.mode = 'hover'; s.sp.p = s.estP.slice(); panels(); } toast(why + (held ? ' Holding position.' : ''), 'bad', 5000); },
  press(b) {
    if ($('#help').open) $('#help').close(); if (b === 'picture') { const k = ['auto', '3', '2', '1', '0']; choosePicture(k[(k.indexOf(picture) + 1) % 5]); return; }
    if (own && !fly) { if (b === 'sound') ACT.sound(); else if (b !== 'stop') toast('The race has not started yet.'); return; }
    if (own) { if (b === 'stop') return g.Racing.menu(true); if (b === 'drone' || b === 'world') return toast('Leave the race room to change this.'); if (b === 'pause' && document.hidden || fly.paused && b !== 'view' && b !== 'sound' && b !== 'map' && b !== 'mode') return; }
    if (!fly) { if (b === 'drone') { const k = Object.keys(P.FLEET); pickDrone(k[(k.indexOf(proj.pick) + 1) % k.length]); } if (b === 'world') nextWorld(); if (b === 'sound') ACT.sound(); if (b === 'start') { if (!R) return toast('Still loading. Try again in a moment.'); goFly(); } return; } const f = fly, s = f.sim;
    if (b === 'stop') return stopFly(); if (b === 'takeoff') { if (f.paused) ACT.pause(); if (!s.armed) ACT.takeoff(); } else if (b === 'resume') { if (f.paused) ACT.pause(); }
    else if (b === 'view') { const v = g.Pocket && g.Pocket.on ? VIEWS.filter(k => k !== 'free') : VIEWS; f.view = v[(v.indexOf(f.view) + 1) % v.length]; } else if (b === 'mode') { const k = Object.keys(MODES); s.mode = k[(k.indexOf(s.mode) + 1) % 3]; if (s.mode === 'hover') s.sp.p = s.estP.slice(); toast(MODES[s.mode]); }
    else if (b === 'drone') { if (s.armed) toast('Land before you change drones.', 'bad'); else { const k = Object.keys(P.FLEET); pickDrone(k[(k.indexOf(proj.pick) + 1) % k.length]); } }
    else if (b === 'world') { if (s.armed) toast('Land before you change worlds.', 'bad'); else nextWorld(); }
    else if (['land', 'home', 'kill', 'pause', 'reset', 'flip', 'roll', 'sound', 'map'].includes(b)) ACT[b](); panels();
  },
  world: pickWorld, drone: pickDrone, home() { if (tab !== 'world') setTab('world'); },
  state() {
    const f = fly; if (!f) return { fly: false, go: 'start', ready: !!R, going, worldKey: proj.place, droneKey: proj.pick, sound: g.Sound.set.on, world: L.PLACES[proj.place].short, drone: P.FLEET[proj.pick].short, say: told.text, sayN: told.n, bad: told.bad }; const s = f.sim, z = Math.max(0, s.p[2] - s.home[2]);
    return { fly: true, sound: g.Sound.set.on, big: !!scen, map: !$('#map').hidden, world: L.PLACES[proj.place].short, drone: P.FLEET[proj.pick].short, go: f.paused ? own ? 'wait' : 'resume' : s.armed ? 'land' : s.crashed || s.up[2] < 0.5 ? 'reset' : 'takeoff', armed: s.armed, paused: f.paused && !own, mode: MODES[s.mode], view: VN[f.view], alt: fix(z, 1), spd: fix(V3(s.v), 1), bat: Math.round(s.soc * 100), state: f.paused ? own ? 'Get ready' : 'Paused' : flightState(f), say: told.text, sayN: told.n, bad: told.bad };
  },
};
/* What a race room (js/racing.js) may do with the simulator. The player's own world and drone are put aside, nothing is saved meanwhile, and both come back as they were. */
let extras = null; const raceApi = {
  toast, ready: () => !!R, fly: () => fly, world: () => world, get pick() { return own ? own.proj.pick : proj.pick; },
  use(p) {
    going = false; settle(); if (fly) stopFly(); // a flight that was getting ready does not start in the room
    if (!own) own = { proj, hist, hi, tab, cam: [camW.position.clone(), orbW.target.clone()] };
    proj = p; hist = []; hi = -1; sel = { k: 'env' }; document.body.classList.add('inroom'); if (!extras) world.add(extras = g.Racing.samples()); if (tab !== 'world') setTab('world'); refresh(true); camW.position.set(-26, -34, 30); orbW.target.set(38, 24, 0); orbW.update(); setTimeout(resize);
  },
  giveBack() {
    if (!own) return; if (fly) stopFly(); const o = own; own = null; ({ proj, hist, hi } = o); sel = { k: 'env' }; document.body.classList.remove('inroom'); setTab(o.tab); refresh(true); camW.position.copy(o.cam[0]); orbW.target.copy(o.cam[1]); orbW.update(); dirty = true; setTimeout(resize);
  },
  begin(view) { startFly(); if (fly) { fly.view = view; fly.paused = true; panels(); } return fly; },
  end() { if (fly) stopFly(); },
  /* The same drone, whole again and with a fresh battery, hovering at p. */
  dropIn(p, yaw) {
    const f = fly, was = f.sim; f.rw.removeRigidBody(was.body); if (f.solid) f.solid.near(p); const s = f.sim = new F.DroneSim(R, f.rw, clone(proj.drone), Object.assign({}, proj.env), { pos: [p[0], p[1], p[2] + was.belly], yaw }, was.hooks), b = f.b = s.b;
    s.home = was.home; s.mode = was.mode; s.armed = true; s.sp = { p: s.p.slice(), yaw }; s.w.fill(Math.sqrt(b.mass * proj.env.gravity / s.N / (b.rho * b.rotor.kT))); Object.assign(f, { ev: 0, wet: false, out: false, camP: null, camW: null, room: null, yawS: yaw, yawW: null, freeP: null }); panels(); return s;
  },
  mode(m) { const s = fly && fly.sim; if (!s) return; const k = Object.keys(MODES); s.mode = m || k[(k.indexOf(s.mode) + 1) % 3]; if (s.mode === 'hover') hold(); panels(); }, modeName: () => fly ? MODES[fly.sim.mode] : '',
};
const flightState = f => { const s = f.sim; return f.paused && own ? 'Get ready' : !s.armed ? 'Motors off' : s.auto ? { takeoff: 'Taking off', land: 'Landing', home: 'Going home', failsafe: 'Landing' }[s.auto.kind] : MODES[s.mode]; };
const V3 = v => Math.hypot(v[0], v[1], v[2]);
function looseForces(f, s) { // wind and prop wash push loose things
  const lift = s.thrust.reduce((a, b) => a + b, 0), A0 = s.b.rotor.A * s.N, vj = Math.sqrt(2 * lift / (s.b.rho * A0) + 1e-9), R0 = s.b.frame.arm + s.b.rotor.R;
  f.loose.forEach(l => { if (!l.b.isEnabled()) return; const p = l.b.translation(), v = l.b.linvel(), m = l.b.mass(), w = f.wind([p.x, p.y, p.z]); let ux = w[0], uy = w[1], uz = 0; const dx = p.x - s.p[0], dy = p.y - s.p[1], h = s.p[2] - p.z, r = Math.hypot(dx, dy); if (h > 0 && h < 8 && lift > 0.3) { const sp = R0 + 0.12 * h, dec = Math.min(1, 1.6 * R0 / sp), c = Math.exp(-((r / sp) ** 2)); uz = -vj * dec * c; if (p.z < 1.5) { const out = vj * dec * 0.75 * Math.exp(-(((r - sp) / (1.3 * sp)) ** 2)) * Math.exp(-h / 3) * Math.min(1, r / sp); ux += dx / (r || 1) * out; uy += dy / (r || 1) * out; } }
    const rx = ux - v.x, ry = uy - v.y, rz = uz - v.z, sp = Math.hypot(rx, ry), k = 0.5 * s.b.rho * 1.05, F0 = [k * l.area * sp * rx, k * l.area * sp * ry, k * l.top * Math.abs(rz) * rz], big = Math.hypot(...F0) > 0.12 * m * 9.81; if (l.b.isSleeping() && !big) return; l.b.resetForces(false); l.b.addForce({ x: F0[0], y: F0[1], z: F0[2] }, big); });
}
function note(t, c) { if (!fly) return; fly.log.push({ t: fly.t, text: t }); toast(t, c); renderLog(); }
const pilotCam = b => { const c = b.has.fpvcam; return c && (P.spec(c).link || b.has.vtx) ? c : null; };
/* Analog video: received power against distance, with a loss for anything solid in the way. 1 is a clean picture, 0 is only static. */
function videoSignal(f) {
  const c = pilotCam(f.b); if (!c) return 0; const s = f.sim, d = [s.home[0] - s.p[0], s.home[1] - s.p[1], s.home[2] + 1.7 - s.p[2]], L = Math.max(1, V3(d)), hit = s.ray(s.p, d.map(v => v / L), L) < L - 0.3 || !!scen && scen.data.roofs.blocked(s.p, s.home.map((v, i) => v + (i === 2 ? 1.7 : 0)));
  const mw = f.b.has.vtx ? f.b.has.vtx.props.mw : 200, dbm = 10 * Math.log10(mw) + 4 - 47.7 - 20 * Math.log10(L) - (hit ? 15 : 0) - (f.b.has.vtx && !f.b.has.vant ? 35 : 0); return Math.max(0, Math.min(1, (dbm + 92) / 17));
}
function drawStatic(on, q) {
  const c = $('#static'); c.hidden = !on; if (!on) return; const x = c.getContext('2d'), im = x.createImageData(c.width, c.height), a = 14 + 225 * (1 - q) ** 1.3, d = im.data; for (let y = 0, i = 0; y < c.height; y++) { const bar = Math.random() > q + 0.25 ? 1.5 : 0.8; for (let k = 0; k < c.width; k++, i += 4) { d[i] = d[i + 1] = d[i + 2] = Math.random() * 255; d[i + 3] = Math.min(255, a * bar); } } x.putImageData(im, 0, 0);
}
/* What the drone sounds like right now, as heard from the camera in use. */
function hear(cam, sp, dt) {
  const f = fly, s = f.sim, on = f.view === 'pilot' && pilotCam(f.b), e = cam.matrixWorld.elements, d = [sp[0] - cam.position.x, sp[1] - cam.position.y, sp[2] - cam.position.z], L = Math.hypot(...d), was = f.ear || { L, p: cam.position.clone() }, t = Math.max(dt, 0.004), far = Math.abs(L - was.L) > 3, v = on || far ? 0 : (L - was.L) / t, cv = Math.min(60, cam.position.distanceTo(was.p) / t);
  f.away = (f.away || 0) + (Math.max(-60, Math.min(60, v)) - (f.away || 0)) * Math.min(1, dt * 8); f.camV = (f.camV || 0) + (cv - (f.camV || 0)) * Math.min(1, dt * 5); f.ear = { L, p: cam.position.clone() };
  return f.heard = { w: s.w, health: s.health, R: s.b.rotor.R, blades: P.PROPS[s.drone.prop].blades, away: f.away, dist: on ? 0.5 : L, side: on ? 0 : (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / Math.max(1.5, L), onboard: !!on, air: s.airspeed || 0, camV: f.camV, rough: Math.min(1, s.vrs || 0), wind: V3(s.wind || [0, 0, 0]), place: proj.place, day: sky.day, bang: s.bang, low: s.armed && s.soc < 0.15 };
}

/* ---------- drawing ---------- */
let lastT = performance.now(), hudT = 0;
function loop(now) {
  requestAnimationFrame(loop); const gap = now - lastT, dt = Math.min(0.1, gap / 1000); lastT = now; if (document.hidden || cold) return;
  if (fly) { if (!fly.paused) physics(dt); if (fly) { drawFlight(dt); pace(gap); } if (now - hudT > 150) { hudT = now; hud(); } return; }
  if (own && g.Racing.watch()) { g.Racing.draw(camW, null); dirty = true; }
  const moves = hasMotion() && now - movedT > 32; if (!dirty && (!moves || going)) return; dirty = false;
  if (moves && !going) { movedT = now; meshes.forEach(m => { if (m.o.type === 'person' && m.o.props.pose === 'wave' || m.o.type === 'fan') W.animate(m.g, m.o, now / 1000, { moving: false }); }); } drawEditor(now);
}
let movedT = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)'), hasMotion = () => tab === 'world' && !calm.matches && proj.objects.some(o => o.type === 'fan' || o.props.pose === 'wave');
const chaseC = () => camF || (camF = new T.PerspectiveCamera(58, 1, 0.03, 4000)); let camF;
const lightWanted = f => !!(f.b.has.light && (f.light != null ? f.light : sky.day < 0.45));
const FAR = 240; // people and cars further off than this are not drawn
function moveThings(f) { // put moving and loose things where the physics has them
  f.movers.forEach(m => { const p = W.pose(m.o, f.t + f.acc); m.m.g.position.set(...p.pos); m.m.g.rotation.set(0, 0, p.yaw); }); f.loose.forEach(l => { const p = l.b.translation(), q = l.b.rotation(), v = l.b.linvel(); l.m.g.position.set(p.x + v.x * f.acc, p.y + v.y * f.acc, p.z + v.z * f.acc); l.m.g.quaternion.set(q.x, q.y, q.z, q.w); });
  if (scen) { const p = f.sim.p; meshes.forEach(m => { m.g.visible = Math.hypot(m.g.position.x - p[0], m.g.position.y - p[1]) < FAR; }); }
  meshes.forEach(m => { if (m.g.visible && (m.o.type === 'person' || m.o.type === 'dog' || m.o.type === 'fan')) { const mv = f.movers.find(k => k.m === m); W.animate(m.g, m.o, f.t + f.acc, { moving: !!mv }); } });
}
function drawFlight(dt) {
  const f = fly, s = f.sim, d = droneW, sp = f.paused || !s.armed ? s.p : F.V.add(s.p, F.V.mul(s.v, f.acc)), sq = f.paused || !s.armed ? s.q : F.Q.spin(s.q, s.om, f.acc); d.position.set(...sp); // drawn where it is now, not at the last physics step, so it moves evenly
  d.quaternion.copy(qt(sq));
  d.userData.props.forEach((p, i) => { const w = s.w[i], fast = w > 180; p.userData.blades.visible = !fast && s.health[i] > 0; p.userData.blades.rotation.z += p.userData.dir * w * dt; p.userData.disc.material.opacity = fast && s.health[i] > 0 ? 0.32 : 0; });
  s.lightOn = lightWanted(f); d.userData.lamp.intensity = s.lightOn && s.vbat > 6 ? 60 : 0;
  moveThings(f); drawSensed(f); follow(sp);
  const cam = chaseC(), r = $('#view').getBoundingClientRect(); cam.aspect = r.width / r.height; cam.layers.enable(1); let use = cam;
  if (f.view === 'free') { if (f.freeP) { const dl = d.position.clone().sub(f.freeP); camW.position.add(dl); orbW.target.add(dl); } else { orbW.target.copy(d.position); camW.position.copy(cam.position); } f.freeP = d.position.clone(); orbW.enabled = true; orbW.update(); use = camW; }
  else { f.freeP = null; orbW.enabled = false;
    if (f.view === 'chase' || (f.view === 'pilot' && !pilotCam(f.b))) { const sz = Math.max(0.6, Math.min(1.9, f.b.frame.arm / 0.155)); { const w1 = F.Q.yaw(sq), w0 = f.yawW == null ? w1 : f.yawW, q = Math.exp(-dt * 4), h = dt > 0 ? (1 - q) / (dt * 4) : 1; f.yawS += F.wrap(w0 - f.yawS) * (1 - q) + F.wrap(w1 - w0) * (1 - h); f.yawW = w1; } const want = new T.Vector3(sp[0] - Math.cos(f.yawS) * 1.7 * sz, sp[1] - Math.sin(f.yawS) * 1.7 * sz, Math.max(0.2, sp[2] + 0.62 * sz)); if (!f.camP) f.camP = want.clone(); const dir = want.clone().sub(d.position), L = dir.length(), hit = s.ray(s.p, dir.clone().normalize().toArray(), L); const room = hit < L ? Math.max(0.35, hit - 0.15) : L; f.room = Math.min(room, f.room == null ? L : f.room + (L - f.room) * (1 - Math.exp(-dt * 1.5))); if (f.room < L - 0.01) want.copy(d.position).addScaledVector(dir.normalize(), f.room); /* same lag whether frames come evenly or not */ { const w0 = f.camW || want, q = Math.exp(-dt * 9), h = dt > 0 ? (1 - q) / (dt * 9) : 1; if (w0.distanceTo(want) < 3) f.camP.multiplyScalar(q).addScaledVector(w0, h - q).addScaledVector(want, 1 - h); else f.camP.lerp(want, 1 - q); f.camW = want.clone(); } cam.fov = 56; cam.near = Math.min(0.1, sz * 0.25); cam.position.copy(f.camP); cam.up.set(0, 0, 1); cam.lookAt(d.position.x + Math.cos(f.yawS) * 0.6 * sz, d.position.y + Math.sin(f.yawS) * 0.6 * sz, d.position.z + 0.1 * sz); }
    else { const c = f.b.has.fpvcam, hf = P.spec(c).hfov; cam.position.copy(v3(F.V.add(sp, F.Q.rot(sq, c.pos)))); cam.quaternion.copy(qt(sq).multiply(mount(c)).multiply(S.Lens.FIX)); cam.fov = S.Lens.vfov(hf, cam.aspect); cam.near = 0.04; cam.layers.disable(1); }
    if (g.Pocket && g.Pocket.on && f.view === 'chase') cam.setViewOffset(r.width, r.height, 0, r.height * 0.13, r.width, r.height); else cam.clearViewOffset(); /* keeps the drone above the buttons on a phone */ }
  if (own) g.Racing.draw(use, r); drawWorld(use, use.position.toArray(), sp, Math.min(60, s.agl), s.v, f.t); g.Sound.frame(f.paused ? null : hear(use, sp, dt), dt, t => toast(t, '', 5000)); const pv = f.view === 'pilot' && !!pilotCam(f.b); drawStatic(pv, f.video == null ? 1 : f.video);
}
function hud() {
  const f = fly; if (!f) return; if (!$('#map').hidden) drawMap(f); const s = f.sim, set = (id, t) => { const e = document.getElementById(id); if (e && e.textContent !== t) e.textContent = t; };
  set('h-alt', fix(Math.max(0, s.p[2] - s.home[2]), 1) + ' m'); set('h-spd', fix(V3(s.v), 1) + ' m/s'); set('h-bat', pct(s.soc)); set('h-mode', flightState(f)); set('h-dist', fix(Math.hypot(s.p[0] - s.home[0], s.p[1] - s.home[1]), 0) + ' m');
  set('s-volt', fix(s.vbat, 1) + ' V'); set('s-amp', fix(s.ibat, 1) + ' A'); set('s-left', s.ibat > 0.3 ? fix(Math.max(0, s.soc - 0.1) * s.b.bat.mah / 1000 / s.ibat * 60, 0) + ' min' : 'Idle'); set('s-wind', fix(V3(s.wind || [0, 0, 0]), 1) + ' m/s'); set('s-pos', s.hasPosition ? (f.b.has.gps && f.b.has.flow ? 'GPS and optical flow' : f.b.has.gps ? 'GPS' : 'Optical flow') : 'None, drifting'); const av = s.avoid; radar(document.getElementById('g-radar'), f); set('s-front', av.on ? (s.drone.tune.avoid === false ? 'Avoidance off' : s.mode !== 'hover' ? 'Hover mode only' : av.near > 20 ? 'Clear' : fix(av.near, 1) + ' m' + (av.active ? ', avoiding' : '')) : !f.b.has.range ? 'No sensor' : s.front === Infinity ? 'Clear' : fix(s.front, 1) + ' m' + (s.braking ? ', braking' : '')); f.video = videoSignal(f); set('s-video', !pilotCam(f.b) ? 'No video link' : pct(f.video)); set('s-thr', pct(s.duty.reduce((a, b) => a + b, 0) / s.N));
  [['g-alt', 3, '#7fc4f2', 0], ['g-volt', 5, '#f0c04a', null]].forEach(([id, i, col, lo]) => spark(document.getElementById(id), f.rec.slice(-600).map(r => r[i]), col, lo));
}
/* The whole world from above, with the drone and the pad on it. */
let mapOn = true, mapImg = null;
function mapBase() {
  if (mapImg && mapImg.key === scen.key) return mapImg; const e = L.PLACES[scen.key].edge, k = 640 / Math.max(e[0], e[1]) / 2, c = document.createElement('canvas'); c.width = Math.round(e[0] * 2 * k); c.height = Math.round(e[1] * 2 * k); const x = c.getContext('2d'), D = scen.data; x.fillStyle = S.GROUND[L.PLACES[scen.key].env.ground][0]; x.fillRect(0, 0, c.width, c.height); x.translate(c.width / 2, c.height / 2); x.scale(k, -k);
  if (D.land) for (let a = -e[0]; a < e[0]; a += 5) for (let b = -e[1]; b < e[1]; b += 5) { const h = D.ground(a, b), s = 1 + (D.ground(a - 5, b + 5) - h) * 0.045; if (h <= 0) continue; const q = h > 175 ? [232, 237, 240] : h > 130 ? [140, 138, 130] : [92, 112, 68]; x.fillStyle = `rgb(${q.map(v => Math.max(0, Math.min(255, v * Math.max(0.55, Math.min(1.25, s))) | 0))})`; x.fillRect(a, b, 5.4, 5.4); }
  D.items.filter(i => i.k !== 'hit' && i.k !== 'link' && i.k !== 'pool' && Math.max(i.s[0], i.s[1]) > 1.1 && !(i.k === 'cyl' && i.s[0] < 1)).map(i => [i, i.p[2] + i.s[2] / 2 + (i.ghost && i.s[2] === 1 ? +(/\d/.exec(i.k) || [0])[0] - 5 : 0)]).sort((a, b) => a[1] - b[1]).forEach(([i]) => { const r = L.turn(i.q, [1, 0, 0]); x.save(); x.translate(i.p[0], i.p[1]); x.rotate(Math.atan2(r[1], r[0])); x.fillStyle = i.c; if (/disc|cyl|cone|blob|dome/.test(i.k)) { x.beginPath(); x.ellipse(0, 0, i.s[0] / 2, i.s[1] / 2, 0, 0, 7); x.fill(); } else x.fillRect(-i.s[0] / 2, -i.s[1] / 2, i.s[0], i.s[1]); x.restore(); });
  c.key = scen.key; c.k = k; return mapImg = c;
}
function drawMap(f) {
  const c = $('#map'), b = mapBase(), w = c.clientWidth, h = Math.round(w * b.height / b.width), d = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d'), m = w / b.width * b.k, s = f.sim, at = p => [Math.max(4, Math.min(w - 4, w / 2 + p[0] * m)), Math.max(4, Math.min(h - 4, h / 2 - p[1] * m))]; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } x.setTransform(d, 0, 0, d, 0, 0); x.drawImage(b, 0, 0, w, h);
  const dot = (p, r, col) => { const q = at(p); x.fillStyle = col; x.strokeStyle = '#16181a'; x.lineWidth = 1; x.beginPath(); x.arc(q[0], q[1], r, 0, 7); x.fill(); x.stroke(); }; if (own) g.Racing.dots(dot); else dot(s.home, 4, '#f0b429'); const q = at(s.p); x.save(); x.translate(q[0], q[1]); x.rotate(-s.yaw); x.fillStyle = '#fff'; x.strokeStyle = '#16181a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(9, 0); x.lineTo(-6, 5.5); x.lineTo(-3, 0); x.lineTo(-6, -5.5); x.closePath(); x.fill(); x.stroke(); x.restore();
}
function radar(c, f) { // what the obstacle sensors have mapped, from above
  if (!c) return; const s = f.sim, a = s.avoid, w = c.clientWidth, h = c.clientHeight, k = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d'), m = h / 20, cy = h * 0.62, C = Math.cos(s.yaw), Sn = Math.sin(s.yaw), e = s.estP; c.width = w * k; c.height = h * k; x.scale(k, k);
  const at = (X, Y) => { const dx = X - e[0], dy = Y - e[1]; return [w / 2 + (dx * Sn - dy * C) * m, cy - (dx * C + dy * Sn) * m]; }; x.strokeStyle = '#ffffff1c'; for (let r = 2; r <= 12; r += 2) { x.beginPath(); x.arc(w / 2, cy, r * m, 0, 7); x.stroke(); }
  a.units.forEach(u => { const R = Math.min(14, a.reach(u.kind)) * m, v = P.PARTS[u.kind].view * Math.PI / 360, o = -(u.part.rot ? u.part.rot[2] : 0) * Math.PI / 180 - Math.PI / 2; x.fillStyle = '#7fc4f216'; x.beginPath(); if (v < 3) x.moveTo(w / 2, cy); x.arc(w / 2, cy, R, o - v, o + v); x.fill(); });
  x.fillStyle = '#ff9a3d'; for (const p of a.map.values()) { if (p.n < 3 || Math.abs(p.p[2] - e[2]) > 0.7) continue; const q = at(p.p[0], p.p[1]); x.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3); }
  if (a.active && a.path && a.path.length) { x.strokeStyle = '#53c7f0'; x.lineWidth = 2; x.beginPath(); x.moveTo(w / 2, cy); a.path.forEach(p => x.lineTo(...at(p[0], p[1]))); x.stroke(); }
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w / 2, cy - 8); x.lineTo(w / 2 + 5.5, cy + 6); x.lineTo(w / 2 - 5.5, cy + 6); x.fill();
}
function drawSensed(f) { // the same points in the 3D view
  const a = f.sim.avoid; if (!a.on) return; if (!f.dots) world.add(f.dots = newDots());
  if ((f.dk = (f.dk || 0) + 1) % 4 !== 1) return; const b = f.dots.geometry.attributes.position, e = f.sim.err, p = f.sim.p; let n = 0; for (const c of a.map.values()) { if (n >= 3000) break; if (c.n < 3 || Math.abs(c.p[0] - p[0]) > 14 || Math.abs(c.p[1] - p[1]) > 14) continue; b.setXYZ(n++, c.p[0] - e[0], c.p[1] - e[1], c.p[2] - e[2]); } b.needsUpdate = true; f.dots.geometry.setDrawRange(0, n);
}
function spark(c, d, col, lo) { if (!c || d.length < 2) return; const w = c.clientWidth, h = c.clientHeight, k = Math.min(2, devicePixelRatio || 1); c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.scale(k, k); let a = Math.min(...d), b = Math.max(...d); if (lo != null) a = Math.min(a, lo); if (b - a < 0.5) b = a + 0.5; x.strokeStyle = col; x.lineWidth = 1.8; x.beginPath(); d.forEach((v, i) => x.lineTo(i / (d.length - 1) * w, h - 5 - (v - a) / (b - a) * (h - 10))); x.stroke(); x.fillStyle = '#a9adb2'; x.font = '12px Barlow,sans-serif'; x.fillText(fix(b, 1), 5, 13); x.fillText(fix(a, 1), 5, h - 4); }

/* ---------- panels ---------- */
const CTX = { obj: () => byId(sel.id), part: () => byId(sel.id), drone: () => proj.drone, env: () => proj.env };
/* A number that was typed but not finished belongs to the thing that was selected then. */
const settle = () => { const a = document.activeElement; if (a && a.dataset && a.dataset.p) a.blur(); }, whose = () => [proj.place, proj.pick, tab, sel.k, sel.id].join(); let shown = '';
const get = p => { const [c, k] = p.split(':'); return k.split('.').reduce((o, x) => o == null ? o : o[x], CTX[c]()); };
function put(p, v) { const [c, k] = p.split(':'), a = k.split('.'), l = a.pop(); a.reduce((o, x) => o[x], CTX[c]())[l] = v; }
const row = (label, p, html, cls) => `<div class="f"><label for="${p}"${cls ? ` class="${cls}" data-scrub="${p}"` : ''}>${label}</label>${html}</div>`;
const num = (label, p, min, max, step, unit) => row(label, p, `<span class="unit"><input type="number" id="${p}" data-p="${p}" value="${esc(get(p))}" min="${min}" max="${max}" step="${step}">${unit ? `<i>${unit}</i>` : ''}</span>`, 'scrub');
const rng = (label, p, min, max, step, f) => row(label, p, `<span class="rng"><input type="range" id="${p}" data-p="${p}" data-f="${f || ''}" value="${get(p)}" min="${min}" max="${max}" step="${step}"><output>${fmt(get(p), f)}</output></span>`);
const opt = (label, p, list) => row(label, p, `<select id="${p}" data-p="${p}">${list.map(([v, t]) => `<option value="${v}"${String(get(p)) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`);
const chk = (label, p) => row(label, p, `<input type="checkbox" id="${p}" data-p="${p}"${get(p) ? ' checked' : ''}>`), col = (label, p) => row(label, p, `<input type="color" id="${p}" data-p="${p}" value="${esc(get(p))}">`), txt = (label, p) => row(label, p, `<input type="text" id="${p}" data-p="${p}" value="${esc(get(p))}" maxlength="40">`);
const xyz = (label, p, step, k) => `<div class="f"><span>${label}</span><span class="xyz">${[0, 1, 2].map(i => `<input type="number" aria-label="${label} ${'XYZ'[i]}" data-p="${p}.${i}" data-k="${k || 1}"${k ? ` min="${-k}" max="${k}"` : /pos$/.test(p) ? ' min="-3000" max="3000"' : /rot$/.test(p) ? ' min="-3600" max="3600"' : /scale$/.test(p) ? ' min="0.05" max="100"' : ''} step="${step}" value="${r3(get(p)[i] * (k || 1), 2)}">`).join('')}</span></div>`;
const fmt = (v, f) => f === 'hour' ? `${String(Math.floor(v) % 24).padStart(2, '0')}:${String(Math.round(v % 1 * 60)).padStart(2, '0')}` : f === '%' ? pct(v) : f === 'x' ? fix(v, 2) + 'x' : f === 'dir' ? ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'][Math.round(v / 45) % 8] + ' ' + v + '°' : v + (f ? ' ' + f : '');
const sec = (t, b, extra) => `<section class="p"><h2>${t}${extra || ''}</h2>${b}</section>`, models_ = m => Object.entries(m).map(([k, v]) => [k, v.name]);
function fillXYZ() { document.querySelectorAll('.xyz input').forEach(i => { if (i !== document.activeElement) i.value = r3(get(i.dataset.p) * +i.dataset.k, 2); }); }

function shelf(groups, act, taken) { return groups.map(([n, l]) => `<h3>${n}</h3><div class="shelf">${l.map(([k, t]) => `<button data-${act}="${k}"${taken(k) ? ' class="has" title="Already added"' : ''}>${t}</button>`).join('')}</div>`).join(''); }
const groupBy = o => { const m = new Map(); for (const k in o) { if (!m.has(o[k].group)) m.set(o[k].group, []); m.get(o[k].group).push([k, o[k].name]); } return [...m]; };
function left() {
  if (fly) return leftFly(); if (tab === 'world') return sec('Choose a world', `<div class="hangar">${Object.entries(L.PLACES).map(([k, v]) => `<button data-world="${k}" aria-pressed="${k === proj.place}"><b>${v.name}</b><small>${v.about}</small></button>`).join('')}</div><p>Each world keeps the changes you make to it.</p><div class="row"><button data-do="fresh">Undo all changes to this world</button></div>`) + sec('Add to this world', shelf(groupBy(W.TYPES), 'add', k => W.TYPES[k].only && proj.objects.some(o => o.type === k)));
  const d = proj.drone; return sec('Choose a drone', `<div class="hangar">${drones().map(([k, v]) => `<button data-drone="${k}" aria-pressed="${k === proj.pick}"><b>${v.name}</b><small>${v.about}</small></button>`).join('')}</div><p>Each drone keeps the changes you make to it.</p><div class="row"><button data-do="factory">Undo all changes to this drone</button></div>`) + sec('Airframe', opt('Frame', 'drone:frame', models_(P.FRAMES)) + opt('Motors', 'drone:motor', models_(P.MOTORS)) + opt('Propellers', 'drone:prop', models_(P.PROPS))) + sec('Add a part', shelf(groupBy(P.PARTS), 'part', k => P.PARTS[k].one && d.parts.some(p => p.type === k)));
}
function leftFly() {
  const f = fly, s = f.sim, a = s.armed, no = a ? '' : ' disabled';
  const tricks = s.b.twr < 2.5 || s.rateMax < 6 ? '<p>This drone is too heavy for flips. Pick a lighter one at the top.</p>' : `<div class="shelf"><button data-do="front"${no}>Front flip</button><button data-do="back"${no}>Back flip</button><button data-do="rollL"${no}>Roll left</button><button data-do="rollR"${no}>Roll right</button></div><p>Fly above 3 m first. Keys: Z flips, C rolls. Hold S or A for the other way.</p>`;
  return sec('Fly', `<div class="shelf"><button data-do="takeoff"${a ? ' disabled' : ''}>Take off</button><button data-do="land"${a ? '' : ' disabled'}>Land</button><button data-do="home"${a ? '' : ' disabled'}>Return home</button><button data-do="kill"${a ? '' : ' disabled'}>Stop motors</button><button data-do="pause">${f.paused ? 'Resume' : 'Pause'}</button><button data-do="reset">Reset</button></div><div class="f"><label for="fm">Flight mode</label><select id="fm">${Object.entries(MODES).map(([k, t]) => `<option value="${k}"${s.mode === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>${f.b.has.light ? `<div class="f"><label for="fl">Spotlight</label><input type="checkbox" id="fl"${lightWanted(f) ? ' checked' : ''}></div>` : ''}<p>${matchMedia('(pointer:coarse)').matches ? 'Left stick climbs and turns. Right stick moves.' : 'Move with W A S D, turn with Q and E, climb with Space, descend with Shift.' + ' Or use your phone: click Phone at the top.'}</p>`)
    + sec('Sound', `<div class="f"><label for="snd">On</label><input type="checkbox" id="snd"${g.Sound.set.on ? ' checked' : ''}></div><div class="f"><label for="vol">Volume</label><span class="rng"><input type="range" id="vol" min="0" max="1" step="0.05" value="${g.Sound.set.vol}"><output>${Math.round(g.Sound.set.vol * 100)}%</output></span></div>`)
    + sec('Picture', `<div class="f"><label for="pict">Quality</label><select id="pict">${['auto', 3, 2, 1, 0].map(k => `<option value="${k}"${String(k) === picture ? ' selected' : ''}>${PICTURE[k]}</option>`).join('')}</select></div><p>Automatic makes the picture simpler when the computer is slow.</p>`)
    + sec('Stunts', tricks) + sec('Obstacle avoidance', leftAvoid(f))
    + sec('Flight log', `<ol class="log" id="log" style="padding:0"></ol><div class="row"><button data-do="csv">Save flight data</button></div>`);
}
function leftAvoid(f) {
  const a = f.sim.avoid, t = f.sim.drone.tune; if (!a.on) return '<p>This drone has no obstacle sensor, so it will fly into things in its way.</p><div class="row"><button data-do="addsense">Add a depth camera and restart</button></div>';
  return `<div class="f"><label for="av">Avoid obstacles</label><input type="checkbox" id="av"${t.avoid !== false ? ' checked' : ''}></div><div class="f"><label for="avm">Extra gap</label><span class="rng"><input type="range" id="avm" min="0.2" max="1.5" step="0.1" value="${t.margin}"><output>${fmt(t.margin, 'm')}</output></span></div><p>Works in Hover mode.${a.flat ? ' The lidar sees one flat slice, so it can miss low walls and high branches.' : a.units.some(u => u.kind === 'lidar') ? '' : ' This sensor looks only ahead, so it cannot see people coming from the side or behind.'}</p>`;
}
function renderLog() { const e = $('#log'); if (!e || !fly) return; e.innerHTML = fly.log.slice(-40).reverse().map(l => `<li><time>${Math.floor(l.t / 60)}:${String(Math.floor(l.t % 60)).padStart(2, '0')}</time><span>${esc(l.text)}</span></li>`).join(''); }

function right() {
  if (fly) return sec('Drone', `<dl class="kv">${[['Battery voltage', 's-volt'], ['Current', 's-amp'], ['Time left', 's-left'], ['Throttle', 's-thr'], ['Position from', 's-pos'], ['Nearest obstacle', 's-front'], ['Video signal', 's-video'], ['Wind here', 's-wind']].map(([a, b]) => `<dt>${a}</dt><dd id="${b}"></dd>`).join('')}</dl>`)
    + (fly.sim.avoid.on ? sec('Around the drone', '<canvas class="radar" id="g-radar" role="img" aria-label="Map of the obstacles the drone has sensed, seen from above"></canvas><p>Seen from above, drone facing up. Rings are 2 m apart. Orange is what it has sensed, blue is its planned way round.</p>') : '')
    + sec('Last minute', '<h3>Height (m)</h3><canvas class="spark" id="g-alt"></canvas><h3>Battery (V)</h3><canvas class="spark" id="g-volt"></canvas>');
  if (tab === 'drone') return rightDrone();
  const list = `<ul class="list"><li><button data-sel="env"${sel.k === 'env' ? ' aria-current="true"' : ''}>Weather and ground</button></li>${proj.objects.map(o => `<li><button data-sel="${o.id}"${sel.id === o.id ? ' aria-current="true"' : ''}><span>${esc(o.name)}</span><small>${esc(o.name === W.TYPES[o.type].name ? '' : W.TYPES[o.type].name)}</small></button></li>`).join('')}</ul>`;
  let b; const o = sel.k === 'obj' && byId(sel.id);
  if (!o) b = sec('Weather and ground', rng('Time of day', 'env:hour', 0, 23.75, 0.25, 'hour') + rng('Cloud', 'env:cloud', 0, 1, 0.05, '%') + rng('Fog', 'env:fog', 0, 1, 0.05, '%') + rng('Wind', 'env:wind', 0, 20, 0.5, 'm/s') + rng('Blows towards', 'env:windDir', 0, 345, 15, 'dir') + rng('Gusts', 'env:gusts', 0, 10, 0.5, 'm/s') + opt('Ground', 'env:ground', Object.keys(S.GROUND).map(k => [k, k[0].toUpperCase() + k.slice(1)])) + num('Air temperature', 'env:temperature', -30, 50, 1, '°C') + num('Height above sea', 'env:altitude', 0, 6000, 100, 'm') + num('Gravity', 'env:gravity', 1.6, 25, 0.01, 'm/s²') + chk('Crashes break parts', 'env:damage'));
  else {
    const p = o.props, t = W.TYPES[o.type]; let f = txt('Name', 'obj:name') + xyz('Position (m)', 'obj:pos', 0.1) + xyz('Rotation (°)', 'obj:rot', 5) + (o.type === 'pad' ? '' : xyz('Scale', 'obj:scale', 0.05));
    if (o.type === 'person') f += opt('Pose', 'obj:props.pose', [['stand', 'Standing'], ['wave', 'Waving'], ['sit', 'Sitting'], ['lie', 'Lying down']]);
    if (t.move) f += opt('Moves', 'obj:props.path', [['none', 'Stays still'], ['line', 'Back and forth'], ['circle', 'In a circle'], ['block', 'Round a square']]) + (p.path !== 'none' ? num('Speed', 'obj:props.speed', 0.1, 30, 0.1, 'm/s') + num(p.path === 'circle' ? 'Circle radius' : p.path === 'block' ? 'Side length' : 'Distance', 'obj:props.reach', 0.5, 500, 0.5, 'm') : '');
    if (o.type === 'tree') f += opt('Kind', 'obj:props.kind', [['leafy', 'Leafy'], ['pine', 'Pine']]); if (o.type === 'building') f += num('Width', 'obj:props.w', 2, 60, 1, 'm') + num('Depth', 'obj:props.d', 2, 60, 1, 'm') + num('Floors', 'obj:props.floors', 1, 20, 1); if (o.type === 'fan') f += num('Air speed', 'obj:props.wind', 0, 40, 0.5, 'm/s') + num('Reach', 'obj:props.reach', 2, 40, 1, 'm'); if (o.type === 'pole') f += chk('Lit at night', 'obj:props.on'); if (p.grams != null) f += num('Weight', 'obj:props.grams', 5, 500000, 10, 'g');
    [['color', 'Colour'], ['shirt', 'Shirt'], ['pants', 'Trousers'], ['skin', 'Skin'], ['hair', 'Hair'], ['coat', 'Coat'], ['leaf', 'Leaves']].forEach(([k, l]) => { if (p[k] != null) f += col(l, 'obj:props.' + k); });
    b = sec(esc(o.name), f + `<div class="row"><button data-do="ground">Drop to ground</button>${t.only ? '' : '<button data-do="dup">Duplicate</button>'}<button data-do="del">Delete</button></div>`);
  }
  return sec('In this world', list) + b;
}
function rightDrone() {
  const d = proj.drone, list = `<ul class="list"><li><button data-sel="drone"${sel.k === 'drone' ? ' aria-current="true"' : ''}>Whole drone</button></li>${d.parts.map(p => `<li><button data-sel="${p.id}"${sel.id === p.id ? ' aria-current="true"' : ''}><span>${esc(p.name)}</span><small>${p.type === 'guards' ? '' : fix(P.partMass(p) * 1000, 0) + ' g'}</small></button></li>`).join('')}</ul>`, p = sel.k === 'part' && byId(sel.id); let b;
  if (p) { const t = P.PARTS[p.type]; b = sec(esc(p.name), `<p>${t.about}</p>${P.spec(p).from ? `<p>Weight: ${esc(P.spec(p).from)}.</p>` : ''}` + (p.type === 'custom' ? txt('Name', 'part:name') : '') + (t.models ? opt('Model', 'part:model', models_(t.models)) : '') + (t.fixed ? '' : xyz('Position (mm)', 'part:pos', 1, 1000) + xyz('Rotation (°)', 'part:rot', 5)) + (p.type === 'fpvcam' || p.type === 'light' ? num('Tilt down', 'part:rot.1', -90, 90, 5, '°') : '') + (p.type === 'vtx' ? opt('Power', 'part:props.mw', Object.keys(P.VTXW).map(k => [k, k + ' mW'])) : '') + (p.type === 'range' ? num('Reach', 'part:props.reach', 1, 40, 1, 'm') : '') + (p.type === 'custom' ? num('Weight', 'part:props.grams', 0, 5000, 5, 'g') + num('Length', 'part:props.sx', 2, 400, 1, 'mm') + num('Width', 'part:props.sy', 2, 400, 1, 'mm') + num('Height', 'part:props.sz', 2, 400, 1, 'mm') + num('Power', 'part:props.watts', 0, 40, 0.5, 'W') : '') + `<div class="row"><button data-do="del">Remove part</button></div>`); }
  else b = sec('Handling', rng('Top speed', 'drone:tune.speed', 2, 40, 1, 'm/s') + rng('Largest lean', 'drone:tune.tilt', 10, 75, 1, '°') + rng('Spin speed', 'drone:tune.rate', 100, 1000, 10, '°/s') + rng('Climb speed', 'drone:tune.climb', 1, 12, 0.5, 'm/s') + rng('Stick power', 'drone:tune.punch', 1.2, 8, 0.1, 'x') + rng('Sharpness (P)', 'drone:tune.p', 0.3, 3, 0.05, 'x') + rng('Steadiness (I)', 'drone:tune.i', 0, 3, 0.05, 'x') + rng('Damping (D)', 'drone:tune.d', 0, 3, 0.05, 'x') + chk('Avoid obstacles', 'drone:tune.avoid') + rng('Extra gap', 'drone:tune.margin', 0.2, 1.5, 0.1, 'm') + '<p>1.00x suits the parts you picked. Set P too high and the drone shakes, as a real one does.</p>');
  return sec('Build check', '<div id="sheet"></div>') + sec('On this drone', list) + b;
}
function sheet() {
  const e = $('#sheet'); if (!e) return; const b = build(); e.innerHTML = `<div class="big"><div><b>${fix(b.mass * 1000, 0)} g</b>Weight</div><div><b>${b.bat ? fix(b.twr, 1) : '0'} : 1</b>Thrust to weight</div><div><b>${b.bat && b.canFly ? fix(b.minutes, 0) + ' min' : 'None'}</b>Hover time</div><div><b>${b.bat ? pct(Math.min(1, b.hoverThrottle)) : 'None'}</b>Hover throttle</div></div>${b.warnings.map(w => `<div class="msg${w.level === 'stop' ? ' bad' : ''}">${esc(w.text)}</div>`).join('') || '<div class="msg good">Ready to fly.</div>'}`;
}
const flyBtns = () => VIEWS.map(v => `<button data-view="${v}" aria-pressed="${fly.view === v}">${VN[v]}</button>`).join('') + (scen ? `<button data-do="map" aria-pressed="${!$('#map').hidden}">Map</button>` : '') + `<button data-do="sound" aria-pressed="${g.Sound.set.on}" title="Sound on or off (U)">Sound</button>`;
function showView() { const h = $('#hud'); h.innerHTML = [['h-mode', 'Mode'], ['h-alt', 'Height'], ['h-spd', 'Speed'], ['h-dist', 'From home'], ['h-bat', 'Battery']].map(([i, t]) => `<div><b id="${i}"></b>${t}</div>`).join(''); }
function viewbar() { $('#viewbar').innerHTML = fly ? flyBtns() : [['translate', 'Move'], ['rotate', 'Rotate'], ['scale', 'Scale']].filter(t => tab === 'world' || t[0] !== 'scale').map(([k, t]) => `<button data-tool="${k}" aria-pressed="${tool === k}">${t}</button>`).join('') + '<span class="sp"></span><button data-do="frame">Zoom to it</button>' + (tab === 'drone' ? '<button data-do="top">Top</button><button data-do="side">Side</button>' : ''); }
let pend = false; function panels() { if (pend) return; pend = true; queueMicrotask(() => { pend = false; const L = $('#left'), Rr = $('#right'), a = document.activeElement && document.activeElement.id, sl = L.scrollTop, sr = Rr.scrollTop, ls = $('#right .list'), lt = ls && ls.scrollTop; shown = whose(); L.innerHTML = left(); Rr.innerHTML = right(); L.scrollTop = sl; Rr.scrollTop = sr; const l2 = $('#right .list'); if (l2) { l2.scrollTop = lt || 0; const c = l2.querySelector('[aria-current]'); if (c && (c.offsetTop - l2.offsetTop < l2.scrollTop || c.offsetTop - l2.offsetTop > l2.scrollTop + l2.clientHeight - 30)) l2.scrollTop = c.offsetTop - l2.offsetTop - 60; } if (a) { const e = document.getElementById(a); e && e.focus({ preventScroll: true }); } sheet(); viewbar(); renderLog(); buttons(); if (fly) hud(); }); }
function refresh(all) { if (!fly) { syncWorld(); syncDrone(); if (ren) heat(); if (all) applyEnv(); attach(); } document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); panels(); }
function setTab(t) { settle(); if (fly) stopFly(); tab = t; document.body.dataset.tab = t; sel = { k: t === 'drone' ? 'drone' : 'env' }; orbW.enabled = t === 'world'; orbD.enabled = t === 'drone'; setTimeout(resize); refresh(); }

/* ---------- editing actions ---------- */
function addObj(k) {
  const t = W.TYPES[k], had = t.only && proj.objects.find(o => o.type === k); if (had) return select({ k: 'obj', id: had.id }); const rc = ray(); rc.setFromCamera(new T.Vector2(0, -0.1), camW); const d = rc.ray, q = d.direction.z < -0.03 ? Math.min(40, -d.origin.z / d.direction.z) : 10, p = d.origin.clone().addScaledVector(d.direction, scen ? Math.min(q, 40) : q); let x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2; const used = (a, b) => proj.objects.some(o => Math.hypot(o.pos[0] - a, o.pos[1] - b) < 0.5) || !!scen && L.busy(scen.data, a, b);
  if (used(x, y)) search: for (let r = 1; r < 60; r++) for (let i = 0; i < 16; i++) { const a = Math.round((x + r * Math.cos(i * Math.PI / 8)) * 2) / 2, b = Math.round((y + r * Math.sin(i * Math.PI / 8)) * 2) / 2; if (!used(a, b)) { x = a; y = b; break search; } } // the nearest free spot, not inside a house
  const o = W.make(k, [x, y, groundAt(x, y)]); if (t.move) W.randomise(o); const n = proj.objects.filter(z => z.type === k).length; if (n) o.name = `${t.name} ${n + 1}`; proj.objects.push(o); syncWorld(); commit(); select({ k: 'obj', id: o.id });
}
function addPart(k) { const had = P.PARTS[k].one && proj.drone.parts.find(p => p.type === k); if (had) return select({ k: 'part', id: had.id }); const f = P.FRAMES[proj.drone.frame], at = { battery: [0, 0, -0.045], fc: [0, 0, 0.012], fpvcam: [f.body[0] / 2, 0, 0.004], range: [f.body[0] / 2 + 0.004, 0, -0.022], light: [f.body[0] / 2 - 0.02, 0, -0.03], flow: [-0.045, 0, -0.012], depth: [f.body[0] / 2 - 0.009, 0, proj.drone.parts.some(x => x.type === 'fpvcam' && x.pos[2] > 0.01) ? 0.056 : 0.052], lidar: [0, 0, 0.105], tof: [f.body[0] / 2 + 0.006, 0, 0.034], gps: [-f.body[0] / 2, 0, 0.04], vtx: [-f.body[0] / 3, 0, 0.012], vant: [-f.body[0] / 2 - 0.005, 0, 0.04], rx: [f.body[0] / 3 - 0.005, 0, f.body[2] - 0.005], cap: [-f.body[0] / 3, -0.012, 0.024], lead: [-f.body[0] / 3, 0.012, 0.027], strap: [0, 0, f.body[2] + 0.003] }[k] || [0, 0, f.body[2] + 0.03], rot = { fpvcam: [0, -10, 0], light: [0, 35, 0], vant: [0, -35, 0] }[k]; const p = P.makePart(k, at, null, rot); proj.drone.parts.push(p); syncDrone(); commit(); select({ k: 'part', id: p.id }); }
function del() { settle(); const o = byId(sel.id); if (!o || fly) return; proj.objects = proj.objects.filter(x => x.id !== sel.id); proj.drone.parts = proj.drone.parts.filter(x => x.id !== sel.id); sel = { k: tab === 'drone' ? 'drone' : 'env' }; refresh(); commit(); toast(`Deleted ${o.name}. Undo brings it back.`); }
function dup() { const o = byId(sel.id); if (!o || fly || sel.k !== 'obj' || W.TYPES[o.type].only) return; const c = clone(o); c.id = W.make(o.type).id; c.pos[0] += 1; c.pos[1] += 1; const base = o.name.replace(/ \d+$/, ''); let n = 2; while (proj.objects.some(x => x.name === `${base} ${n}`)) n++; c.name = `${base} ${n}`; proj.objects.push(c); syncWorld(); commit(); select({ k: 'obj', id: c.id }); }
function saveFile(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(`${name} is in your Downloads folder`, 'good', 5000); }
/* The hangar: every drone keeps its own changes. proj.pick is the one in use, and proj.fleet holds the ones that were changed and put away. */
const drones = () => Object.entries(P.FLEET);
function pickDrone(k) {
  if (own || !P.FLEET[k] || k === proj.pick) return; settle(); const was = !!fly, view = was && fly.view; if (was) stopFly(); proj.fleet[proj.pick] = proj.drone; proj.drone = proj.fleet[k] || P.FLEET[k].make(); delete proj.fleet[k]; proj.pick = k; sel = { k: tab === 'drone' ? 'drone' : 'env' }; refresh(); commit();
  if (was) { startFly(); if (fly) fly.view = view; } toast(P.FLEET[k].name + (was ? ' is on the pad' : ' chosen'), 'good'); if (tab === 'drone' && !was) frameSel();
}
/* The worlds work the same way: proj.place is the one you are in, and proj.places holds the others you have changed. */
const freshWorld = k => { const s = k === 'mine' ? sample() : { objects: L.objects(k), env: clone(L.PLACES[k].env) }; return { objects: s.objects, env: s.env }; };
const sameWorld = (k, w) => k !== 'mine' && JSON.stringify([w.objects, w.env]) === JSON.stringify(Object.values(freshWorld(k)));
function pickWorld(k) {
  if (own || !L.PLACES[k] || k === proj.place) return; settle(); const was = !!fly, view = was && fly.view; if (was) stopFly(); const now = { objects: proj.objects, env: proj.env }; if (!sameWorld(proj.place, now)) proj.places[proj.place] = now;
  const w = proj.places[k] || freshWorld(k); delete proj.places[k]; proj.place = k; proj.objects = w.objects; proj.env = w.env; sel = { k: tab === 'drone' ? 'drone' : 'env' }; refresh(true); commit(); if (was) { startFly(); if (fly) fly.view = view; } toast(was ? `You are at: ${L.PLACES[k].name}` : `${L.PLACES[k].name} chosen`, 'good');
}
const nextWorld = () => { const k = Object.keys(L.PLACES); pickWorld(k[(k.indexOf(proj.place) + 1) % k.length]); };
function doTrick(k) { const f = fly; if (f) f.sim.trick(k); }
/* The direction pushed when the button is pressed decides which way it goes. */
const flipWay = () => fly && fly.sim.input.fwd < -0.15 ? 'back' : 'front', rollWay = () => fly && fly.sim.input.left > 0.15 ? 'left' : 'right';

/* ---------- side panels and full screen ---------- */
const hidden = { left: false, right: false }; let full = false;
function layout() {
  const b = document.body.classList, L = full || hidden.left, Q = full || hidden.right; b.toggle('hide-l', L); b.toggle('hide-r', Q); b.toggle('full', full);
  [['#hideL', L, '\u2039', '\u203a', 'left', '['], ['#hideR', Q, '\u203a', '\u2039', 'right', ']']].forEach(([id, off, a, z, n, key]) => { const e = $(id); e.textContent = off ? z : a; e.title = `${off ? 'Show' : 'Hide'} the ${n} panel (${key})`; e.setAttribute('aria-label', `${off ? 'Show' : 'Hide'} the ${n} panel`); e.setAttribute('aria-expanded', String(!off)); });
  $('#fullx').hidden = !full; try { localStorage.setItem(KEY + '-panels', JSON.stringify(hidden)); } catch (e) { /* not kept */ } setTimeout(resize);
}
function togglePanel(n) { if (own) return; if (full) return setFull(false); hidden[n] = !hidden[n]; layout(); }
function setFull(on) {
  full = on; layout(); const d = document, r = d.documentElement; try { if (on && r.requestFullscreen && !d.fullscreenElement) r.requestFullscreen().catch(() => {}); if (!on && d.fullscreenElement) d.exitFullscreen().catch(() => {}); } catch (e) { /* the panels still hide */ }
  ren.domElement.focus({ preventScroll: true });
}
const hold = () => { fly.sim.sp.p = fly.sim.estP.slice(); }; // aim for where the drone is now
const ACT = {
  sound: () => { toast(g.Sound.toggle() ? 'Sound on' : 'Sound off'); },
  factory: () => { const d = P.FLEET[proj.pick]; proj.drone = d.make(); sel = { k: 'drone' }; refresh(); commit(); toast(`${d.name} is back to how it came. Undo brings your changes back.`, 'good', 5000); },
  front: () => doTrick('front'), back: () => doTrick('back'), rollL: () => doTrick('left'), rollR: () => doTrick('right'), flip: () => doTrick(flipWay()), roll: () => doTrick(rollWay()),
  addsense: () => { stopFly(); const add = k => { if (!proj.drone.parts.some(x => x.type === k)) addPart(k); }; add('depth'); add('flow'); startFly(); toast('Depth camera and optical flow added.', 'good', 5000); },
  takeoff: () => { if (own && fly.paused) return; fly.sim.takeoff(2); }, land: () => { hold(); fly.sim.land(); }, home: () => { if (own) return toast('Fly to the next gate, or press Restart.'); hold(); fly.sim.goHome(); }, kill: () => fly.sim.disarm('Motors stopped'), pause: () => { if (own) return toast('A race cannot be paused.'); fly.paused = !fly.paused; toast(fly.paused ? 'Paused' : 'Flying again'); }, reset: resetFly,
  csv: () => saveFile('flight.csv', 'seconds,x_m,y_m,z_m,speed_mps,battery_v,current_a,charge,mode\n' + fly.rec.map(r => r.map(v => typeof v === 'number' ? +v.toFixed(3) : v).join(',')).join('\n')),
  frame: frameSel, top: () => viewFrom([0.001, 0, 1]), side: () => viewFrom([0, 1, 0.12]), del, dup, ground: () => { const o = byId(sel.id); if (!o) return; o.pos[2] = groundAt(o.pos[0], o.pos[1]); refresh(); commit(); },
  fresh: () => { const s = freshWorld(proj.place); proj.objects = s.objects; proj.env = s.env; sel = { k: 'env' }; refresh(true); commit(); toast(`${L.PLACES[proj.place].name} is back to how it came. Undo brings your changes back.`, 'good', 5000); }, map: () => { mapOn = $('#map').hidden; $('#map').hidden = !mapOn; },
};
function changed(p, live) {
  const c = p.split(':')[0]; if (c === 'env' && /hour|cloud|fog|ground/.test(p)) applyEnv(live); if (c === 'obj') { syncWorld(); if (sel.k === 'obj') attach(); } if (c === 'part' || c === 'drone') { syncDrone(); attach(); sheet(); }
  if (!live) { commit(); if (!/^(env):|\.pos|\.rot|\.scale/.test(p)) panels(); }
}
function onField(e, live) {
  const i = e.target, p = i.dataset.p; if (!p || shown !== whose()) return; let v = i.type === 'checkbox' ? i.checked : i.value; if (i.type === 'number' || i.type === 'range') { v = parseFloat(v); if (!isFinite(v)) { if (!live) i.value = get(p) * +(i.dataset.k || 1); return; } if (!live || i.type === 'range') { if (i.min !== '') v = Math.max(+i.min, v); if (i.max !== '') v = Math.min(+i.max, v); } else if ((i.min !== '' && v < +i.min) || (i.max !== '' && v > +i.max)) return; if (/scale/.test(p)) v = Math.max(0.05, v); if (/floors$/.test(p)) v = Math.round(v); if (!live) i.value = v; v /= +(i.dataset.k || 1); }
  else if (i.tagName === 'SELECT' && v !== '' && !isNaN(v)) v = +v; if (p === 'obj:name' || p === 'part:name') { v = v.trim() || 'Unnamed'; if (live) return; }
  if (live && i.type === 'checkbox') return; put(p, v); if (i.type === 'range') i.nextElementSibling.textContent = fmt(v, i.dataset.f); changed(p, live);
}

/* ---------- events ---------- */
function events() {
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) { if (!e.target.closest('#file')) $('#file').open = false; return; } const d = b.dataset;
    if (d.tab) setTab(d.tab); else if (d.drone) pickDrone(d.drone); else if (d.world) pickWorld(d.world); else if (d.panel) togglePanel(d.panel); else if (b.id === 'full') setFull(!full); else if (b.id === 'fullx') setFull(false); else if (d.add) addObj(d.add); else if (d.part) addPart(d.part); else if (d.sel) select(d.sel === 'env' || d.sel === 'drone' ? { k: d.sel } : { k: tab === 'drone' ? 'part' : 'obj', id: d.sel }); else if (d.tool) { tool = d.tool; attach(); viewbar(); } else if (d.view && fly) { fly.view = d.view; viewbar(); }
    else if (d.do) { if (!fly && /^(takeoff|land|home|kill|pause|flip|roll|reset)$/.test(d.do)) return; ACT[d.do](); if (fly && d.do !== 'csv') { panels(); if (!matchMedia('(pointer:coarse)').matches) ren.domElement.focus({ preventScroll: true }); } }
    else if (b.id === 'undo') travel(-1); else if (b.id === 'redo') travel(1); else if (b.id === 'fly') fly ? stopFly() : goFly();
    else if (d.file) { $('#file').open = false; if (d.file === 'help') $('#help').showModal(); if (d.file === 'save') saveFile('drone-project.json', JSON.stringify({ proj })); if (d.file === 'new') { if (fly) stopFly(); proj = first(); sel = { k: 'env' }; refresh(true); commit(); toast('Sample loaded. Undo brings your project back.'); } }
  });
  $('#pick').addEventListener('change', e => { pickDrone(e.target.value); e.target.blur(); ren.domElement.focus({ preventScroll: true }); });
  $('#where').addEventListener('change', e => { pickWorld(e.target.value); e.target.value = proj.place; e.target.blur(); ren.domElement.focus({ preventScroll: true }); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && full) { full = false; layout(); } });
  document.addEventListener('input', e => { if (e.target.id === 'vol') { g.Sound.volume(+e.target.value); e.target.nextElementSibling.textContent = Math.round(e.target.value * 100) + '%'; return; } if (e.target.type !== 'number' || /^(obj|part):(pos|rot|scale|props)/.test(e.target.dataset.p || '')) onField(e, true); });
  document.addEventListener('change', e => {
    const i = e.target; if (i.dataset.p) return onField(e, false);
    if (i.id === 'pict') { choosePicture(i.value); ren.domElement.focus({ preventScroll: true }); }
    if (i.id === 'snd') { g.Sound.toggle(i.checked); panels(); }
    if ((i.id === 'av' || i.id === 'avm') && fly) { const t = i.id === 'av' ? { avoid: i.checked } : { margin: +i.value }; Object.assign(proj.drone.tune, t); Object.assign(fly.sim.drone.tune, t); if (i.id === 'avm') i.nextElementSibling.textContent = fmt(+i.value, 'm'); commit(); } if (i.id === 'fm' && fly) { fly.sim.mode = i.value; if (i.value === 'hover') fly.sim.sp.p = fly.sim.estP.slice(); ren.domElement.focus({ preventScroll: true }); } if (i.id === 'fl' && fly) fly.light = i.checked;
    if (i.id === 'open' && i.files[0]) { const fl = i.files[0]; i.value = ''; $('#file').open = false; fl.text().then(t => { const j = repair(JSON.parse(t).proj); if (!j) throw 0; if (fly) stopFly(); j.base = 2; proj = j; sel = { k: 'env' }; refresh(true); commit(); toast('Project opened', 'good'); }).catch(() => toast('That file is not a drone project.', 'bad')); }
  });
  let sc = null; document.addEventListener('pointerdown', e => { const l = e.target.closest('[data-scrub]'); if (l) { const i = document.getElementById(l.dataset.scrub); sc = { i, x: e.clientX, v: +i.value, m: 0 }; try { l.setPointerCapture(e.pointerId); } catch (x) { /* the finger is already gone */ } } }); document.addEventListener('pointercancel', () => { sc = null; }); document.addEventListener('pointermove', e => { if (sc && !sc.i.isConnected) sc = null; if (!sc) return; const st = +sc.i.step || 1, v = sc.v + Math.round((e.clientX - sc.x) / 4) * st; if (Math.abs(e.clientX - sc.x) > 3) { sc.m = 1; sc.i.value = r3(Math.max(+sc.i.min, Math.min(+sc.i.max, v)), 4); if (/^(obj|part|env)/.test(sc.i.dataset.p)) onField({ target: sc.i }, true); } }); document.addEventListener('pointerup', () => { if (sc && sc.m) onField({ target: sc.i }, false); sc = null; });
  addEventListener('keydown', e => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !/checkbox|range/.test(e.target.type); if ($('#help').open || $('#phonebox').open || typing || !own && g.Racing && g.Racing.open) return; const c = e.code, mod = e.ctrlKey || e.metaKey;
    if (mod && c === 'KeyZ') { e.preventDefault(); return travel(e.shiftKey ? 1 : -1); } if (mod) return;
    if (c === 'BracketLeft' || c === 'BracketRight') return togglePanel(c === 'BracketLeft' ? 'left' : 'right'); if (c === 'Backslash') return setFull(!full); if (c === 'Escape' && full) return setFull(false); if (own && (!fly || g.Racing.open)) return;
    if (fly) { if (/^(Key[WASDQE]|Arrow|Space|Shift)/.test(c)) { keys.add(c); if (e.target.tagName !== 'BUTTON' || c !== 'Space') e.preventDefault(); else e.target.blur(); return; } if (e.repeat) return; const m = { KeyT: 'takeoff', KeyL: 'land', KeyH: 'home', KeyK: 'kill', KeyP: 'pause', KeyZ: 'flip', KeyC: 'roll', KeyU: 'sound', Backspace: 'reset' }[c]; if (m) { ACT[m](); panels(); e.preventDefault(); } if (c === 'KeyN' && scen) { ACT.map(); viewbar(); } if (c === 'KeyV') { fly.view = VIEWS[(VIEWS.indexOf(fly.view) + 1) % VIEWS.length]; viewbar(); } if (c === 'KeyM') { const k = Object.keys(MODES); fly.sim.mode = k[(k.indexOf(fly.sim.mode) + 1) % 3]; if (fly.sim.mode === 'hover') hold(); toast(MODES[fly.sim.mode]); panels(); } return; }
    const t = { KeyG: 'translate', KeyR: 'rotate', KeyS: 'scale' }[c]; if (t) { tool = t; attach(); viewbar(); } else if (c === 'KeyX' || c === 'Delete' || c === 'Backspace') del(); else if (c === 'KeyD' && e.shiftKey) dup(); else if (c === 'KeyF') frameSel(); else if (c === 'Escape') select({ k: tab === 'drone' ? 'drone' : 'env' }); else if (/^(Numpad|Digit)[137]$/.test(c)) viewFrom({ 1: [1, 0, 0.05], 3: [0, -1, 0.05], 7: [0.001, 0, 1] }[c.slice(-1)]);
  });
  addEventListener('keyup', e => { if (e.key === 'Meta') keys.clear(); else keys.delete(e.code); }); addEventListener('blur', () => keys.clear()); document.addEventListener('focusin', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) keys.clear(); }); // a Mac does not report keys let go while Command is held
  document.querySelectorAll('.stick').forEach(el => { const s = el.dataset.s, mv = e => { const r = el.getBoundingClientRect(), x = Math.max(-1, Math.min(1, (e.clientX - r.left - 64) / 50)), y = Math.max(-1, Math.min(1, (e.clientY - r.top - 64) / 50)); stick[s] = [x, y]; el.firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; }; el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); stick.on = true; stick['d' + s] = 1; mv(e); }); el.addEventListener('pointermove', e => { if (stick['d' + s]) mv(e); }); const up = () => { stick['d' + s] = 0; stick[s] = [0, 0]; el.firstElementChild.style.transform = ''; if (!stick.dl && !stick.dr) setTimeout(() => { stick.on = !!(stick.dl || stick.dr); }, 300); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
}
/* A project can come from a file, from an older version or from a damaged save. Everything in it is checked here:
   what this version does not know is left out, and a missing or impossible value gets its normal one. */
const num1 = (v, d, a, b) => { v = typeof v === 'number' ? v : NaN; return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }, isCol = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const three = (v, d, a, b) => [0, 1, 2].map(i => num1(Array.isArray(v) ? v[i] : NaN, d[i], a, b));
const LIMITS = { env: { hour: [0, 24], cloud: [0, 1], fog: [0, 1], wind: [0, 20], windDir: [-360, 360], gusts: [0, 10], gravity: [1.6, 25], temperature: [-30, 50], altitude: [0, 6000] },
  tune: { speed: [2, 40], tilt: [10, 75], rate: [100, 1000], climb: [1, 12], punch: [1.2, 8], p: [0.3, 3], i: [0, 3], d: [0, 3], margin: [0.2, 1.5] },
  props: { speed: [0.1, 30], reach: [0.5, 500], w: [2, 60], d: [2, 60], floors: [1, 20], wind: [0, 40], grams: [0, 500000], sx: [1, 400], sy: [1, 400], sz: [1, 400], watts: [0, 40], mw: [25, 800] } };
const WORDS = { pose: ['stand', 'wave', 'sit', 'lie'], path: ['none', 'line', 'circle', 'block'], kind: ['leafy', 'pine'] };
function fixProps(v, def) {
  if (!isObj(v)) v = {}; for (const k in v) if (!(k in def)) delete v[k];
  for (const k in def) { const d = def[k], x = v[k]; v[k] = typeof d === 'number' ? num1(x, d, ...(LIMITS.props[k] || [-1e6, 1e6])) : typeof d === 'boolean' ? (typeof x === 'boolean' ? x : d) : WORDS[k] ? (WORDS[k].includes(x) ? x : d) : isCol(x) ? x : d; } return v;
}
const newName = (v, d) => typeof v === 'string' && v.trim() ? v.slice(0, 60) : d, goodId = (o, used, make) => { if (typeof o.id !== 'string' || !/^[\w-]{1,60}$/.test(o.id) || used.has(o.id)) o.id = make(); used.add(o.id); };
function fixObjects(l, used) {
  let pad = false; return l.filter(o => isObj(o) && Object.hasOwn(W.TYPES, o.type) && !(o.type === 'pad' && (pad || !(pad = true)))).map(o => { const t = W.TYPES[o.type]; goodId(o, used, () => W.make(o.type).id); o.name = newName(o.name, t.name); o.pos = three(o.pos, [0, 0, 0], -3000, 3000); o.rot = three(o.rot, [0, 0, 0], -3600, 3600); o.scale = three(o.scale, [1, 1, 1], 0.05, 100); o.props = fixProps(o.props, t.props); return o; });
}
function fixEnv(e, d) { if (!isObj(e)) return clone(d); for (const k in LIMITS.env) e[k] = num1(e[k], d[k], ...LIMITS.env[k]); if (!Object.hasOwn(S.GROUND, e.ground)) e.ground = d.ground; if (typeof e.damage !== 'boolean') e.damage = true; return e; }
function fixDrone(d, used) { // null: not a drone at all
  if (!isObj(d) || !Array.isArray(d.parts) || !Object.hasOwn(P.FRAMES, d.frame) || !Object.hasOwn(P.MOTORS, d.motor) || !Object.hasOwn(P.PROPS, d.prop)) return null; const had = new Set(), tn = P.tune(); if ('color' in d && !isCol(d.color)) delete d.color;
  if (!isObj(d.tune)) d.tune = {}; for (const k in tn) d.tune[k] = typeof tn[k] === 'boolean' ? (typeof d.tune[k] === 'boolean' ? d.tune[k] : tn[k]) : num1(d.tune[k], tn[k], ...LIMITS.tune[k]);
  d.parts = d.parts.filter(p => { if (!isObj(p) || !Object.hasOwn(P.PARTS, p.type)) return false; const t = P.PARTS[p.type]; if (t.one && had.has(p.type)) return false; had.add(p.type); return true; });
  d.parts.forEach(p => { const t = P.PARTS[p.type]; goodId(p, used, P.newId); p.name = newName(p.name, t.name); p.pos = three(p.pos, [0, 0, 0.04], -1, 1); p.rot = three(p.rot, [0, 0, 0], -3600, 3600); if (t.models && !Object.hasOwn(t.models, p.model)) p.model = t.def; if (t.props) p.props = fixProps(p.props, t.props); }); return d;
}
/* Gives back the project, ready to use, or null when it is something else. */
function repair(p) {
  if (!isObj(p) || p.v !== 1 || !Array.isArray(p.objects) || !isObj(p.drone)) return null; delete p.ai; if (!Object.hasOwn(P.FLEET, p.pick)) p.pick = 'mine'; if (!Object.hasOwn(L.PLACES, p.place)) p.place = 'mine';
  const used = new Set(), sm = sample().env, envOf = k => k === 'mine' ? sm : L.PLACES[k].env, fl = {}, ws = {}; p.drone = fixDrone(p.drone, used) || P.FLEET[p.pick].make(); p.objects = fixObjects(p.objects, used); p.env = fixEnv(p.env, envOf(p.place));
  for (const k of isObj(p.fleet) ? Object.keys(p.fleet) : []) { const d = k !== p.pick && Object.hasOwn(P.FLEET, k) && fixDrone(p.fleet[k], new Set()); if (d) fl[k] = d; } p.fleet = fl;
  for (const k of isObj(p.places) ? Object.keys(p.places) : []) { const w = k !== p.place && Object.hasOwn(L.PLACES, k) && p.places[k]; if (isObj(w) && Array.isArray(w.objects)) ws[k] = { objects: fixObjects(w.objects, new Set()), env: fixEnv(w.env, envOf(k)) }; } p.places = ws; return p;
}
g.App = {
  start(o) { g.Sound.init(); T = g.THREE; OC = o.OrbitControls; TC = o.TransformControls; let saved = null; try { const raw = localStorage.getItem(KEY); try { saved = JSON.parse(raw); } catch (e) { saved = {}; } } catch (e) { /* no storage: start fresh */ } try { proj = saved && repair(saved.proj); } catch (e) { proj = null; } if (!proj) { if (saved) keepBroken(); proj = first(); } if (!proj.base) { if (plain(proj) === plain(repair(sample()))) proj = first(); proj.base = 2; } // saved before the defaults changed, and never edited: use the new ones
    init3D(); events(); try { setTab('world'); applyEnv(); } catch (e) { if (!saved) throw e; console.error(e); keepBroken(); proj = first(); setTab('world'); applyEnv(); } commit(); try { const h = JSON.parse(localStorage.getItem(KEY + '-panels')); if (h) { hidden.left = !!h.left; hidden.right = !!h.right; } } catch (e) { /* both shown */ } layout(); if (g.Phone) g.Phone.start(phoneApi); if (g.Pocket) g.Pocket.start(phoneApi); if (g.Racing) g.Racing.start(raceApi); $('#boot') && ($('#boot').textContent = 'Loading the physics'); buttons(); },
  async physicsReady(r) { while (cold) await g.Ready.tick(); R = r; $('#boot') && $('#boot').remove(); buttons(); },
  _: { drawFlight, follow: p => follow(p), sky: () => sky, floor: () => floor, get proj() { return proj; }, get fly() { return fly; }, setTab, startFly, goFly, stopFly, get cold() { return cold; }, get preparing() { return !!flight; }, select, commit, refresh, physics, get own() { return own; }, addObj, addPart, get scen() { return scen; }, pickWorld, pickDrone, ren: () => ren, get suns() { return suns; }, get level() { return level; }, set level(v) { level = v; }, applyEnv, choosePicture, redraw: () => drawEditor(performance.now()), wet: () => mirror && Q3.uniforms().rMirOn.value, world: () => world, hud, camW: () => camW, orbW: () => orbW },
};
})(window);
