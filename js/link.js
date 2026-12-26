/* Links two browsers directly (WebRTC): a phone to the computer it controls, or the players of a race room. A public PeerJS server introduces them and then steps aside.
   To use a server of your own, put its details in SERVER, for example { host: 'peer.example.com', port: 443, path: '/', secure: true }. */
(function (g) {
'use strict';
const SERVER = {}; // empty means the free public server of the PeerJS project
/* Some networks do not let two browsers link directly. A relay (TURN server) carries the messages there. Put its details here, for example
   [{ urls: 'turn:relay.example.com:443?transport=tcp', username: '...', credential: '...' }]. Everyone who opens the page can read them. */
const RELAY = [];
/* These tell a browser its own public address. The second one also gives the newer kind (IPv6), which links two homes more often. */
const FIND = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const SPARE = [{ urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }]; // the PeerJS project's own relays, which often do not answer
g.Link = {
  works: () => typeof g.Peer === 'function' && typeof g.RTCPeerConnection === 'function',
  random(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, v => 'abcdefghijkmnpqrstuvwxyz23456789'[v & 31]).join(''); },
  peer(id, token) { const o = Object.assign({ debug: 0, config: { iceServers: FIND.concat(RELAY.length ? RELAY : SPARE), sdpSemantics: 'unified-plan' } }, SERVER); if (token) o.token = token; return id ? new g.Peer(id, o) : new g.Peer(o); },
  /* Late messages are worse than lost order, so one held up message does not hold up the next. */
  CHANNEL: { reliable: false, serialization: 'raw', label: 'drone' },
  send(c, o) { if (!c || !c.open || c.dataChannel && c.dataChannel.bufferedAmount > 20000) return false; try { c.send(JSON.stringify(o)); return true; } catch (e) { return false; } },
  /* Takes a name for this tab alone, so that a copied tab cannot act as the first one. Gives back a function that lets go, or null when another tab has it. */
  claim: name => !navigator.locks ? Promise.resolve(() => {}) : new Promise(ok => { navigator.locks.request('fpvweb-' + name, { ifAvailable: true }, l => { if (!l) return ok(null); return new Promise(free => ok(free)); }).catch(() => ok(() => {})); }),
  read(d) { if (typeof d !== 'string' || d.length > 4000) return null; try { const m = JSON.parse(d); return m && typeof m === 'object' ? m : null; } catch (e) { return null; } },
};
})(window);
