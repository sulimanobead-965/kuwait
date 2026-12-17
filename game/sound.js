// Sound effects and background music, all synthesised with Web Audio (no audio files, no licensing).
const store = {
  get(k, d) { try { const v = localStorage.getItem("tycoon." + k); return v == null ? d : v === "1"; } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem("tycoon." + k, v ? "1" : "0"); } catch (_) {} },
};
export const audio = { music: store.get("music", true), sfx: store.get("sfx", true) };
let ctx = null, master = null, musicBus = null, sfxBus = null;

function ensure() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = audio.music ? 0.16 : 0; musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = audio.sfx ? 0.55 : 0; sfxBus.connect(master);
  return ctx;
}
// call from a user gesture (iOS needs it)
export function unlockAudio() { if (!ensure()) return; if (audio.music) startMusic(); }
addEventListener("pointerdown", () => { if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {}); }, { passive: true });
document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });

export function setMusic(on) {
  audio.music = on; store.set("music", on);
  if (!ensure()) return;
  musicBus.gain.setTargetAtTime(on ? 0.16 : 0, ctx.currentTime, 0.2);
  if (on) startMusic();
}
export function setSfx(on) {
  audio.sfx = on; store.set("sfx", on);
  if (!ensure()) return;
  sfxBus.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05);
}

// ---------------------------------------------------------------- building blocks
function tone(t, freq, dur, { type = "sine", vol = 0.3, to = sfxBus, attack = 0.005, slide = 0, filter = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  let node = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filter; o.connect(f); node = f; }
  node.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise(t, dur, { vol = 0.3, to = sfxBus, hp = 1000, lp = 12000 } = {}) {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), g = ctx.createGain(), h = ctx.createBiquadFilter(), l = ctx.createBiquadFilter();
  s.buffer = noiseBuf; h.type = "highpass"; h.frequency.value = hp; l.type = "lowpass"; l.frequency.value = lp;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(h); h.connect(l); l.connect(g); g.connect(to); s.start(t); s.stop(t + dur + 0.02);
}
// plucked string (oud-like): bright attack, quick decay, tiny pitch drop
function pluck(t, freq, dur, vol, to) {
  tone(t, freq, dur, { type: "triangle", vol, to, attack: 0.004, filter: 2600 });
  tone(t, freq * 2, dur * 0.5, { type: "sine", vol: vol * 0.35, to, attack: 0.003 });
}

// ---------------------------------------------------------------- effects
const SFX = {
  tick: (t) => tone(t, 1400, 0.04, { type: "square", vol: 0.06, filter: 3000 }),
  land: (t) => { tone(t, 523, 0.18, { type: "triangle", vol: 0.25 }); tone(t + 0.09, 784, 0.3, { type: "triangle", vol: 0.25 }); },
  buy: (t) => { [1319, 1760, 2093].forEach((f, i) => tone(t + i * 0.06, f, 0.25, { type: "sine", vol: 0.18 })); noise(t, 0.08, { vol: 0.08, hp: 5000 }); },
  build: (t) => { for (let i = 0; i < 3; i++) { noise(t + i * 0.13, 0.07, { vol: 0.3, hp: 600, lp: 3500 }); tone(t + i * 0.13, 180, 0.08, { type: "square", vol: 0.08, filter: 900 }); } tone(t + 0.42, 660, 0.3, { type: "triangle", vol: 0.18 }); },
  sell: (t) => { tone(t, 600, 0.25, { type: "triangle", vol: 0.18, slide: 0.6 }); },
  card: (t) => { noise(t, 0.12, { vol: 0.18, hp: 2500 }); tone(t + 0.05, 880, 0.15, { type: "sine", vol: 0.12 }); },
  deal: (t) => { [660, 880, 1175].forEach((f, i) => tone(t + i * 0.07, f, 0.22, { type: "triangle", vol: 0.16 })); },
  steal: (t) => { tone(t, 300, 0.35, { type: "sawtooth", vol: 0.1, slide: 2.2, filter: 2000 }); tone(t + 0.3, 990, 0.3, { type: "triangle", vol: 0.18 }); },
  block: (t) => { tone(t, 220, 0.3, { type: "square", vol: 0.1, filter: 1200 }); tone(t + 0.12, 165, 0.35, { type: "square", vol: 0.1, filter: 1200 }); },
  gavel: (t) => { noise(t, 0.09, { vol: 0.45, hp: 300, lp: 2500 }); tone(t, 140, 0.15, { type: "sine", vol: 0.35 }); },
  coin: (t) => { tone(t, 1568, 0.12, { type: "square", vol: 0.06, filter: 4000 }); tone(t + 0.07, 2093, 0.2, { type: "square", vol: 0.06, filter: 4000 }); },
  pay: (t) => { tone(t, 700, 0.15, { type: "triangle", vol: 0.14, slide: 0.7 }); },
  turn: (t) => { tone(t, 880, 0.2, { type: "sine", vol: 0.16 }); tone(t + 0.12, 1320, 0.35, { type: "sine", vol: 0.16 }); },
  pop: (t) => { tone(t, 600, 0.09, { type: "sine", vol: 0.22, slide: 1.8 }); },
  click: (t) => { tone(t, 1000, 0.03, { type: "square", vol: 0.04, filter: 2500 }); },
  hurry: (t) => { tone(t, 1200, 0.06, { type: "square", vol: 0.05, filter: 2500 }); },
  win: (t) => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + i * 0.14, f, 0.4, { type: "triangle", vol: 0.22 })); noise(t + 0.7, 0.6, { vol: 0.1, hp: 4000 }); },
};
export function sfx(name) {
  if (!audio.sfx || !SFX[name]) return;
  if (!ensure()) return;
  try { SFX[name](ctx.currentTime + 0.01); } catch (_) {}
}

