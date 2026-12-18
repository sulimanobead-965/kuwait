/**
 * Real estate: every lot in the city is either public land (roads, services, state
 * landmarks — never traded) or private property (homes, shops, towers, factories),
 * owned by individuals, by the city's merchants, or by the state itself.
 *
 * Private property changes hands for real: merchants and individuals trade every
 * month, the governor can buy, sell, grant or lease, and the state can hand land to a
 * merchant on a temporary allocation contract to build a project, which comes back to
 * the state with what was built when the contract ends. Every deal is recorded in the
 * real-estate trades list, and the ownership map colours each lot by who holds it.
 *
 * Owners are not stored for every building: each building has a default owner worked
 * out from its id, and only changes of hands are kept (`owners`), so a city of 100k
 * buildings costs nothing extra to save.
 */
import { CATALOG, maxLevelOf, type Kind } from "./catalog";
import { NPCS, type NpcId } from "./npcs";
import { msg, t } from "@/i18n";
import { freeLot } from "./builder";
import {
  findBlockSites,
  roadsideLots,
  findModelSite,
  MODEL_AREAS,
  placePackage,
  placeBuilding,
  pushLog,
  stats,
  priceOf,

  type Building,
  type Sim,
} from "./sim";

/** A merchant, the state, individuals at large, or a named person («p:name»). */
export type OwnerId = NpcId | "state" | "people" | `p:${string}`;

/** A named person the state granted land to (typed by the governor). */
export const personId = (name: string): OwnerId => `p:${name.trim().slice(0, 40)}`;
export const isPerson = (o: OwnerId): o is `p:${string}` => o.startsWith("p:");
export const isMerchant = (o: OwnerId | null): o is NpcId => !!o && NPCS.some((n) => n.id === o);

export type Trade = {
  day: number;
  /** Building id and its kind when the deal happened. */
  id: string;
  kind: Kind;
  from: OwnerId;
  to: OwnerId;
  price: number;
  type: "sale" | "grant" | "lease" | "allocation" | "return";
};

export type Lease = { id: string; tenant: OwnerId; rent: number; until: number };

export type Allocation = {
  id: number;
  holder: NpcId;
  use: AllocationUse;
  c: number;
  r: number;
  w: number;
  h: number;
  /** Yearly fee paid to the state. */
  fee: number;
  start: number;
  until: number;
  buildings: string[];
};

export type AllocationUse = "commercial" | "residential" | "services";

/** A property offered for sale: by its owner, or by the state. */
export type Listing = {
  id: number;
  lot: string;
  kind: Kind;
  seller: OwnerId;
  ask: number;
  until: number;
  countered?: boolean;
  /** A reply to the state's request for offers (only the state can take it). */
  req?: number;
};

/** The state asks owners for offers: what kind, how many, and the most it will pay. */
export type OfferRequest = { id: number; kind: Kind | "any"; count: number; maxPct: number; until: number; got: number };

/** A state property in auction: merchants and individuals bid at the month's end. */
export type Auction = { id: number; lot: string; kind: Kind; min: number; until: number };

/** One month of the market, for the price chart. */
export type MarketMonth = { day: number; index: number; volume: number; count: number };

export type Estate = {
  /** Owner of each building that changed hands (default owner otherwise). */
  owners: Record<string, OwnerId>;
  /** The property market: 1 = normal prices. */
  index: number;
  trades: Trade[];
  leases: Lease[];
  allocations: Allocation[];
  nextId: number;
  listings: Listing[];
  auctions: Auction[];
  /** Registration fee on every sale, % of the price, paid to the state. */
  fee: number;
  feeTotal: number;
  history: MarketMonth[];
  /** This month so far (moved into history at the month's end). */
  volume: number;
  count: number;
  /** Anti-monopoly law: most a merchant may hold, % of private property (0 = off). */
  cap: number;
  /** Merchants already told they are over the cap. */
  overCap: string[];
  capTotal: number;
  /** Home financing for citizens: on, its yearly return %, money lent and lost. */
  mortgage: { on: boolean; rate: number; book: number; lost: number; paid: number };
  /** Yearly fee on merchants' undeveloped property (below its top level), % of value (0 = off). */
  landTax: number;
  landTaxTotal: number;
  /** Anger at under-compensated expropriations: approval points, until a game day. */
  grievance: { mood: number; until: number };
  /** Mood from the last urgent events (positive pleases, negative angers). */
  flash?: { mood: number; until: number };
  requests: OfferRequest[];
  /** Empty land granted and not built yet: lot → grantee, use and build-by day (0 = no limit). */
  plots: Record<string, { owner: OwnerId; kind: Kind; until: number; since: number }>;
  /** Families waiting for a housing plot. */
  waitlist: number;
  /** A mukhtar appointed for an administrative region: region id → name. */
  mukhtars: Record<string, string>;
  /** Building kinds banned in a region: region id → kinds. */
  bans: Record<string, Kind[]>;
  /** Merchants' offers: a project for state land. */
  proposals: Proposal[];
  /** A decision the governor has to take, until a game day. */
  dilemma: { id: string; until: number } | null;
};

export type Proposal = { id: number; merchant: NpcId; project: Kind; plots: number; pay: number; until: number };

export const emptyEstate = (): Estate => ({
  owners: {},
  index: 1,
  trades: [],
  leases: [],
  allocations: [],
  nextId: 1,
  listings: [],
  auctions: [],
  fee: 2,
  feeTotal: 0,
  history: [],
  volume: 0,
  count: 0,
  cap: 0,
  overCap: [],
  capTotal: 0,
  mortgage: { on: false, rate: 4, book: 0, lost: 0, paid: 0 },
  landTax: 0,
  landTaxTotal: 0,
  grievance: { mood: 0, until: 0 },
  requests: [],
  plots: {},
  waitlist: 0,
  mukhtars: {},
  bans: {},
  proposals: [],
  dilemma: null,
});

/** Kinds that are always public land: services, utilities, state landmarks, transport. */
const PUBLIC_KINDS = new Set<Kind>([
  "power",
  "water",
  "police",
  "clinic",
  "school",
  "fire",
  "park",
  "kuwait",
  "mosque",
  "liberation",
  "palace",
  "opera",
  "mubarakiya",
  "stadium",
  "shaheed",
  "port",
  "refinery",
  "runway",
  "terminal",
  "rail",
  "station",
]);

export const isPublic = (kind: Kind) => PUBLIC_KINDS.has(kind);

export const OWNER_NAMES: Record<"state" | "people", string> = {
  state: "أملاك الدولة",
  people: "الأفراد",
};

export function ownerName(o: OwnerId) {
  if (o === "state" || o === "people") return OWNER_NAMES[o];
  if (isPerson(o)) return o.slice(2);
  return NPCS.find((n) => n.id === o)?.name ?? o;
}

/** Colours of the ownership map. */
export const OWNER_COLORS: Record<string, string> = {
  public: "#3b82f6",
  state: "#14b8a6",
  people: "#f59e0b",
  merchant: "#a855f7",
  allocation: "#84cc16",
};

export function estateOf(s: Sim): Estate {
  const x = s as Sim & { estate?: Estate };
  if (!x.estate) x.estate = emptyEstate();
  return x.estate;
}

/** Ownership belongs to the land: a lot is known by its cell, which survives reloads. */
const keyCache = new WeakMap<Building, string>();
export const lotKey = (b: Building) => {
  let k = keyCache.get(b);
  // Buildings never move, so a building's lot is worked out once.
  if (k === undefined) {
    k = `${b.c},${b.r}`;
    keyCache.set(b, k);
  }
  return k;
};

