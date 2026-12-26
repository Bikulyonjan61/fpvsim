/* Race rooms: who is in the room, and what is going on in it. The look of it is in js/racing.js, the rules of a race in js/race.js.
   One person makes a room and gives out its code. That browser, the host, is the meeting point: every player links to it directly (js/link.js)
   and it tells everyone about the others. Nothing is contacted until someone makes or joins a room.
   Each message holds the whole present state, so a lost one does no harm. Whatever comes in is checked before it is used. */
(function (g) {
'use strict';
const Race = g.Race, P = g.Parts, L = g.Link, now = () => performance.now();
const V = 1, MAX = 8, MEM = 'fpvweb-room', ID = 'fpvweb-room-', CHANNEL = { reliable: false, serialization: 'raw', label: 'room' };
const SEND = 60, QUIET = 9000, AWAY = 90000, COUNT = 5500, GRACE = 120000, LONGEST = 1200000; // ms: between two positions, until a silent link counts as lost, until a room without its host closes, the countdown, for the others once someone has finished, and the longest race

/* ---------- checking what others send ---------- */
const num = (v, d, a, b) => typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d, int = (v, d, a, b) => Math.round(num(v, d, a, b)), arr = v => Array.isArray(v) ? v : [];
const name = v => (typeof v === 'string' ? Array.from(v.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()).slice(0, 14).join('').trim() : ''), code = v => String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5), fresh = () => code(L.random(30).replace(/i/g, '')); // letters and numbers that are easy to misread are not used
const drone = v => typeof v === 'string' && Object.hasOwn(P.FLEET, v) ? v : 'stunt', settings = s => { s = s || {}; return { c: Object.hasOwn(Race.COURSES, s.c) ? s.c : 'obstacle', l: Race.LAPS.includes(s.l) ? s.l : 1, d: s.d === 'own' ? 'own' : drone(s.d) }; };
const spot = v => { const a = arr(v); if (a.length !== 10 || !a.every(n => typeof n === 'number' && isFinite(n))) return null; const q = Math.hypot(a[3], a[4], a[5], a[6]); if (q < 0.5 || q > 2) return null; return a.map((n, i) => i < 3 ? num(n, 0, -2000, 2000) : i < 7 ? n / q : num(n, 0, -100, 100)); }; // place, attitude, speed
/* The room as a guest gets it. Null when it makes no sense. */
function readRoom(m) {
  const ps = arr(m.ps).slice(0, MAX).map(p => ({ i: int(p[0], -1, -1, 99), n: name(p[1]) || 'Pilot', d: drone(p[2]), on: !!p[3], rd: !!p[4], pts: int(p[5], 0, 0, 1e6), wins: int(p[6], 0, 0, 1e6), best: int(p[7], 0, 0, 1e8) })).filter(p => p.i >= 0);
  if (!ps.some(p => p.i === m.me) || typeof m.q !== 'number') return null; const la = m.last;
  return { q: m.q, me: m.me, set: settings(m.set), st: m.st === 'race' ? 'race' : 'lobby', no: int(m.no, 0, 0, 1e6), run: settings(m.run), go: num(m.go, 0, -1e12, 1e12), end: num(m.end, 0, 0, 1e12), ps, rs: arr(m.rs).slice(0, MAX).map(r => ({ i: int(r[0], -1, -1, 99), c: int(r[1], 0, 0, 999), ft: int(r[2], 0, 0, 1e8), x: int(r[3], 0, 0, 9999), d: num(r[4], 0, 0, 99999) })),
    last: la && typeof la === 'object' ? { no: int(la.no, 0, 0, 1e6), run: settings(la.run), solo: !!la.solo, rows: arr(la.rows).slice(0, MAX).map(r => ({ i: int(r[0], -1, -1, 99), n: name(r[1]) || 'Pilot', ft: int(r[2], 0, 0, 1e8), c: int(r[3], 0, 0, 999), x: int(r[4], 0, 0, 9999), place: int(r[5], 1, 1, MAX), pts: int(r[6], 0, 0, 100) })) } : null };
}

/* ---------- this browser's part ---------- */
let role = null, my = { name: '', key: '', code: '', token: '' }, room = null, release = null, cb = () => {}, report = () => ({});
let peer = null, peerAt = 0, retryAt = 0, wait = 1500, opened = false; // the line to the introducing server
let conn = null, dialAt = 0, seen = 0, lostAt = 0, tries = 0, sentAt = 0, askAt = 0, joinAt = 0, asks = [], off = null; // a guest's link to the host
let pl = [], out = new Set(), race = null, savedAt = 0, stateAt = 0, spreadAt = 0; // the host's list of players, those sent out, and the race
const where = new Map(); // the last reported places of the others, by player

function reset() { if (release) release(); role = room = release = peer = conn = off = race = null; retryAt = peerAt = dialAt = seen = joinAt = lostAt = tries = sentAt = askAt = stateAt = spreadAt = 0; wait = 1500; opened = false; asks = []; pl = []; out = new Set(); where.clear(); }
function save() { savedAt = now(); try { sessionStorage.setItem(MEM, JSON.stringify({ host: role === 'host', at: Date.now(), my, set: room && room.set, no: room ? room.no : 0, last: room && room.last, pl: pl.map(p => ({ i: p.i, k: p.k, n: p.n, d: p.d, pts: p.pts, wins: p.wins, bests: p.bests })) })); } catch (e) { /* the room does not survive a reload */ } }
const forget = () => { try { sessionStorage.removeItem(MEM); } catch (e) { /* nothing kept */ } };
/* Goes away for good. why is shown to the player, or empty when they chose to leave. */
function quit(why) {
  const p = peer, c = conn, all = pl.map(q => q.conn).filter(Boolean), host = role === 'host'; if (!role) return; forget();
  if (host) all.forEach(q => L.send(q, { t: 'end' })); else L.send(c, { t: 'bye' }); reset(); if (p) setTimeout(() => p.destroy(), 400); cb('left', why);
}

/* The introducing server is needed only so that people can come in. If it is out of reach for a while, the links that exist go on. */
const later = () => { retryAt = now() + wait; wait = Math.min(20000, wait * 1.6); };
function tend() {
  if (!role) return; const t = now();
  if (!peer || peer.destroyed) { if (t >= retryAt) { later(); make(); } }
  else if (peer.disconnected) { if (t >= retryAt) { later(); peerAt = t; try { peer.reconnect(); } catch (e) { peer.destroy(); } } }
  else if (!peer.open && t - peerAt > 15000) { trouble('offline'); if (opened) peer.disconnect(); else if (peer) peer.destroy(); }
  if (role && !room) { joinAt = joinAt || t; if (t - joinAt > 45000) return quit(role === 'host' ? 'offline' : 'blocked'); }
  if (role === 'guest') link(t);
}
/* Before the room is open for this player, a second failure ends the attempt. Later it only means trying again. */
function trouble(kind) { if (room || !role) return; if (++tries < 2) return; quit(kind); }
function make() {
  const host = role === 'host', p = peer = host ? L.peer(ID + my.code.toLowerCase(), my.token) : L.peer(); peerAt = now(); opened = false;
  p.on('open', () => { if (p !== peer) return; opened = true; wait = 1500; if (host && !room) publish(); tend(); });
  p.on('error', e => {
    if (p !== peer) return;
    if (e.type === 'unavailable-id') { if (room) return quit('taken'); peer = null; p.destroy(); my.code = fresh(); retryAt = 0; claim(ID + my.code).then(tend); }
    else if (e.type === 'peer-unavailable') { hang(); if (!room && ++tries > 1) quit('none'); }
    else if (/network|server|socket/.test(e.type)) trouble('offline');
  });
  if (host) p.on('connection', c => { if (p === peer) greet(c); else c.close(); });
}
const claim = async n => { if (release) release(); release = null; const r = await L.claim(n); if (r && role) release = r; else if (r) r(); return !!r; };

/* ---------- guest ---------- */
function link(t) {
  if (conn) { if (conn.open ? t - seen > QUIET : t - dialAt > 14000) { const was = conn.open; hang(); if (!was) trouble('blocked'); } return; }
  if (lostAt && t - lostAt > AWAY) return quit('gone'); if (!peer || !peer.open || t < dialAt + 2500 && dialAt) return;
  const c = conn = peer.connect(ID + my.code.toLowerCase(), CHANNEL); dialAt = t; if (!c) return;
  c.on('open', () => { if (c !== conn) return; seen = now(); asks = []; off = null; askAt = 0; L.send(c, { t: 'hi', v: V, k: my.key, n: my.name }); });
  c.on('data', d => { if (c !== conn) return; const m = L.read(d); if (m) hear(m); }); const end = () => { if (c === conn) hang(); }; c.on('close', end); c.on('error', end);
}
function hang() { const c = conn; conn = null; if (room && !lostAt) { lostAt = now(); cb('lost'); } if (c) try { c.close(); } catch (e) { /* already closed */ } }
function hear(m) {
  seen = now(); if (m.t === 'no') return quit(['full', 'old', 'out', 'tab'].includes(m.why) ? m.why : 'none'); if (m.t === 'end') return quit('end');
  if (m.t === 'po' && typeof m.a === 'number' && typeof m.h === 'number' && isFinite(m.h)) { const rtt = seen - m.a; if (!(rtt >= 0 && rtt < 10000)) return; asks.push([rtt, m.h + rtt / 2 - seen]); if (asks.length > 12) asks.shift(); off = asks.reduce((a, b) => b[0] < a[0] ? b : a)[1]; } // the quickest answer tells the host's clock best
  /* Positions come more often than the room itself, so what they already told is kept. */
  if (m.t === 'room') { const r = readRoom(m); if (!r || room && r.q <= room.q) return; const first = !room; if (room && room.no === r.no) r.rs.forEach(n => { const o = room.rs.find(z => z.i === n.i); if (o && o.c > n.c) Object.assign(n, { c: o.c, d: o.d, ft: o.ft || n.ft }); }); lostAt = 0; dialAt = 0; tries = 0; apply(r); if (first) save(); }
  if (m.t === 'pos' && room && room.st === 'race') arr(m.a).slice(0, MAX).forEach(a => place(a));
}
/* One racer's line: number, room time, then place, attitude and speed, gates passed, metres to the next, finish time, restarts. */
function place(a) {
  if (!Array.isArray(a)) return; const i = int(a[0], -1, -1, 99), r = room.rs.find(q => q.i === i); if (!r || i === room.me) return;
  const s = spot(a[2]), t = num(a[1], 0, 0, 1e12); r.c = Math.max(r.c, int(a[3], 0, 0, 999)); r.d = num(a[4], 0, 0, 99999); r.ft = r.ft || int(a[5], 0, 0, 1e8); r.x = int(a[6], 0, 0, 9999); if (!s || !t) return; const w = where.get(i);
  if (w && t <= w.t) return; where.set(i, { t, s, at: now() }); cb('place', { i, t, s });
}
function apply(r) { const was = room; room = r; if (!was || was.st !== r.st || was.no !== r.no) where.clear(); cb('room', was); }

/* ---------- host ---------- */
const seat = () => { let i = 1; while (pl.some(p => p.i === i)) i++; return i; };
const unique = (n, me) => { n = name(n) || 'Pilot'; const used = v => pl.some(p => p !== me && p.n.toLowerCase() === v.toLowerCase()); if (!used(n)) return n; let k = 2; while (used(`${Array.from(n).slice(0, 11).join('')} ${k}`)) k++; return `${Array.from(n).slice(0, 11).join('')} ${k}`; };
const bestKey = s => s.c + s.l;
function greet(c) {
  let p = null; const no = setTimeout(() => { if (!p) c.close(); }, 15000);
  c.on('data', d => {
    const m = L.read(d); if (!m || role !== 'host') return; if (p) { if (p.conn === c) heed(p, m); return; } if (m.t !== 'hi' || typeof m.k !== 'string' || !/^\w{16}$/.test(m.k)) return; clearTimeout(no);
    const refuse = why => { L.send(c, { t: 'no', why }); setTimeout(() => c.close(), 500); }; if (m.v !== V) return refuse('old'); if (out.has(m.k)) return refuse('out'); let q = pl.find(z => z.k === m.k);
    if (q) { const old = q.conn; if (old) { L.send(old, { t: 'no', why: 'tab' }); setTimeout(() => old.close(), 500); } } // the same player again, after a reload or a lost link
    else { if (pl.length >= MAX) { const gone = pl.filter(z => z.i && !z.on && !(race && race.rs.has(z.i))).sort((a, b) => a.pts - b.pts || a.offAt - b.offAt)[0]; if (!gone) return refuse('full'); pl = pl.filter(z => z !== gone); } q = { i: seat(), k: m.k, n: '', d: 'stunt', pts: 0, wins: 0, bests: {} }; pl.push(q); }
    p = q; p.conn = c; p.on = true; p.rd = false; p.seen = now(); p.n = unique(m.n, p); publish();
  });
  const end = () => { clearTimeout(no); if (p && p.conn === c) { p.conn = null; p.on = p.rd = false; p.offAt = now(); if (role === 'host') { publish(); judge(); } } }; c.on('close', end); c.on('error', end);
}
function heed(p, m) {
  p.seen = now(); if (m.t === 'pi') return L.send(p.conn, { t: 'po', a: num(m.a, 0, 0, 1e15), h: now() });
  if (m.t === 'bye') { const c = p.conn; p.conn = null; pl = pl.filter(q => q !== p); setTimeout(() => c.close(), 300); publish(); return judge(); }
  if (m.t === 'me') { take(p, m); spread(); }
}
function take(p, m) {
  const d = drone(m.d), rd = m.rd === 1; if (d !== p.d || rd !== p.rd) { p.d = d; p.rd = rd; publish(); }
  const r = race && m.no === race.no && race.rs.get(p.i); if (!r) return; const s = spot(m.s), t = num(m.at, 0, 0, 1e12), run = now() - race.go; if (run < 0) return;
  r.c = int(m.c, r.c, r.c, race.total); r.d = num(m.dn, r.d, 0, 99999); r.x = int(m.x, r.x, r.x, 9999); if (s && t) { r.s = s; r.t = Math.min(t, now() + 500); if (p.i) { const w = where.get(p.i); if (!w || r.t > w.t) { where.set(p.i, { t: r.t, s, at: now() }); cb('place', { i: p.i, t: r.t, s }); } } }
  if (r.c === race.total && !r.ft) { const ft = num(m.ft, 0, 0, 1e8); r.ft = Math.round(ft > 2000 && ft <= run + 2000 ? ft : run); if (!race.end) race.end = now() + GRACE; publish(); judge(); }
}
/* Tells every racer and watcher where all the drones are. It runs when a report comes in, so it goes on while the host's window is hidden. */
function spread(force) {
  if (!race || !force && now() - spreadAt < SEND - 10) return; spreadAt = now(); const r2 = (v, k) => Math.round(v * k) / k, a = [...race.rs].filter(([, r]) => r.s).map(([i, r]) => [i, Math.round(r.t), r.s.map((v, k) => r2(v, k < 3 ? 100 : k < 7 ? 1000 : 10)), r.c, r2(r.d, 10), r.ft, r.x]); if (a.length) pl.forEach(p => { if (p.conn) L.send(p.conn, { t: 'pos', a }); });
}
let q0 = 0; const count = () => q0 = Math.max(q0 + 1, Date.now()); // grows, also over a reload
function build(i) {
  const s = room ? room.set : settings(); return { t: 'room', v: V, q: q0, me: i, set: s, st: race ? 'race' : 'lobby', no: race ? race.no : room ? room.no : 0, run: race ? race.run : s, go: race ? race.go : 0, end: race && race.end || 0, ps: pl.map(p => [p.i, p.n, p.d, p.on ? 1 : 0, p.rd ? 1 : 0, p.pts, p.wins, p.bests[bestKey(s)] || 0]), rs: race ? [...race.rs].map(([k, r]) => [k, r.c, r.ft, r.x, Math.round(r.d)]) : [],
    last: room && room.last ? { no: room.last.no, run: room.last.run, solo: room.last.solo, rows: room.last.rows.map(r => [r.i, r.n, r.ft, r.c, r.x, r.place, r.pts]) } : null };
}
function publish(quiet) { if (role !== 'host') return; count(); stateAt = now(); const r = readRoom(build(0)); pl.forEach(p => { if (p.conn) L.send(p.conn, build(p.i)); }); if (!quiet) { apply(r); save(); } }
/* Is the race over? Everyone is home, the time is up, or nobody who still flies is left. */
function judge(stop) {
  if (!race) return; const t = now(), l = [...race.rs], open = l.filter(([i, r]) => !r.ft && pl.some(p => p.i === i && (p.on || t - p.offAt < 15000))); // a short break in the link does not end anyone's race
  if (!stop && open.length && !(race.end && t > race.end) && t - race.go < LONGEST) return; if (!stop && t < (race.hold = race.hold || t + 2500)) return; // time to see that you finished
  const solo = l.length < 2, rows = Race.results(l.map(([i, r]) => ({ i, n: r.n, ft: r.ft, c: r.c, x: r.x, d: r.d }))); if (solo) rows.forEach(r => { r.pts = 0; });
  rows.forEach(r => { const p = pl.find(q => q.i === r.i); if (!p || !r.ft) return; p.pts += r.pts; if (r.place === 1 && !solo) p.wins++; const k = bestKey(race.run); if (!p.bests[k] || r.ft < p.bests[k]) p.bests[k] = r.ft; });
  room.last = { no: race.no, run: race.run, solo, rows }; race = null; publish();
}

/* ---------- the clockwork ---------- */
function tick() {
  if (!role) return; const t = now();
  if (role === 'host') {
    for (const p of pl) if (p.conn && t - p.seen > QUIET) { const c = p.conn; p.conn = null; p.on = p.rd = false; p.offAt = t; c.close(); publish(); }
    if (room && t - stateAt > 1000) publish(true); if (room && t - savedAt > 5000) save(); judge(); // a steady pulse, so that everyone knows the room is alive
  } else if (room && t - savedAt > 5000) save();
  if (!room) return; const busy = room.st === 'race', gap = busy && t > sentAt + SEND || t > sentAt + 1000; if (!gap) return; const m = report(); sentAt = t;
  if (role === 'host') { take(pl[0], m); spread(); } else if (conn && conn.open) { L.send(conn, Object.assign({ t: 'me' }, m)); if (t - askAt > (asks.length < 5 ? 150 : 2000)) { askAt = t; L.send(conn, { t: 'pi', a: now() }); } }
}

g.Room = {
  MAX, tidy: code, name, works: () => L.works(),
  now: () => { sentAt = 0; tick(); }, // something worth telling at once
  start(o) { cb = o.on; report = o.report; setInterval(tick, 30); setInterval(tend, 500); addEventListener('online', () => { retryAt = 0; tend(); }); addEventListener('pageshow', () => { retryAt = 0; tend(); }); },
  get role() { return role; },
  /* How far every racer is, right now. */
  get racers() { return race ? [...race.rs].map(([i, r]) => ({ i, c: r.c, d: r.d, ft: r.ft, x: r.x })) : room && room.st === 'race' ? room.rs : []; }, get room() { return room; }, get code() { return my.code; }, get lost() { return !!lostAt; }, get where() { return where; },
  /* The room's clock, which is the host's. Null until a guest has heard it. */
  time: t => role === 'host' ? (t == null ? now() : t) : off == null ? null : (t == null ? now() : t) + off,
  async make(n) { if (role) return; reset(); role = 'host'; my = { name: name(n), key: L.random(16), code: fresh(), token: L.random(16) }; pl = [{ i: 0, k: my.key, n: my.name || 'Pilot', d: 'stunt', on: true, rd: false, seen: 0, pts: 0, wins: 0, bests: {} }]; await claim(ID + my.code); tend(); },
  async join(c, n) { if (role) return; reset(); role = 'guest'; my = { name: name(n), key: L.random(16), code: code(c), token: '' }; await claim('seat-' + my.key); tend(); },
  /* After a reload: back into the room this tab was in. True if there was one. */
  async resume() {
    let s = null; try { s = JSON.parse(sessionStorage.getItem(MEM)); } catch (e) { /* none */ } const ok = s && s.my && code(s.my.code) === s.my.code && s.my.code.length === 5 && /^\w{16}$/.test(s.my.key) && Date.now() - s.at < AWAY && !role; if (!ok) return false;
    reset(); role = s.host ? 'host' : 'guest'; my = { name: name(s.my.name), key: s.my.key, code: s.my.code, token: String(s.my.token) }; if (!(await claim(s.host ? ID + my.code : 'seat-' + my.key))) { if (role) { reset(); forget(); } return false; }
    if (s.host) { const all = arr(s.pl).slice(0, MAX); pl = all.map(p => ({ i: int(p.i, 0, 0, 99), k: String(p.k), n: name(p.n) || 'Pilot', d: drone(p.d), on: p.i === 0, rd: false, offAt: now(), pts: int(p.pts, 0, 0, 1e6), wins: int(p.wins, 0, 0, 1e6), bests: p.bests && typeof p.bests === 'object' ? p.bests : {} })); if (!pl.length || pl[0].i !== 0) { reset(); forget(); return false; } room = { set: settings(s.set), no: int(s.no, 0, 0, 1e6), last: s.last && Array.isArray(s.last.rows) ? s.last : null }; count(); const r = readRoom(build(0)); room = null; if (!r) { reset(); forget(); return false; } apply(r); save(); }
    tend(); return true;
  },
  leave: () => quit(''),
  /* For the host. */
  change(s) { if (role !== 'host' || !room) return; room.set = settings(Object.assign({}, room.set, s)); publish(); },
  remove(i) { const p = role === 'host' && i && pl.find(q => q.i === i); if (!p) return; out.add(p.k); const c = p.conn; p.conn = null; pl = pl.filter(q => q !== p); if (c) { L.send(c, { t: 'no', why: 'out' }); setTimeout(() => c.close(), 500); } publish(); judge(); },
  begin() {
    if (role !== 'host' || !room || race) return; const l = pl.filter(p => p.on && p.rd); if (!l.length || !pl[0].rd) return; const run = Object.assign({}, room.set);
    race = { no: room.no + 1, run, total: Race.total(run.c, run.l), go: now() + COUNT, end: 0, rs: new Map(l.map(p => [p.i, { n: p.n, c: 0, ft: 0, x: 0, d: 0, s: null, t: 0 }])) }; publish();
  },
  stop() { if (role === 'host') judge(true); },
  _: { get pl() { return pl; }, get race() { return race; }, get peer() { return peer; }, get conn() { return conn; }, get off() { return off; }, readRoom, tick },
};
})(window);
