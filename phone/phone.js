/* The phone controller page. It finds the simulator from the code in its address, then sends sticks and buttons and shows what the drone is doing. */
(function (g) {
'use strict';
const $ = i => document.getElementById(i), L = g.Link, S = g.TouchScreen, now = () => performance.now();
const [ID, KEY] = (location.hash.slice(1).match(/^(\w{20})\.(\w{16})$/) || []).slice(1);
const mem = {}, load = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return mem[k] || d; } }, keep = (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { /* private browsing */ } };
const ME = L.random(12); let speed = load('fpvweb-stick', 'Slow'); if (!g.TouchSticks.SPEEDS.includes(speed)) speed = 'Slow';

/* ---- connection ---- */
let peer = null, conn = null, live = false, st = null, stAt = 0, since = 0, madeAt = 0, nextAt = 0, bad = !ID, taken = false, why = '', tries = 0, n = 0;
const send = o => L.send(conn, o);
function tend() { // called often; brings the link up again whenever it is down
  if (bad || taken || document.hidden || !L.works()) return; const t = now();
  if (live) { if (t - stAt > 5000) hang(); return; }
  if (conn) { if (t - since > 14000) { tries++; why = 'blocked'; hang(); } return; } if (t < nextAt) return;
  if (!peer || peer.destroyed) return make(); if (peer.disconnected) { nextAt = t + 3000; try { peer.reconnect(); } catch (e) { peer.destroy(); } madeAt = t; return; }
  if (peer.open) dial(); else if (t - madeAt > 12000) { why = 'offline'; peer.destroy(); nextAt = t + 1500; }
}
function make() {
  const p = peer = L.peer(); madeAt = now(); nextAt = madeAt + 2500;
  p.on('open', () => { if (p === peer) { nextAt = 0; tend(); } });
  p.on('error', e => { if (p !== peer) return; if (e.type === 'peer-unavailable') { why = 'closed'; hang(); nextAt = now() + 2500; } else if (/network|server|socket/.test(e.type)) why = 'offline'; paint(); });
}
function dial() {
  const c = conn = peer.connect('drone-' + ID, L.CHANNEL); since = now(); if (!c) { conn = null; nextAt = now() + 2500; return; }
  c.on('open', () => { if (c !== conn) return; send({ t: 'hi', k: KEY, id: ME }); });
  c.on('data', d => { if (c !== conn) return; const m = L.read(d); if (m) hear(m); });
  const end = () => { if (c === conn) hang(); }; c.on('close', end); c.on('error', end);
}
function hang() { const c = conn; conn = null; live = false; st = null; nextAt = now() + 1000; if (c) try { c.close(); } catch (e) { /* already closed */ } paint(); }
function hear(m) {
  if (m.t === 'no') { bad = true; return hang(); } if (m.t === 'taken') { taken = true; return hang(); } if (m.t === 'old') { bad = true; return hang(); } if (m.t === 'gone') { why = 'closed'; return hang(); } if (m.t === 'bye') return hang();
  if (m.t !== 'st') return; const first = !live; live = true; why = ''; tries = 0; st = m; stAt = now(); if (first) { sayN = m.sayN; sticks(true); } else if (m.say && m.sayN !== sayN) { sayN = m.sayN; say(m.say, m.bad); } paint();
}
function leave() { T.release(); send({ t: 'bye' }); const p = peer; peer = conn = null; live = false; st = null; if (p) setTimeout(() => p.destroy(), 150); }
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else { nextAt = 0; why = ''; tend(); } paint(); });
addEventListener('pagehide', leave); addEventListener('pageshow', () => { nextAt = 0; tend(); }); addEventListener('online', () => { nextAt = 0; tend(); });
addEventListener('hashchange', () => location.reload()); // another code was scanned into the same tab

/* ---- sticks ---- */
const T = g.TouchSticks($('zl'), $('zr'), up => sticks(up)); let last = '', lastAt = 0, due = 0;
function sticks(force) { // at most 60 messages a second while moving, at least 20 a second at rest
  if (!live) return; const m = T.read(speed), j = JSON.stringify(m), t = now(); if (!force && j === last && t - lastAt < 45) return; if (!force && t - lastAt < 15) { if (!due) due = setTimeout(() => { due = 0; sticks(); }, 16); return; } last = j; lastAt = t; send(Object.assign({ t: 's', n: ++n }, m));
}
setInterval(() => { sticks(); tend(); }, 50);
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, paint);
addEventListener('resize', () => T.resized()); // the sticks may have moved under the thumbs

/* A swipe from the edge means Back on Android, and thumbs do that by accident. It does not leave the page while the motors run. */
let guard = false; const guardBack = () => { if (S.IOS || guard) return; guard = true; history.pushState({ fly: 1 }, ''); };
addEventListener('popstate', () => { if (!guard) return; guard = false; T.release(); if (st && st.armed) { guardBack(); say('Still flying. Land before you leave.'); } else history.back(); });

