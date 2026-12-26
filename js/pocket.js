/* The simulator on a phone or tablet: one start screen, then the drone with joysticks on the glass. The full editor stays one tap away. */
(function (g) {
'use strict';
const $ = i => document.getElementById(i), body = document.body, S = g.TouchScreen, Q = new URLSearchParams(location.search), MEM = 'fpvweb-editor';
const touch = matchMedia('(pointer:coarse)').matches || Q.has('simple'); let on = false, api = null, st = null, sticks = null, sayN = 0, guard = false;
const load = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* not kept */ } };
let speed = load('fpvweb-speed', 'Normal'); if (!g.TouchSticks.SPEEDS.includes(speed)) speed = 'Normal';
const GO = { wait: 'Get ready', start: 'Fly', takeoff: 'Take off', land: 'Land', reset: 'Try again', resume: 'Resume' };
const put = (i, t) => { const e = $(i); if (e.textContent !== t) e.textContent = t; };

/* Two fingers must not zoom the page while flying: it could not be zoomed back. */
const lens = document.querySelector('meta[name=viewport]'), wide = lens.content;
function set(v) { on = v; body.classList.toggle('pocket', on); lens.content = wide + (on ? ',maximum-scale=1,user-scalable=no' : ''); $('pk').hidden = !on; $('simple').hidden = on || !touch; if (api) paint(); }
function press(b) {
  if (b === 'speed') { const k = g.TouchSticks.SPEEDS; speed = k[(k.indexOf(speed) + 1) % k.length]; keep('fpvweb-speed', speed); return paint(); }
  if (b === 'menu') { $('pkmenu').hidden = !$('pkmenu').hidden; return; } if (b === 'room' || b === 'exit' && racing()) { $('pkmenu').hidden = true; sticks.release(); return g.Racing.menu(true); } if (b === 'exit') return leave();
  api.press(b === 'go' ? (st ? st.go : '') : b); if (/^(home|reset|kill)$/.test(b)) $('pkmenu').hidden = true; paint();
}
const racing = () => !!(g.Racing && g.Racing.in); // in a race room
function leave() { sticks.release(); $('pkmenu').hidden = true; api.press('stop'); S.leaveFull(); paint(); }
/* A swipe from the edge means Back on Android, and thumbs do that by accident. It does not leave the page in the middle of a flight. */
function guardBack() { if (S.IOS || guard) return; guard = true; history.pushState({ fly: 1 }, ''); }
addEventListener('popstate', () => { if (!on) return; guard = false; sticks.release(); st = api.state(); if (racing()) { guardBack(); return g.Racing.menu(true); } if (!st.fly) return; if (st.armed) { guardBack(); api.toast('Still flying. Land before you leave.'); } else leave(); });

function fill(sel, from, now) { const e = $(sel); if (!e.options.length) for (const k in from) e.add(new Option(from[k].name, k)); if (e.value !== now) e.value = now; put(sel + 'a', from[now].about); }
function paint() {
  if (!on || !api) return; st = api.state(); const f = st.fly; $('pkhome').hidden = f; $('pkair').hidden = !f; body.classList.toggle('air', f); S.stayOn(f && st.armed && !st.paused || racing()); if (racing()) guardBack();
  if (!f) { fill('pkw', g.Places.PLACES, st.worldKey); fill('pkd', g.Parts.FLEET, st.droneKey); const b = $('pkfly'); b.disabled = !st.ready; put('pkfly', st.going ? 'Getting ready' : st.ready ? 'Fly' : 'Loading'); $('pktip').hidden = !S.IOS || S.isFull(); return; }
  guardBack(); put('pkstate', st.state); put('pkalt', st.alt + ' m'); put('pkspd', st.spd + ' m/s'); put('pkbat', st.bat + '%'); $('pkbat').style.color = st.bat < 20 ? 'var(--bad)' : '';
  put('pkgo', GO[st.go]); put('pkview', st.view); put('pkmode', 'Mode: ' + st.mode); put('pkspeed', 'Sticks: ' + speed); put('pkpict', 'Picture: ' + api.picture); put('pkpause', st.paused ? 'Resume' : 'Pause'); put('pksound', st.sound ? 'Sound on' : 'Sound off'); $('pkmap').hidden = !st.big; put('pkmap', st.map ? 'Hide map' : 'Show map'); $('pkfull').hidden = !S.canFull || S.isFull();
  for (const b of ['pkflip', 'pkroll', 'pkback', 'pkkill']) $(b).classList.toggle('dead', !st.armed); $('pkpause').classList.toggle('lit', st.paused); const r = racing(); $('pkpause').hidden = $('pkback').hidden = r; $('pkranks').hidden = !r; put('pkreset', r ? 'Restart at last gate' : 'Start again');
}
function wire() {
  sticks = g.TouchSticks($('pkl'), $('pkr'), () => {});
  /* Buttons act when touched, because a phone does not report a tap while another finger holds a stick. */
  document.querySelectorAll('#pkair button').forEach(b => {
    let h = 0; const off = () => { clearTimeout(h); b.classList.remove('down'); }, d = b.dataset.b;
    if (d === 'full') { b.addEventListener('click', () => S.full().then(paint)); return; } // browsers open full screen only when the finger lifts
    b.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.pointerType !== 'mouse') e.preventDefault(); b.classList.add('down'); if (b.classList.contains('dead')) return; if (b.classList.contains('hold')) h = setTimeout(() => { press(d); off(); }, 700); else press(d); });
    b.addEventListener('keydown', e => { if (e.key === 'Enter') press(d); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, off);
  });
  $('pkmenu').addEventListener('pointerdown', e => { if (e.target === $('pkmenu')) $('pkmenu').hidden = true; });
  $('pkfly').onclick = () => { if (S.canFull && !S.isFull()) S.full(); api.press('start'); paint(); };
  $('pkw').onchange = e => { api.world(e.target.value); paint(); }; $('pkd').onchange = e => { api.drone(e.target.value); paint(); };
  $('pked').onclick = () => { try { sessionStorage.setItem(MEM, '1'); } catch (e) { /* for now only */ } set(false); }; $('simple').onclick = () => { try { sessionStorage.removeItem(MEM); } catch (e) { /* fine */ } api.press('stop'); api.home(); set(true); };
  const air = $('pkair'), stop = e => { if (e.cancelable) e.preventDefault(); }; for (const t of ['touchstart', 'touchmove']) air.addEventListener(t, e => { if (!e.target.closest('button') && !e.target.closest('.sheet')) stop(e); }, { passive: false });
  for (const t of ['gesturestart', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(t, e => { if (on && !e.target.closest('select')) e.preventDefault(); });
  addEventListener('resize', () => sticks.resized()); document.addEventListener('visibilitychange', () => { if (!on) return; sticks.release(); if (document.hidden && st && st.fly && !st.paused) { api.press('pause'); paint(); } }); for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { if (on) setTimeout(paint, 50); });
}
let stay = false; try { stay = sessionStorage.getItem(MEM) === '1'; } catch (e) { /* start simple */ }
g.Pocket = {
  touch, get on() { return on; },
  start(a) { api = a; wire(); paint(); setInterval(paint, 200); },
  /* Stick positions while the glass is in use, or null when keys or a gamepad should have control. */
  sticks() { return on && sticks && sticks.held ? Object.assign(sticks.read(speed), { thr: null }) : null; },
};
if (touch && !stay && !Q.has('editor')) set(true); else set(false);
})(window);
