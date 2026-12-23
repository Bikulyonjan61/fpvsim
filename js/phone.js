/* Phone controller, the computer's side. The page shows a code, the phone scans it, and the two browsers then talk straight to each other. */
(function (g) {
'use strict';
const $ = s => document.querySelector(s), WEB = /^https?:$/.test(location.protocol), LOCAL = /^(localhost|127\.|\[::1\])/.test(location.hostname), LOST = 700, GONE = 5000, MEM = 'fpvweb-link';
let api = null, me = null, peer = null, conn = null, phone = false, wanted = false, seen = 0, failed = false, wait = 2000, retryAt = 0, since = 0, once = false, shown = '', lateBy = 0, held = false, sentAt = 0, order = -1;
let axes = null, at = 0, touched = false; // the last stick message, when it came, and whether the phone is the one flying
const now = () => performance.now(), fresh = () => !!(axes && now() - at < LOST);
const say = o => g.Link.send(conn, o);

/* Who this window is. Kept for the tab, so that the phone finds the simulator again after a reload. A second tab gets a code of its own. */
const free = id => !navigator.locks ? Promise.resolve(true) : new Promise(ok => { navigator.locks.request('fpvweb-' + id, { ifAvailable: true }, l => { ok(!!l); return l ? new Promise(() => {}) : undefined; }).catch(() => ok(true)); });
async function identity(renew) {
  let s = null; try { s = renew ? null : JSON.parse(sessionStorage.getItem(MEM)); } catch (e) { /* make a new one */ }
  if (!s || !/^drone-\w{20}$/.test(s.id) || !(await free(s.id))) { s = { id: 'drone-' + g.Link.random(20), key: g.Link.random(16), token: g.Link.random(16) }; await free(s.id); }
  try { sessionStorage.setItem(MEM, JSON.stringify(s)); } catch (e) { /* the code lasts until a reload */ } return s;
}
async function begin(renew) {
  if (!WEB || !g.Link.works() || wanted === 'soon') return; if (wanted && !renew) return tend(); wanted = 'soon'; if (renew) { drop({ t: 'old' }); if (peer) { const p = peer; peer = null; p.destroy(); } } me = await identity(renew); wanted = true; retryAt = 0; wait = 2000; tend(); draw();
}
/* Keeps the line to the introducing server open, so that a phone can come back at any time. A linked phone does not need it. */
function tend() {
  if (wanted !== true) return; const t = now();
  if (!peer || peer.destroyed) { if (t < retryAt) return; later(); make(); }
  else if (peer.disconnected) { if (t < retryAt) return; later(); since = t; try { peer.reconnect(); } catch (e) { /* tried again shortly */ } }
  else if (!peer.open && t - since > 15000) { failed = true; if (once) peer.disconnect(); else peer.destroy(); draw(); }
}
const later = () => { retryAt = now() + wait; wait = Math.min(30000, wait * 1.7); };
function make() {
  const p = peer = g.Link.peer(me.id, me.token); since = now(); once = false;
  p.on('open', () => { if (p !== peer) return; once = true; failed = false; wait = 2000; draw(); });
  p.on('error', e => { if (p !== peer) return; if (e.type === 'unavailable-id' && !phone) { retryAt = now() + 1000; peer = null; p.destroy(); identity(true).then(s => { me = s; }); } else if (/network|server|socket/.test(e.type)) failed = true; draw(); });
  p.on('connection', c => { if (p === peer) greet(c); else c.close(); });
}
/* A caller must first show the key from the code. Until then nothing it sends counts. */
function greet(c) {
  const no = setTimeout(() => { if (c !== conn) c.close(); }, 15000), key = me.key;
  c.on('data', d => {
    const m = g.Link.read(d); if (!m) return; if (c === conn) return hear(m); if (m.t !== 'hi') return; clearTimeout(no);
    if (m.k !== key || key !== me.key) { g.Link.send(c, { t: 'no' }); return void setTimeout(() => c.close(), 400); }
    const old = conn; if (old) { g.Link.send(old, { t: old.who === m.id ? 'again' : 'taken' }); setTimeout(() => old.close(), 400); } c.who = m.id; conn = c; order = -1; seen = now(); const was = phone; phone = true; if (!was) { api.toast('Phone connected', 'good'); held = false; if ($('#phonebox').open) $('#phonebox').close(); } state(true); draw();
  });
  const end = () => { clearTimeout(no); if (c === conn) { conn = null; off('Phone disconnected.'); } }; c.on('close', end); c.on('error', end);
}
function off(why) { if (!phone) return; phone = false; lost(why); axes = null; draw(); }
function drop(o) { if (!conn) return; const c = conn; g.Link.send(c, o); conn = null; setTimeout(() => c.close(), 400); off('Phone disconnected.'); }
function hear(m) {
  seen = now(); const n = v => typeof v === 'number' && isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
  if (m.t === 's') { if (typeof m.n === 'number') { if (m.n <= order) return; order = m.n; } axes = { fwd: n(m.fwd), left: n(m.left), up: n(m.up), yaw: n(m.yaw), thr: null }; at = seen; held = false; lateBy = 0; if (axes.fwd || axes.left || axes.up || axes.yaw) touched = true; if (at - sentAt > 140) state(); }
  if (m.t === 'bye') drop({ t: 'bye' });
  if (m.t === 'b') { api.press(String(m.b)); state(true); }
}
/* Without the phone the sticks count as let go, and a drone in Self-level or Acro goes to Hover so that it holds its place. */
function lost(why) { const was = axes; axes = null; if (held || !was) return; held = true; if (touched) { touched = false; api.letGo(why); } else if (!phone) api.toast(why); }
function state(force) { if (!phone || !api) return; const t = now(); if (!force && t - sentAt < 140) return; sentAt = t; say(Object.assign({ t: 'st', hidden: document.hidden }, api.state())); }
function watch() { if (phone && now() - seen > GONE) return drop({ t: 'bye' }); if (axes && !fresh()) { if (++lateBy > 1) lost('Phone signal lost.'); } else lateBy = 0; state(); }

const address = () => { const u = new URL('phone/', location.href); u.search = ''; u.hash = me.id.slice(6) + '.' + me.key; return u.href; };
function draw() {
  const b = $('#phone'); if (!b) return; b.setAttribute('aria-pressed', String(phone)); b.textContent = phone ? 'Phone on' : 'Phone'; if (!$('#phonebox').open) { shown = ''; return; }
  const ready = me && peer && once, k = !WEB ? 'file' : !g.Link.works() ? 'old' : phone ? 'on' : ready ? me.id : failed ? 'fail' : 'wait'; if (k === shown) return; shown = k; const box = $('#phonebody');
  if (k === 'file') box.innerHTML = '<p>The phone controller works when this simulator is open from its website. You opened it from a file on this computer, and a phone cannot reach that.</p>';
  else if (k === 'old') box.innerHTML = '<p>This browser cannot link to a phone. Try a current version of Chrome, Edge, Safari or Firefox.</p>';
  else if (k === 'wait') box.innerHTML = '<p>Getting your code</p>';
  else if (k === 'fail') box.innerHTML = '<p>Could not reach the service that links your phone. Check that this computer is online.</p><p>It keeps trying, and the code appears here by itself.</p>';
  else if (k === 'on') box.innerHTML = '<p>Your phone is connected. Press Start flying on it.</p><p><button type="button" id="phonenew">Disconnect it</button></p>';
  else { const u = address(), q = g.qrcode(0, 'M'); q.addData(u); q.make(); box.innerHTML = `<div class="qr">${q.createSvgTag({ cellSize: 6, margin: 24, scalable: true })}</div><p>Point the camera of your iPhone or Android phone at this code and tap the link. Keep this window open and in view while you fly.</p>${LOCAL ? '<p><b>This page runs only on this computer, so a phone cannot open the link. It works from the published website.</b></p>' : ''}<details><summary>It does not connect</summary><ul><li>Put the phone and this computer on the same Wi-Fi.</li><li>Turn off any VPN on both.</li><li>Some school, office and hotel networks block it. A phone hotspot usually works.</li><li>You can also open this website on the phone and fly there.</li></ul></details><details><summary>Copy the link instead</summary><p class="adr"></p><p>Anyone with this link can fly your drone while this window is open.</p><p><button type="button" id="phonenew">Make a new code</button></p></details>`; box.querySelector('.adr').textContent = u; }
  const n = $('#phonenew'); if (n) n.onclick = () => { shown = ''; begin(true); };
}
g.Phone = {
  start(a) {
    api = a; $('#phone').onclick = () => { $('#phonebox').showModal(); begin(); draw(); }; $('#phonebox').addEventListener('close', () => { shown = ''; }); setInterval(watch, 100); setInterval(tend, 1000);
    document.addEventListener('visibilitychange', () => state(true)); addEventListener('online', () => { retryAt = 0; wait = 2000; tend(); }); addEventListener('pagehide', () => say({ t: 'gone' })); draw();
    try { if (sessionStorage.getItem(MEM)) begin(); } catch (e) { /* starts when Phone is pressed */ } // a phone was linked before this reload
  },
  /* Stick positions while the phone is flying, or null when the keyboard should have control. */
  sticks() { return touched && phone && fresh() ? axes : null; },
  handsOff() { touched = false; },
};
})(window);
