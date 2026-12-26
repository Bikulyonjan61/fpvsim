/* Gets things ready to be drawn while the person looks around, so that nothing has to stop later.
   A graphics chip has to translate every kind of surface before it can show it. Asked for all at once, the picture freezes until it is done.
   Here the browser is asked to translate beside the page, and then each thing is drawn once, very small and out of sight, a few at a time. */
(function (g) {
'use strict';
const ALONE = 30; // a layer that only holds the few things being drawn out of sight
const tick = () => new Promise(r => { if (document.hidden) setTimeout(r, 16); else requestAnimationFrame(() => r()); });
class Ready {
  /* o: { scene, cam, samples() how smooth the edges are, mirror() is there water that reflects } */
  constructor(ren, o) { this.R = ren; this.o = o; this.asked = new WeakMap(); this.drawn = new WeakMap(); this.kinds = new Set(); this.job = 0; this.cam = o.cam.clone(); this.cam.layers.set(ALONE); this.rt = {}; }
  /* What decides which translation a thing needs, besides its material and the number of lamps. */
  static kind(m) { const a = m.geometry.attributes; return [m.isInstancedMesh ? 1 : 0, m.instanceColor ? 1 : 0, m.receiveShadow ? 1 : 0, a.color ? a.color.itemSize : 0, a.uv ? 1 : 0, a.normal ? 1 : 0, m.isMesh ? 'm' : m.isPoints ? 'p' : 'l'].join(''); }
  /* The hidden pictures are of the same sort as those in Real.Picture and Real.Mirror. If they were not, everything would be translated twice. */
  target(wet) {
    const T = g.THREE, n = wet ? 0 : this.o.samples(), k = wet ? 'wet' : 's' + n; if (this.rt[k]) return this.rt[k]; const t = this.rt[k] = wet ? new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }) : new T.WebGLRenderTarget(4, 4, { samples: n, colorSpace: T.SRGBColorSpace, internalFormat: 'RGBA8' });
    if (!wet) { t.isXRRenderTarget = true; t.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType); } return t;
  }
  /* Everything in the scene that can be drawn. seen: only what is switched on now. */
  things(seen) { const l = [], lamps = {}; const go = o => { if (o.isLight) { o.layers.enable(ALONE); if (o.visible) { const k = o.type + (o.castShadow ? 1 : 0); lamps[k] = (lamps[k] || 0) + 1; } } if (seen && !o.visible) return; if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.geometry && !o.userData.later) l.push(o); for (const c of o.children) go(c); }; go(this.o.scene); this.lamps = JSON.stringify(lamps); return l; }
  /* Asks for the translations that are missing. The browser works on them beside the page. */
  ask(list, wet, limit) {
    const R = this.R, was = R.getRenderTarget(), t0 = performance.now(), key = (wet ? 'w' : 'm') + this.lamps; let n = 0; R.setRenderTarget(this.target(wet));
    try { for (const m of list) for (const a of Array.isArray(m.material) ? m.material : [m.material]) { let had = this.asked.get(a); if (!had) this.asked.set(a, had = new Set()); const k = key + Ready.kind(m); if (had.has(k)) continue; had.add(k); n++; const kids = m.children; m.children = []; try { R.compile(m, this.cam, this.o.scene); } finally { m.children = kids; } if (limit && performance.now() - t0 > limit) return n; } } finally { R.setRenderTarget(was); }
    return n;
  }
  /* The steps between the scene and the screen. */
  plans(list) { const R = this.R, was = R.getRenderTarget(), empty = new g.THREE.Scene(), c = new g.THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); try { for (const [m, to] of list) { R.setRenderTarget(to); R.compile(m, c, empty); } } finally { R.setRenderTarget(was); } }
  /* A translation is finished when the browser says so and its first questions have been answered. Browsers that cannot work beside the page do the work at that question, so it is asked for one at a time. */
  get waiting() { return this.R.info.programs.some(p => !Ready.met.has(p)); }
  async translated(most) {
    const t = performance.now(); let u = t; while (performance.now() - t < most) { const l = this.R.info.programs.filter(p => !Ready.met.has(p)); if (!l.length || this.R.getContext().isContextLost()) return; for (const p of l) if (p.isReady()) { p.getUniforms(); p.getAttributes(); Ready.met.add(p); if (performance.now() - u > 10) break; } await tick(); u = performance.now(); }
  }
  /* Draws a few things out of sight. */
  draw(list, wet) {
    const R = this.R, T = g.THREE, was = R.getRenderTarget(), v = R.getViewport(new T.Vector4()), old = list.map(m => [m, m.visible, m.frustumCulled, m.count, m.geometry.drawRange.count]), sh = R.shadowMap.needsUpdate, auto = R.shadowMap.autoUpdate;
    list.forEach(m => { m.visible = true; m.frustumCulled = false; m.layers.enable(ALONE); if (m.isInstancedMesh) m.count = Math.min(1, m.count); m.geometry.drawRange.count = Math.min(3, m.geometry.drawRange.count); }); // one triangle is enough: everything is sent to the graphics chip all the same
    try { R.setRenderTarget(this.target(wet)); R.render(this.o.scene, this.cam); } finally { R.setRenderTarget(was); R.setViewport(v); R.shadowMap.needsUpdate = sh; R.shadowMap.autoUpdate = auto; old.reverse().forEach(([m, a, b, n, d]) => { m.visible = a; m.frustumCulled = b; if (m.isInstancedMesh) m.count = n; m.geometry.drawRange.count = d; m.layers.disable(ALONE); }); }
  }
  /* Waits until the graphics chip has finished what it was given, so that work never piles up. */
  async done() { const c = this.R.getContext(), f = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); c.flush(); do await tick(); while (f && !c.isContextLost() && c.getSyncParameter(f, c.SYNC_STATUS) !== c.SIGNALED && performance.now() - t < 2000); if (f) c.deleteSync(f); return performance.now() - t; }
  /* The whole job, for one scene. A newer call stops an older one. stop(): true when it should not go on now. seen: only what is switched on.
     core(): called when one thing of every kind has been drawn. After that nothing can hold up the picture for long; the rest only has to be sent to the graphics chip. */
  async run(stop, seen, core) {
    const id = ++this.job, end = () => id !== this.job || this.R.getContext().isContextLost(), rest = async () => { while (!end() && stop && stop()) await new Promise(r => setTimeout(r, 200)); return end(); };
    const all = this.things(seen), wets = this.o.mirror() ? [false, true] : [false], later = [];
    for (const wet of wets) { while (this.ask(all, wet, 6)) { await tick(); if (await rest()) return false; } }
    await this.translated(15000); if (end()) return false;
    for (const wet of wets) {
      const key = (wet ? 'wet' : 's' + this.o.samples()) + this.lamps, first = [], others = []; for (const m of all) { if ((this.drawn.get(m) || {})[key]) continue; const k = key + m.material.uuid + Ready.kind(m); if (this.kinds.has(k)) others.push(m); else { this.kinds.add(k); first.push(m); } } if (!wet) later.push([wet, key, others]);
      while (first.length) { if (await rest()) { for (const m of first) this.kinds.delete(key + m.material.uuid + Ready.kind(m)); return false; } await this.part(first.splice(0, seen ? 4 : 2), wet, key); }
    }
    if (core) core(); if (seen) return true;
    for (const [wet, key, l] of later) for (let many = 40; l.length;) { if (await rest()) return false; const ms = await this.part(l.splice(0, many), wet, key); many = ms > 150 ? Math.max(10, many >> 1) : Math.min(80, many + 10); }
    return true;
  }
  part(l, wet, key) { this.draw(l, wet); for (const m of l) this.drawn.set(m, Object.assign(this.drawn.get(m) || {}, { [key]: true })); return this.done(); }
  /* After the graphics chip was lost everything has to be made again. The old pictures went with it. */
  forget() { this.job++; this.asked = new WeakMap(); this.drawn = new WeakMap(); this.kinds.clear(); this.rt = {}; }
}
g.Ready = Ready; Ready.tick = tick; Ready.met = new WeakSet();
})(window);
