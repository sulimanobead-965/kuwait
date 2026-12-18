/**
 * Urgent events: a short, real-time decision (a few seconds to choose) that
 * pops up while the city runs. Each choice costs or earns money and moves the
 * people's mood for a while; if the governor doesn't answer in time, the
 * cautious default happens. Kept apart from the slower monthly dilemmas.
 */
import { estateOf, type EstateAct } from "./realestate";
import { pushLog, stats, type Sim } from "./sim";
import { msg } from "../i18n";

export type FlashChoice = { label: string; apply: (s: Sim) => string };
export type FlashEvent = {
  id: string;
  icon: string;
  title: string;
  text: string;
  choices: [FlashChoice, FlashChoice];
  /** The choice taken when time runs out. */
  fallback: 0 | 1;
};

/** Seconds the player has to decide. */
export const FLASH_SECONDS = 12;

/** A cost that grows with the city so a choice always matters. */
export function flashCost(s: Sim, base: number) {
  const pop = stats(s).residents;
  return Math.round(Math.max(base, base * Math.sqrt(Math.max(1, pop / 20000)), Math.max(0, s.coins) * 0.04));
}

function mood(s: Sim, n: number) {
  const e = estateOf(s);
  const f = e.flash && e.flash.until > s.day ? e.flash : { mood: 0, until: 0 };
  e.flash = { mood: Math.max(-15, Math.min(15, f.mood + n)), until: s.day + 150 };
}
function pay(s: Sim, n: number) {
  s.coins -= n;
  s.ytd.spend += n;
}
function earn(s: Sim, n: number) {
  s.coins += n;
}

export const FLASH_EVENTS: FlashEvent[] = [
  {
    id: "dust",
    icon: "🌪️",
    title: "عاصفة غبار قادمة!",
    text: "الأرصاد تحذر من عاصفة غبار خلال ساعات. تجهّز الدفاع المدني؟",
    choices: [
      { label: "جهّز الدفاع المدني", apply: (s) => (pay(s, flashCost(s, 1500)), mood(s, 3), "مرّت العاصفة بسلام والناس ممتنين") },
      { label: "خلّها تمر", apply: (s) => (mood(s, -4), "العاصفة سكّرت الطرق والناس متضايقين") },
    ],
    fallback: 1,
  },
  {
    id: "festival",
    icon: "🎆",
    title: "هلا فبراير!",
    text: "المهرجان على الأبواب. ترعى الحفلات والألعاب النارية؟",
    choices: [
      { label: "أرعى المهرجان", apply: (s) => (pay(s, flashCost(s, 2500)), mood(s, 6), "ليلة ما تنتسى والكويت فرحانة") },
      { label: "لا، نوفّر", apply: (s) => (mood(s, -1), "مرّ المهرجان بهدوء") },
    ],
    fallback: 1,
  },
  {
    id: "pipe",
    icon: "💧",
    title: "انفجار ماسورة ماء!",
    text: "ماسورة رئيسية انفجرت وحي كامل بدون ماي. تصلحها فوراً؟",
    choices: [
      { label: "إصلاح فوري", apply: (s) => (pay(s, flashCost(s, 1200)), mood(s, 2), "رجع الماي خلال ساعات") },
      { label: "بالدور", apply: (s) => (mood(s, -5), "الناس ظلوا يومين بدون ماي") },
    ],
    fallback: 1,
  },
  {
    id: "investor",
    icon: "🤝",
    title: "مستثمر خليجي!",
    text: "مستثمر يبي يبني مجمع ضخم ويدفع رسوم كبيرة، بس الزحمة بتزيد.",
    choices: [
      { label: "أوافق", apply: (s) => (earn(s, flashCost(s, 4000)), mood(s, -2), "دخلت الرسوم الخزينة والزحمة زادت") },
      { label: "أرفض", apply: (s) => (mood(s, 1), "الأهالي ارتاحوا من الزحمة") },
    ],
    fallback: 1,
  },
  {
    id: "football",
    icon: "⚽",
    title: "الأزرق فاز بالبطولة!",
    text: "المنتخب فاز والشوارع مليانة فرح. تعلن احتفال رسمي؟",
    choices: [
      { label: "احتفال رسمي", apply: (s) => (pay(s, flashCost(s, 1800)), mood(s, 7), "زفّة على الخليج والكل فرحان") },
      { label: "تهنئة بس", apply: (s) => (mood(s, 2), "الناس احتفلوا بطريقتهم") },
    ],
    fallback: 1,
  },
  {
    id: "heat",
    icon: "🔥",
    title: "موجة حر ٥٢ درجة!",
    text: "الأحمال على الكهرباء عالية جداً. تشتري كهرباء طوارئ؟",
    choices: [
      { label: "أشتري كهرباء", apply: (s) => (pay(s, flashCost(s, 2200)), mood(s, 3), "المكيفات اشتغلت والناس مرتاحين") },
      { label: "قطع مبرمج", apply: (s) => (mood(s, -6), "القطع المبرمج زعّل الناس") },
    ],
    fallback: 1,
  },
  {
    id: "charity",
    icon: "🤲",
    title: "حملة خيرية",
    text: "جمعية تطلب دعم حملة إغاثة. تتبرع الحكومة؟",
    choices: [
      { label: "أتبرع", apply: (s) => (pay(s, flashCost(s, 1000)), mood(s, 4), "الكويت دايماً سبّاقة بالخير") },
      { label: "مو الحين", apply: (s) => (mood(s, -1), "اكتفت الحكومة بالشكر") },
    ],
    fallback: 1,
  },
  {
    id: "oil",
    icon: "🛢️",
    title: "النفط ارتفع!",
    text: "أسعار النفط قفزت ودخلت فلوس زيادة. وش تسوي فيها؟",
    choices: [
      { label: "أدخرها", apply: (s) => (earn(s, flashCost(s, 5000)), "زاد احتياطي الخزينة") },
      { label: "مكافأة للموظفين", apply: (s) => (earn(s, flashCost(s, 2000)), mood(s, 6), "الموظفين فرحانين بالمكافأة") },
    ],
    fallback: 0,
  },
];

export function flashById(id: string) {
  return FLASH_EVENTS.find((e) => e.id === id);
}

export function answerFlash(s: Sim, id: string, choice: 0 | 1, late = false): EstateAct {
  const ev = flashById(id);
  if (!ev) return { ok: false, msg: "" };
  const result = ev.choices[choice].apply(s);
  const entry = msg(late ? "{title}: ما ردّيت بالوقت، {result}" : "{title}: {result}", { title: ev.title, result });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}
