// Online rooms between devices.
// Production: WebRTC data channels via PeerJS (free public signalling server, no game server needed).
// Testing: ?net=local uses BroadcastChannel between tabs of the same browser.
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
const peerId = (code) => "dira-kw-" + code.toUpperCase();
const LOCAL = new URLSearchParams(location.search).get("net") === "local";

let peerLib = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerLib) return peerLib;
  peerLib = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = "game/vendor/peerjs.min.js?v=15";
    s.onload = () => res(window.Peer); s.onerror = () => rej(new Error("تعذر تحميل مكتبة الاتصال"));
    document.head.appendChild(s);
  });
  return peerLib;
}
const PEER_OPTS = { debug: 0, config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:global.stun.twilio.com:3478" }] } };

// ---------------------------------------------------------------- host
// h = { onJoin(id), onMsg(id, msg), onLeave(id) } → { code, send(id,msg), broadcast(msg), close() }
export async function hostRoom(h) {
  if (LOCAL) return hostLocal(h);
  const Peer = await loadPeer();
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newCode();
    try { return await new Promise((res, rej) => {
      const peer = new Peer(peerId(code), PEER_OPTS), conns = new Map();
      const t = setTimeout(() => rej(new Error("انتهت مهلة الاتصال بخادم الغرف")), 15000);
      peer.on("open", () => { clearTimeout(t); res({
        code,
        send: (id, m) => { const c = conns.get(id); if (c && c.open) c.send(m); },
        broadcast: (m) => { for (const c of conns.values()) if (c.open) c.send(m); },
        close: () => peer.destroy(),
      }); });
      peer.on("connection", (c) => {
        c.on("open", () => { conns.set(c.peer, c); h.onJoin(c.peer); });
        c.on("data", (m) => h.onMsg(c.peer, m));
        c.on("close", () => { if (conns.delete(c.peer)) h.onLeave(c.peer); });
        c.on("error", () => { if (conns.delete(c.peer)) h.onLeave(c.peer); });
      });
      peer.on("error", (e) => { clearTimeout(t); if (e.type === "unavailable-id") rej({ retry: true }); else rej(new Error(peerError(e))); });
      peer.on("disconnected", () => { try { peer.reconnect(); } catch (_) {} });
    }); } catch (e) { if (!(e && e.retry)) throw e; }
  }
  throw new Error("تعذر إنشاء رمز غرفة، حاول مرة أخرى");
}

// ---------------------------------------------------------------- guest
// h = { onMsg(msg), onClose() } → { send(msg), close() }
export async function joinRoom(code, h) {
  if (LOCAL) return joinLocal(code, h);
  const Peer = await loadPeer();
  return new Promise((res, rej) => {
    const peer = new Peer(PEER_OPTS); let opened = false;
    const t = setTimeout(() => { peer.destroy(); rej(new Error("لم يتم العثور على الغرفة أو انتهت المهلة")); }, 20000);
    peer.on("open", () => {
      const c = peer.connect(peerId(code), { reliable: true });
      c.on("open", () => { opened = true; clearTimeout(t); res({ send: (m) => c.open && c.send(m), close: () => peer.destroy() }); });
      c.on("data", (m) => h.onMsg(m));
      c.on("close", () => { if (opened) h.onClose(); });
      c.on("error", () => { if (opened) h.onClose(); });
    });
    peer.on("error", (e) => { clearTimeout(t); if (!opened) rej(new Error(peerError(e))); else h.onClose(); });
  });
}
function peerError(e) {
  return ({ "peer-unavailable": "لا توجد غرفة بهذا الرمز", network: "مشكلة في الشبكة", "server-error": "خادم الغرف لا يستجيب", "browser-incompatible": "المتصفح لا يدعم اللعب أونلاين", "socket-error": "تعذر الاتصال بخادم الغرف" })[e.type] || ("خطأ في الاتصال: " + (e.type || e.message));
}

// ---------------------------------------------------------------- local test transport (BroadcastChannel)
function hostLocal(h) {
  const code = newCode(), ch = new BroadcastChannel(peerId(code)), peers = new Set();
  ch.onmessage = ({ data: d }) => {
    if (d.to !== "host") return;
    if (d.hello) { peers.add(d.from); ch.postMessage({ to: d.from, welcome: true }); h.onJoin(d.from); return; }
    if (d.bye) { if (peers.delete(d.from)) h.onLeave(d.from); return; }
    h.onMsg(d.from, d.m);
  };
  return Promise.resolve({ code, send: (id, m) => ch.postMessage({ to: id, m }), broadcast: (m) => { for (const id of peers) ch.postMessage({ to: id, m }); }, close: () => ch.close() });
}
function joinLocal(code, h) {
  const me = "g" + Math.random().toString(36).slice(2, 8), ch = new BroadcastChannel(peerId(code));
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("لا توجد غرفة بهذا الرمز")), 3000);
    ch.onmessage = ({ data: d }) => {
      if (d.to !== me) return;
      if (d.welcome) { clearTimeout(t); res({ send: (m) => ch.postMessage({ to: "host", from: me, m }), close: () => { ch.postMessage({ to: "host", from: me, bye: true }); ch.close(); } }); return; }
      h.onMsg(d.m);
    };
    addEventListener("pagehide", () => ch.postMessage({ to: "host", from: me, bye: true }));
    ch.postMessage({ to: "host", from: me, hello: true });
  });
}
