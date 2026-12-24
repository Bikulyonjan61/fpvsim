/* Sound. Everything is made here from tones and noise, so there are no sound files to load.
   The motor sound comes from the simulated propellers: each one hums at its own turning speed times its number of blades. */
(function (g) {
'use strict';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2, KEY = 'fpvweb-sound';
const AIR = { // what the world itself sounds like: wind in the leaves, birds, insects, city hum, waves
  mine: { leaf: 0.5, bird: 1 }, army: { leaf: 0.4, bird: 0.5, hum: 0.3 }, city: { hum: 1 }, jungle: { leaf: 1, bird: 2, bug: 1 }, school: { leaf: 0.4, bird: 1 }, hills: { leaf: 0.7, bird: 0.6 }, port: { hum: 0.6, sea: 1 },
};
const set = { on: true, vol: 0.7 };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { set.on = s.on !== false; if (isFinite(s.vol)) set.vol = clamp(+s.vol, 0, 1); } } catch (e) { /* not kept */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) { /* not kept */ } };

class Engine { // works with a live or an offline audio context
  constructor(ac) {
    this.ac = ac; const len = ac.sampleRate * 3, w = this.white = ac.createBuffer(1, len, ac.sampleRate), d = w.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.out = ac.createGain(); this.out.gain.value = 0; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.15; this.out.connect(lim).connect(ac.destination);
    this.world = ac.createGain(); this.world.connect(this.out); // crashes, alarms and the air of the world
    this.far = ac.createBiquadFilter(); this.far.type = 'lowpass'; this.far.frequency.value = 16000; this.pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); this.drone = ac.createGain(); this.drone.gain.value = 0; this.drone.connect(this.far).connect(this.pan).connect(this.out);
    this.wave = ac.createPeriodicWave(new Float32Array(13), new Float32Array([0, 1, 0.62, 0.36, 0.26, 0.17, 0.12, 0.09, 0.07, 0.05, 0.04, 0.03, 0.02])); this.props = []; this.loops = [];
    this.whoosh = this.noise('bandpass', 500, 0.6, this.drone); this.wash = this.noise('lowpass', 180, 0.8, this.drone); this.rush = this.noise('bandpass', 900, 0.5, this.out);
    this.leaf = this.noise('bandpass', 1400, 0.4, this.world); this.hum = this.noise('lowpass', 150, 0.5, this.world); this.sea = this.noise('lowpass', 520, 0.3, this.world); this.bug = this.noise('bandpass', 5200, 18, this.world);
    this.bang = null; this.next = {}; this.age = 0;
  }
  noise(type, f, q, to) { const s = this.ac.createBufferSource(), b = this.ac.createBiquadFilter(), v = this.ac.createGain(); s.buffer = this.white; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = 0; s.connect(b).connect(v).connect(to); s.start(0, Math.random() * 2); this.loops.push(s); return { f: b.frequency, v: v.gain }; }
  build(n) { // one voice for each motor
    this.props.forEach(p => p.all.forEach(o => { try { o.stop(); } catch (e) { /* stopped before */ } })); this.props = [];
    for (let i = 0; i < n; i++) {
      const ac = this.ac, hum = ac.createOscillator(), whine = ac.createOscillator(), rough = ac.createOscillator(), a = ac.createGain(), b = ac.createGain(), c = ac.createGain(); hum.setPeriodicWave(this.wave); whine.type = 'triangle'; rough.type = 'sawtooth';
      for (const [o, v] of [[hum, a], [whine, b], [rough, c]]) { v.gain.value = 0; o.frequency.value = 20; o.connect(v).connect(this.drone); o.start(); } this.props.push({ hum, whine, rough, a: a.gain, b: b.gain, c: c.gain, all: [hum, whine, rough] });
    }
  }
  to(p, v, t) { p.setTargetAtTime(v, this.ac.currentTime, t || 0.025); }
  /* s: what the drone does now. Called once for every picture. */
  update(s, dt) {
    const c = this.ac.currentTime; if (this.props.length !== s.w.length) this.build(s.w.length); this.age += dt; const R = s.R, sweep = s.w.map(w => w * R / 155); // 1 is a loud 5 inch propeller tip
    const dop = clamp(343 / (343 + (s.away || 0)), 0.8, 1.25), n = Math.sqrt(4 / s.w.length); let push = 0;
    this.props.forEach((p, i) => {
      const w = s.w[i], h = s.health[i], x = clamp(sweep[i], 0, 1.6), on = w > 12 ? 1 : 0, f = w / TAU * dop, lv = on * n * (0.012 * Math.min(1, x * 8) + 0.085 * x ** 2.2) * (0.35 + 0.65 * h); push += lv;
      this.to(p.hum.frequency, clamp(f * s.blades, 10, 9000)); this.to(p.a, lv); this.to(p.whine.frequency, clamp(f * 7 * 2, 10, 14000)); this.to(p.b, on * n * 0.006 * Math.min(1, x * 5)); // 14 pole motor
      this.to(p.rough.frequency, clamp(f, 5, 900)); this.to(p.c, on * (1 - h) * n * (0.03 + 0.07 * x)); // a broken propeller shakes once every turn
    });
    const load = sweep.reduce((a, b) => a + b, 0) / s.w.length; this.to(this.whoosh.f, 700 + 2600 * load); this.to(this.whoosh.v, 0.16 * load ** 3 + push * 0.12); this.to(this.wash.v, 0.5 * (s.rough || 0) * load, 0.06);
    const d = Math.max(0.5, s.dist); this.to(this.drone.gain, 2.4 / (d + 1.2) * 2, 0.05); this.to(this.far.frequency, clamp(18000 / (1 + d / 45), 700, 16000), 0.08); if (this.pan.pan) this.to(this.pan.pan, clamp(s.side || 0, -1, 1) * 0.7, 0.05);
    const v = s.onboard ? s.air : (s.camV || 0) * 0.6, r = clamp(v / 26, 0, 1.4); this.to(this.rush.f, 350 + 1300 * r, 0.08); this.to(this.rush.v, 0.42 * r ** 1.8, 0.08);
    const a = AIR[s.place] || AIR.mine, gust = 0.75 + 0.25 * Math.sin(this.age * 0.7) + 0.15 * Math.sin(this.age * 1.9), wind = clamp((s.wind || 0) / 8, 0, 1.5), night = s.day < 0.3; this.to(this.leaf.v, ((a.leaf || 0.15) * 0.05 * wind + 0.02 * wind ** 2) * gust, 0.3); this.to(this.hum.v, (a.hum || 0) * 0.09, 0.5);
    this.to(this.sea.v, (a.sea || 0) * 0.05 * (0.55 + 0.45 * Math.sin(this.age * 0.8)), 0.3); this.to(this.bug.v, (a.bug || (night && a.leaf ? 0.8 : 0)) * 0.05 * (Math.sin(this.age * 38) > 0 ? 1 : 0.35), 0.006);
    if (a.bird && !night && c > (this.next.bird || c + 1)) this.bird(); if (!this.next.bird || c > this.next.bird) this.next.bird = c + (1.5 + Math.random() * 7) / (a.bird || 1);
    if (s.bang && s.bang.n !== this.bang) { const j = s.bang.j; if (this.bang != null && c > (this.next.bang || 0)) { this.next.bang = c + 0.09; this.crash(j, s); } this.bang = s.bang.n; } else if (!s.bang) this.bang = 0;
    if (s.low && c > (this.next.low || 0)) { this.next.low = c + 0.9; this.tone(2700, 0, 0.13, 0.05, 'square'); }
  }
  quiet() { this.props.forEach(p => { for (const v of [p.a, p.b, p.c]) this.to(v, 0, 0.03); }); for (const l of [this.whoosh, this.wash, this.rush, this.leaf, this.hum, this.sea, this.bug]) this.to(l.v, 0, 0.05); }
  tone(f, at, len, vol, type, f2) { const ac = this.ac, t = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.008, len / 4)); v.gain.setValueAtTime(vol, t + len * 0.6); v.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(v).connect(this.world); o.start(t); o.stop(t + len + 0.02); }
  burst(at, len, vol, type, f, q, f2) { const ac = this.ac, t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = this.white; b.type = type; b.Q.value = q || 0.7; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + len); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(v).connect(this.world); s.start(t, Math.random() * 2, len + 0.05); }
  /* A knock at j metres a second: a tap when it is small, a hard crack with falling pieces when it is large. */
  crash(j, s) {
    const k = clamp(j / 9, 0.03, 1), near = 2.4 / (Math.max(0.5, s.dist) + 1.2), v = near * (0.12 + 0.88 * k); this.last = { j, v };
    this.burst(0, 0.05 + 0.1 * k, 0.8 * v, 'highpass', 1500, 0.7); this.tone(150 - 70 * k, 0, 0.09 + 0.2 * k, 0.75 * v, 'sine', 42); if (j < 1.2) return;
    this.burst(0.004, 0.1 + 0.25 * k, 0.9 * v, 'bandpass', 2300, 1.2, 500); for (let i = 0, n = 2 + Math.round(8 * k); i < n; i++) { const at = 0.05 + Math.random() * (0.2 + 0.7 * k); this.burst(at, 0.025, 0.4 * v * (1 - at), 'bandpass', 1500 + Math.random() * 4500, 6); }
  }
  snap(s) { const v = 2.4 / (Math.max(0.5, s ? s.dist : 1) + 1.2); this.burst(0, 0.05, v, 'highpass', 3200); this.tone(1900, 0, 0.09, 0.35 * v, 'square', 500); }
  splash() { this.burst(0, 0.9, 0.8, 'lowpass', 2600, 0.5, 260); this.burst(0.08, 0.6, 0.35, 'bandpass', 3800, 0.8, 900); for (let i = 0; i < 6; i++) this.tone(300 + Math.random() * 500, 0.35 + Math.random() * 0.7, 0.07, 0.07, 'sine', 900 + Math.random() * 500); }
  bird() { const f = 2300 + Math.random() * 2200, n = 2 + Math.random() * 4 | 0, v = 0.006 + Math.random() * 0.012; for (let i = 0; i < n; i++) this.tone(f * (0.92 + Math.random() * 0.16), i * 0.13, 0.08, v, 'sine', f * (Math.random() < 0.5 ? 1.25 : 0.78)); }
  power() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.15 + i * 0.16, 0.13, 0.05, 'triangle')); this.tone(1047, 0.8, 0.25, 0.05, 'triangle'); } // motor controllers play a tune when they get power
}

