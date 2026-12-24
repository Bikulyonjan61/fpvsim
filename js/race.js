/* The rules of a race: the courses, what counts as passing a gate, the order of the racers and the points.
   No drawing and no network here, so every part of it can be tested by itself. */
(function (g) {
'use strict';
const RAD = Math.PI / 180, L = g.Places || (typeof require !== 'undefined' ? require('./places.js') : null);

/* ---------- gates ---------- */
/* p is the middle of the opening and a the direction of flight in degrees. An opening is round (r) or square (w and h, both half sizes).
   air marks a gate that is not part of the scenery, so the race draws it. */
const frame = (x, y, a, size, z = 0) => ({ p: [x, y, z + (size + 0.2) / 2], a, w: size / 2, h: (size + 0.2) / 2 });
const ring = (x, y, z, a, r) => ({ p: [x, y, z], a, r });
const box = (x, y, a, w, top) => ({ p: [x, y, top / 2], a, w, h: top / 2 });
const air = (x, y, a, w, top) => Object.assign(box(x, y, a, w, top), { air: true });
const line = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/* The gates of the race track stand halfway between the way in and the way out, as js/places.js builds them. */
const track = i => { const t = L.TRACK, a = t[i - 1] || [0, 66], b = t[i + 1] || [-52, -50]; return frame(t[i][0], t[i][1], Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, i % 5 === 4 ? 1.8 : 2.4, i === 6 || i === 10 ? 2.6 : 0); };

const COURSES = {
  obstacle: {
    name: 'Obstacle course', about: 'Seven shrinking hoops, the slalom, three race gates, then the tunnels. About 600 m a lap.', grid: { p: [-2, 0], a: 0 },
    gates: [
      ...line(7, i => ring(26 + i * 16, 0, 2.6 + (i % 2) * 1.1, 0, 1.9 - i * 0.16)),
      ...[11, 8, 5, 2].map(i => air(26 + i * 9, 26 + (i % 2 ? 4.7 : -4.7), 180, 2.2, 4.6)), // round the outside of every third banner
      ...line(3, track),
      box(125.6, 100.6, 225, 1.44, 2.6), box(103, 92, 180, 1.44, 2.6), // the square tunnel, from its bent end
      box(88.8, 92, 180, 1.85, 3.1), box(71.2, 92, 180, 1.85, 3.1), // the round tunnel
      ring(57.6, 92, 1.9, 180, 1.6), ring(40, 92, 1.9, 180, 1.6), // the row of hoops
      Object.assign(air(4, 15, 270, 4, 4.6), { finish: true }),
    ],
  },
  track: {
    name: 'Race track', about: 'The 14 gate race track. Fast, with long straights. About 750 m a lap.', grid: { p: [16, 63.6], a: -8.5 },
    gates: [...line(14, track), air(-53.5, -10, 90, 3, 5), air(-34, 61, 12, 3, 5), Object.assign(air(26, 62.1, -8.5, 4, 4.6), { finish: true })],
  },
};
for (const k in COURSES) COURSES[k].gates.forEach((c, i) => { c.n = [Math.cos(c.a * RAD), Math.sin(c.a * RAD)]; c.i = i; });

/* Did the drone go through the opening between these two moments? From either side: the order of the gates already sets the way round. */
function through(c, from, to) {
  const d = p => (p[0] - c.p[0]) * c.n[0] + (p[1] - c.p[1]) * c.n[1], a = d(from), b = d(to); if (a === b || a > 0 === b > 0) return false;
  const t = a / (a - b), x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t, z = from[2] + (to[2] - from[2]) * t, side = (y - c.p[1]) * c.n[0] - (x - c.p[0]) * c.n[1], up = z - c.p[2];
  return c.r ? Math.hypot(side, up) <= c.r : Math.abs(side) <= c.w && Math.abs(up) <= c.h;
}
const total = (course, laps) => COURSES[course].gates.length * laps;
const gate = (course, n) => { const l = COURSES[course].gates; return l[n % l.length]; }; // the gate to fly next after passing n of them
const heading = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

/* Where racer number slot waits for the start: side by side, half a wingspan of air between them. */
function start(course, slot, n) {
  const G = COURSES[course].grid, a = G.a * RAD, s = (slot - (n - 1) / 2) * 1.6; return { p: [G.p[0] - Math.sin(a) * s, G.p[1] + Math.cos(a) * s, 0], a: G.a };
}
/* Where a drone comes back after a crash: in the opening it cleared last, facing the next one. Before the first gate that is its place at the start. */
function comeback(course, n) {
  if (!n) return null; const c = gate(course, n - 1), next = gate(course, n), inside = c.r === undefined && !c.air && c.w < 2 && c.h < 2 && next.w === c.w && next.h === c.h; // in a tunnel, look along it
  return { p: c.p.slice(), yaw: inside ? c.a * RAD : heading(c.p, next.p) };
}

/* ---------- order and points ---------- */
/* Racers: { ft: finish time in ms or 0, c: gates passed, d: metres to the next gate }. The best comes first. */
const better = (a, b) => (a.ft && b.ft ? a.ft - b.ft : a.ft ? -1 : b.ft ? 1 : 0) || b.c - a.c || a.d - b.d || 0;
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/* Places with equal times shared, and points for everyone who finished. */
function results(list) {
  const l = list.slice().sort(better); let place = 0; return l.map((r, i) => { if (!i || !r.ft || r.ft !== l[i - 1].ft) place = i + 1; return Object.assign({}, r, { place, pts: r.ft ? POINTS[place - 1] || 1 : 0 }); });
}
const standings = list => list.slice().sort((a, b) => b.pts - a.pts || b.wins - a.wins || (a.best || Infinity) - (b.best || Infinity) || 0);
/* 83456 becomes 1:23.45 */
function clock(ms, digits = 2) {
  const k = 10 ** digits, v = Math.floor(Math.max(0, ms) * k / 1000 + 1e-6), s = Math.floor(v / k); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + (digits ? '.' + String(v % k).padStart(digits, '0') : '');
}
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

const api = { COURSES, LAPS: [1, 2, 3, 5], POINTS, through, total, gate, start, comeback, better, results, standings, clock, nth, heading };
g.Race = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
