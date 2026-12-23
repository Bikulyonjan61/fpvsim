/* Two joysticks under the thumbs, used by the phone controller page and by the simulator when it runs on a phone. */
(function (g) {
'use strict';
const R = 58, SPEEDS = { Slow: 0.35, Normal: 0.65, Fast: 1 };
const curve = v => { const a = Math.abs(v), d = a < 0.1 ? 0 : (a - 0.1) / 0.9; return Math.sign(v) * (0.45 * d + 0.55 * d * d * d); }; // a small dead spot, then gentle near the middle
/* zl and zr are the left and right touch areas. Each holds a .base with a .knob in it. changed(true) means a stick was let go. */
g.TouchSticks = function (zl, zr, changed) {
  const S = [zl, zr].map(z => {
    const base = z.querySelector('.base'), knob = z.querySelector('.knob'), s = { x: 0, y: 0, id: null };
    const place = () => { const b = base.getBoundingClientRect(); base.style.transform = `translate(${s.cx - b.left - b.width / 2}px,${s.cy - b.top - b.height / 2}px)`; };
    const move = e => { let x = (e.clientX - s.cx) / R, y = (e.clientY - s.cy) / R; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } s.x = x; s.y = y; knob.style.transform = `translate(${x * R}px,${y * R}px)`; changed(false); };
    s.up = () => { if (s.id === null) return; s.id = null; s.x = s.y = 0; knob.style.transform = ''; base.style.transform = ''; z.classList.remove('on'); changed(true); };
    z.addEventListener('pointerdown', e => {
      if (s.id !== null || e.target.closest('button')) return; s.id = e.pointerId; try { z.setPointerCapture(e.pointerId); } catch (x) { /* the finger already left */ }
      const r = z.getBoundingClientRect(), mid = (v, a, c) => a > c ? (a + c) / 2 : Math.max(a, Math.min(c, v)); // the stick centres under the thumb
      s.cx = mid(e.clientX, r.left + 80, r.right - 80); s.cy = mid(e.clientY, r.top + 80, r.bottom - 80); place(); z.classList.add('on'); move(e);
    });
    z.addEventListener('pointermove', e => { if (e.pointerId === s.id) move(e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(t, e => { if (e.pointerId === s.id) s.up(); });
    /* The page changed size under a held thumb (a browser bar came or went). The stick keeps what it was doing. */
    s.stay = () => { if (s.id === null) return; base.style.transform = ''; place(); };
    return s;
  });
  let wide = innerWidth > innerHeight;
  const n = v => Math.round(v * 1000) / 1000 + 0;
  return {
    resized() { const w = innerWidth > innerHeight; if (w !== wide) { wide = w; S[0].up(); S[1].up(); } else { S[0].stay(); S[1].stay(); } }, // turning the phone lets go
    release() { S[0].up(); S[1].up(); }, get held() { return S.some(s => s.id !== null); },
    read(speed) { const k = SPEEDS[speed] || SPEEDS.Normal, climb = Math.max(k, 0.5), [l, r] = S; return { up: n(-curve(l.y) * climb), yaw: n(-curve(l.x) * climb), fwd: n(-curve(r.y) * k), left: n(-curve(r.x) * k) }; },
  };
};
g.TouchSticks.SPEEDS = Object.keys(SPEEDS);
/* Full screen, screen kept on, and no accidental zoom. An iPhone gives a page full screen only from a Home Screen icon. */
const D = document.documentElement, IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
let awake = null, asking = false;
g.TouchScreen = {
  IOS, canFull: !IOS && !!(D.requestFullscreen || D.webkitRequestFullscreen),
  isFull: () => !!(document.fullscreenElement || document.webkitFullscreenElement) || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  async full() { try { await (D.requestFullscreen ? D.requestFullscreen({ navigationUI: 'hide' }) : D.webkitRequestFullscreen()); } catch (e) { return false; } try { await screen.orientation.lock('landscape'); } catch (e) { /* turn the phone by hand */ } return true; },
  leaveFull() { try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* already out */ } },
  async stayOn(on) { if (!navigator.wakeLock || asking || on === !!(awake && !awake.released)) return; asking = true; try { if (on) awake = await navigator.wakeLock.request('screen'); else { await awake.release(); awake = null; } } catch (e) { awake = null; } asking = false; },
};
})(window);
