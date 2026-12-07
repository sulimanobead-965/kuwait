// Quick guided tour: a spotlight on each control with a short tip from the guide character. Skippable, shown once.
const KEY = "tycoon.tourDone";
const GUIDE = "game/assets/guide.png";

const STEPS = [
  { at: null, title: "هلا والله! 👋", text: "أنا النوخذة، بعلمك اللعبة في ثواني.<br>هدفك: تجمع أكبر ثروة قبل ما تخلص الجولات." },
  { at: "#roll", title: "زر اللعب", text: "اضغط ▶ وتطلع لك 3 بطاقات، اختر وحدة منها وتنقلك لمنطقة جديدة." },
  { at: "map", title: "المنطقة", text: "إذا المنطقة فاضية تقدر تشتريها أو تطرحها للمزاد. وكل ما بنيت عليها زاد دخلك كل جولة." },
  { at: "#cardsbtn", title: "بطاقاتك", cards: [["rent", "الإيجار"], ["double", "المضاعفة"], ["sly", "الصفقة"]], text: "استخدم بطاقاتك في دورك عشان تكسب أكثر." },
  { at: "#endturn", end: true, title: "إنهاء الدور", text: "خلصت؟ اضغط ⏭ عشان تنهي دورك.<br>الحلقة حوله تعد 30 ثانية، وبعدها ينتهي دورك تلقائياً." },
  { at: "#players", title: "اللاعبين", text: "هنا رصيد كل لاعب. بعد آخر جولة يفوز صاحب أكبر ثروة." },
  { at: "#home", title: "وين قطعتي؟", text: "إذا ضعت في الخريطة، هذا الزر يرجعك لمكان قطعتك." },
  { at: null, title: "يلا نلعب!", text: "بالتوفيق! تقدر ترجع لهذا الشرح من زر الإعدادات ⚙️." },
];

export const tourSeen = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(KEY, "1"); } catch {} };

export function startTour() {
  if (document.getElementById("tour")) return;
  const root = document.createElement("div"); root.id = "tour";
  root.innerHTML = `<div class="tr-hole"></div><div class="tr-ring"></div>
    <div class="tr-card"><img class="tr-guide" src="${GUIDE}" alt=""><div class="tr-body"><b class="tr-title"></b><div class="tr-cards"></div><p class="tr-text"></p>
    <div class="tr-dots">${STEPS.map(() => "<i></i>").join("")}</div><div class="tr-foot"><button type="button" class="tr-next"></button><button type="button" class="tr-skip2">تخطي الشرح</button></div></div></div>
    <button type="button" class="tr-skip">تخطي ✕</button>`;
  document.body.appendChild(root);
  let i = 0, saved = null;
  // the end-turn button only exists after rolling: show it in place of play for its step, then put both back
  const swapEnd = (on) => {
    const roll = document.getElementById("roll"), end = document.getElementById("endturn"); if (!roll || !end) return;
    if (on && !saved) { saved = [roll.hidden, end.hidden]; roll.hidden = true; end.hidden = false; }
    else if (!on && saved) { [roll.hidden, end.hidden] = saved; saved = null; }
  };
  const hole = root.querySelector(".tr-hole"), ring = root.querySelector(".tr-ring"), card = root.querySelector(".tr-card");
  const close = () => { markSeen(); swapEnd(false); root.classList.add("out"); setTimeout(() => root.remove(), 250); removeEventListener("resize", place); };
  function rectOf(s) {
    if (s.at === "map") { const w = innerWidth, h = innerHeight; return { x: w * 0.2, y: h * 0.38, w: w * 0.6, h: h * 0.2, r: 28 }; }
    const el = s.at && document.querySelector(s.at); if (!el) return null;
    const b = el.getBoundingClientRect(); if (!b.width) return null;
    const pad = 8, round = el.id === "players" ? 22 : Math.min(b.width, b.height) / 2 + pad;
    return { x: b.left - pad, y: b.top - pad, w: b.width + pad * 2, h: b.height + pad * 2, r: round };
  }
  function place() {
    const s = STEPS[i]; swapEnd(!!s.end); const r = rectOf(s);
    root.querySelector(".tr-title").textContent = s.title;
    root.querySelector(".tr-text").innerHTML = s.text;
    const cards = root.querySelector(".tr-cards"); cards.hidden = !s.cards;
    cards.innerHTML = s.cards ? s.cards.map(([k, n]) => `<figure><img src="game/assets/cards/${k}.jpg" alt=""><figcaption>${n}</figcaption></figure>`).join("") : "";
    root.querySelector(".tr-next").textContent = i === STEPS.length - 1 ? "ابدأ" : "التالي";
    root.querySelector(".tr-skip2").hidden = i === STEPS.length - 1;
    root.querySelectorAll(".tr-dots i").forEach((d, k) => d.classList.toggle("on", k === i));
    root.classList.toggle("end", !!s.end); root.querySelector(".tr-guide").hidden = !!s.noGuide;
    if (!r) { Object.assign(hole.style, { left: "50%", top: "45%", width: "0px", height: "0px", borderRadius: "50%" }); ring.style.opacity = 0; card.dataset.pos = "mid"; return; }
    Object.assign(hole.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px", borderRadius: r.r + "px" });
    Object.assign(ring.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px", borderRadius: r.r + "px", opacity: 1 });
    card.dataset.pos = r.y + r.h / 2 > innerHeight / 2 ? "top" : "bottom";   // keep the tip away from the highlighted control
  }
  root.querySelector(".tr-next").addEventListener("click", () => { if (++i >= STEPS.length) close(); else place(); });
  root.querySelector(".tr-skip").addEventListener("click", close);
  root.querySelector(".tr-skip2").addEventListener("click", close);
  addEventListener("resize", place);
  requestAnimationFrame(() => { root.classList.add("in"); place(); });
}