let ac = null, eng = null, live = false, told = false, heard = 0;
const vol = () => set.on && live ? set.vol * set.vol * 1.9 : 0;
function wake() { // browsers allow sound only after a click or a key press on the page
  if (!ac) { const C = g.AudioContext || g.webkitAudioContext; if (!C) return; try { ac = new C({ latencyHint: 'interactive' }); eng = new Engine(ac); } catch (e) { ac = eng = null; return; } }
  if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => { /* waits for the next click */ });
}
const Sound = {
  Engine, set,
  init() { for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, () => { if (set.on) wake(); }, true); document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (set.on) ac.resume().catch(() => {}); }); },
  start() { if (set.on) wake(); told = false; heard = performance.now(); if (eng) { eng.bang = null; eng.next = {}; if (ac.state === 'running') { live = true; eng.power(); } } },
  stop() { live = false; if (eng) { eng.quiet(); eng.to(eng.out.gain, 0, 0.04); } },
  /* s is null while the flight is paused */
  frame(s, dt, say) {
    if (set.on && (!ac || ac.state !== 'running')) { if (!told && performance.now() - heard > 1200) { told = true; say('Click the page once to hear the drone.'); } return; } if (!eng) return;
    live = !!s; eng.to(eng.out.gain, vol(), 0.04); if (!s || !set.on) return eng.quiet(); try { eng.update(s, dt); } catch (e) { if (!eng.bad) { eng.bad = true; console.error('Sound', e); } }
  },
  event(text, s) { if (!eng || !live || !set.on || ac.state !== 'running') return; if (/propeller (broke|is chipped)/.test(text)) eng.snap(s); else if (/fell in the water/.test(text)) eng.splash(); },
  toggle(on) { set.on = on == null ? !set.on : on; keep(); if (set.on) wake(); else if (eng) eng.to(eng.out.gain, 0, 0.02); return set.on; },
  /* A short tone that is also heard while the flight waits, for the start of a race. */
  beep(f, len = 0.14) {
    if (!set.on || !ac || ac.state !== 'running') return; const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime; o.type = 'triangle'; o.frequency.value = f; v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.0002 + 0.3 * set.vol, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
  },
  volume(v) { set.vol = clamp(v, 0, 1); keep(); },
  get state() { return { ctx: ac && ac.state, live, on: set.on, vol: set.vol, out: eng && eng.out.gain.value, eng }; },
};
g.Sound = Sound;
})(window);
