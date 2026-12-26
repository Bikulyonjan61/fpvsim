/* Racing with friends: the room window, the race itself, the other drones in the picture and the ranking board.
   js/room.js brings the players together, js/race.js holds the rules, and js/app.js lends the simulator. */
(function (g) {
'use strict';
const $ = i => document.getElementById(i), Race = g.Race, R = g.Room, P = g.Parts, now = () => performance.now(), RAD = Math.PI / 180;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = ['#ff5a4f', '#35a7ff', '#ffd23d', '#4fd37a', '#c98bff', '#ff9a3d', '#35d8d2', '#ff86c0'], color = i => COLORS[(i % 8 + 8) % 8];
const load = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* not kept */ } };
const drawn = new WeakMap(), html = (id, t) => { const e = $(id); if (e && drawn.get(e) !== t) { drawn.set(e, t); e.innerHTML = t; } }, put = (id, t) => { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
const WHY = {
  none: () => `There is no open room with the code ${R.code}. Check the code, and ask the host to keep the page open.`, full: () => `That room is full. ${R.MAX} people can race at once.`, old: () => 'This page and the host\'s page are different versions. Reload both, then try again.', out: () => 'The host took you out of the room.', tab: () => 'You opened this room in another tab.',
  end: () => 'The host closed the room.', gone: () => 'The room closed, because its host went away.', blocked: () => 'Could not link to the host. Some networks block direct links. Put both devices on the same Wi-Fi, or try another network, and turn off any VPN.', offline: () => 'Could not reach the service that opens rooms. Check that you are online, then try again.', taken: () => 'This room could not be opened again. Make a new one.',
};
let api = null, open = false, shown = '', err = '', typed = '', mine = 'stunt', view = 'chase', timer = 0;

/* ---------- the window ---------- */
const picked = d => P.FLEET[d] ? P.FLEET[d].name : '', rules = s => `${Race.COURSES[s.c].name}, ${s.l} ${s.l > 1 ? 'laps' : 'lap'}, ${s.d === 'own' ? 'everyone picks a drone' : 'everyone flies the ' + picked(s.d).replace(/^\w/, c => c.toLowerCase())}`;
const invite = () => { const u = new URL(location.href); u.search = '?room=' + R.code; u.hash = ''; return u.href; }, web = /^https?:$/.test(location.protocol);
const select = (id, label, list, v) => `<label for="${id}">${label}</label><select id="${id}">${list.map(([k, t]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
function menu(on) { if (on === open) return paint(); open = on; $('room').hidden = !on; if (on) { shown = ''; paint(); } document.body.classList.toggle('roomopen', on); }
function paint() {
  const r = R.room; document.body.classList.toggle('racing', !!run); $('roombar').hidden = !r; if (r) { put('rbarcode', 'Room ' + R.code); $('rbagain').hidden = $('rbmode').hidden = !run; if (run) put('rbmode', 'Mode: ' + api.modeName()); } $('race').hidden = !run; if (!open) return;
  const want = !R.role ? 'start' : !r ? 'wait' : 'room'; if (want !== shown) { shown = want; $('rcard').innerHTML = { start: startHtml, wait: waitHtml, room: roomHtml }[want](); wire(); $('rcard').scrollTop = 0; } if (want === 'room') fill(r);
}
const startHtml = () => `<h2 id="rtitle">Race with friends</h2><p>Up to ${R.MAX} people fly the same course at the same time, each on their own computer or phone.</p>${err ? `<p class="msg bad" role="alert">${esc(err)}</p>` : ''}${R.works() ? '' : '<p class="msg bad">This browser cannot link to other players. Try a current version of Chrome, Edge, Safari or Firefox.</p>'}
  <label for="rname">Your name</label><input type="text" id="rname" maxlength="14" autocomplete="nickname" spellcheck="false" placeholder="Pilot" value="${esc(load('fpvweb-name', ''))}">
  <div class="two"><form id="rjoin"><h3>Join a room</h3><label for="rcode">Code from your friend</label><div class="rcoderow"><input type="text" id="rcode" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(typed)}"><button class="go"${R.works() ? '' : ' disabled'}>Join</button></div></form>
  <div><h3>Make a room</h3><p>You get a code to share. You choose the course and start the races.</p><button id="rmake" class="go"${R.works() ? '' : ' disabled'}>Make a room</button></div></div><div class="rfoot"><button id="rclose">Close</button></div>`;
const waitHtml = () => `<h2 id="rtitle">${R.role === 'host' ? 'Opening your room' : 'Joining room ' + esc(R.code)}</h2><p>${R.role === 'host' ? 'This takes a few seconds.' : 'Linking to the host. This can take up to half a minute.'}</p><div class="rfoot"><button id="rcancel">Cancel</button></div>`;
const OUT = '<span>Remove</span><i>\u2715</i>';
const roomHtml = () => `<div class="rcols"><div class="rb"><div class="rtop"><div><small id="rtitle">Room code</small><strong id="rcodeis">${esc(R.code)}</strong>${web ? `<div class="rshare"><button id="rcopy">Copy invite link</button>${navigator.share ? '<button id="rshare">Share</button>' : ''}<input type="text" id="rlink" readonly hidden aria-label="Invite link"></div></div><div id="rqr">` : ''}</div></div><div id="rset"></div></div>
  <div class="ra"><p id="rsay" role="status"></p><div id="rlast"></div><div id="rrank"></div></div></div><div class="rfoot"><button id="rgo" class="go">Start the race</button><button id="rback" class="go">Back to the race</button><button id="rstop">End this race</button><button id="rleave">Leave the room</button></div>`;
function wire() {
  const on = (id, f, e = 'onclick') => { const b = $(id); if (b) b[e] = f; };
  on('rclose', () => menu(false)); on('rcancel', () => R.leave());
  on('rmake', () => { const n = named(); R.make(n); paint(); });
  on('rjoin', e => { e.preventDefault(); typed = $('rcode').value; const c = R.tidy(typed); if (c.length !== 5) { err = 'A room code has 5 letters and numbers.'; shown = ''; paint(); $('rcode').focus(); return; } const n = named(); R.join(c, n); paint(); }, 'onsubmit');
  on('rcopy', async () => { const b = $('rcopy'); try { await navigator.clipboard.writeText(invite()); b.textContent = 'Copied'; } catch (e) { const i = $('rlink'); if (!i) return; i.hidden = false; i.value = invite(); i.select(); b.textContent = 'Copy the link below'; } setTimeout(() => { b.textContent = 'Copy invite link'; }, 2500); });
  on('rshare', () => { navigator.share({ title: 'Drone race', text: `Race drones with me. Room code ${R.code}`, url: invite() }).catch(() => { /* closed without sharing */ }); });
  on('rgo', () => { const b = $('rgo'); b.blur(); R.begin(); }); on('rback', () => menu(false)); on('rstop', () => ask('rstop', 'End it for everyone?', () => R.stop())); on('rleave', () => ask('rleave', R.role === 'host' ? 'Close the room for everyone?' : 'Really leave?', () => R.leave()));
  if (shown === 'start' && !g.Pocket.on && !matchMedia('(pointer:coarse)').matches) $(typed && $('rname').value ? 'rcode' : 'rname').focus();
  if (shown === 'room' && web) { const q = g.qrcode(0, 'M'); q.addData(invite()); q.make(); $('rqr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }) + '<small>Scan to join</small>'; }
}
function ask(id, text, f) { const b = $(id); if (b.dataset.sure) return f(); const was = b.textContent; b.dataset.sure = '1'; b.textContent = text; b.classList.add('stop'); setTimeout(() => { delete b.dataset.sure; b.textContent = was; b.classList.remove('stop'); }, 3500); } // a second press does it
function named() { const n = R.name($('rname').value); keep('fpvweb-name', n); err = ''; return n || 'Pilot ' + (1 + Math.floor(Math.random() * 99)); }
const dot = i => `<i class="dot" style="background:${color(i)}"></i>`, faster = b => b ? Race.clock(b) : '';
/* Everything in the room window that can change. */
function fill(r) {
  const host = R.role === 'host', race = r.st === 'race', inIt = !!run, boss = r.ps.find(p => p.i === 0), there = r.ps.filter(p => p.on), late = there.filter(p => !p.rd);
  put('rsay', R.lost ? 'The link to the host is gone. Trying to get it back.' : race ? inIt ? run.ft ? 'You are home. The others are still flying.' : 'The race goes on while this is open.' : 'A race is on. You fly in the next one.' : host ? there.length < 2 ? 'Give your friends the code, or send them the link. You can also start alone to practise.' : late.length ? `${late.map(p => p.n).join(', ')} still loading.` : 'Everyone is ready.' : `Waiting for ${boss ? boss.n : 'the host'} to start the race.`);
  html('rlast', race ? `<h3>Now</h3>${live(r)}` : r.last ? lastHtml(r) : '');
  html('rrank', `<h3>Room ranking</h3><table class="rk"><tr><th></th><th>Pilot</th><th>Drone</th><th>Points</th><th>Wins</th><th>Best</th>${host ? '<th></th>' : ''}</tr>${Race.standings(r.ps).map((p, k) => `<tr class="${p.i === r.me ? 'me' : ''}${p.on ? '' : ' away'}"><td>${k + 1}</td><td>${dot(p.i)}${esc(p.n)}${p.i === 0 ? ' <small>host</small>' : ''}${p.on ? p.rd ? '' : ' <small>loading</small>' : ' <small>away</small>'}</td><td>${esc(P.FLEET[r.set.d === 'own' ? p.d : r.set.d].short)}</td><td>${p.pts}</td><td>${p.wins}</td><td>${faster(p.best)}</td>${host ? `<td>${p.i ? `<button data-out="${p.i}" aria-label="Remove ${esc(p.n)}">${OUT}</button>` : ''}</td>` : ''}</tr>`).join('')}</table><p>A win gives ${Race.POINTS[0]} points, then ${Race.POINTS.slice(1).join(', ')}. Best times are for the course and laps chosen now.</p>`);
  document.querySelectorAll('[data-out]').forEach(b => { b.onclick = () => ask2(b); });
  html('rset', race ? '' : (host ? `<h3>Next race</h3><div class="rsets"><div>${select('rsc', 'Course', Object.entries(Race.COURSES).map(([k, c]) => [k, c.name]), '')}</div><div>${select('rsl', 'Laps', Race.LAPS.map(n => [n, n]), '')}</div><div>${select('rsd', 'Drone', [...Object.entries(P.FLEET).map(([k, d]) => [k, 'All: ' + d.name]), ['own', 'Everyone picks their own']], '')}</div></div><p id="rabout"></p>` : `<h3>Next race</h3><p id="rrules"></p>`) + (r.set.d === 'own' ? `<div class="rsets"><div>${select('rsm', 'Your drone', Object.entries(P.FLEET).map(([k, d]) => [k, d.name]), '')}</div></div>` : ''));
  const sel = (id, v, f) => { const e = $(id); if (!e) return; if (document.activeElement !== e || !e.dataset.set) { if (e.value !== String(v)) e.value = v; e.dataset.set = '1'; } e.onchange = () => f(e.value); };
  if (!race) { sel('rsc', r.set.c, v => R.change({ c: v })); sel('rsl', r.set.l, v => R.change({ l: +v })); sel('rsd', r.set.d, v => R.change({ d: v })); sel('rsm', mine, v => { mine = v; keep('fpvweb-racer', v); scenery(true); }); put('rabout', Race.COURSES[r.set.c].about); put('rrules', rules(r.set) + '. ' + Race.COURSES[r.set.c].about); }
  $('rgo').hidden = !host || race; $('rgo').disabled = !api.ready(); put('rgo', r.last ? 'Race again' : 'Start the race'); $('rback').hidden = !race || !inIt; $('rstop').hidden = !host || !race;
}
const ask2 = b => { if (b.dataset.sure) return R.remove(+b.dataset.out); b.dataset.sure = '1'; b.textContent = 'Sure?'; setTimeout(() => { delete b.dataset.sure; b.innerHTML = OUT; }, 3000); };
function lastHtml(r) {
  const l = r.last, first = l.rows[0], t0 = first && first.ft; return `<h3>${first && t0 ? l.solo ? `You finished in ${Race.clock(t0)}` : `Race ${l.no}: ${esc(first.n)} wins` : `Race ${l.no}: nobody finished`}</h3><table class="res"><tr><th></th><th>Pilot</th><th>Time</th><th>Behind</th><th>Restarts</th><th>Points</th></tr>${l.rows.map(p => `<tr class="${p.i === r.me ? 'me' : ''}"><td>${p.place}</td><td>${dot(p.i)}${esc(p.n)}</td><td>${p.ft ? Race.clock(p.ft) : `${p.c} of ${Race.total(l.run.c, l.run.l)} gates`}</td><td>${p.ft && p.ft > t0 ? '+' + Race.clock(p.ft - t0) : ''}</td><td>${p.x}</td><td>${p.pts ? '+' + p.pts : '0'}</td></tr>`).join('')}</table><p>${esc(rules(l.run))}.</p>`;
}
/* The order in the race at this moment, with this player's own part up to the second. */
function order(r) { return R.racers.map(q => { const p = r.ps.find(z => z.i === q.i) || { n: 'Left', on: false }, m = run && q.i === r.me ? { c: run.n, d: run.d, ft: run.ft } : { c: q.c, d: q.d, ft: q.ft }; return Object.assign({ i: q.i, n: p.n, on: p.on }, m); }).sort(Race.better); }
const live = r => { const tot = Race.total(r.run.c, r.run.l); return `<ol class="live">${order(r).map((q, k) => `<li class="${q.i === r.me ? 'me' : ''}${q.on || q.ft ? '' : ' away'}"><b>${k + 1}</b>${dot(q.i)}<span>${esc(q.n)}</span><em>${q.ft ? Race.clock(q.ft) : q.on ? q.c + '/' + tot : 'away'}</em></li>`).join('')}</ol>`; };

/* ---------- the race ---------- */
let run = null, stage = null, ghosts = new Map(), marks = [], note = 0;
function project(set, pad, i) {
  const S = g.Places, k = set.d === 'own' ? mine : set.d, d = P.FLEET[k].make(); d.color = color(i); d.tune.avoid = false; // avoidance would refuse the small hoops, so nobody has it
  const objects = S.objects('school').filter(o => o.type === 'pad' || o.type === 'person' && o.props.path === 'none'); objects.filter(o => o.type === 'pad').forEach(o => { o.pos = pad.p.slice(); o.rot = [0, 0, pad.a]; });
  return { v: 1, base: 2, env: Object.assign({}, S.PLACES.school.env, { wind: 0, gusts: 0 }), drone: d, pick: k, fleet: {}, place: 'school', places: {}, objects };
}
let set0 = ''; function scenery(force) { const r = R.room; if (!r || run) return; const k = JSON.stringify([r.set, r.me]); if (!force && k === set0) return; set0 = k; api.use(project(r.set, Race.start(r.set.c, 0, 1), r.me)); }
function begin() {
  const r = R.room, slot = r.rs.findIndex(q => q.i === r.me), me = r.rs[slot], pad = Race.start(r.run.c, slot, r.rs.length); if (document.activeElement) document.activeElement.blur();
  api.use(project(r.run, pad, r.me)); const f = api.begin(g.Pocket && g.Pocket.on && view === 'free' ? 'chase' : view); if (!f) return;
  run = { no: r.no, c: r.run.c, l: r.run.l, per: Race.COURSES[r.run.c].gates.length, tot: Race.total(r.run.c, r.run.l), n: me.c, ft: me.ft, x: me.x, d: 0, go: now() + r.go - R.time(), last: null, at: now(), wait: true, tick: 9, down: 0, back: 0 }; const c0 = Race.gate(run.c, run.n).p, at = f.sim.p; run.d = Math.hypot(c0[0] - at[0], c0[1] - at[1], c0[2] - at[2]); buildMarks(); follow(); menu(false); paint(); big('');
}
function finishRun() { if (!run) return; const f = api.fly(); if (f) view = f.view; run = null; clearMarks(); api.end(); set0 = ''; $('race').hidden = true; }
const hoverAt = () => Race.gate(run.c, 0).p[2];
function go() {
  const f = api.fly(), s = f.sim; run.wait = false; f.paused = false; big('GO', 'go'); g.Sound.beep(1175, 0.45); if (run.n && !run.ft) back(); else if (s.mode === 'hover') s.takeoff(Math.max(1.5, hoverAt())); else s.arm();
}
/* Called after each piece of flying. */
function step(f, dt) {
  if (!run || run.wait) return; let s = f.sim; const p = s.p.slice(); run.at = now();
  if (run.last && !run.ft) while (run.n < run.tot && Race.through(Race.gate(run.c, run.n), run.last, p)) passed(f);
  run.last = p; if (s.soc < 0.15) { s.soc = 1; s.used = 0; s.lowSaid = false; if (s.auto && s.auto.kind === 'failsafe') s.auto = null; api.toast('Fresh battery.', 'good'); } // nobody loses a race to an empty battery
  const c = Race.gate(run.c, Math.min(run.n, run.tot - 1)); run.d = run.ft ? 0 : Math.hypot(c.p[0] - p[0], c.p[1] - p[1], c.p[2] - p[2]);
  const E = g.Places.PLACES.school.edge, wreck = s.crashed || s.health.some(h => h < 0.05) || Math.abs(p[0]) > E[0] + 25 || Math.abs(p[1]) > E[1] + 25 || p[2] > 130 || p[2] < -1; run.down = wreck ? run.down + dt : 0;
  if (run.back ? now() > run.back : run.down > 1.2) back();
}
function passed(f) {
  run.n++; const lap = run.n % run.per === 0;
  if (run.n === run.tot) { run.ft = Math.max(1, Math.round(now() - run.go)); [784, 988, 1175, 1568].forEach((h, i) => setTimeout(() => g.Sound.beep(h, 0.22), i * 130)); big('Finished', 'end'); clearMarks(); }
  else { g.Sound.beep(lap ? 1319 : 988, lap ? 0.3 : 0.12); if (lap) big(run.l - run.n / run.per === 1 ? 'Last lap' : `Lap ${run.n / run.per + 1}`, 'go'); } R.now(); hud(true);
}
/* Asked for by the player. It takes a moment, so that it is never quicker than flying. */
function again() { if (!run || run.wait || run.back) return; run.back = now() + 1200; const s = api.fly().sim; s.disarm('Back to the last gate'); }
function back() {
  const c = Race.comeback(run.c, run.ft ? run.tot : run.n), g0 = Race.gate(run.c, 0), pad = api.fly().sim.home; run.x += run.ft ? 0 : 1; run.back = run.down = 0; run.last = null; const p = c ? c.p : [pad[0], pad[1], pad[2] + hoverAt()], yaw = c ? c.yaw : Race.heading(p, g0.p); api.dropIn(p, yaw); R.now();
}
let bigT = 0; function big(t, c) { const e = $('rbig'); clearTimeout(bigT); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = c || ''; if (t && c) bigT = setTimeout(() => { e.textContent = ''; }, c === 'end' ? 3000 : 1300); }
function report() {
  const f = run && api.fly(), s = f && f.sim, o = { rd: R.room && api.ready() ? 1 : 0, d: mine, no: run ? run.no : 0 }; if (!s) return o; const v = s.v, r2 = (x, k) => Math.round(x * k) / k, t = R.time(run.wait ? undefined : run.at);
  return Object.assign(o, { c: run.n, dn: r2(run.d, 10), ft: run.ft, x: run.x, at: Math.round(t || 0), s: [...s.p.map(x => r2(x, 100)), ...s.q.map(x => r2(x, 1000)), ...v.map(x => r2(x, 10))] });
}

/* ---------- drawing: gates and the other drones ---------- */
const glow = (c, o) => new g.THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: g.THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false });
function theStage() { if (!stage) { stage = new g.THREE.Group(); api.world().add(stage); } return stage; }
/* Each gate has a shape that glows when it is the next one. Gates that are not in the scenery are always there, faintly. */
function buildMarks() {
  clearMarks(); const T = g.THREE, S = theStage(); marks = Race.COURSES[run.c].gates.map(c => {
    const G = new T.Group(), line = glow('#ff8a2a', 1), pane = glow('#ff8a2a', 0.16), beam = glow('#ff8a2a', 0.3), t = c.air ? 0.16 : 0.1; G.position.set(...c.p); G.rotation.z = c.a * RAD;
    if (c.r) { const o = new T.Mesh(new T.TorusGeometry(c.r + 0.16, t, 8, 40), line), q = new T.Mesh(new T.CircleGeometry(c.r, 32), pane); o.rotation.y = q.rotation.y = Math.PI / 2; G.add(o, q); }
    else { const w = c.w + (c.air ? 0.1 : 0.32), h = c.h + (c.air ? 0.1 : 0.3), bar = (y, z, sy, sz) => { const m = new T.Mesh(new T.BoxGeometry(t, sy, sz), line); m.position.set(0, y, z); G.add(m); }; bar(-w, 0, t, 2 * h); bar(w, 0, t, 2 * h); bar(0, h, 2 * w + t, t); if (c.p[2] - c.h > 0.3) bar(0, -h, 2 * w + t, t); const q = new T.Mesh(new T.PlaneGeometry(2 * c.w, 2 * c.h), pane); q.rotation.y = Math.PI / 2; G.add(q); }
    const b = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 60, 10, 1, true), beam), top = c.r || c.h; b.rotation.x = Math.PI / 2; b.position.z = top + 31; G.add(b);
    if (c.finish) for (const s of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(2 * c.w, 1.3), flag()); m.rotation.set(Math.PI / 2, s * Math.PI / 2, 0, 'YXZ'); m.position.set(s * 0.12, 0, c.h + 0.9); G.add(m); }
    S.add(G); return { G, line, pane, beam, b, air: !!c.air };
  }); light();
}
let checkT = null; function checks() {
  if (checkT) return checkT; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 84; for (let i = 0; i < 24; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#15171a'; x.fillRect(i * 21.4, j * 21, 21.5, 21); } x.fillStyle = '#15171a'; x.fillRect(130, 8, 252, 68); x.fillStyle = '#fff'; x.font = '600 58px Barlow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('FINISH', 256, 45); checkT = new g.THREE.CanvasTexture(c); checkT.colorSpace = g.THREE.SRGBColorSpace; return checkT;
}
function light() { // which gates glow
  if (!run || !marks.length) return; const k = run.n % run.per, a = run.n + 1 < run.tot ? (run.n + 1) % run.per : -1; marks.forEach((m, i) => { const on = !run.ft && (i === k ? 2 : i === a ? 1 : 0), c = on === 2 ? '#ff8a2a' : '#8fd0ff'; m.G.visible = !!on || m.air; m.b.visible = on === 2; m.pane.visible = on === 2; m.line.color.set(on ? c : '#f4f1ea'); m.line.opacity = on === 2 ? 1 : on ? 0.55 : 0.3; });
}
function wipe(G) { G.traverse(m => { if (m.geometry && !m.isSprite) m.geometry.dispose(); if (m.material) { if (m.material.map && m.material.map !== checkT) m.material.map.dispose(); m.material.dispose(); } }); G.removeFromParent(); }
function clearMarks() { marks.forEach(m => wipe(m.G)); marks = []; }
/* One mesh from many, with the colours in the corners, so that seven other drones cost a phone very little. */
function melt(root) {
  const T = g.THREE, pos = [], nor = [], col = [], v = new T.Vector3(), n = new T.Vector3(), N = new T.Matrix3(); root.updateMatrixWorld(true);
  root.traverse(m => { if (!m.isMesh || !m.visible) return; const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, a = q.attributes.position, b = q.attributes.normal, c = m.material.userData.tone || m.material.color; N.getNormalMatrix(m.matrixWorld); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); n.fromBufferAttribute(b, i).applyMatrix3(N).normalize(); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); } if (q !== m.geometry) q.dispose(); });
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return G;
}
function tag(text, c) {
  const T = g.THREE, e = document.createElement('canvas'), x = e.getContext('2d'), F = '600 34px Barlow, sans-serif'; x.font = F; const w = Math.ceil(x.measureText(text).width) + 44; e.width = w; e.height = 52; x.font = F; x.beginPath(); if (x.roundRect) x.roundRect(0, 0, w, 52, 12); else x.rect(0, 0, w, 52); x.clip(); x.fillStyle = '#15171ad0'; x.fillRect(0, 0, w, 52); x.fillStyle = c; x.fillRect(0, 0, 14, 52); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(text, 28, 28);
  const m = new T.CanvasTexture(e); m.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: m, sizeAttenuation: false, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(0.036 * w / 52, 0.036, 1); s.center.set(0.5, -0.55); s.renderOrder = 20; return s;
}
const shell = () => { const T = g.THREE; return g.Real.dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15, side: T.DoubleSide }), { kind: 'grain', size: 0.009, bump: 0.12, rough: 0.3, tint: 0.05, rim: 0.3 }); }, spin = c => { const T = g.THREE; return new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.4, side: T.DoubleSide, depthWrite: false }); }, flag = () => new g.THREE.MeshBasicMaterial({ map: checks(), toneMapped: false });
/* One hidden thing of each kind that a race shows, so that all of them are ready before the first start. */
function samples() { const T = g.THREE, G = new T.Group(), plain = new T.PlaneGeometry(0.1, 0.1), solid = plain.clone(); solid.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12), 3)); solid.deleteAttribute('uv'); const body = new T.Mesh(solid, shell()); body.receiveShadow = false; G.add(body, new T.Mesh(solid, spin('#fff')), new T.Mesh(plain, glow('#fff', 0.3)), new T.Mesh(plain, flag()), tag('Name', '#fff')); G.children.forEach(m => { m.visible = false; }); return G; }
class Ghost {
  constructor(p, kind, spot) {
    const T = g.THREE, d = P.FLEET[kind].make(); d.color = color(p.i); const whole = g.Model.drone(d), props = whole.userData.props; whole.updateMatrixWorld(true); this.key = p.i + p.n + kind; this.G = new T.Group(); const discs = new T.Group(), blades = new T.Group();
    props.forEach(q => { const w = q.userData, a = new T.Mesh(w.disc.geometry, w.disc.material), b = w.blades.clone(true); a.applyMatrix4(w.disc.matrixWorld); b.applyMatrix4(q.matrixWorld); discs.add(a); blades.add(b); q.visible = false; q.traverse(m => { m.visible = false; }); });
    this.body = new T.Mesh(melt(whole), shell()); this.body.castShadow = true; this.body.layers.enable(5); const bl = new T.Mesh(melt(blades), this.body.material), ds = new T.Mesh(melt(discs), spin(color(p.i))); this.blades = bl; this.discs = ds; ds.visible = false; this.tag = tag(p.n, color(p.i)); this.G.add(this.body, bl, ds, this.tag); this.G.position.set(spot.p[0], spot.p[1], 0.1); this.G.rotation.z = spot.a * RAD; theStage().add(this.G); this.buf = []; this.heard = 0; this.q = [new T.Quaternion(), new T.Quaternion()];
  }
  hear(o) { const l = this.buf[this.buf.length - 1]; if (l && o.t <= l.t) return; this.buf.push(o); if (this.buf.length > 40) this.buf.shift(); this.heard = now(); }
  /* Drawn a moment in the past, so that there is nearly always a next report to glide to. */
  move(t) {
    const b = this.buf; if (!b.length) return; while (b.length > 1 && b[1].t <= t) b.shift(); const a = b[0], c = b[1], A = a.s, G = this.G, [qa, qb] = this.q; qa.set(A[3], A[4], A[5], A[6]); let p;
    if (c && t > a.t && Math.hypot(c.s[0] - A[0], c.s[1] - A[1], c.s[2] - A[2]) < 25) {
      const C = c.s, h = (c.t - a.t) / 1000, k = (t - a.t) / (c.t - a.t), k2 = k * k, k3 = k2 * k, m = h < 0.6 ? h : 0; qb.set(C[3], C[4], C[5], C[6]); qa.slerp(qb, k);
      p = [0, 1, 2].map(i => m ? (2 * k3 - 3 * k2 + 1) * A[i] + (k3 - 2 * k2 + k) * m * A[7 + i] + (3 * k2 - 2 * k3) * C[i] + (k3 - k2) * m * C[7 + i] : A[i] + (C[i] - A[i]) * k);
    } else { const e = c ? 0 : Math.max(0, Math.min(250, t - a.t)) / 1000; p = [0, 1, 2].map(i => A[i] + A[7 + i] * e); }
    G.position.set(p[0], p[1], Math.max(0.03, p[2])); G.quaternion.copy(qa); const fast = p[2] > 0.25; this.discs.visible = fast; this.blades.visible = !fast; this.tag.material.opacity = now() - this.heard > 2500 ? 0.35 : 1;
  }
  free() { wipe(this.G); }
}
/* One drone for every other racer, for those who fly and for those who watch. */
function follow() {
  const r = R.room; if (!r || r.st !== 'race' || !api.ready()) return clearGhosts(); const keep = new Set();
  r.rs.forEach((q, k) => { const p = r.ps.find(z => z.i === q.i); if (q.i === r.me || !p) return; keep.add(q.i); const kind = r.run.d === 'own' ? p.d : r.run.d, had = ghosts.get(q.i); if (had && had.no === r.no && had.key === p.i + p.n + kind) return; if (had) had.free(); const n = new Ghost(p, kind, Race.start(r.run.c, k, r.rs.length)); n.no = r.no; const w = R.where.get(q.i); if (w) n.hear(w); ghosts.set(q.i, n); });
  for (const [i, x] of ghosts) if (!keep.has(i)) { x.free(); ghosts.delete(i); }
}
function clearGhosts() { ghosts.forEach(x => x.free()); ghosts.clear(); }
let aim = 0;
function draw(cam, box) {
  const t = R.time(); if (t != null) ghosts.forEach(x => x.move(t - 140)); if (!run) return;
  if (run.wait) { const left = run.go - now(), k = Math.ceil(left / 1000); if (left <= 0) go(); else if (k !== run.tick) { run.tick = k; big(k > 3 ? 'Get ready' : String(k)); if (k <= 3) g.Sound.beep(587, 0.16); } }
  const k = marks[run.n % run.per]; if (k && !run.ft) { const w = 0.5 + 0.5 * Math.sin(now() / 160); k.pane.opacity = 0.1 + 0.12 * w; k.beam.opacity = 0.22 + 0.14 * w; } if (run.lit !== run.n) { run.lit = run.n; light(); }
  if (now() - aim > 40) { aim = now(); const e = cam.matrixWorld.elements, c = Race.gate(run.c, run.n), dx = c.p[0] - cam.position.x, dy = c.p[1] - cam.position.y, fx = -e[8], fy = -e[9], a = Math.atan2(fx * dy - fy * dx, fx * dx + fy * dy); $('rarrow').style.transform = `rotate(${(-a / RAD).toFixed(0)}deg)`; }
}
/* Numbers and the board, a few times a second. */
function hud(force) {
  const r = R.room; if (!run || !r) return; put('rtime', Race.clock(run.wait ? 0 : run.ft || now() - run.go, run.ft ? 2 : 1)); if (!force && now() - note < 200) return; note = now(); const o = order(r), at = o.findIndex(q => q.i === r.me);
  put('rpos', o.length > 1 && at >= 0 ? `${Race.nth(at + 1)} of ${o.length}` : 'Practice'); const c = Race.gate(run.c, run.n);
  put('rgate', run.ft ? 'Finished' : (c.finish && run.n === run.tot - 1 ? 'Finish' : `Gate ${run.n + 1} of ${run.tot}`) + (run.l > 1 ? `, lap ${Math.floor(run.n / run.per) + 1} of ${run.l}` : '')); $('rarrow').hidden = !!run.ft; put('rdist', run.ft ? '' : run.wait ? '' : Math.round(run.d) + ' m');
  html('rboard', o.length > 1 ? live(r) : ''); const left = r.end ? Math.max(0, Math.ceil((r.end - R.time()) / 1000)) : 0; put('rnote', R.lost ? 'Link to the host lost. Fly on, it is trying again.' : run.ft ? o.some(q => !q.ft && q.on) ? 'Waiting for the others' : '' : r.end && left < 100 ? `Race ends in ${left} s` : '');
}

/* ---------- events from the room ---------- */
function onRoom(kind, x) {
  if (kind === 'place') { const q = ghosts.get(x.i); if (q) q.hear(x); return; }
  if (kind === 'left') { finishRun(); clearGhosts(); set0 = ''; api.giveBack(); const u = new URL(location.href); if (u.searchParams.has('room')) { u.searchParams.delete('room'); history.replaceState(history.state, '', u); } err = x ? WHY[x]() : ''; if (!/none|blocked|offline/.test(x)) typed = ''; shown = ''; if (x || open) menu(!!x); paint(); if (x) paint(); return; }
  if (kind === 'room') {
    const r = R.room; if (!x) { mine = P.FLEET[load('fpvweb-racer', '')] ? load('fpvweb-racer', '') : api.pick; menu(true); }
    if (run && (r.st !== 'race' || r.no !== run.no)) { finishRun(); menu(true); } scenery(); follow(); if (x && x.st !== r.st && r.st === 'lobby') { shown = ''; if (!open) menu(true); }
  } paint();
}
function tick() {
  const r = R.room; if (r && r.st === 'race' && !run && api.ready() && R.time() != null && r.rs.some(q => q.i === r.me)) begin(); if (run) hud(); if (R.role && now() - timer > 300) { timer = now(); paint(); }
}
g.Racing = {
  samples, step, draw, again, menu, get open() { return open; }, get in() { return !!R.role && !!R.room; }, get run() { return run; }, get ghosts() { return ghosts; }, get marks() { return marks; },
  watch: () => ghosts.size > 0,
  dots(f) { const r = R.room; if (!run || !r) return; if (!run.ft) f(Race.gate(run.c, run.n).p, 4.5, '#ff8a2a'); ghosts.forEach((x, i) => { const p = x.G.position; f([p.x, p.y], 3, color(i)); }); },
  start(a) {
    api = a; mine = api.pick; R.start({ on: onRoom, report }); $('rbopen').onclick = $('rbmenu').onclick = () => menu(!open); $('pkroom').onclick = () => menu(true); $('rbagain').onclick = () => { again(); $('gl').focus({ preventScroll: true }); }; $('rbmode').onclick = () => { api.mode(); paint(); $('gl').focus({ preventScroll: true }); };
    $('room').addEventListener('pointerdown', e => { if (e.target === $('room') && !R.role) menu(false); }); addEventListener('keydown', e => { if (e.key === 'Escape' && open && (!R.role || run)) { menu(false); e.stopPropagation(); } }, true); setInterval(tick, 40);
    const q = R.tidy(new URLSearchParams(location.search).get('room')); R.resume().then(ok => { if (ok) return menu(true); if (q) { typed = q; menu(true); } });
  },
};
})(window);
