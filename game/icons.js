// Glossy, game-style SVG icons (gradients + highlights for a 3D look).
let n = 0;
const id = (s) => `${s}${++n}`;

// glass theme: hand-drawn white line icons (24×24 grid, round strokes)
const LINE = {
  coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><path d="M12 9.5v5M10.2 11h3.6"/>',
  cash: '<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  city: '<path d="M3 21h18M5 21V11h5v10M10 21V4h6v17M16 21V9h4v12M12.5 8h1M12.5 11h1M12.5 14h1"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  camera: '<path d="M4 8h3l1.8-2.5h6.4L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.4"/>',
  chat: '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"/><path d="M7.5 10h9M7.5 13h6"/>',
  send: '<path d="M20.5 3.5L3.5 10.5l7 2.5 2.5 7z"/><path d="M10.5 13l10-9.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8l1.6 2.4 2.8-.7.7 2.8 2.4 1.6-1.4 2.6 1.4 2.6-2.4 1.6-.7 2.8-2.8-.7L12 21.2l-1.6-2.4-2.8.7-.7-2.8-2.4-1.6 1.4-2.6-1.4-2.6 2.4-1.6.7-2.8 2.8.7z"/>',
  cards: '<rect x="3.5" y="6" width="11" height="15" rx="2" transform="rotate(-10 9 13.5)"/><rect x="9.5" y="3.5" width="11" height="15" rx="2"/><path d="M13 9.5h4.5M13 12.5h3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  speaker: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v1h-3M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7M7 4a2 2 0 0 1 2 2v14M11 9h5M11 12.5h5M11 16h3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="#fff"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  trophy: '<path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13.5V17M8.5 20.5h7M9.5 17h5v3.5h-5z"/>',
  house: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  crane: '<path d="M6 21V4M4 4h16M6 7l4-3M18 4v6M16 10h4v3h-4zM9 21h9v-6H9zM3 21h18"/>',
  move: '<path d="M4 12h15M14 7l5 5-5 5"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V5M9.5 13h.01M14.5 13h.01M9.5 16h5"/><circle cx="12" cy="4" r="1"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  flag: '<path d="M6 21V4M6 4.5c3-1.5 5 1.5 8 0s4-1 4-1v9s-1-.5-4 1-5-1.5-8 0"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9.8 9.6a2.3 2.3 0 1 1 3.2 2.1c-.7.3-1 .8-1 1.5v.5M12 16.5h.01"/>',
  falcon: '<path d="M9 20c-4-2.5-4-9 0-12 1.5-2.2 5-2.8 6.5-.6l3 .9-2.3 1.4c.6 3.8-1 7.8-4 10.3z"/><path d="M10 11c-1.5 2.4-1.2 5 .6 7M15 8h.01M7 21h10"/>',
  dhow: '<path d="M3 16h18l-3 4H6zM12 4v12M12 5l-6.5 9H12M12 6l5 8h-5"/>',
  pearl: '<path d="M3.5 14c3 5 14 5 17 0"/><path d="M4 13c1-6 15-6 16 0-5-2-11-2-16 0zM12 7.5V11M8 8.5l1.5 3M16 8.5l-1.5 3"/><circle cx="12" cy="15" r="2.2"/>',
  dallah: '<path d="M8 21h8l1-1.5-1.5-5c0-2.5-2-3.6-2.5-5V7h-2v2.5c-.5 1.4-2.5 2.5-2.5 5L7 19.5zM11 7q1-2.5 2 0M15.5 15.5c2.5-1 2.5-3.5 4.5-5M8.5 11c-3 .5-3 4.5-.5 5"/>',
  camel: '<path d="M3 14c0-3 2-4 3.8-2.8.6-3 3.4-3.6 4.6-.6 1.4.6 2.4-.4 2.8-2.2l.6-3.2c.6-1.2 2.4-1.2 3 0l-.5 1.4h-1.2l-.6 5c0 2.4-1.2 3.6-2.5 3.6H5z"/><path d="M5 14.5v6M7 15v5.5M12 15v5.5M14 15v5.5"/>',
  qarqoor: '<path d="M4 20c0-8 3.5-12 8-12s8 4 8 12M8.5 20c0-6 1.5-10 3.5-12M15.5 20c0-6-1.5-10-3.5-12M4.5 15h15M3 20h18M7 5c2-2 5-2 7 0-2 1.6-5 1.6-7 0zM14 5l3-2v4z"/>',
};
function lineIcon(name, size) {
  const d = LINE[name]; if (!d) return null;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
}
const GLASS = () => typeof document !== "undefined" && document.body.classList.contains("t-glass");
const CHARS = new Set(["falcon", "dhow", "pearl", "dallah", "camel", "qarqoor", "tajra", "jadda", "sadu", "muhandisa"]);
export function icon(name, size = 32) {
  if (CHARS.has(name)) return `<img class="ic chr" src="game/assets/chars/${name}.jpg" width="${size}" height="${size}" alt="" draggable="false">`;
  return (GLASS() && lineIcon(name, size)) || iconRaw(name, size);
}
function iconRaw(name, size = 32) {
  const g = (k) => id(k);
  const wrap = (defs, body) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;
  const lin = (i, a, b, x2 = 0, y2 = 1) => `<linearGradient id="${i}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const rad = (i, a, b) => `<radialGradient id="${i}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
  const shine = `<ellipse cx="26" cy="18" rx="14" ry="6" fill="#fff" opacity=".45"/>`;
  switch (name) {
    case "coin": { const a = g("c"), b = g("c"); return wrap(rad(a, "#fff3a6", "#e3a019") + lin(b, "#ffe27a", "#c98a10"),
      `<ellipse cx="32" cy="36" rx="25" ry="23" fill="#9c6a08"/><circle cx="32" cy="31" r="25" fill="url(#${a})" stroke="#b07a0c" stroke-width="2"/><circle cx="32" cy="31" r="18" fill="url(#${b})" stroke="#fff3b0" stroke-width="2"/><text x="32" y="39" text-anchor="middle" font-size="22" font-weight="900" font-family="Arial" fill="#8a5a00">$</text>${shine}`); }
    case "cash": { const a = g("m"), b = g("m"); return wrap(lin(a, "#7ee08a", "#2f9e45") + lin(b, "#5cc56a", "#1f7a33"),
      `<rect x="6" y="30" width="50" height="24" rx="4" fill="url(#${b})" transform="rotate(-8 31 42)"/><rect x="8" y="20" width="50" height="26" rx="4" fill="url(#${a})" stroke="#1d6b2c" stroke-width="2"/><circle cx="33" cy="33" r="7" fill="#c9f2cf" stroke="#1d6b2c" stroke-width="2"/><rect x="8" y="27" width="50" height="5" fill="#f4d34b"/><ellipse cx="22" cy="23" rx="10" ry="3" fill="#fff" opacity=".5"/>`); }
    case "city": { const a = g("b"), b = g("b"); return wrap(lin(a, "#ffe48a", "#e0a21f") + lin(b, "#7fd3ff", "#2a86c8"),
      `<rect x="8" y="26" width="16" height="30" rx="2" fill="url(#${a})" stroke="#9c6a08" stroke-width="2"/><rect x="24" y="10" width="18" height="46" rx="2" fill="url(#${b})" stroke="#1d5b8a" stroke-width="2"/><rect x="42" y="20" width="14" height="36" rx="2" fill="url(#${a})" stroke="#9c6a08" stroke-width="2"/><g fill="#fff" opacity=".8"><rect x="28" y="16" width="4" height="4"/><rect x="34" y="16" width="4" height="4"/><rect x="28" y="25" width="4" height="4"/><rect x="34" y="25" width="4" height="4"/><rect x="28" y="34" width="4" height="4"/><rect x="34" y="34" width="4" height="4"/></g><rect x="4" y="55" width="56" height="4" rx="2" fill="#5a3d0a"/>`); }
    case "pin": { const a = g("p"), b = g("p"); return wrap(lin(a, "#9be37a", "#3f9d3a") + rad(b, "#ff8a7a", "#d0261c"),
      `<path d="M6 44 L22 36 L42 44 L58 36 L58 54 L42 62 L22 54 L6 62Z" fill="url(#${a})" stroke="#2c6e2a" stroke-width="2"/><path d="M32 6c-9 0-15 7-15 15 0 11 15 27 15 27s15-16 15-27c0-8-6-15-15-15z" fill="url(#${b})" stroke="#8e140c" stroke-width="2"/><circle cx="32" cy="21" r="6" fill="#fff"/><ellipse cx="26" cy="13" rx="5" ry="3" fill="#fff" opacity=".5"/>`); }
    case "camera": { const a = g("k"), b = g("k"); return wrap(lin(a, "#5fd6e0", "#137c8c") + rad(b, "#bfefff", "#1a4f7a"),
      `<rect x="8" y="20" width="48" height="34" rx="8" fill="url(#${a})" stroke="#0b4f59" stroke-width="2"/><rect x="20" y="13" width="18" height="10" rx="3" fill="#0f6f7c"/><circle cx="32" cy="37" r="11" fill="#0b3a52"/><circle cx="32" cy="37" r="8" fill="url(#${b})"/><circle cx="48" cy="27" r="3" fill="#ffd45a"/><ellipse cx="22" cy="24" rx="10" ry="3" fill="#fff" opacity=".45"/>`); }
    case "scroll": { const a = g("s"); return wrap(lin(a, "#fff4d6", "#e2c38a"),
      `<rect x="14" y="10" width="38" height="46" rx="4" fill="url(#${a})" stroke="#9a7434" stroke-width="2"/><rect x="10" y="6" width="44" height="9" rx="4.5" fill="#d8a24a" stroke="#9a7434" stroke-width="2"/><rect x="10" y="51" width="44" height="9" rx="4.5" fill="#d8a24a" stroke="#9a7434" stroke-width="2"/><g stroke="#a98447" stroke-width="3" stroke-linecap="round"><path d="M21 24h22M21 32h22M21 40h15"/></g>`); }
    case "play": return wrap("", `<path d="M22 14 L50 32 L22 50Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>`);
    case "calendar": { const a = g("d"); return wrap(lin(a, "#ffffff", "#e9eef3"),
      `<rect x="8" y="12" width="48" height="44" rx="7" fill="url(#${a})" stroke="#9aa5b1" stroke-width="2"/><rect x="8" y="12" width="48" height="14" rx="7" fill="#ef4b3f"/><rect x="8" y="20" width="48" height="6" fill="#ef4b3f"/><rect x="18" y="6" width="5" height="12" rx="2.5" fill="#6b7785"/><rect x="41" y="6" width="5" height="12" rx="2.5" fill="#6b7785"/><g fill="#c9d1da"><rect x="16" y="32" width="8" height="7" rx="2"/><rect x="28" y="32" width="8" height="7" rx="2"/><rect x="40" y="32" width="8" height="7" rx="2"/><rect x="16" y="43" width="8" height="7" rx="2"/><rect x="28" y="43" width="8" height="7" rx="2" fill="#ef4b3f"/></g>`); }
    case "bell": { const a = g("l"); return wrap(rad(a, "#fff1a1", "#e3a019"),
      `<path d="M32 8c-10 0-16 8-16 18v12l-6 8h44l-6-8V26c0-10-6-18-16-18z" fill="url(#${a})" stroke="#a36c06" stroke-width="2"/><circle cx="32" cy="52" r="6" fill="#d58f12" stroke="#a36c06" stroke-width="2"/><ellipse cx="25" cy="18" rx="5" ry="7" fill="#fff" opacity=".5"/>`); }
    case "trophy": { const a = g("t"); return wrap(rad(a, "#fff1a1", "#d9940f"),
      `<path d="M18 10h28v14c0 9-6 15-14 15s-14-6-14-15z" fill="url(#${a})" stroke="#a36c06" stroke-width="2"/><path d="M18 14H8c0 9 5 14 11 14M46 14h10c0 9-5 14-11 14" fill="none" stroke="#d9940f" stroke-width="4"/><rect x="28" y="38" width="8" height="10" fill="#d9940f"/><rect x="18" y="48" width="28" height="8" rx="3" fill="#8a4b2b"/><ellipse cx="26" cy="16" rx="4" ry="6" fill="#fff" opacity=".5"/>`); }
    case "house": { const a = g("h"), b = g("h"); return wrap(lin(a, "#fff6e6", "#e6d2b0") + lin(b, "#ff7a5c", "#c9341f"),
      `<rect x="14" y="30" width="36" height="26" rx="2" fill="url(#${a})" stroke="#9a7434" stroke-width="2"/><path d="M8 32 L32 10 L56 32Z" fill="url(#${b})" stroke="#8e1f10" stroke-width="2" stroke-linejoin="round"/><rect x="27" y="40" width="10" height="16" rx="2" fill="#8a5a2b"/><rect x="18" y="36" width="7" height="7" fill="#7fc8f0"/><rect x="40" y="36" width="7" height="7" fill="#7fc8f0"/>`); }
    case "crane": { const a = g("r"); return wrap(lin(a, "#ffd84a", "#e39b12"),
      `<rect x="16" y="12" width="6" height="44" fill="url(#${a})" stroke="#9c6a08" stroke-width="2"/><rect x="10" y="10" width="46" height="6" fill="url(#${a})" stroke="#9c6a08" stroke-width="2"/><path d="M48 16v14" stroke="#555" stroke-width="2"/><rect x="42" y="30" width="12" height="9" rx="2" fill="#4aa3df" stroke="#1d5b8a" stroke-width="2"/><rect x="28" y="38" width="22" height="18" rx="2" fill="#f2e6d0" stroke="#9a7434" stroke-width="2"/><rect x="8" y="54" width="48" height="5" rx="2" fill="#5a3d0a"/>`); }
    case "move": { const a = g("v"); return wrap(lin(a, "#7fe3ff", "#1d8cf8"),
      `<path d="M10 32 L34 12 V24 H54 V40 H34 V52Z" fill="url(#${a})" stroke="#0d4f8f" stroke-width="2" stroke-linejoin="round"/><path d="M16 30 L32 17" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/>`); }
    case "bolt": { const a = g("z"); return wrap(lin(a, "#fff27a", "#f0a10a"),
      `<path d="M36 4 L12 36 H28 L24 60 L52 24 H36Z" fill="url(#${a})" stroke="#a36c06" stroke-width="2" stroke-linejoin="round"/>`); }
    case "user": { const a = g("u"); return wrap(lin(a, "#dfe9ee", "#9fb5c0"),
      `<circle cx="32" cy="24" r="12" fill="url(#${a})"/><path d="M10 58c2-13 11-19 22-19s20 6 22 19z" fill="url(#${a})"/>`); }
    case "robot": { const a = g("o"); return wrap(lin(a, "#dfe9ee", "#8fa3ad"),
      `<rect x="14" y="20" width="36" height="30" rx="8" fill="url(#${a})" stroke="#56656c" stroke-width="2"/><circle cx="25" cy="34" r="4" fill="#1d8cf8"/><circle cx="39" cy="34" r="4" fill="#1d8cf8"/><rect x="24" y="42" width="16" height="3" rx="1.5" fill="#56656c"/><path d="M32 20v-8" stroke="#56656c" stroke-width="3"/><circle cx="32" cy="10" r="4" fill="#ef4b3f"/>`); }
    case "close": return wrap("", `<path d="M18 18 L46 46 M46 18 L18 46" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`);
    case "plus": return wrap("", `<path d="M32 16 V48 M16 32 H48" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`);
    // ---- Kuwaiti pieces (silver)
    case "falcon": { const a = g("f"); return wrap(lin(a, "#ffffff", "#9aa3ad", 1, 1),
      `<rect x="14" y="50" width="36" height="5" rx="2.5" fill="#7d6a4a"/><rect x="30" y="50" width="4" height="10" fill="#7d6a4a"/><path d="M26 50 C14 44 14 26 24 18 C28 12 38 10 42 16 L50 18 L44 22 C46 32 42 44 34 50Z" fill="url(#${a})" stroke="#5d6670" stroke-width="2"/><path d="M28 26 C22 34 22 42 30 48" fill="none" stroke="#5d6670" stroke-width="2"/><circle cx="39" cy="18" r="2.5" fill="#2b2620"/><path d="M44 16 L52 19 L45 22Z" fill="#f4b23c"/>`); }
    case "dhow": { const a = g("w"), b = g("w"); return wrap(lin(a, "#ffffff", "#9aa3ad", 1, 1) + lin(b, "#d9a35b", "#8a5a2b"),
      `<path d="M8 40 L56 40 L48 52 L16 52 Z" fill="url(#${b})" stroke="#5a3d0a" stroke-width="2"/><path d="M6 36 L14 40 M58 34 L50 40" stroke="#5a3d0a" stroke-width="3"/><rect x="30" y="10" width="3" height="31" fill="#5a3d0a"/><path d="M12 36 L50 8 C44 20 40 30 38 36Z" fill="url(#${a})" stroke="#5d6670" stroke-width="2"/><path d="M33 8 L41 10 L33 13Z" fill="#ef4b3f"/><path d="M4 56 Q16 52 28 56 T52 56 T64 56" stroke="#3ab0d8" stroke-width="3" fill="none"/>`); }
    case "pearl": { const a = g("e"), b = g("e"); return wrap(lin(a, "#ffffff", "#9aa3ad", 1, 1) + rad(b, "#ffffff", "#e8dccb"),
      `<path d="M8 40 Q32 62 56 40 Q32 48 8 40Z" fill="url(#${a})" stroke="#5d6670" stroke-width="2"/><path d="M10 36 Q32 2 54 36 Q32 26 10 36Z" fill="url(#${a})" stroke="#5d6670" stroke-width="2"/><path d="M32 30 L32 10 M22 32 L16 16 M42 32 L48 16" stroke="#5d6670" stroke-width="1.5"/><circle cx="32" cy="41" r="8" fill="url(#${b})" stroke="#bfae95" stroke-width="1.5"/><circle cx="29" cy="38" r="2.5" fill="#fff"/>`); }
    case "dallah": { const a = g("a"); return wrap(lin(a, "#ffe48a", "#c98a10", 1, 1),
      `<path d="M20 56 L44 56 L46 52 L42 40 C42 32 36 28 34 24 L34 16 L30 16 L30 24 C28 28 22 32 22 40 L18 52Z" fill="url(#${a})" stroke="#8a5a00" stroke-width="2"/><path d="M28 16 Q32 8 36 16Z" fill="url(#${a})" stroke="#8a5a00" stroke-width="2"/><circle cx="32" cy="7" r="2.5" fill="#c98a10"/><path d="M42 42 C50 38 50 28 58 22" fill="none" stroke="#c98a10" stroke-width="4" stroke-linecap="round"/><path d="M22 30 C12 32 12 46 20 48" fill="none" stroke="#c98a10" stroke-width="3"/><ellipse cx="28" cy="38" rx="3" ry="6" fill="#fff" opacity=".5"/>`); }
    case "camel": { const a = g("m"); return wrap(lin(a, "#f3d9a8", "#b98a4a", 1, 1),
      `<path d="M12 40 C12 30 18 26 24 30 C26 20 34 18 38 28 C42 30 44 28 46 22 L48 12 C50 8 56 8 58 12 L56 16 L52 16 L50 30 C50 38 46 42 42 42Z" fill="url(#${a})" stroke="#7a5a2b" stroke-width="2"/><g stroke="#7a5a2b" stroke-width="4" stroke-linecap="round"><path d="M18 40 L16 58M24 41 L24 58M38 42 L38 58M44 41 L46 58"/></g><circle cx="54" cy="12" r="1.5" fill="#2b2620"/>`); }
    case "qarqoor": { const a = g("q"), b = g("q"); return wrap(lin(a, "#ffffff", "#9aa3ad", 1, 1) + lin(b, "#7fe3ff", "#1d8cf8"),
      `<path d="M10 54 Q10 18 32 16 Q54 18 54 54Z" fill="none" stroke="url(#${a})" stroke-width="3"/><path d="M10 54 Q10 18 32 16 Q54 18 54 54Z" fill="#9aa3ad" opacity=".15"/><g stroke="#9aa3ad" stroke-width="1.5" fill="none"><path d="M20 54 Q20 22 32 16 M44 54 Q44 22 32 16 M32 16 V54 M12 42 H52 M14 30 H50"/></g><ellipse cx="32" cy="54" rx="22" ry="4" fill="none" stroke="#5d6670" stroke-width="3"/><path d="M20 10 Q30 2 40 10 Q30 16 20 10Z" fill="url(#${b})" stroke="#0d4f8f" stroke-width="1.5"/><path d="M40 10 L48 5 L48 15Z" fill="#1d8cf8"/>`); }
    case "flag": { const a = g("fl"); return wrap(lin(a, "#ffffff", "#dfe5ea"),
      `<rect x="14" y="6" width="5" height="52" rx="2.5" fill="#8a6a45"/><path d="M19 10c10-6 16 6 30 0v24c-14 6-20-6-30 0z" fill="url(#${a})" stroke="#9aa5b1" stroke-width="2"/><circle cx="16.5" cy="6" r="4" fill="#f5c84c"/>`); }
    case "dice": { const a = g("i"); return wrap(lin(a, "#ffffff", "#dfe5ea", 1, 1),
      `<rect x="8" y="8" width="48" height="48" rx="12" fill="url(#${a})" stroke="#9aa5b1" stroke-width="2"/><g fill="#ef4b3f"><circle cx="20" cy="20" r="5"/><circle cx="44" cy="20" r="5"/><circle cx="32" cy="32" r="5"/><circle cx="20" cy="44" r="5"/><circle cx="44" cy="44" r="5"/></g><ellipse cx="24" cy="14" rx="12" ry="3" fill="#fff" opacity=".8"/>`); }
    case "card": { const a = g("x"); return wrap(lin(a, "#ffe48a", "#e3a019", 1, 1),
      `<rect x="14" y="6" width="36" height="52" rx="6" fill="url(#${a})" stroke="#8a5a00" stroke-width="2" transform="rotate(8 32 32)"/><rect x="12" y="8" width="36" height="50" rx="6" fill="#13a3a3" stroke="#08525b" stroke-width="2"/><text x="30" y="42" text-anchor="middle" font-size="26" font-weight="900" font-family="Arial" fill="#fff3a6">?</text>`); }
    default: return "";
  }
}
