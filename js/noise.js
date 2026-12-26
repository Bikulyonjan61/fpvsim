/* The patterns of grass, stone, leaves and so on. They take a while to work out, so helpers do it beside the page:
   they start as soon as this file is read, and the page does the rest of its loading meanwhile. */
(function (g) {
'use strict';
/* Everything the helpers need is inside this one function, because it is sent to them as text. */
const code = function () {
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
  /* One picture for each kind of surface. Red and green: which way it slopes. Blue: height. Alpha: how rough. */
  function data(k) {
    const [N, f, make] = KIND[k], n = lattice(k.length * 97 + k.charCodeAt(0)), d = new Uint8Array(N * N * 4); let h = make ? make(N) : new Float32Array(N * N); if (f) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = f(n, i / N, j / N);
    let sum = 0; for (const x of h) sum += x; const mean = sum / h.length, dev = 0.17 / Math.sqrt(h.reduce((a, x) => a + (x - mean) ** 2, 0) / h.length + 1e-9), at = (i, j) => h[((j + N) % N) * N + (i + N) % N]; let e = 0; const S = new Float32Array(N * N * 2); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = at(i + 1, j) - at(i - 1, j), b = at(i, j + 1) - at(i, j - 1); S[(j * N + i) * 2] = a; S[(j * N + i) * 2 + 1] = b; e += a * a + b * b; } const q = 0.42 / Math.sqrt(e / h.length + 1e-12), c = v => Math.max(0, Math.min(255, Math.round(v)));
    for (let i = 0; i < N * N; i++) { const u = i % N / N, v = (i / N | 0) / N; d[i * 4] = c(128 + S[i * 2] * q * 127); d[i * 4 + 1] = c(128 + S[i * 2 + 1] * q * 127); d[i * 4 + 2] = c((0.5 + (h[i] - mean) * dev) * 255); d[i * 4 + 3] = c((0.5 + 0.5 * fbm(n, u, v, 4, 4, 5)) * 255); }
    return d;
  }
  return { rng, lattice, fbm, KIND, data };
};
const here = code(), slots = {}, names = Object.keys(here.KIND);
const put = (k, d) => { const s = slots[k]; if (s.data) return; s.data = d; s.done(d); };
for (const k of names) { const s = slots[k] = { data: null }; s.ready = new Promise(r => { s.done = r; }); }
const self = k => { if (!slots[k].data) put(k, here.data(k)); }; // no helper: worked out here
try {
  const url = URL.createObjectURL(new Blob([`const N = (${code})(); onmessage = e => { for (const k of e.data) { const d = N.data(k); postMessage([k, d], [d.buffer]); } };`], { type: 'text/javascript' })), jobs = [['grass', 'grain', 'metal'], ['stone', 'cloth'], ['wave', 'leaf', 'bark']];
  jobs.forEach(list => { const w = new Worker(url), left = new Set(list), end = () => { clearTimeout(late); w.terminate(); left.forEach(self); left.clear(); }, late = setTimeout(end, 12000); w.onmessage = e => { put(e.data[0], e.data[1]); left.delete(e.data[0]); if (!left.size) end(); }; w.onerror = e => { e.preventDefault(); end(); }; w.postMessage(list); });
} catch (e) { setTimeout(() => names.forEach(self), 0); }
g.Noise = { size: k => here.KIND[k][0], get: k => slots[k].data, ready: k => slots[k].ready, all: () => Promise.all(names.map(k => slots[k].ready)), lattice: here.lattice, fbm: here.fbm, rng: here.rng };
})(window);