function hash(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Merchants' share of the market by default, weighted by how rich each one is. */
const MERCHANTS = NPCS.map((n) => ({ id: n.id, weight: n.holdings.reduce((a, h) => a + h.value, 0) + n.cash }));
const MERCHANT_TOTAL = MERCHANTS.reduce((a, m) => a + m.weight, 0);

const ownerCache = new WeakMap<Building, { k: string; o: OwnerId }>();
function defaultOwner(b: Building): OwnerId {
  const k = lotKey(b);
  const hit = ownerCache.get(b);
  if (hit && hit.k === k) return hit.o;
  const o = computeDefaultOwner(b, k);
  ownerCache.set(b, { k, o });
  return o;
}

function computeDefaultOwner(b: Building, k: string): OwnerId {
  const h = hash(k);
  const cat = CATALOG[b.kind].cat;
  // Merchants own most commerce and industry, some apartment blocks, few villas.
  const merchantShare = cat === "commerce" || cat === "industry" || cat === "landmarks" ? 0.7 : b.kind === "apartments" ? 0.35 : 0.08;
  if (h >= merchantShare) return "people";
  let pick = (h / merchantShare) * MERCHANT_TOTAL;
  for (const m of MERCHANTS) {
    pick -= m.weight;
    if (pick <= 0) return m.id;
  }
  return MERCHANTS[0]!.id;
}

/** Who holds a building: null for public land. */
export function ownerOf(s: Sim, b: Building): OwnerId | null {
  if (isPublic(b.kind)) return null;
  return estateOf(s).owners[lotKey(b)] ?? defaultOwner(b);
}

/** Market value of a property in KD. */
export function propertyValue(s: Sim, b: Building) {
  const base = CATALOG[b.kind].cost;
  const levels = 1 + (b.level - 1) * 0.8;
  const mood = 0.8 + stats(s).happy / 250;
  return Math.round(base * 40 * levels * mood * estateOf(s).index);
}

/** Monthly rent a property earns: 0.6% of its value. */
export const rentOf = (s: Sim, b: Building) => Math.round(propertyValue(s, b) * 0.006);

export function record(s: Sim, tr: Omit<Trade, "day">) {
  const e = estateOf(s);
  e.trades = [...e.trades, { day: s.day, ...tr }].slice(-80);
}

/** Merchants angry with you ask more when they sell to anyone. */
export function angerMarkup(s: Sim, id: OwnerId) {
  const n = npcState(s, id);
  if (!n) return 1;
  return n.trust < 20 ? 1.3 : n.trust < 40 ? 1.15 : 1;
}

export function npcState(s: Sim, id: OwnerId) {
  return id === "state" || id === "people" ? null : s.npcs.find((n) => n.id === id) ?? null;
}

function pay(s: Sim, from: OwnerId, to: OwnerId, amount: number) {
  if (from === "state") {
    s.coins -= amount;
    s.ytd.spend += amount;
  } else {
    const n = npcState(s, from);
    if (n) n.cash -= amount;
  }
  if (to === "state") {
    s.coins += amount;
    s.ytd.income += amount;
  } else {
    const n = npcState(s, to);
    if (n) n.cash += amount;
  }
}

export function setOwner(s: Sim, b: Building, to: OwnerId) {
  const e = estateOf(s);
  const k = lotKey(b);
  // In place: copying the whole record for each of thousands of bulk deals was slow.
  e.owners[k] = to;
  if (e.leases.length) e.leases = e.leases.filter((l) => l.id !== k);
}

/** A building by its id (or lot), through an index rebuilt when the city changes. */
const idIndex = new WeakMap<Sim, { n: number; first: Building | undefined; map: Map<string, Building> }>();
function findBuilding(s: Sim, id: string) {
  let ix = idIndex.get(s);
  if (!ix || ix.n !== s.buildings.length || ix.first !== s.buildings[0]) {
    ix = { n: s.buildings.length, first: s.buildings[0], map: new Map(s.buildings.map((b) => [b.id, b])) };
    idIndex.set(s, ix);
  }
  const b = ix.map.get(id);
  if (b && b.id === id) return b;
  return lotOf(s, id) ?? s.buildings.find((x) => x.id === id) ?? null;
}

export type EstateAct = { ok: true; msg?: string } | { ok: false; msg: string };

/** The state buys a private property at market value plus 5%. */
export function buyProperty(s: Sim, id: string): EstateAct {
  const b = findBuilding(s, id);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  const owner = ownerOf(s, b);
  if (!owner) return { ok: false, msg: t("هذه أرض عامة لا تُباع ولا تُشترى") };
  if (owner === "state") return { ok: false, msg: t("العقار من أملاك الدولة أصلاً") };
  const price = Math.round(propertyValue(s, b) * 1.05);
  if (s.coins < price) return { ok: false, msg: t("الرصيد ما يكفي") };
  pay(s, "state", owner, price);
  setOwner(s, b, "state");
  record(s, { id: lotKey(b), kind: b.kind, from: owner, to: "state", price, type: "sale" });
  const entry = msg("الدولة اشترت {kind} من {owner} بـ {amount} د.ك", { kind: CATALOG[b.kind].name, owner: ownerName(owner), amount: price });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/** The state sells one of its private properties to a merchant or to an individual. */
export function sellProperty(s: Sim, id: string, to: OwnerId, price?: number): EstateAct {
  const b = findBuilding(s, id);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  if (ownerOf(s, b) !== "state") return { ok: false, msg: t("تقدر تبيع أملاك الدولة فقط") };
  if (to === "state") return { ok: false, msg: t("اختر المشتري") };
  const value = propertyValue(s, b);
  const ask = Math.round(price ?? value);
  // Buyers walk away from a price far above the market.
  if (ask > value * 1.3) return { ok: false, msg: t("السعر أعلى من السوق بكثير، رفض المشتري") };
  const n = npcState(s, to);
  if (n && n.cash < ask) return { ok: false, msg: t("{name} ما عنده سيولة تكفي", { name: ownerName(to) }) };
  pay(s, to, "state", ask);
  setOwner(s, b, to);
  record(s, { id: lotKey(b), kind: b.kind, from: "state", to, price: ask, type: "sale" });
  const entry = msg("الدولة باعت {kind} إلى {owner} بـ {amount} د.ك", { kind: CATALOG[b.kind].name, owner: ownerName(to), amount: ask });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/** The state gives a property away: to individuals (a housing grant) or a merchant. */
export function grantProperty(s: Sim, id: string, to: OwnerId): EstateAct {
  const b = findBuilding(s, id);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  if (ownerOf(s, b) !== "state") return { ok: false, msg: t("تقدر تمنح أملاك الدولة فقط") };
  if (to === "state") return { ok: false, msg: t("اختر من تمنحه") };
  setOwner(s, b, to);
  record(s, { id: lotKey(b), kind: b.kind, from: "state", to, price: 0, type: "grant" });
  if (to === "people") s.fame = Math.min(12, (s.fame ?? 0) + 0.2);
  const entry = msg("منحة: {kind} من أملاك الدولة إلى {owner}", { kind: CATALOG[b.kind].name, owner: ownerName(to) });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/** The state leases one of its properties for a number of months. */
export function leaseProperty(s: Sim, id: string, tenant: OwnerId, months: number): EstateAct {
  const b = findBuilding(s, id);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  if (ownerOf(s, b) !== "state") return { ok: false, msg: t("تقدر تؤجّر أملاك الدولة فقط") };
  if (tenant === "state") return { ok: false, msg: t("اختر المستأجر") };
  const e = estateOf(s);
  if (e.leases.some((l) => l.id === lotKey(b))) return { ok: false, msg: t("العقار مؤجَّر حالياً") };
  const rent = rentOf(s, b);
  months = Math.max(1, Math.min(120, Math.round(months)));
  e.leases = [...e.leases, { id: lotKey(b), tenant, rent, until: s.day + months * 30 }];
  record(s, { id: lotKey(b), kind: b.kind, from: "state", to: tenant, price: rent, type: "lease" });
  const entry = msg("تأجير {kind} إلى {owner}: {amount} د.ك شهرياً لمدة {months} شهر", { kind: CATALOG[b.kind].name, owner: ownerName(tenant), amount: rent, months });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/**
 * Land grants: plots of state land beside the roads, to citizens at large, a named
 * person, or a merchant; the grantee builds a home on each. No limit but the land.
 */
/** What a granted plot is for: the grantee builds that kind of building on it. */
export const GRANT_USES: { id: GrantUse; name: string; kind: Kind }[] = [
  { id: "homes", name: "سكنية", kind: "villa" },
  { id: "investment", name: "استثمارية", kind: "apartments" },
  { id: "commercial", name: "تجارية", kind: "shop" },
  { id: "industrial", name: "صناعية", kind: "factory" },
];
export type GrantUse = "homes" | "investment" | "commercial" | "industrial";

export function grantPlots(
  s: Sim,
  count: number,
  to: OwnerId = "people",
  use: GrantUse = "homes",
  opts: { empty?: boolean; months?: number } = {},
): EstateAct {
  count = Math.max(1, Math.round(count));
  const e = estateOf(s);
  const empty = !!opts.empty;
  const until = empty && (opts.months ?? 0) > 0 ? s.day + Math.round(opts.months!) * 30 : 0;
  let lastKey = "";
  const kind = (GRANT_USES.find((u) => u.id === use) ?? GRANT_USES[0]!).kind;
  const useName = (GRANT_USES.find((u) => u.id === use) ?? GRANT_USES[0]!).name;
  if (to === "state") return { ok: false, msg: t("اختر من تمنحه") };
  if (isPerson(to) && to.length < 3) return { ok: false, msg: t("اكتب اسم الشخص") };
  let done = 0;
  const price = priceOf(CATALOG[kind].cost, s);
  // The grantee builds on the land: the state gives the land only.
  const put = (c: number, r: number) => {
    if (empty) {
      // Empty land: held for the grantee, who builds on it later (or loses it).
      const k = `${c},${r}`;
      e.plots[k] = { owner: to, kind, until, since: s.day };
      lastKey = k;
      done += 1;
      return true;
    }
    s.coins += price;
    const before = s.buildings.length;
    if (!placeBuilding(s, kind, c, r, 0).ok) {
      s.coins -= price;
      return false;
    }
    setOwner(s, s.buildings[before]!, to);
    done += 1;
    return true;
  };
  // Land beside the city first, then any roadside land (collected in one pass).
  for (let i = 0; i < Math.min(count, 50); i += 1) {
    const lot = freeLot(s);
    if (!lot || !put(lot.c, lot.r)) break;
  }
  if (done < count) for (const lot of roadsideLots(s, count - done)) put(lot.c, lot.r);
  // No roadside land left: open new blocks in empty state land, with their own
  // streets, one building per plot for the grantee (all sites found in one scan).
  const def = MODEL_AREAS.homes;
  const perBlock = def.w * def.h;
  while (done < count) {
    const need = Math.ceil(((count - done) / perBlock) * 2) + 1;
    const sites = findBlockSites(s, def.w, def.h, Math.min(need, 400));
    if (!sites.length) break;
    const start = done;
    const cleared = new Set<Building>();
    for (const site of sites) {
      if (done >= count) break;
      const before = s.buildings.length;
      placePackage(s, "homes", s.day, site, Array.from({ length: perBlock }, () => kind));
      const added = s.buildings.slice(before);
      // Keep only as many buildings as plots granted; the rest stays empty land.
      const keep = added.filter((b) => b.kind === kind).slice(0, count - done);
      if (empty) {
        // The block's streets stay; its plots are handed over as empty land.
        for (const b of added) cleared.add(b);
        for (const b of keep) {
          lastKey = `${b.c},${b.r}`;
          e.plots[lastKey] = { owner: to, kind, until, since: s.day };
        }
      } else {
        if (keep.length < added.length) {
          const drop = new Set(added.filter((b) => !keep.includes(b)));
          s.buildings = s.buildings.filter((b) => !drop.has(b));
        }
        for (const b of keep) setOwner(s, b, to);
      }
      done += keep.length;
    }
    if (cleared.size) s.buildings = s.buildings.filter((b) => !cleared.has(b));
    if (done === start) break;
  }
  if (!done) return { ok: false, msg: t("ما في أرض فاضية بجانب الطرق") };
  const last = s.buildings[s.buildings.length - 1];
  record(s, { id: empty || !last ? lastKey : lotKey(last), kind, from: "state", to, price: 0, type: "grant" });
  // Grants to citizens please people and shorten the housing queue; a merchant is
  // pleased with you instead.
  if (!isMerchant(to)) s.fame = Math.min(12, (s.fame ?? 0) + Math.min(2, done * 0.05));
  else {
    const n = npcState(s, to);
    if (n) n.trust = Math.min(100, n.trust + Math.min(10, 2 + done / 20));
  }
  if (use === "homes" && !isMerchant(to)) e.waitlist = Math.max(0, (e.waitlist ?? 0) - done);
  const entry = empty
    ? to === "people"
      ? msg("منح {n} أرض فضاء {use} للمواطنين من أراضي الدولة", { n: done, use: useName })
      : msg("منح {n} أرض فضاء {use} لـ {owner} من أراضي الدولة", { n: done, use: useName, owner: ownerName(to) })
    : to === "people"
      ? msg("منح {n} قسيمة {use} للمواطنين من أراضي الدولة", { n: done, use: useName })
      : msg("منح {n} قسيمة {use} لـ {owner} من أراضي الدولة", { n: done, use: useName, owner: ownerName(to) });
  pushLog(s, entry);
  return { ok: true, msg: done < count ? msg("{text} · ما بقى أرض فاضية بجانب الطرق للباقي", { text: entry }) : entry };
}

/** Everyone the state has granted land to by name, with how many lots they hold now. */
const granteeMemo = new WeakMap<Estate, { sig: string; list: { id: OwnerId; name: string; lots: number }[] }>();
export function grantees(s: Sim) {
  const e = estateOf(s);
  const sig = `${Object.keys(e.plots ?? {}).length}:${e.trades.length}:${e.trades[0]?.day}:${e.trades.at(-1)?.day}:${e.trades.at(-1)?.id}:${e.count}:${Math.floor(s.day / 30)}`;
  const hit = granteeMemo.get(e);
  if (hit && hit.sig === sig) return hit.list;
  const list = granteesOf(e);
  granteeMemo.set(e, { sig, list });
  return list;
}

function granteesOf(e: Estate) {
  const count = new Map<string, number>();
  for (const o of Object.values(e.owners)) if (isPerson(o)) count.set(o, (count.get(o) ?? 0) + 1);
  for (const p of Object.values(e.plots ?? {})) if (isPerson(p.owner)) count.set(p.owner, (count.get(p.owner) ?? 0) + 1);
  for (const tr of e.trades) if (isPerson(tr.to) && !count.has(tr.to)) count.set(tr.to, 0);
  return [...count].map(([id, n]) => ({ id: id as OwnerId, name: id.slice(2), lots: n })).sort((a, b) => b.lots - a.lots);
}

export const ALLOCATION_USES: { id: AllocationUse; name: string; blurb: string; w: number; h: number; pkg: "market" | "homes" | "services" }[] = [
  { id: "commercial", name: "مشروع تجاري", blurb: "محلات وأبراج مكاتب", w: 7, h: 5, pkg: "market" },
  { id: "residential", name: "مشروع سكني", blurb: "فلل وعمارات", w: 9, h: 7, pkg: "homes" },
  { id: "services", name: "مشروع خدمات", blurb: "مدارس ومستوصفات بإدارة خاصة", w: 7, h: 5, pkg: "services" },
];

/** The yearly fee the state can ask for a plot: a share of what the project earns. */
export function allocationFee(s: Sim, use: AllocationUse) {
  const u = ALLOCATION_USES.find((x) => x.id === use)!;
  return Math.round(u.w * u.h * 900 * estateOf(s).index * (0.8 + stats(s).happy / 250));
}

/**
 * A temporary allocation contract: the state hands a merchant a plot for some years;
 * the merchant builds the project and pays a yearly fee, and when the contract ends
 * the land and everything on it come back to the state.
 */
export function allocate(s: Sim, holder: NpcId, use: AllocationUse, years: number, fee: number): EstateAct {
  const u = ALLOCATION_USES.find((x) => x.id === use);
  if (!u) return { ok: false, msg: t("اختر نوع المشروع") };
  const n = npcState(s, holder);
  if (!n) return { ok: false, msg: t("اختر التاجر") };
  years = Math.max(1, Math.min(50, Math.round(years)));
  fee = Math.round(fee);
  const fair = allocationFee(s, use);
  if (fee > fair * 1.5) return { ok: false, msg: t("{name} رفض: الرسوم أعلى من قيمة الأرض", { name: ownerName(holder) }) };
  const build = u.w * u.h * 400;
  if (n.cash < fee + build) return { ok: false, msg: t("{name} ما عنده سيولة تكفي للمشروع", { name: ownerName(holder) }) };
  const site = findModelSite(s, u.w, u.h);
  if (!site) return { ok: false, msg: t("ما في أرض دولة فاضية تكفي المشروع") };
  const before = s.buildings.length;
  placePackage(s, u.pkg, s.day, site);
  const built = s.buildings.slice(before);
  if (!built.length) return { ok: false, msg: t("ما قدر يبني على الموقع") };
  n.cash -= build + fee;
  s.coins += fee;
  s.ytd.income += fee;
  const e = estateOf(s);
  const owners = { ...e.owners };
  for (const b of built) if (!isPublic(b.kind)) owners[lotKey(b)] = holder;
  e.owners = owners;
  const a: Allocation = {
    id: e.nextId++,
    holder,
    use,
    c: site.c,
    r: site.r,
    w: u.w,
    h: u.h,
    fee,
    start: s.day,
    until: s.day + years * 360,
    buildings: built.map(lotKey),
  };
  e.allocations = [...e.allocations, a];
  record(s, { id: lotKey(built[0]!), kind: built[0]!.kind, from: "state", to: holder, price: fee, type: "allocation" });
  const entry = msg("عقد تخصيص مؤقت: {name} يقيم {use} لمدة {years} سنة برسوم {amount} د.ك سنوياً", { name: ownerName(holder), use: u.name, years, amount: fee });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/** End an allocation early: the state pays back the rest of this year's fee. */
export function endAllocation(s: Sim, id: number): EstateAct {
  const e = estateOf(s);
  const a = e.allocations.find((x) => x.id === id);
  if (!a) return { ok: false, msg: t("العقد غير موجود") };
  returnAllocation(s, a);
  return { ok: true };
}

function returnAllocation(s: Sim, a: Allocation) {
  const e = estateOf(s);
  const owners = { ...e.owners };
  const live = new Set(s.buildings.map(lotKey));
  for (const id of a.buildings) if (live.has(id)) owners[id] = "state";
  e.owners = owners;
  e.allocations = e.allocations.filter((x) => x.id !== a.id);
  const first = s.buildings.find((b) => lotKey(b) === a.buildings[0]);
  if (first) record(s, { id: lotKey(first), kind: first.kind, from: a.holder, to: "state", price: 0, type: "return" });
  pushLog(s, msg("انتهى عقد التخصيص مع {name}: رجعت الأرض ومبانيها لأملاك الدولة", { name: ownerName(a.holder) }));
}

/**
 * Month end: prices move with the mood and crises, merchants and individuals trade,
 * tenants pay their rent, allocation fees come in and finished contracts return.
 */
export function estateMonth(s: Sim, random = Math.random) {
  const e = estateOf(s);
  const st = stats(s);
  const crisis = s.crisis && s.day < s.crisis.until ? s.crisis.kind : null;
  // Mood and crises push prices; over time they drift back toward normal.
  const drift =
    (random() - 0.5) * 0.04 + (st.happy - 50) / 5000 + (crisis === "economic" ? -0.03 : 0) + (1 - e.index) * 0.02;
  e.index = Math.min(4, Math.max(0.4, e.index * (1 + drift)));
  // Rent from the state's tenants.
  // Lots that still have a building: made only when a month needs them (a big
  // city has tens of thousands, and most months have no leases to check).
  let liveSet: Set<string> | null = null;
  const live = { has: (k: string) => (liveSet ??= new Set(s.buildings.map(lotKey))).has(k) };
  let rent = 0;
  const leases: Lease[] = [];
  for (const l of e.leases) {
    if (!live.has(l.id) || l.until <= s.day) continue;
    const n = npcState(s, l.tenant);
    if (n) n.cash -= l.rent;
    rent += l.rent;
    leases.push(l);
  }
  e.leases = leases;
  if (rent > 0) {
    s.coins += rent;
    s.ytd.income += rent;
  }
  // Allocation fees, monthly, and contracts that have run out.
  for (const a of [...e.allocations]) {
    if (a.until <= s.day) {
      returnAllocation(s, a);
      continue;
    }
    const due = Math.round(a.fee / 12);
    const n = npcState(s, a.holder);
    if (n) n.cash -= due;
    s.coins += due;
    s.ytd.income += due;
  }
  marketMonth(s, random);
  lawsMonth(s, random);
  // Forget owners of demolished buildings now and then.
  if (random() < 0.03 && Object.keys(e.owners).length > 0) {
    const owners: Record<string, OwnerId> = {};
    for (const [id, o] of Object.entries(e.owners)) if (live.has(id)) owners[id] = o;
    e.owners = owners;
  }
}

/**
 * The platform: every owner with how many properties they hold, their value and
 * their share of all private property. O(buildings), kept per month.
 */
const summaryMemo = new WeakMap<Estate, { key: string; out: OwnerSummary[] }>();
export type OwnerSummary = { owner: OwnerId; count: number; value: number; share: number; rent: number };

export function ownersSummary(s: Sim): OwnerSummary[] {
  const e = estateOf(s);
  const key = `${Math.floor(s.day / 30)}:${s.buildings.length}:${e.trades.length}:${e.trades[e.trades.length - 1]?.day ?? 0}:${e.index}`;
  const hit = summaryMemo.get(e);
  if (hit && hit.key === key) return hit.out;
  const by = new Map<OwnerId, OwnerSummary>();
  let total = 0;
  const mood = 0.8 + stats(s).happy / 250;
  for (const b of s.buildings) {
    const o = ownerOf(s, b);
    if (!o) continue;
    const v = CATALOG[b.kind].cost * 40 * (1 + (b.level - 1) * 0.8) * mood * e.index;
    const row = by.get(o) ?? { owner: o, count: 0, value: 0, share: 0, rent: 0 };
    row.count += 1;
    row.value += v;
    row.rent += v * 0.006;
    by.set(o, row);
    total += v;
  }
  const out = [...by.values()]
    .map((r) => ({ ...r, value: Math.round(r.value), rent: Math.round(r.rent), share: total > 0 ? r.value / total : 0 }))
    .sort((a, b) => b.value - a.value);
  summaryMemo.set(e, { key, out });
  return out;
}

/** An owner's properties, most valuable first (for the platform's detail view). */
export function propertiesOf(s: Sim, owner: OwnerId, limit = 40) {
  // (the list is sorted by worth before the limit, so "show more" extends it in order)
  const out: { b: Building; value: number; leased: boolean }[] = [];
  const e = estateOf(s);
  const leased = new Set(e.leases.map((l) => l.id));
  for (const b of s.buildings) if (ownerOf(s, b) === owner) out.push({ b, value: 0, leased: leased.has(lotKey(b)) });
  out.sort((a, b) => CATALOG[b.b.kind].cost * b.b.level - CATALOG[a.b.kind].cost * a.b.level);
  return out.slice(0, limit).map((x) => ({ ...x, value: propertyValue(s, x.b) }));
}

/** Public lots and private lots, for the report. */
export function landSplit(s: Sim) {
  let pub = 0;
  let priv = 0;
  for (const b of s.buildings) if (isPublic(b.kind)) pub += 1;
  else priv += 1;
  return { pub, priv, roads: s.roads.length };
}

/** The ownership map: one colour per building lot (allocation plots stand out). */
export type OwnershipMode = "owner" | "merchant" | "price" | "region" | "services" | "density";

/** Each merchant's own colour on the map (by-merchant mode). */
export const MERCHANT_COLORS: Record<NpcId, string> = {
  abufahad: "#8b5cf6",
  umsalem: "#ef4444",
  bukhalid: "#a16207",
  sara: "#f472b6",
  meshal: "#1e3a8a",
  bubader: "#0ea5e9",
  umfaisal: "#d946ef",
  nasser: "#16a34a",
  hamad: "#eab308",
  abuyousef: "#7f1d1d",
  noura: "#a3e635",
  abuali: "#475569",
  umkhaled: "#fb7185",
  fahad: "#9a3412",
  bunasser: "#06b6d4",
};
const LISTED_COLOR = "#facc15";

function heat(t: number) {
  // Cheap (green) → dear (red), through yellow.
  const x = Math.max(0, Math.min(1, t));
  const r = Math.round(x < 0.5 ? 60 + x * 2 * 190 : 250);
  const g = Math.round(x < 0.5 ? 200 : 200 - (x - 0.5) * 2 * 170);
  return `#${((1 << 24) | (r << 16) | (g << 8) | 70).toString(16).slice(1)}`;
}

/**
 * The ownership map: one colour per building lot. By owner (public, state,
 * individuals, merchants, allocations), by merchant (each merchant his colour), or
 * by price (cheap green to dear red). Lots for sale stand out in gold.
 */
export function ownershipColors(s: Sim, mode: OwnershipMode = "owner"): Map<string, string> {
  const e = estateOf(s);
  const allotted = new Set(e.allocations.flatMap((a) => a.buildings));
  const listed = new Set([...e.listings.map((l) => l.lot), ...e.auctions.map((a) => a.lot)]);
  const out = new Map<string, string>();
  let maxV = 1;
  if (mode === "price")
    for (const b of s.buildings) if (!isPublic(b.kind)) maxV = Math.max(maxV, Math.log1p(CATALOG[b.kind].cost * (1 + (b.level - 1) * 0.8)));
  for (const b of s.buildings) {
    const o = ownerOf(s, b);
    const k = lotKey(b);
    let c: string;
    if (!o) c = OWNER_COLORS.public!;
    else if (listed.has(k)) c = LISTED_COLOR;
    else if (mode === "price") c = heat(Math.log1p(CATALOG[b.kind].cost * (1 + (b.level - 1) * 0.8)) / maxV);
    else if (allotted.has(k)) c = OWNER_COLORS.allocation!;
    else if (o === "state") c = OWNER_COLORS.state!;
    else if (o === "people" || isPerson(o)) c = OWNER_COLORS.people!;
    else c = mode === "merchant" ? MERCHANT_COLORS[o] : OWNER_COLORS.merchant!;
    out.set(b.id, c);
  }
  // Granted empty land, held for its owner (drawn on its lot: "@c,r").
  if (mode !== "price")
    for (const [k, p] of Object.entries(e.plots ?? {}))
      out.set(`@${k}`, p.owner === "people" || isPerson(p.owner) ? OWNER_COLORS.people! : mode === "merchant" && isMerchant(p.owner) ? MERCHANT_COLORS[p.owner] : OWNER_COLORS.merchant!);
  return out;
}

export function loadEstate(raw: unknown): Estate {
  const e = emptyEstate();
  if (!raw || typeof raw !== "object") return e;
  const p = raw as Partial<Estate>;
  const valid = (o: unknown): o is OwnerId =>
    o === "state" || o === "people" || NPCS.some((n) => n.id === o) || (typeof o === "string" && /^p:.{1,40}$/.test(o));
  if (p.owners && typeof p.owners === "object")
    for (const [id, o] of Object.entries(p.owners)) if (valid(o)) e.owners[id] = o;
  const idx = Number(p.index);
  e.index = Number.isFinite(idx) ? Math.min(4, Math.max(0.4, idx)) : 1;
  if (Array.isArray(p.trades))
    e.trades = p.trades
      .filter((x) => x && typeof x === "object" && valid(x.from) && valid(x.to) && x.kind in CATALOG)
      .map((x) => ({ day: Number(x.day) || 0, id: String(x.id), kind: x.kind, from: x.from, to: x.to, price: Math.max(0, Number(x.price) || 0), type: x.type }))
      .slice(-80);
  if (Array.isArray(p.leases))
    e.leases = p.leases
      .filter((x) => x && valid(x.tenant))
      .map((x) => ({ id: String(x.id), tenant: x.tenant, rent: Math.max(0, Number(x.rent) || 0), until: Number(x.until) || 0 }));
  if (Array.isArray(p.allocations))
    e.allocations = p.allocations
      .filter((x) => x && NPCS.some((n) => n.id === x.holder) && Array.isArray(x.buildings))
      .map((x) => ({ ...x, buildings: x.buildings.map(String) }));
  const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  if (Array.isArray(p.listings))
    e.listings = p.listings
      .filter((x) => x && valid(x.seller) && x.kind in CATALOG)
      .map((x) => ({
        id: num(x.id),
        lot: String(x.lot),
        kind: x.kind,
        seller: x.seller,
        ask: Math.max(1, num(x.ask)),
        until: num(x.until),
        countered: !!x.countered,
        ...(x.req ? { req: num(x.req) } : {}),
      }));
  if (Array.isArray(p.auctions))
    e.auctions = p.auctions
      .filter((x) => x && x.kind in CATALOG)
      .map((x) => ({ id: num(x.id), lot: String(x.lot), kind: x.kind, min: Math.max(0, num(x.min)), until: num(x.until) }));
  e.fee = Math.min(20, Math.max(0, num(p.fee, 2)));
  e.feeTotal = Math.max(0, num(p.feeTotal));
  if (Array.isArray(p.history))
    e.history = p.history
      .filter((x) => x && Number.isFinite(Number(x.day)))
      .map((x) => ({ day: num(x.day), index: num(x.index, 1), volume: Math.max(0, num(x.volume)), count: Math.max(0, num(x.count)) }))
      .slice(-120);
  e.cap = Math.min(100, Math.max(0, num(p.cap)));
  e.overCap = Array.isArray(p.overCap) ? p.overCap.map(String) : [];
  e.capTotal = Math.max(0, num(p.capTotal));
  const mg = (p.mortgage ?? {}) as Partial<Estate["mortgage"]>;
  e.mortgage = {
    on: !!mg.on,
    rate: Math.min(30, Math.max(0, num(mg.rate, 4))),
    book: Math.max(0, num(mg.book)),
    lost: Math.max(0, num(mg.lost)),
    paid: Math.max(0, num(mg.paid)),
  };
  e.landTax = Math.min(20, Math.max(0, num(p.landTax)));
  e.landTaxTotal = Math.max(0, num(p.landTaxTotal));
  const gv = (p.grievance ?? {}) as Partial<Estate["grievance"]>;
  e.grievance = { mood: Math.min(20, Math.max(0, num(gv.mood))), until: num(gv.until) };
  const fl = (p.flash ?? {}) as Partial<NonNullable<Estate["flash"]>>;
  e.flash = { mood: Math.min(15, Math.max(-15, num(fl.mood))), until: num(fl.until) };
  if (Array.isArray(p.requests))
    e.requests = p.requests
      .filter((x) => x && (x.kind === "any" || x.kind in CATALOG))
      .map((x) => ({ id: num(x.id), kind: x.kind, count: Math.max(1, num(x.count, 1)), maxPct: num(x.maxPct, 100), until: num(x.until), got: num(x.got) }));
  if (p.plots && typeof p.plots === "object")
    for (const [k, v] of Object.entries(p.plots))
      if (v && valid(v.owner) && v.kind in CATALOG)
        e.plots[k] = { owner: v.owner, kind: v.kind, until: num(v.until), since: num(v.since) };
  e.waitlist = Math.max(0, Math.round(num(p.waitlist)));
  if (p.mukhtars && typeof p.mukhtars === "object")
    for (const [k, v] of Object.entries(p.mukhtars)) if (typeof v === "string" && v.trim()) e.mukhtars[k] = v.slice(0, 40);
  if (p.bans && typeof p.bans === "object")
    for (const [k, v] of Object.entries(p.bans))
      if (Array.isArray(v)) {
        const kinds = v.filter((x) => typeof x === "string" && x in CATALOG) as Kind[];
        if (kinds.length) e.bans[k] = kinds;
      }
  if (Array.isArray(p.proposals))
    e.proposals = p.proposals
      .filter((x) => x && NPCS.some((n) => n.id === x.merchant) && x.project in CATALOG)
      .map((x) => ({ id: num(x.id), merchant: x.merchant, project: x.project, plots: Math.max(1, num(x.plots, 1)), pay: Math.max(0, num(x.pay)), until: num(x.until) }));
  e.dilemma = p.dilemma && typeof p.dilemma === "object" && typeof p.dilemma.id === "string" ? { id: p.dilemma.id, until: num(p.dilemma.until) } : null;
  e.volume = Math.max(0, num(p.volume));
  e.count = Math.max(0, num(p.count));
  e.nextId = Math.max(
    1,
    Number(p.nextId) || 1,
    ...e.allocations.map((a) => a.id + 1),
    ...e.listings.map((l) => l.id + 1),
    ...e.auctions.map((l) => l.id + 1),
  );
  return e;
}

export const cloneEstate = (e: Estate | undefined): Estate | undefined =>
  e
    ? {
        ...e,
        trades: [...e.trades],
        leases: [...e.leases],
        allocations: e.allocations.map((a) => ({ ...a })),
        listings: (e.listings ?? []).map((l) => ({ ...l })),
        auctions: (e.auctions ?? []).map((l) => ({ ...l })),
        history: [...(e.history ?? [])],
        overCap: [...(e.overCap ?? [])],
        requests: requestsOf(e).map((r) => ({ ...r })),
        mortgage: { ...mortgageOf(e) },
        grievance: { ...(e.grievance ?? { mood: 0, until: 0 }) },
        flash: { ...(e.flash ?? { mood: 0, until: 0 }) },
        plots: { ...(e.plots ?? {}) },
        mukhtars: { ...(e.mukhtars ?? {}) },
        bans: { ...(e.bans ?? {}) },
        proposals: (e.proposals ?? []).map((x) => ({ ...x })),
      }
    : undefined;

// ---------------------------------------------------------------- the market

/** Building on a lot; the index is rebuilt only when the city has changed. */
const lotIndex = new WeakMap<Sim, { n: number; first: Building | undefined; map: Map<string, Building> }>();
export function lotOf(s: Sim, lot: string) {
  let ix = lotIndex.get(s);
  if (!ix || ix.n !== s.buildings.length || ix.first !== s.buildings[0]) {
    ix = { n: s.buildings.length, first: s.buildings[0], map: new Map(s.buildings.map((b) => [lotKey(b), b])) };
    lotIndex.set(s, ix);
  }
  return ix.map.get(lot) ?? null;
}

/** Fewer deals the higher the registration fee: none lost at 0%, a third at 5%, most at 15%. */
const activity = (e: Estate) => Math.max(0.15, 1 - e.fee / 15);

/**
 * A sale on the market: the buyer pays the seller, and the registration fee on top
 * to the state (the state itself pays no fee to itself).
 */
function executeSale(s: Sim, b: Building, from: OwnerId, to: OwnerId, price: number, type: Trade["type"] = "sale") {
  const e = estateOf(s);
  pay(s, to, from, price);
  // Home financing: the state lends a family 70% of the price, repaid over 20 years.
  const m = mortgageOf(e);
  if (m.on && to === "people" && from !== "state" && s.coins > price) {
    const lent = Math.round(price * 0.7);
    s.coins -= lent;
    s.ytd.spend += lent;
    m.book += lent;
  }
  if (from !== "state" && to !== "state" && e.fee > 0) {
    const fee = Math.round((price * e.fee) / 100);
    pay(s, to, "state", fee);
    e.feeTotal += fee;
  }
  setOwner(s, b, to);
  record(s, { id: lotKey(b), kind: b.kind, from, to, price, type });
  e.volume += price;
  e.count += 1;
  e.listings = e.listings.filter((l) => l.lot !== lotKey(b));
}

const BIDDERS = (): OwnerId[] => ["people", ...NPCS.map((n) => n.id)];

function canPay(s: Sim, who: OwnerId, amount: number) {
  const n = npcState(s, who);
  return !n || n.cash >= amount;
}

function marketMonth(s: Sim, random: () => number) {
  const e = estateOf(s);
  const act = activity(e);
  const listed = new Set(e.listings.map((l) => l.lot));
  const allotted = new Set(e.allocations.flatMap((a) => a.buildings));
  // Owners put properties up for sale.
  const pool = s.buildings;
  const fresh = pool.length ? Math.round((2 + random() * 4) * act) : 0;
  for (let i = 0; i < fresh; i += 1) {
    const b = pool[Math.floor(random() * pool.length)]!;
    const seller = ownerOf(s, b);
    const k = lotKey(b);
    if (!seller || seller === "state" || listed.has(k) || allotted.has(k)) continue;
    listed.add(k);
    e.listings.push({
      id: e.nextId++,
      lot: k,
      kind: b.kind,
      seller,
      ask: Math.round(propertyValue(s, b) * (0.95 + random() * 0.3) * angerMarkup(s, seller)),
      until: s.day + 90,
    });
  }
  // Buyers take the fairly priced ones.
  for (const l of [...e.listings]) {
    const b = lotOf(s, l.lot);
    if (!b || ownerOf(s, b) !== l.seller) {
      e.listings = e.listings.filter((x) => x.id !== l.id);
      continue;
    }
    const value = propertyValue(s, b);
    const odds = 0.35 * act * Math.min(2, (value / l.ask) ** 3);
    // Replies to the state's requests wait for the state only.
    if (!l.req && random() < odds) {
      const buyers = BIDDERS().filter((x) => x !== l.seller && canPay(s, x, l.ask * (1 + e.fee / 100)));
      // With home financing, families can afford more: they turn up more often.
      if (mortgageOf(e).on && l.seller !== "people") buyers.push("people", "people");
      if (buyers.length) {
        const to = buyers[Math.floor(random() * buyers.length)]!;
        executeSale(s, b, l.seller, to, l.ask);
        if (l.seller === "state")
          pushLog(s, msg("بيع عقار الدولة المعروض ({kind}) إلى {owner} بـ {amount} د.ك", { kind: CATALOG[b.kind].name, owner: ownerName(to), amount: l.ask }));
        continue;
      }
    }
    if (l.until <= s.day) e.listings = e.listings.filter((x) => x.id !== l.id);
  }
  // Auctions that have run their month.
  for (const a of [...e.auctions]) if (a.until <= s.day) resolveAuction(s, a, random);
  // Requests for offers: more owners reply while the request is open.
  for (const r of [...requestsOf(e)]) {
    if (r.until <= s.day || r.got >= r.count) {
      e.requests = requestsOf(e).filter((x) => x.id !== r.id);
      continue;
    }
    quoteRequest(s, r, random);
  }
  // The month joins the price history.
  e.history = [...e.history, { day: s.day, index: e.index, volume: e.volume, count: e.count }].slice(-120);
  e.volume = 0;
  e.count = 0;
}

/** The state buys a listed property at the asking price. */
export function buyListing(s: Sim, id: number): EstateAct {
  const e = estateOf(s);
  const l = e.listings.find((x) => x.id === id);
  if (!l) return { ok: false, msg: t("العرض انتهى") };
  if (l.seller === "state") return { ok: false, msg: t("هذا عرض من أملاك الدولة") };
  const b = lotOf(s, l.lot);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  if (s.coins < l.ask) return { ok: false, msg: t("الرصيد ما يكفي") };
  executeSale(s, b, l.seller, "state", l.ask);
  const entry = msg("الدولة اشترت {kind} من {owner} بـ {amount} د.ك", { kind: CATALOG[b.kind].name, owner: ownerName(l.seller), amount: l.ask });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/**
 * The state offers a price for a listed property. Individuals take 90% of their
 * asking price and merchants 95%; a lower but serious offer (80% of the value or
 * more) gets a counter-offer halfway; anything less is turned down.
 */
export function makeOffer(s: Sim, id: number, price: number): EstateAct {
  const e = estateOf(s);
  const l = e.listings.find((x) => x.id === id);
  if (!l) return { ok: false, msg: t("العرض انتهى") };
  if (l.seller === "state") return { ok: false, msg: t("هذا عرض من أملاك الدولة") };
  const b = lotOf(s, l.lot);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  price = Math.round(price);
  if (!(price > 0)) return { ok: false, msg: t("اكتب السعر") };
  if (s.coins < price) return { ok: false, msg: t("الرصيد ما يكفي") };
  const accept = l.seller === "people" ? 0.9 : 0.95;
  if (price >= l.ask * accept) {
    executeSale(s, b, l.seller, "state", price);
    const entry = msg("قبل {owner} عرضك: الدولة اشترت {kind} بـ {amount} د.ك", { owner: ownerName(l.seller), kind: CATALOG[b.kind].name, amount: price });
    pushLog(s, entry);
    return { ok: true, msg: entry };
  }
  if (price >= propertyValue(s, b) * 0.8 && !l.countered) {
    const counter = Math.round((l.ask + price) / 2);
    e.listings = e.listings.map((x) => (x.id === id ? { ...x, ask: counter, countered: true } : x));
    return { ok: true, msg: msg("{owner} رد بعرض مقابل: {amount} د.ك", { owner: ownerName(l.seller), amount: counter }) };
  }
  return { ok: false, msg: t("{name} رفض عرضك", { name: ownerName(l.seller) }) };
}

/** The state puts one of its properties on the market at its own price. */
export function listForSale(s: Sim, buildingId: string, ask: number): EstateAct {
  const b = findBuilding(s, buildingId);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  if (ownerOf(s, b) !== "state") return { ok: false, msg: t("تقدر تبيع أملاك الدولة فقط") };
  const e = estateOf(s);
  const k = lotKey(b);
  if (e.listings.some((l) => l.lot === k) || e.auctions.some((a) => a.lot === k)) return { ok: false, msg: t("العقار معروض أصلاً") };
  ask = Math.round(ask);
  if (!(ask > 0)) return { ok: false, msg: t("اكتب السعر") };
  e.listings = [...e.listings, { id: e.nextId++, lot: k, kind: b.kind, seller: "state", ask, until: s.day + 180 }];
  return { ok: true, msg: msg("عرضت {kind} للبيع بـ {amount} د.ك", { kind: CATALOG[b.kind].name, amount: ask }) };
}

export function cancelListing(s: Sim, id: number): EstateAct {
  const e = estateOf(s);
  const l = e.listings.find((x) => x.id === id);
  if (!l || l.seller !== "state") return { ok: false, msg: t("تقدر تسحب عروض الدولة فقط") };
  e.listings = e.listings.filter((x) => x.id !== id);
  return { ok: true, msg: t("سحبت العرض من السوق") };
}

/** A state property goes to auction for a month, with a minimum price. */
export function startAuction(s: Sim, buildingId: string, min: number): EstateAct {
  const b = findBuilding(s, buildingId);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  if (ownerOf(s, b) !== "state") return { ok: false, msg: t("المزاد لأملاك الدولة فقط") };
  const e = estateOf(s);
  const k = lotKey(b);
  if (e.auctions.some((a) => a.lot === k) || e.listings.some((l) => l.lot === k)) return { ok: false, msg: t("العقار معروض أصلاً") };
  e.auctions = [...e.auctions, { id: e.nextId++, lot: k, kind: b.kind, min: Math.max(0, Math.round(min)), until: s.day + 30 }];
  const entry = msg("طرح {kind} في مزاد علني بحد أدنى {amount} د.ك", { kind: CATALOG[b.kind].name, amount: Math.round(min) });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

function resolveAuction(s: Sim, a: Auction, random: () => number) {
  const e = estateOf(s);
  e.auctions = e.auctions.filter((x) => x.id !== a.id);
  const b = lotOf(s, a.lot);
  if (!b || ownerOf(s, b) !== "state") return;
  const value = propertyValue(s, b);
  let best: { who: OwnerId; bid: number } | null = null;
  let bidders = 0;
  for (const who of BIDDERS()) {
    if (random() > 0.75) continue;
    let bid = Math.round(value * (0.85 + random() * 0.45));
    const n = npcState(s, who);
    if (n) bid = Math.min(bid, Math.floor(n.cash));
    if (bid < a.min) continue;
    bidders += 1;
    if (!best || bid > best.bid) best = { who, bid };
  }
  if (!best) {
    pushLog(s, msg("المزاد على {kind} انتهى بدون بيع: ما وصل أحد للحد الأدنى", { kind: CATALOG[b.kind].name }));
    return;
  }
  executeSale(s, b, "state", best.who, best.bid);
  pushLog(
    s,
    msg("رسى المزاد على {owner}: {kind} بـ {amount} د.ك ({n} مزايدين)", { owner: ownerName(best.who), kind: CATALOG[b.kind].name, amount: best.bid, n: bidders }),
  );
}

export function setRegistrationFee(s: Sim, pct: number) {
  estateOf(s).fee = Math.min(20, Math.max(0, Math.round(pct * 10) / 10));
}

/** Renew an allocation contract: more years, at today's fair fee if that is higher. */
export function renewAllocation(s: Sim, id: number, years: number): EstateAct {
  const e = estateOf(s);
  const a = e.allocations.find((x) => x.id === id);
  if (!a) return { ok: false, msg: t("العقد غير موجود") };
  const n = npcState(s, a.holder);
  const fee = Math.max(a.fee, allocationFee(s, a.use));
  if (n && n.cash < fee) return { ok: false, msg: t("{name} ما عنده سيولة تكفي", { name: ownerName(a.holder) }) };
  years = Math.max(1, Math.min(50, Math.round(years)));
  e.allocations = e.allocations.map((x) => (x.id === id ? { ...x, fee, until: x.until + years * 360 } : x));
  const entry = msg("تجديد عقد التخصيص مع {name} {years} سنة برسوم {amount} د.ك سنوياً", { name: ownerName(a.holder), years, amount: fee });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/** Typical prices now, for the market screen. */
export function typicalPrices(s: Sim) {
  const e = estateOf(s);
  const mood = 0.8 + stats(s).happy / 250;
  return (["villa", "apartments", "shop", "tower"] as Kind[]).map((k) => ({ kind: k, price: Math.round(CATALOG[k].cost * 40 * mood * e.index) }));
}

// ---------------------------------------------------------------- real estate laws

/** Older cities saved before these laws: fill in the defaults. */
function mortgageOf(e: Estate) {
  if (!e.mortgage) e.mortgage = { on: false, rate: 4, book: 0, lost: 0, paid: 0 };
  return e.mortgage;
}

export function setMonopolyCap(s: Sim, pct: number) {
  const e = estateOf(s);
  e.cap = Math.min(100, Math.max(0, Math.round(pct)));
  e.overCap = [];
}

export function setLandTax(s: Sim, pct: number) {
  estateOf(s).landTax = Math.min(20, Math.max(0, Math.round(pct * 10) / 10));
}

export function setMortgage(s: Sim, on: boolean, rate?: number) {
  const m = mortgageOf(estateOf(s));
  m.on = on;
  if (rate !== undefined) m.rate = Math.min(30, Math.max(0, Math.round(rate * 10) / 10));
}

/**
 * Expropriation for the public good: the state takes a private property and pays
 * the owner a share of its market value. Anything under the full value angers
 * people for a year, the more so the less was paid.
 */
export function expropriate(s: Sim, buildingId: string, pct: number): EstateAct {
  const b = findBuilding(s, buildingId);
  if (!b) return { ok: false, msg: t("العقار غير موجود") };
  const owner = ownerOf(s, b);
  if (!owner) return { ok: false, msg: t("هذه أرض عامة أصلاً") };
  if (owner === "state") return { ok: false, msg: t("العقار من أملاك الدولة أصلاً") };
  pct = Math.max(0, Math.min(150, Math.round(pct)));
  const pay2 = Math.round((propertyValue(s, b) * pct) / 100);
  if (s.coins < pay2) return { ok: false, msg: t("الرصيد ما يكفي") };
  pay(s, "state", owner, pay2);
  setOwner(s, b, "state");
  record(s, { id: lotKey(b), kind: b.kind, from: owner, to: "state", price: pay2, type: "sale" });
  const e = estateOf(s);
  if (pct < 100) {
    const hurt = Math.min(8, Math.ceil((100 - pct) / 12));
    const g = e.grievance ?? (e.grievance = { mood: 0, until: 0 });
    g.mood = Math.min(20, (g.until > s.day ? g.mood : 0) + hurt);
    g.until = s.day + 360;
    const n = npcState(s, owner);
    if (n) n.trust = Math.max(0, n.trust - hurt * 3);
  }
  const entry = msg("نزع ملكية {kind} من {owner} للمنفعة العامة بتعويض {amount} د.ك ({pct}٪)", {
    kind: CATALOG[b.kind].name,
    owner: ownerName(owner),
    amount: pay2,
    pct,
  });
  pushLog(s, entry);
  return { ok: true, msg: entry };
}

/** What the real estate laws do to approval (shown in the approval breakdown). */
export function estateMood(s: Sim): [string, number][] {
  const e = (s as Sim & { estate?: Estate }).estate;
  if (!e) return [];
  const out: [string, number][] = [];
  const m = e.mortgage;
  // Affordable home financing pleases families; dear financing barely helps.
  if (m?.on) out.push(["التمويل العقاري", Math.max(0, Math.round(4 - m.rate / 3))]);
  if (e.grievance && e.grievance.until > s.day) out.push(["نزع الملكية", -e.grievance.mood]);
  if (e.flash && e.flash.until > s.day && e.flash.mood) out.push(["الأحداث العاجلة", e.flash.mood]);
  return out;
}

function lawsMonth(s: Sim, random: () => number) {
  const e = estateOf(s);
  const crisis = s.crisis && s.day < s.crisis.until ? s.crisis.kind : null;
  // Home financing: repayments come in; in an economic crisis some families default.
  const m = mortgageOf(e);
  if (m.book > 0) {
    const due = Math.round(m.book / 240 + (m.book * m.rate) / 1200);
    const principal = Math.round(m.book / 240);
    s.coins += due;
    s.ytd.income += due;
    m.paid += due;
    m.book = Math.max(0, m.book - principal);
    if (crisis === "economic") {
      const lost = Math.round(m.book * 0.015);
      m.book -= lost;
      m.lost += lost;
    }
  }
  // Undeveloped-property fee: merchants pay it on holdings below their top level, and some build.
  if (e.landTax > 0) {
    let fee = 0;
    const idle: Building[] = [];
    for (const b of s.buildings) {
      // Undeveloped: still below the highest level its kind can reach.
      if (isPublic(b.kind) || b.level >= maxLevelOf(b.kind)) continue;
      const o = ownerOf(s, b);
      if (!isMerchant(o)) continue;
      const f = (propertyValue(s, b) * e.landTax) / 1200;
      fee += f;
      const n = npcState(s, o);
      if (n) n.cash -= f;
      idle.push(b);
    }
    fee = Math.round(fee);
    if (fee > 0) {
      s.coins += fee;
      s.ytd.income += fee;
      e.landTaxTotal += fee;
    }
    // The higher the fee, the more of them develop their land this month.
    const builds = Math.min(idle.length, Math.round(e.landTax / 2));
    for (let i = 0; i < builds; i += 1) {
      const b = idle[Math.floor(random() * idle.length)]!;
      if (b.level < maxLevelOf(b.kind)) b.level += 1;
    }
  }
  // Anti-monopoly: merchants above the cap pay a fee on the excess and must sell.
  if (e.cap > 0) {
    const rows = ownersSummary(s);
    const total = rows.reduce((a, r) => a + r.value, 0);
    for (const r of rows) {
      if (!isMerchant(r.owner)) continue;
      const over = r.share * 100 - e.cap;
      if (over <= 0) {
        e.overCap = (e.overCap ?? []).filter((x) => x !== r.owner);
        continue;
      }
      const excess = (total * over) / 100;
      const fee = Math.round(excess * 0.005);
      const n = npcState(s, r.owner);
      if (n) n.cash -= fee;
      s.coins += fee;
      s.ytd.income += fee;
      e.capTotal = (e.capTotal ?? 0) + fee;
      if (!(e.overCap ?? []).includes(r.owner)) {
        e.overCap = [...(e.overCap ?? []), r.owner];
        pushLog(s, msg("قانون منع الاحتكار: {name} يملك {pct}٪ فوق الحد، ويبيع الزيادة", { name: ownerName(r.owner), pct: Math.round(r.share * 100) }));
      }
      // Forced sales: a few of his properties go on the market below value.
      const listed = new Set(e.listings.map((l) => l.lot));
      let put = 0;
      for (const b of s.buildings) {
        if (put >= 3) break;
        if (ownerOf(s, b) !== r.owner || listed.has(lotKey(b))) continue;
        e.listings.push({ id: e.nextId++, lot: lotKey(b), kind: b.kind, seller: r.owner, ask: Math.round(propertyValue(s, b) * 0.95), until: s.day + 90 });
        put += 1;
      }
    }
  }
}

/** A merchant's record on the platform: holdings, deals and standing. */
export function merchantProfile(s: Sim, id: NpcId) {
  const e = estateOf(s);
  const row = ownersSummary(s).find((r) => r.owner === id);
  let bought = 0;
  let sold = 0;
  let spent = 0;
  let earned = 0;
  for (const x of e.trades) {
    if (x.type !== "sale") continue;
    if (x.to === id) {
      bought += 1;
      spent += x.price;
    }
    if (x.from === id) {
      sold += 1;
      earned += x.price;
    }
  }
  const n = s.npcs.find((x) => x.id === id);
  return {
    count: row?.count ?? 0,
    value: row?.value ?? 0,
    share: row?.share ?? 0,
    rent: row?.rent ?? 0,
    bought,
    sold,
    spent,
    earned,
    cash: n?.cash ?? 0,
    listed: e.listings.filter((l) => l.seller === id).length,
    allocations: e.allocations.filter((a) => a.holder === id).length,
    overCap: e.cap > 0 && (row?.share ?? 0) * 100 > e.cap,
  };
}

/** The listing on a lot, if it is for sale. */
export function listingAt(s: Sim, b: Building) {
  const k = lotKey(b);
  return estateOf(s).listings.find((l) => l.lot === k) ?? null;
}

// ---------------------------------------------------------------- buying in bulk

function requestsOf(e: Estate) {
  if (!e.requests) e.requests = [];
  return e.requests;
}

/**
 * Buy several listed properties at their asking prices, in order, until the money
 * runs out. Returns how many were bought and what they cost.
 */
export function buyMany(s: Sim, ids: number[]): EstateAct {
  let n = 0;
  let total = 0;
  let short = false;
  for (const id of ids) {
    const l = estateOf(s).listings.find((x) => x.id === id);
    if (!l || l.seller === "state") continue;
    if (s.coins < l.ask) {
      short = true;
      continue;
    }
    const b = lotOf(s, l.lot);
    if (!b || ownerOf(s, b) !== l.seller) continue;
    executeSale(s, b, l.seller, "state", l.ask);
    n += 1;
    total += l.ask;
  }
  if (!n) return { ok: false, msg: short ? t("الرصيد ما يكفي") : t("ما في عروض للشراء") };
  const entry = msg("الدولة اشترت {n} عقار دفعة وحدة بمجموع {amount} د.ك", { n, amount: Math.round(total) });
  pushLog(s, entry);
  return { ok: true, msg: short ? msg("{text} · الرصيد ما كفّى الباقي", { text: entry }) : entry };
}

/** One offer (% of each asking price) sent to several listings at once. */
export function offerMany(s: Sim, ids: number[], pct: number): EstateAct {
  let yes = 0;
  let counter = 0;
  let no = 0;
  for (const id of ids) {
    const l = estateOf(s).listings.find((x) => x.id === id);
    if (!l || l.seller === "state") continue;
    const before = estateOf(s).listings.find((x) => x.id === id)?.ask;
    const r = makeOffer(s, id, (l.ask * pct) / 100);
    if (!r.ok) no += 1;
    else if (estateOf(s).listings.some((x) => x.id === id && x.ask !== before)) counter += 1;
    else yes += 1;
  }
  if (!yes && !counter && !no) return { ok: false, msg: t("اختر عروضاً أولاً") };
  return { ok: true, msg: msg("نتيجة عروضك: قبول {yes} · عرض مقابل {counter} · رفض {no}", { yes, counter, no }) };
}

/** Owners who own that kind reply with offers at or under the price cap. */
function quoteRequest(s: Sim, r: OfferRequest, random: () => number) {
  const e = estateOf(s);
  const listed = new Set(e.listings.map((l) => l.lot));
  const allotted = new Set(e.allocations.flatMap((a) => a.buildings));
  const pool = s.buildings;
  let tries = 0;
  while (r.got < r.count && tries < 400 && pool.length) {
    tries += 1;
    const b = pool[Math.floor(random() * pool.length)]!;
    if (r.kind !== "any" && b.kind !== r.kind) continue;
    const owner = ownerOf(s, b);
    const k = lotKey(b);
    if (!owner || owner === "state" || listed.has(k) || allotted.has(k)) continue;
    const value = propertyValue(s, b);
    // Individuals ask a little less than merchants; nobody quotes over the cap.
    const ask = Math.round(value * (owner === "people" ? 0.92 + random() * 0.2 : 1 + random() * 0.22) * angerMarkup(s, owner));
    if (ask > (value * r.maxPct) / 100) continue;
    listed.add(k);
    e.listings.push({ id: e.nextId++, lot: k, kind: b.kind, seller: owner, ask, until: r.until + 30, req: r.id });
    r.got += 1;
  }
}

/**
 * A request for offers: the state says what it wants (a kind or any property), how
 * many, and the most it will pay as % of market value. Owners reply right away and
 * through the next two months; the replies wait in the market for the state alone.
 */
export function requestOffers(s: Sim, kind: Kind | "any", count: number, maxPct: number, random = Math.random): EstateAct {
  if (kind !== "any" && (!(kind in CATALOG) || isPublic(kind))) return { ok: false, msg: t("اختر نوع عقار خاص") };
  const e = estateOf(s);
  const r: OfferRequest = {
    id: e.nextId++,
    kind,
    count: Math.max(1, Math.min(50, Math.round(count))),
    maxPct: Math.max(50, Math.min(200, Math.round(maxPct))),
    until: s.day + 60,
    got: 0,
  };
  e.requests = [...requestsOf(e), r];
  quoteRequest(s, r, random);
  const name = kind === "any" ? "أي عقار" : CATALOG[kind].name;
  return {
    ok: true,
    msg: msg("طلب عروض على {n} {kind} بحد {pct}٪ من القيمة: وصلك {got} عرض الحين", { n: r.count, kind: name, pct: r.maxPct, got: r.got }),
  };
}

export function cancelRequest(s: Sim, id: number): EstateAct {
  const e = estateOf(s);
  e.requests = requestsOf(e).filter((r) => r.id !== id);
  e.listings = e.listings.filter((l) => l.req !== id);
  return { ok: true, msg: t("ألغيت الطلب وردوده") };
}

/** Private kinds a request can ask for. */
export const REQUEST_KINDS: Kind[] = (Object.keys(CATALOG) as Kind[]).filter((k) => !isPublic(k) && CATALOG[k].cost > 0);

/**
 * A demolished building's lot goes back to its default owner, and its listing, lease
 * or auction ends: whoever builds there next starts afresh.
 */
export function forgetLots(s: Sim, gone: Building[]) {
  const e = (s as Sim & { estate?: Estate }).estate;
  if (!e || !gone.length) return;
  const keys = new Set(gone.map(lotKey));
  if (Object.keys(e.owners).some((k) => keys.has(k))) {
    const owners: Record<string, OwnerId> = {};
    for (const [k, o] of Object.entries(e.owners)) if (!keys.has(k)) owners[k] = o;
    e.owners = owners;
  }
  e.listings = e.listings.filter((l) => !keys.has(l.lot));
  e.leases = e.leases.filter((l) => !keys.has(l.id));
  e.auctions = e.auctions.filter((a) => !keys.has(a.lot));
}

/**
 * One deal applied to many properties: runs it on each, and sums up how many went
 * through (with the first reason one did not).
 */
export function runMany(s: Sim, ids: string[], deal: (id: string) => EstateAct, label: string): EstateAct {
  let done = 0;
  let why = "";
  for (const id of ids) {
    const r = deal(id);
    if (r.ok) done += 1;
    else if (!why) why = r.msg;
  }
  if (!done) return { ok: false, msg: why || t("ما في عقار محدد") };
  const entry = msg("{label}: تمّ {n} من {all}", { label, n: done, all: ids.length });
  pushLog(s, entry);
  return { ok: true, msg: why && done < ids.length ? msg("{text} · {why}", { text: entry, why }) : entry };
}

/** Every property an owner holds (ids), most valuable first, with their total value. */
export function holdingsOfOwner(s: Sim, owner: OwnerId) {
  const list = s.buildings.filter((b) => ownerOf(s, b) === owner);
  list.sort((a, b) => CATALOG[b.kind].cost * b.level - CATALOG[a.kind].cost * a.level);
  let value = 0;
  for (const b of list) value += propertyValue(s, b);
  return { ids: list.map((b) => b.id), value };
}