// ---------------------------------------------------------------- music: a calm, original khaleeji-style loop
// D hijaz-like scale, oud-like plucks over a soft drone, doum/tak hand-drum pattern.
const BPM = 92, BEAT = 60 / BPM, STEP = BEAT / 2;               // eighth notes
const D = 146.83, SCALE = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16];       // semitones over D
const hz = (deg, oct = 0) => D * 2 ** ((SCALE[((deg % SCALE.length) + SCALE.length) % SCALE.length] + 12 * (oct + Math.floor(deg / SCALE.length))) / 12);
// 16-step rhythm (two bars of 4/4 in eighths): D = doum, T = tak, . = rest
const DRUM = "D..TD.T.D..TD.TT";
// melodic phrases (scale degrees, -1 = rest), each 16 eighths
const PHRASES = [
  [4, -1, 3, 2, 3, -1, 1, 0, 1, 2, 3, -1, 2, 1, 0, -1],
  [0, 1, 2, -1, 4, 3, 2, -1, 3, 4, 5, 4, 3, -1, 2, -1],
  [7, -1, 6, 5, 4, -1, 5, 4, 3, 2, 3, -1, 1, -1, 0, -1],
  [2, 3, 4, -1, 4, 5, 4, 3, 2, -1, 1, 2, 1, -1, 0, -1],
];
const ORDER = [0, 1, 0, 2, 3, 1, 0, 3];
let musicOn = false, nextT = 0, step = 0, timer = null;
function startMusic() {
  if (musicOn || !ctx) return; musicOn = true;
  nextT = ctx.currentTime + 0.15; step = 0;
  drone();
  timer = setInterval(schedule, 90);
}
let droneNodes = null;
function drone() {
  if (droneNodes) return;
  const g = ctx.createGain(); g.gain.value = 0.0; g.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 3); g.connect(musicBus);
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500; f.connect(g);
  droneNodes = [D / 2, D * 0.75].map((fr) => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = fr; o.detune.value = Math.random() * 8 - 4; o.connect(f); o.start(); return o; });
}
function schedule() {
  if (!audio.music || !ctx) return;
  while (nextT < ctx.currentTime + 0.4) {
    const s = step % 16, bar = Math.floor(step / 16), phrase = PHRASES[ORDER[bar % ORDER.length]];
    const swing = s % 2 ? STEP * 0.12 : 0, t = nextT + swing;
    const dch = DRUM[s];
    if (dch === "D") { tone(t, 75, 0.35, { type: "sine", vol: 0.55, to: musicBus, slide: 0.6 }); noise(t, 0.05, { vol: 0.08, to: musicBus, hp: 200, lp: 900 }); }
    if (dch === "T") noise(t, 0.06, { vol: 0.22, to: musicBus, hp: 2500, lp: 9000 });
    const deg = phrase[s];
    if (deg >= 0) {
      pluck(t, hz(deg, 1), STEP * 2.6, 0.22, musicBus);
      if (s % 4 === 0 && Math.random() < 0.5) pluck(t + STEP * 0.5, hz(deg, 1) * 1.003, STEP * 1.2, 0.08, musicBus);   // tremolo echo
    }
    if (s === 0 && bar % 2 === 0) pluck(t, hz(0, 0), BEAT * 3, 0.16, musicBus);       // bass on bar start
    nextT += STEP; step++;
  }
}
