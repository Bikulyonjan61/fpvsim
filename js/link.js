/* Links a phone to the computer, browser to browser (WebRTC). A public PeerJS server introduces the two and then steps aside.
   To use a server of your own, put its details in SERVER, for example { host: 'peer.example.com', port: 443, path: '/', secure: true }. */
(function (g) {
'use strict';
const SERVER = {}; // empty means the free public server of the PeerJS project
g.Link = {
  works: () => typeof g.Peer === 'function' && typeof g.RTCPeerConnection === 'function',
  random(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, v => 'abcdefghijkmnpqrstuvwxyz23456789'[v & 31]).join(''); },
  peer(id, token) { const o = Object.assign({ debug: 0 }, SERVER); if (token) o.token = token; return id ? new g.Peer(id, o) : new g.Peer(o); },
  /* Late messages are worse than lost order, so one held up message does not hold up the next. */
  CHANNEL: { reliable: false, serialization: 'raw', label: 'drone' },
  send(c, o) { if (!c || !c.open || c.dataChannel && c.dataChannel.bufferedAmount > 20000) return false; try { c.send(JSON.stringify(o)); return true; } catch (e) { return false; } },
  read(d) { if (typeof d !== 'string' || d.length > 4000) return null; try { const m = JSON.parse(d); return m && typeof m === 'object' ? m : null; } catch (e) { return null; } },
};
})(window);