/* ---- buttons ---- fire on touch, because taps are not reported while another finger holds a stick */
document.querySelectorAll('#app button, #tip button').forEach(b => {
  let h = 0; const off = () => { clearTimeout(h); b.classList.remove('down'); };
  if (b.id === 'fs') { b.addEventListener('pointerdown', () => b.classList.add('down')); b.addEventListener('pointerup', () => { off(); S.full().then(ok => { if (!ok) say('This browser does not allow full screen.', true); paint(); }); }); for (const t of ['pointercancel', 'pointerleave']) b.addEventListener(t, off); return; } // browsers open full screen only when the finger lifts
  b.addEventListener('pointerdown', () => {
    b.classList.add('down'); if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(12); if (b.id === 'tipx') { keep('fpvweb-tip', '1'); $('tip').hidden = true; return; }
    const d = b.dataset.b; if (d === 'speed') { const k = g.TouchSticks.SPEEDS; speed = k[(k.indexOf(speed) + 1) % k.length]; keep('fpvweb-stick', speed); sticks(true); return paint(); }
    if (b.classList.contains('hold')) h = setTimeout(() => { send({ t: 'b', b: d }); off(); }, 700); else send({ t: 'b', b: d === 'go' ? (st ? st.go : '') : d });
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, off);
});
$('cb').onclick = () => { if (taken) { taken = false; nextAt = 0; tend(); paint(); } else location.href = '../?simple'; };
for (const t of ['touchstart', 'touchmove']) document.addEventListener(t, e => { if (!e.target.closest('#cover')) e.preventDefault(); }, { passive: false });
for (const t of ['gesturestart', 'contextmenu', 'selectstart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());

/* ---- screen ---- */
let sayN = null, sayT = 0; function say(t, isBad) { const e = $('say'); e.textContent = t; e.className = isBad ? 'bad' : ''; e.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { e.hidden = true; }, 3000); }
const GO = { wait: 'Get ready', start: 'Start flying', takeoff: 'Take off', land: 'Land', reset: 'Try again', resume: 'Resume' }, put = (i, t) => { const e = $(i); if (e.textContent !== t) e.textContent = t; };
function paint() {
  const stale = live && now() - stAt > 1500, fine = live && !stale, FLY = 'Fly on this phone instead';
  const c = !L.works() ? ['This browser is too old', 'Update it, or open the link in Safari or Chrome.'] : bad ? ['Scan the code again', 'On your computer, click Phone in the simulator and point this phone\'s camera at the code.', FLY] : taken ? ['Another phone took over', '', 'Take control back'] : live ? null
    : why === 'closed' ? ['The simulator is not open', 'Open it on your computer and click Phone. This page connects by itself if the code is the same.', FLY] : why === 'offline' ? ['Cannot reach the internet service', 'Check that this phone is online. It keeps trying.'] : why === 'blocked' ? ['Your networks block the link', 'Put this phone and the computer on the same Wi-Fi and turn off any VPN. It keeps trying.', FLY] : ['Connecting', 'Looking for the simulator on your computer.'];
  $('cover').hidden = !c; if (c) { put('ch', c[0]); put('cp', c[1]); $('cb').hidden = !c[2]; if (c[2]) put('cb', c[2]); }
  $('link').className = fine && !st.hidden ? 'ok' : live ? 'wait' : ''; put('lt', !live ? 'Not connected' : stale ? 'No answer from the simulator' : st.hidden ? 'Show the simulator window on the computer' : st.fly ? st.state : 'Connected');
  const f = !!(st && st.fly); $('tip').hidden = !fine || f || !S.IOS || S.isFull() || !!load('fpvweb-tip', ''); /* never over the buttons in flight */ $('fs').hidden = !S.canFull || S.isFull(); S.stayOn(!!(fine && f)); if (fine && f) guardBack();
  put('alt', f ? st.alt + ' m' : '0 m'); put('spd', f ? st.spd + ' m/s' : '0 m/s'); put('bat', f ? st.bat + '%' : '0%'); $('bat').style.color = f && st.bat < 20 ? 'var(--bad)' : '';
  put('go', GO[st && st.go] || 'Start flying'); put('mode', f ? st.mode : 'Mode'); put('drone', fine && st.drone ? st.drone : 'Drone'); put('world', fine && st.world ? st.world : 'World'); put('view', f ? 'View: ' + st.view : 'View'); put('speed', 'Speed: ' + speed); put('pause', f && st.paused ? 'Resume' : 'Pause'); put('sound', fine ? st.sound ? 'Sound on' : 'Sound off' : 'Sound');
  document.querySelectorAll('#mid button').forEach(b => { const d = b.dataset.b; b.classList.toggle('dead', !fine || (!f && !['go', 'speed', 'drone', 'world', 'sound'].includes(d)) || (f && !st.armed && ['home', 'kill', 'flip', 'roll'].includes(d)) || (f && st.armed && (d === 'drone' || d === 'world'))); });
}
setInterval(paint, 500); paint(); tend();
})(window);
