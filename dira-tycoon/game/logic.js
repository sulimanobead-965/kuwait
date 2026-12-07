// Tycoon — قواعد اللعبة (بدون رسوم). المبالغ بالألف دينار.
export const GOV = {
  capital:   { name: "العاصمة",     color: "#d9534f" },
  hawalli:   { name: "حولي",        color: "#8e5ccf" },
  farwaniya: { name: "الفروانية",   color: "#2f9e6e" },
  mubarak:   { name: "مبارك الكبير", color: "#e08b2c" },
  ahmadi:    { name: "الأحمدي",     color: "#3b7dd8" },
  jahra:     { name: "الجهراء",     color: "#b39a5b" },
};
export const LEVELS = ["أرض فضاء", "بيوت", "عمارة", "برج", "مول"];
export const CFG = { startCash: 1500, rounds: 20, reserveAI: 120, cardChance: 0.2 };
// Kuwaiti playing pieces
export const TOKENS = {
  falcon: "الصقّار", dhow: "النوخذة", pearl: "الغوّاص", dallah: "القهوجي", camel: "راعي البل", qarqoor: "الحدّاق",
  tajra: "التاجرة", jadda: "الجدّة", sadu: "صاحبة السدو", muhandisa: "المهندسة",
};
// diwaniya cards (drawn on some landings)
export const CARDS = [
  { id: "prize",  title: "ربحت مسابقة رمضانية", text: "تحصل على 120.", cash: 120 },
  { id: "grant",  title: "منحة حكومية",          text: "تحصل على 150.", cash: 150 },
  { id: "inherit",title: "ورث من الأهل",          text: "تحصل على 200.", cash: 200 },
  { id: "fine",   title: "مخالفة مرورية",         text: "تدفع 50.", cash: -50 },
  { id: "repair", title: "صيانة العقارات",        text: "تدفع 25 عن كل مستوى بناء تملكه.", perLevel: -25 },
  { id: "jail",   title: "حجز في المخفر",         text: "تفقد دورك القادم.", skip: 1 },
  { id: "ferry",  title: "تذكرة عبّارة",           text: "تنتقل فوراً إلى جزيرة فيلكا.", goto: "C29" },
  { id: "souq",   title: "يوم في سوق المباركية",  text: "تنتقل فوراً إلى القبلة.", goto: "C03" },
  { id: "dewan",  title: "عزيمة ديوانية",          text: "كل لاعب يعطيك 30.", fromEach: 30 },
];
// game rules the host chooses on the setup screen
export const RULES = { govs: ["capital", "hawalli", "farwaniya", "mubarak", "ahmadi", "jahra"], salary: 200, toCreditor: true, deals: true, draw2: true, actionLimit: 3, startCards: 3, startPlots: 0 };
// deal cards (kept in hand, played on your own turn)
export const DEALS = {
  rent:     { title: "إيجار المحافظة", text: "اختر محافظة تملك فيها مناطق، ويدفع لك إيجارها كل اللاعبين أو لاعب واحد.", w: 5, v: 200 },
  double:   { title: "ضاعف الإيجار",  text: "تُلعب مع بطاقة الإيجار فيصبح ×2 (فعل إضافي).", w: 2, v: 100 },
  sly:      { title: "صفقة ماكرة",    text: "خذ منطقة واحدة (بلا مبانٍ) من لاعب آخر، ما لم تكن ضمن محافظة يملكها كاملة.", w: 4, v: 300 },
  forced:   { title: "تبديل إجباري",  text: "بادل منطقة لك بمنطقة لاعب آخر (بلا مبانٍ، ليست ضمن محافظة كاملة له).", w: 3, v: 300 },
  debt:     { title: "محصّل ديون",    text: "خذ 100 من لاعب تختاره.", w: 4, v: 300 },
  birthday: { title: "اليوم عيدي",     text: "كل لاعب يدفع لك 50.", w: 0, v: 200 }, // removed from the deck (kept for old saves)
  breaker:  { title: "خطف الصفقة",    text: "خذ محافظة كاملة من لاعب يملكها بكل مبانيها.", w: 1, v: 500 },
  no:       { title: "لا شكراً",       text: "تُستعمل تلقائياً لتلغي أي بطاقة تُلعب ضدك.", w: 3, v: 400 },
};
const DEAL_BAG = Object.entries(DEALS).flatMap(([k, d]) => Array(d.w).fill(k));

const FERRIES = new Set(["H03|C29", "X18|X20"]);
const BRIDGES = new Set(["C14|X02", "C27|X02", "X04|X19"]);
const key = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

export const EVENTS = [
  { id: "calm",   title: "سوق هادئ",               text: "لا تغييرات هذه الجولة." },
  { id: "oil",    title: "طفرة نفطية",             text: "دخل حقول النفط ×3 هذه الجولة." },
  { id: "summer", title: "موسم الصيف",             text: "دخل المناطق الساحلية ×2 هذه الجولة." },
  { id: "hala",   title: "هلا فبراير",             text: "دخل المناطق التجارية ×2 هذه الجولة." },
  { id: "bridge", title: "صيانة الجسور",           text: "جسر الشيخ جابر وجسر بوبيان مغلقان هذه الجولة." },
  { id: "boom",   title: "مشروع حكومي",            text: "" },
  { id: "fees",   title: "رسوم بلدية",             text: "كل لاعب يدفع 5% من نقده." },
];

const rnd = (n) => Math.floor(Math.random() * n);

export class Game {
  constructor(data, players, opts = {}) {
    this.rounds = opts.rounds || CFG.rounds;
    this.rules = { ...RULES, ...(opts.rules || {}) };
    if (!Array.isArray(this.rules.govs) || !this.rules.govs.length) this.rules.govs = [...RULES.govs];
    const on = new Set(this.rules.govs);
    this.plots = {};
    for (const p of data.plots) {
      const inactive = !on.has(p.gov);
      this.plots[p.id] = { ...p, price: p.price, owner: null, level: 0, inactive, buyable: p.type !== "حكومي" && !p.state && !inactive };
    }
    this.ids = Object.keys(this.plots);
    this.govPlots = {};
    for (const p of Object.values(this.plots)) (this.govPlots[p.gov] ||= []).push(p.id);
    const starts = ["C02", "J01", "A12", "F08", "H03", "M02"].filter((id) => this.plots[id] && !this.plots[id].inactive);
    const pool = this.ids.filter((id) => !this.plots[id].inactive && !starts.includes(id));
    while (starts.length < players.length && pool.length) starts.push(pool.splice(rnd(pool.length), 1)[0]);
    this.players = players.map((pl, i) => ({ ...pl, idx: i, cash: CFG.startCash, pos: starts[i % starts.length], rolled: false, skip: 0, out: false, acts: 0,
      hand: this.rules.deals ? Array.from({ length: Math.max(0, Math.min(7, +this.rules.startCards || 0)) }, () => this.dealCard()) : [] }));
    this.turn = 0; this.round = 1; this.log = []; this.winner = null;
    this.event = EVENTS[0]; this.listeners = [];
    this.say(`بدأت اللعبة: ${this.rounds} جولة. الدور على ${this.cur().name}.`);
    this.dealPlots(+this.rules.startPlots || 0);
    this.turnDraw();
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const f of this.listeners) f(type, data); }
  say(msg) { this.log.push({ round: this.round, msg }); this.emit("log", msg); if (this._played && !/^(🎴|🛡️)/.test(msg)) this._played.msg = msg; }
  cur() { return this.players[this.turn]; }
  P(id) { return this.plots[id]; }

  // ---------- economy ----------
  dealCard() { return DEAL_BAG[rnd(DEAL_BAG.length)]; }
  // start option: hand out pct% of the buyable areas at random, evenly between the players
  dealPlots(pct) {
    pct = Math.max(0, Math.min(70, pct)); if (!pct) return;
    const free = this.ids.filter((id) => this.plots[id].buyable);
    for (let i = free.length - 1; i > 0; i--) { const j = rnd(i + 1); [free[i], free[j]] = [free[j], free[i]]; }
    const n = Math.round(free.length * pct / 100);
    free.slice(0, n).forEach((id, k) => { this.plots[id].owner = k % this.players.length; });
    this.say(`🗺️ وُزّعت ${n} منطقة عشوائياً على اللاعبين (${pct}%).`);
  }
  handMax() { return this.rules.draw2 ? 7 : 3; }
  // draw two deal cards at the start of a turn (when the rule is on)
  turnDraw() {
    if (!this.rules.deals || !this.rules.draw2) return;
    const pl = this.cur(); if (pl.out) return;
    const got = [this.dealCard(), this.dealCard()]; pl.hand.push(...got);
    this.say(`🎴 ${pl.name} سحب بطاقتين.`); this.emit("draw", { pi: pl.idx, cards: got });
  }
  // put a card in the bank for its cash value (counts as an action)
  canBank(pi, card) { return !this.winner && this.turn === pi && this.rules.deals && this.players[pi].hand.includes(card) && this.actsLeft(pi) > 0; }
  bankCard(pi, card) {
    if (!this.canBank(pi, card)) return false;
    const pl = this.players[pi], v = DEALS[card].v; pl.hand.splice(pl.hand.indexOf(card), 1); pl.cash += v; this.spendAct();
    this.say(`🏦 ${pl.name} أودع بطاقة «${DEALS[card].title}» وحصل على ${v}.`); this.emit("bank", { pi, card }); this.emit("change"); return true;
  }
  discard(pi, cards) {
    const pl = this.players[pi]; if (!pl || this.turn !== pi) return false;
    for (const c of cards) { const k = pl.hand.indexOf(c); if (k >= 0) pl.hand.splice(k, 1); }
    if (cards.length) this.say(`${pl.name} تخلّص من ${cards.length} ${cards.length === 1 ? "بطاقة" : "بطاقات"}.`);
    this.emit("change"); return true;
  }
  autoDiscard(pi) {   // keep the most valuable cards
    const pl = this.players[pi], over = pl.hand.length - this.handMax(); if (over <= 0) return;
    const drop = [...pl.hand].sort((a, b) => DEALS[a].v - DEALS[b].v).slice(0, over); this.discard(pi, drop);
  }
  rentAmount(pi, gov) {
    if (!this.govPlots[gov]) return 0;
    return this.govPlots[gov].reduce((s, id) => { const p = this.plots[id]; return s + (p.owner === pi ? this.toll(p) : 0); }, 0);
  }
  rentGovs(pi) { return this.rules.govs.filter((g) => this.rentAmount(pi, g) > 0); }
  active(id) { return !this.plots[id].inactive; }
  ownsGov(pi, gov) {
    const ids = this.govPlots[gov]; if (!ids || !this.rules.govs.includes(gov)) return false;
    if (!ids.some((id) => this.plots[id].buyable)) return false;
    return ids.every((id) => this.plots[id].owner === pi || !this.plots[id].buyable);
  }
  // ---------- actions per turn ----------
  actsLeft(pi = this.turn) { const L = this.rules.actionLimit; return L ? Math.max(0, L - (this.players[pi].acts || 0)) : Infinity; }
  spendAct() { if (this.rules.actionLimit) this.cur().acts = (this.cur().acts || 0) + 1; }
  actsReason() { return `انتهت أفعالك (${this.rules.actionLimit}) لهذا الدور`; }
  govShare(pi, gov) { return this.govPlots[gov].filter((id) => this.plots[id].owner === pi).length; }
  buildCost(p) { return Math.round(p.price * 0.5); }
  toll(p) {
    if (p.owner == null || p.mortgaged) return 0;
    const g = this.ownsGov(p.owner, p.gov) ? 2 : 1;
    return Math.round(p.price * 0.08 * (1 + p.level * 1.2) * g);
  }
  income(p) {
    if (p.owner == null || p.mortgaged) return 0;
    let m = this.ownsGov(p.owner, p.gov) ? 2 : 1;
    const e = this.event.id;
    if (e === "oil" && p.type === "نفط") m *= 3;
    if (e === "summer" && p.type === "ساحلي") m *= 2;
    if (e === "hala" && p.type === "تجاري") m *= 2;
    return Math.round(p.price * 0.05 * (1 + p.level) * m);
  }
  plotValue(p) { return (p.mortgaged ? p.price * 0.5 : p.price) + p.level * this.buildCost(p); }
  worth(pi) {
    let w = this.players[pi].cash;
    for (const p of Object.values(this.plots)) if (p.owner === pi) w += this.plotValue(p);
    return w;
  }
  owned(pi) { return Object.values(this.plots).filter((p) => p.owner === pi); }

  // ---------- electronic draw (replaces free movement) ----------
  open(a, b) { return !(this.event.id === "bridge" && BRIDGES.has(key(a, b))); }
  bfs(src) {
    const d = { [src]: 0 }, par = {}, q = [src];
    while (q.length) { const u = q.shift(); for (const v of this.P(u).n) if (d[v] == null && this.open(u, v)) { d[v] = d[u] + 1; par[v] = u; q.push(v); } }
    return { d, par };
  }
  // Electronic draw by area names: a hidden random reach (1–6 steps, centre-weighted) picks the
  // destination; `pool` is every area within reach, shown on the name reel.
  roll() {
    const pl = this.cur(); if (this.winner || pl.rolled) return null;
    const steps = Math.ceil((2 + rnd(6) + rnd(6)) / 2);
    const { d, par } = this.bfs(pl.pos);
    let cands = this.ids.filter((id) => d[id] === steps && this.active(id));
    if (!cands.length) {   // nearest reachable active areas to the drawn reach
      const act = this.ids.filter((id) => id !== pl.pos && d[id] != null && this.active(id));
      if (act.length) { const best = Math.min(...act.map((id) => Math.abs(d[id] - steps))); cands = act.filter((id) => Math.abs(d[id] - steps) === best); }
    }
    if (!cands.length) cands = [pl.pos];
    const target = cands[rnd(cands.length)];
    const path = [target]; while (path[0] !== pl.pos && par[path[0]]) path.unshift(par[path[0]]);
    if (path[0] !== pl.pos) path.unshift(pl.pos);
    pl.rolled = true;
    this.say(`🎯 القرعة: ${pl.name} ينتقل إلى ${this.P(target).name}.`);
    this.emit("change");
    const pool = this.ids.filter((id) => d[id] >= 1 && d[id] <= 6 && this.active(id));
    return { cands: pool.length ? pool : cands, target, path };
  }
  // Arrive on the drawn area: pay rent, maybe draw a diwaniya card. Returns the card (if any).
  land(id) {
    const pl = this.cur(), from = pl.pos; pl.pos = id; pl.landed = id;
    this.emit("move", { player: pl.idx, from, to: id });
    const p = this.P(id);
    if (p.owner != null && p.owner !== pl.idx) {
      const t = this.toll(p);
      this.say(`${pl.name} نزل في ${p.name} ودفع إيجاراً ${t} لـ ${this.players[p.owner].name}.`);
      this.pay(pl.idx, p.owner, t);
    }
    let card = null;
    if (!pl.out && Math.random() < CFG.cardChance) {
      const ok = CARDS.filter((c) => !c.goto || (this.plots[c.goto] && this.active(c.goto)));
      card = this.applyCard(ok[rnd(ok.length)]);
    }
    if (!pl.out && this.rules.deals && !this.rules.draw2 && pl.hand.length < this.handMax() && Math.random() < 0.3) {
      const k = this.dealCard(); pl.hand.push(k);
      this.say(`🎴 ${pl.name} حصل على بطاقة صفقة.`); this.emit("deal", { pi: pl.idx, card: k });
    }
    this.emit("change");
    return card;
  }
  applyCard(c) {
    const pl = this.cur();
    this.say(`🍀 بطاقة حظ لـ ${pl.name}: ${c.title} — ${c.text}`);
    if (c.cash > 0) pl.cash += c.cash;
    if (c.cash < 0) this.pay(pl.idx, null, -c.cash);
    if (c.perLevel) { const lv = this.owned(pl.idx).reduce((s, p) => s + p.level, 0); if (lv) this.pay(pl.idx, null, -c.perLevel * lv); }
    if (c.skip) pl.skip += c.skip;
    if (c.fromEach) for (const o of this.players) if (!o.out && o !== pl) { this.pay(o.idx, pl.idx, c.fromEach); }
    if (c.goto) { const from = pl.pos; pl.pos = c.goto; this.emit("move", { player: pl.idx, from, to: c.goto, jump: true }); }
    return c;
  }

  // ---------- actions ----------
  adjacentToOwned(pi, id) { return this.P(id).n.some((n) => this.plots[n].owner === pi); }
  canBuy(id) {
    const pl = this.cur(), p = this.P(id);
    if (this.winner || !p.buyable || p.owner != null || !pl.rolled || pl.cash < p.price || !this.actsLeft()) return false;
    return pl.pos === id;
  }
  buyReason(id) {
    const pl = this.cur(), p = this.P(id);
    if (p.inactive) return "خارج المحافظات المختارة";
    if (!p.buyable) return "منطقة حكومية لا تُباع";
    if (p.owner != null) return "مملوكة";
    if (!pl.rolled) return "اسحب القرعة أولاً";
    if (pl.pos !== id) return "تشتري المنطقة التي تنزل فيها فقط";
    if (pl.cash < p.price) return "المال لا يكفي";
    if (!this.actsLeft()) return this.actsReason();
    return "";
  }
  buy(id) {
    if (!this.canBuy(id)) return false;
    const pl = this.cur(), p = this.P(id);
    pl.cash -= p.price; p.owner = pl.idx; this.spendAct();
    this.say(`${pl.name} اشترى ${p.name} بـ ${p.price}.`);
    if (this.ownsGov(pl.idx, p.gov)) this.say(`🎉 ${pl.name} يملك محافظة ${GOV[p.gov].name} كاملة! الدخل والرسوم فيها مضاعفة.`);
    this.emit("own", { id }); this.emit("change"); this.checkWin();
    return true;
  }
  needForLevel(pi, p, lvl) {
    if (lvl < 3) return 0;
    const n = this.govPlots[p.gov].length;
    return lvl === 3 ? Math.min(3, n) : Math.min(5, Math.ceil(n / 2));
  }
  canBuild(id) {
    const pl = this.cur(), p = this.P(id);
    if (this.winner || p.owner !== pl.idx || p.mortgaged || p.level >= 4 || !pl.rolled || pl.cash < this.buildCost(p) || !this.actsLeft()) return false;
    return this.govShare(pl.idx, p.gov) >= this.needForLevel(pl.idx, p, p.level + 1);
  }
  buildReason(id) {
    const pl = this.cur(), p = this.P(id);
    if (p.owner !== pl.idx) return "ليست ملكك";
    if (p.mortgaged) return "مرهونة";
    if (p.level >= 4) return "أعلى مستوى";
    const need = this.needForLevel(pl.idx, p, p.level + 1);
    if (this.govShare(pl.idx, p.gov) < need) return `يحتاج ${need} قطع في ${GOV[p.gov].name}`;
    if (pl.cash < this.buildCost(p)) return "المال لا يكفي";
    if (!pl.rolled) return "اسحب القرعة أولاً";
    if (!this.actsLeft()) return this.actsReason();
    return "";
  }
  build(id, model = null) {
    if (!this.canBuild(id)) return false;
    const pl = this.cur(), p = this.P(id), c = this.buildCost(p);
    pl.cash -= c; p.level += 1; this.spendAct();
    p.model = typeof model === "string" && /^[dm]\d{1,3}$/.test(model) ? model : null;   // the building shape the player picked
    this.say(`${pl.name} بنى ${LEVELS[p.level]} في ${p.name} بـ ${c}.`);
    this.emit("build", { id }); this.emit("change");
    return true;
  }
  takeoverPrice(p) { return Math.round(p.price * 1.5); }
  canTakeover(id) {
    const pl = this.cur(), p = this.P(id);
    return !this.winner && p.owner != null && p.owner !== pl.idx && p.level === 0 && pl.pos === id &&
      pl.rolled && pl.cash >= this.takeoverPrice(p) && this.actsLeft() > 0;
  }
  takeover(id) {
    if (!this.canTakeover(id)) return false;
    const pl = this.cur(), p = this.P(id), c = this.takeoverPrice(p), prev = p.owner;
    this.pay(pl.idx, prev, c); p.owner = pl.idx; this.spendAct();
    this.say(`${pl.name} استحوذ على ${p.name} من ${this.players[prev].name} بـ ${c}.`);
    this.emit("own", { id }); this.emit("change"); this.checkWin();
    return true;
  }

  // ---------- mortgage & selling buildings ----------
  mortgageValue(p) { return Math.round(p.price * 0.5); }
  unmortgageCost(p) { return Math.round(p.price * 0.55); }
  canMortgage(id) { const p = this.P(id); return !this.winner && p.owner === this.turn && !p.mortgaged && p.level === 0; }
  mortgage(id, pi = this.turn) {
    const p = this.P(id), pl = this.players[pi]; if (p.owner !== pi || p.mortgaged || p.level) return false;
    p.mortgaged = true; pl.cash += this.mortgageValue(p);
    this.say(`${pl.name} رهن ${p.name} للبنك وحصل على ${this.mortgageValue(p)}.`);
    this.emit("own", { id }); this.emit("change"); return true;
  }
  canUnmortgage(id) { const p = this.P(id); return !this.winner && p.owner === this.turn && p.mortgaged && this.cur().cash >= this.unmortgageCost(p) && this.actsLeft() > 0; }
  unmortgage(id) {
    if (!this.canUnmortgage(id)) return false;
    const p = this.P(id), pl = this.cur(); pl.cash -= this.unmortgageCost(p); p.mortgaged = false; this.spendAct();
    this.say(`${pl.name} فكّ رهن ${p.name} بـ ${this.unmortgageCost(p)}.`);
    this.emit("own", { id }); this.emit("change"); return true;
  }
  canSellBuilding(id) { const p = this.P(id); return !this.winner && p.owner === this.turn && p.level > 0; }
  sellBuilding(id, pi = this.turn) {
    const p = this.P(id), pl = this.players[pi]; if (p.owner !== pi || !p.level) return false;
    const v = Math.round(this.buildCost(p) / 2); p.level -= 1; pl.cash += v; p.model = null;
    this.say(`${pl.name} باع ${LEVELS[p.level + 1]} في ${p.name} بـ ${v}.`);
    this.emit("build", { id }); this.emit("change"); return true;
  }

  // ---------- open auction ----------
  // Starts when the player who landed on a free area does not buy it.
  startAuction(id) {
    const p = this.P(id); if (!p.buyable || p.owner != null) return null;
    const order = []; for (let k = 1; k <= this.players.length; k++) { const q = this.players[(this.turn + k) % this.players.length]; if (!q.out) order.push(q.idx); }
    this.auction = { id, bid: 0, leader: null, active: order, i: 0, step: Math.max(10, Math.round(p.price / 10)) };
    this.say(`🔨 مزاد على ${p.name} (السعر ${p.price}).`);
    this.emit("auction"); return this.auction;
  }
  auctionBidder() { const a = this.auction; return a ? a.active[a.i % a.active.length] : null; }
  auctionRaise(amount) {
    const a = this.auction, pi = this.auctionBidder(), pl = this.players[pi], bid = a.bid + amount;
    if (bid > pl.cash) return false;
    a.bid = bid; a.leader = pi; a.i = (a.i + 1) % a.active.length;
    this.say(`${pl.name} يزايد بـ ${bid}.`); this.auctionCheck(); return true;
  }
  auctionPass() {
    const a = this.auction, pi = this.auctionBidder();
    this.say(`${this.players[pi].name} انسحب من المزاد.`);
    a.active.splice(a.i % a.active.length, 1); if (a.active.length) a.i %= a.active.length;
    this.auctionCheck();
  }
  auctionCheck() {
    const a = this.auction;
    const done = a.active.length === 0 || (a.active.length === 1 && a.leader === a.active[0]);
    if (!done) { this.emit("auction"); return; }
    const p = this.P(a.id);
    if (a.leader != null) { const w = this.players[a.leader]; w.cash -= a.bid; p.owner = w.idx; this.say(`🔨 ${w.name} فاز بـ ${p.name} بـ ${a.bid}.`); this.emit("own", { id: a.id }); }
    else this.say(`🔨 لم يزايد أحد على ${p.name}.`);
    this.auction = null; this.emit("auction"); this.emit("change"); this.checkWin();
  }
  aiAuction() {
    const a = this.auction, pi = this.auctionBidder(), pl = this.players[pi], p = this.P(a.id);
    const share = this.govShare(pi, p.gov) / this.govPlots[p.gov].length;
    const max = Math.min(pl.cash - CFG.reserveAI, p.price * (0.75 + share * 0.8 + Math.random() * 0.2));
    if (a.leader === pi || a.bid + a.step > max) return { type: "pass" };
    const big = a.step * 2;
    return { type: "raise", amount: a.bid < p.price * 0.4 && a.bid + big <= max ? big : a.step };
    return { type: "pass" };
  }

  // ---------- trades between players ----------
  // offer = { from, to, giveCash, givePlot, getCash, getPlot }
  tradeOk(o) {
    const A = this.players[o.from], B = this.players[o.to];
    if (!A || !B || A.out || B.out || o.from === o.to) return false;
    if (o.giveCash < 0 || o.getCash < 0 || A.cash < o.giveCash || B.cash < o.getCash) return false;
    if (o.givePlot && (this.P(o.givePlot).owner !== o.from || this.P(o.givePlot).level)) return false;
    if (o.getPlot && (this.P(o.getPlot).owner !== o.to || this.P(o.getPlot).level)) return false;
    return !!(o.givePlot || o.getPlot || o.giveCash || o.getCash);
  }
  aiAcceptTrade(o) {
    const val = (id, pi) => { if (!id) return 0; const p = this.P(id); const set = this.govShare(pi, p.gov) / this.govPlots[p.gov].length; return this.plotValue(p) * (1 + set * 0.8); };
    const receive = o.giveCash + val(o.givePlot, o.to), lose = o.getCash + val(o.getPlot, o.to);
    return receive >= lose * 1.15 && (this.players[o.to].cash - o.getCash) >= CFG.reserveAI / 2;
  }
  // how much more cash the computer would want before accepting
  tradeGap(o) {
    const val = (id, pi) => { if (!id) return 0; const p = this.P(id); const set = this.govShare(pi, p.gov) / this.govPlots[p.gov].length; return this.plotValue(p) * (1 + set * 0.8); };
    return Math.max(0, Math.ceil((o.getCash + val(o.getPlot, o.to)) * 1.15 - (o.giveCash + val(o.givePlot, o.to))));
  }
  trade(o) {
    if (!this.tradeOk(o)) return false;
    const A = this.players[o.from], B = this.players[o.to];
    A.cash += o.getCash - o.giveCash; B.cash += o.giveCash - o.getCash;
    if (o.givePlot) { this.P(o.givePlot).owner = o.to; this.emit("own", { id: o.givePlot }); }
    if (o.getPlot) { this.P(o.getPlot).owner = o.from; this.emit("own", { id: o.getPlot }); }
    const part = (c, id) => [c ? `${c}` : "", id ? this.P(id).name : ""].filter(Boolean).join(" + ") || "لا شيء";
    this.say(`🤝 صفقة: ${A.name} أعطى ${part(o.giveCash, o.givePlot)} لـ ${B.name} مقابل ${part(o.getCash, o.getPlot)}.`);
    this.emit("change"); this.checkWin(); return true;
  }

  // ---------- money / bankruptcy ----------
  pay(from, to, amount) {
    const a = this.players[from];
    if (a.cash < amount) this.liquidate(from, amount, to);
    const paid = Math.min(amount, Math.max(0, a.cash));
    a.cash -= paid; if (to != null) this.players[to].cash += paid;
    if (a.cash <= 0 && paid < amount) this.bankrupt(from, to);
  }
  liquidate(pi, need, creditor = null) {
    const pl = this.players[pi];
    for (const p of this.owned(pi).sort((x, y) => x.level - y.level)) while (p.level && pl.cash < need) this.sellBuilding(p.id, pi);
    for (const p of this.owned(pi)) { if (pl.cash >= need) break; if (!p.mortgaged) this.mortgage(p.id, pi); }
    if (this.rules.toCreditor && creditor != null) return;      // what is left goes to the creditor on bankruptcy
    const mine = this.owned(pi).sort((x, y) => this.plotValue(x) - this.plotValue(y));
    for (const p of mine) {
      if (pl.cash >= need) break;
      const v = Math.round(this.plotValue(p) * 0.5);
      pl.cash += v; p.owner = null; p.level = 0; p.mortgaged = false;
      this.say(`${pl.name} باع ${p.name} للبنك بـ ${v} ليسدد ديونه.`);
      this.emit("own", { id: p.id }); this.emit("build", { id: p.id });
    }
  }
  bankrupt(pi, creditor = null) {
    const pl = this.players[pi]; if (pl.out) return;
    pl.out = true; pl.cash = 0; pl.hand = [];
    const heir = this.rules.toCreditor && creditor != null && !this.players[creditor].out ? creditor : null;
    for (const p of this.owned(pi)) {
      if (heir != null) { p.owner = heir; } else { p.owner = null; p.level = 0; p.mortgaged = false; }
      this.emit("own", { id: p.id }); this.emit("build", { id: p.id });
    }
    this.say(heir != null ? `💥 أفلس ${pl.name} وخرج من اللعبة، وانتقلت أملاكه إلى ${this.players[heir].name}.` : `💥 أفلس ${pl.name} وخرج من اللعبة.`);
    this.emit("change"); this.checkWin();
  }

  // ---------- deal cards ----------
  // a card played against `ti` is cancelled if they hold "لا شكراً"
  blocked(ti, by) {
    const t = this.players[ti], k = t.hand.indexOf("no"), rec = this._played;
    if (k < 0) { if (rec) rec.hit.push(ti); return false; }
    if (rec) rec.blocked.push(ti);
    t.hand.splice(k, 1); this.say(`🛡️ ${t.name} ردّ على ${this.players[by].name} ببطاقة «لا شكراً».`); this.emit("dealBlock", { pi: ti }); return true;
  }
  stealable(pi) {   // areas of other players a sly/forced deal may take
    return Object.values(this.plots).filter((p) => p.owner != null && p.owner !== pi && !this.players[p.owner].out && p.level === 0 && !this.ownsGov(p.owner, p.gov)).map((p) => p.id);
  }
  fullGovsOfOthers(pi) {
    const out = [];
    for (const g of this.rules.govs) for (const q of this.players) if (!q.out && q.idx !== pi && this.ownsGov(q.idx, g)) out.push({ gov: g, owner: q.idx });
    return out;
  }
  canPlay(pi, card) {
    const pl = this.players[pi];
    if (this.winner || this.turn !== pi || pl.out || !this.rules.deals || !pl.hand.includes(card) || !this.actsLeft(pi)) return false;
    if (card === "no" || card === "double") return false;
    if (card === "rent") return this.rentGovs(pi).length > 0;
    if (card === "sly") return this.stealable(pi).length > 0;
    if (card === "forced") return this.stealable(pi).length > 0 && this.owned(pi).some((p) => p.level === 0);
    if (card === "breaker") return this.fullGovsOfOthers(pi).length > 0;
    return this.players.some((q) => !q.out && q.idx !== pi);
  }
  // args: debt {to}; sly {id}; forced {id, mine}; breaker {gov}
  playCard(pi, card, args = {}) {
    if (!this.canPlay(pi, card)) return false;
    const pl = this.players[pi], D = DEALS[card];
    if (card === "debt") { const t = this.players[args.to]; if (!t || t.out || t.idx === pi) return false; }
    if (card === "sly" || card === "forced") { if (!this.stealable(pi).includes(args.id)) return false; }
    if (card === "forced") { const m = this.plots[args.mine]; if (!m || m.owner !== pi || m.level) return false; }
    if (card === "breaker") { if (!this.fullGovsOfOthers(pi).some((x) => x.gov === args.gov)) return false; }
    if (card === "rent") {
      if (!this.rentGovs(pi).includes(args.gov)) return false;
      if (args.to !== "all") { const t = this.players[args.to]; if (!t || t.out || t.idx === pi) return false; }
      if (args.double && (!pl.hand.includes("double") || this.actsLeft(pi) < 2)) args.double = false;
    }
    pl.hand.splice(pl.hand.indexOf(card), 1); this.spendAct();
    if (card === "rent" && args.double) { pl.hand.splice(pl.hand.indexOf("double"), 1); this.spendAct(); }
    this.say(`🎴 ${pl.name} لعب بطاقة «${D.title}».`); this.emit("dealPlay", { pi, card });
    // what happened, for the "card played" overlay every player sees
    this._played = { pi, card, double: card === "rent" && !!args.double, hit: [], blocked: [], msg: "" };
    if (card === "debt") { if (!this.blocked(args.to, pi)) { this.pay(args.to, pi, 100); this.say(`${this.players[args.to].name} دفع 100 لـ ${pl.name}.`); } }
    if (card === "rent") {
      const amt = this.rentAmount(pi, args.gov) * (args.double ? 2 : 1);
      this.say(`💰 ${pl.name} يحصّل إيجار ${GOV[args.gov].name}: ${amt}${args.double ? " (مضاعف)" : ""} من ${args.to === "all" ? "كل لاعب" : this.players[args.to].name}.`);
      for (const q of this.players) if (!q.out && q.idx !== pi && (args.to === "all" || q.idx === args.to) && !this.blocked(q.idx, pi)) this.pay(q.idx, pi, amt);
    }
    if (card === "birthday") for (const q of this.players) if (!q.out && q.idx !== pi && !this.blocked(q.idx, pi)) { this.pay(q.idx, pi, 50); }
    if (card === "sly") {
      const p = this.plots[args.id], from = p.owner;
      if (!this.blocked(from, pi)) { p.owner = pi; this.say(`${pl.name} أخذ ${p.name} من ${this.players[from].name}.`); this.emit("own", { id: p.id }); }
    }
    if (card === "forced") {
      const p = this.plots[args.id], m = this.plots[args.mine], from = p.owner;
      if (!this.blocked(from, pi)) { p.owner = pi; m.owner = from; this.say(`${pl.name} بادل ${m.name} بـ ${p.name} مع ${this.players[from].name}.`); this.emit("own", { id: p.id }); this.emit("own", { id: m.id }); }
    }
    if (card === "breaker") {
      const x = this.fullGovsOfOthers(pi).find((y) => y.gov === args.gov);
      if (!this.blocked(x.owner, pi)) {
        for (const id of this.govPlots[args.gov]) { const p = this.plots[id]; if (p.owner === x.owner) { p.owner = pi; this.emit("own", { id }); } }
        this.say(`💥 ${pl.name} خطف محافظة ${GOV[args.gov].name} كاملة من ${this.players[x.owner].name}!`);
      }
    }
    const rec = this._played; this._played = null; this.emit("dealDone", rec);
    this.emit("change"); this.checkWin(); return true;
  }
  aiDeal(pi) {
    const pl = this.players[pi];
    const others = this.players.filter((q) => !q.out && q.idx !== pi).sort((a, b) => b.cash - a.cash);
    const score = (id) => { const p = this.plots[id]; return p.price * (1 + this.govShare(pi, p.gov) * 0.5); };
    if (pl.hand.includes("rent") && this.canPlay(pi, "rent")) {
      const g = this.rentGovs(pi).sort((a, b) => this.rentAmount(pi, b) - this.rentAmount(pi, a))[0];
      const amt = this.rentAmount(pi, g), payers = this.players.filter((q) => !q.out && q.idx !== pi).length;
      if (amt * payers >= 40) return { card: "rent", args: { gov: g, to: "all", double: pl.hand.includes("double") && this.actsLeft(pi) >= 2 && amt * payers >= 80 } };
    }
    for (const card of pl.hand) {
      if (card === "rent" || !this.canPlay(pi, card)) continue;
      if (card === "breaker") { const x = this.fullGovsOfOthers(pi)[0]; return { card, args: { gov: x.gov } }; }
      if (card === "sly") { const id = this.stealable(pi).sort((a, b) => score(b) - score(a))[0]; return { card, args: { id } }; }
      if (card === "debt") return { card, args: { to: others[0].idx } };
      if (card === "birthday") return { card, args: {} };
      if (card === "forced" && Math.random() < 0.5) {
        const mine = this.owned(pi).filter((p) => p.level === 0).sort((a, b) => score(a.id) - score(b.id))[0];
        const id = this.stealable(pi).sort((a, b) => score(b) - score(a))[0];
        if (mine && id && score(id) > score(mine.id) * 1.2) return { card, args: { id, mine: mine.id } };
      }
    }
    return null;
  }

  // ---------- withdraw / end the game ----------
  resign(pi) {
    const pl = this.players[pi]; if (!pl || pl.out || this.winner) return false;
    const wasTurn = this.turn === pi;
    pl.out = true; pl.resigned = true; pl.cash = 0;
    for (const p of this.owned(pi)) { p.owner = null; p.level = 0; p.mortgaged = false; this.emit("own", { id: p.id }); this.emit("build", { id: p.id }); }
    this.say(`🏳️ انسحب ${pl.name} من اللعبة، وعادت أملاكه إلى السوق.`);
    this.emit("change"); this.checkWin();
    if (!this.winner && wasTurn) this.endTurn();
    return true;
  }
  endNow() { if (!this.winner) this.finish("أُنهيت اللعبة — الفائز صاحب أعلى ثروة"); }

  // ---------- turns ----------
  endTurn() {
    if (this.winner) return;
    if (this.rules.deals) this.autoDiscard(this.turn);
    let i = this.turn;
    do {
      i = (i + 1) % this.players.length;
      if (i === 0) { this.endRound(); if (this.winner) return; }
      const q = this.players[i];
      if (!q.out && q.skip > 0) { q.skip -= 1; this.say(`${q.name} محجوز ويفقد هذا الدور.`); continue; }
      if (!q.out) break;
    } while (true);
    this.turn = i; this.cur().rolled = false; this.cur().landed = null; this.cur().acts = 0;
    this.say(`الدور على ${this.cur().name}.`);
    this.turnDraw();
    this.emit("turn"); this.emit("change");
  }
  endRound() {
    for (const pl of this.players) {
      if (pl.out) continue;
      if (this.rules.salary) { pl.cash += this.rules.salary; this.say(`💵 ${pl.name} استلم راتب الجولة ${this.rules.salary}.`); }
      const inc = this.owned(pl.idx).reduce((s, p) => s + this.income(p), 0);
      pl.cash += inc;
      if (inc) this.say(`${pl.name} حصّل دخلاً ${inc} من أملاكه.`);
    }
    if (this.round >= this.rounds) { this.finish(); return; }
    this.round += 1;
    this.event = { ...EVENTS[rnd(EVENTS.length)] };
    if (this.event.id === "boom") {
      const g = this.rules.govs[rnd(this.rules.govs.length)];
      for (const id of this.govPlots[g]) this.plots[id].price = Math.round(this.plots[id].price * 1.1);
      this.event.text = `أسعار الأراضي في ${GOV[g].name} ارتفعت 10%.`;
    }
    if (this.event.id === "fees") for (const pl of this.players) if (!pl.out) pl.cash -= Math.round(pl.cash * 0.05);
    this.say(`📢 الجولة ${this.round}: ${this.event.title}. ${this.event.text}`);
    this.emit("round");
  }
  ranking() {
    return this.players.map((p) => ({ p, w: p.out ? -1 : this.worth(p.idx) })).sort((a, b) => b.w - a.w);
  }
  finish(reason = "انتهت الجولات") {
    const r = this.ranking();
    this.winner = { player: r[0].p, reason };
    this.say(`🏆 فاز ${r[0].p.name} (${reason}).`);
    this.emit("win", this.winner);
  }
  checkWin() {
    if (this.winner) return;
    const alive = this.players.filter((p) => !p.out);
    if (alive.length === 1) return this.finish("آخر لاعب متبقٍّ في اللعبة");
    for (const pl of alive) {
      const full = Object.keys(GOV).filter((g) => this.ownsGov(pl.idx, g)).length;
      if (full >= 3) return this.finish("السيطرة على 3 محافظات");
    }
    const total = Object.values(this.plots).reduce((s, p) => s + (p.buyable ? p.price : 0), 0);
    for (const pl of alive) {
      const mine = this.owned(pl.idx).reduce((s, p) => s + p.price, 0);
      if (mine >= total * 0.6) return this.finish("امتلاك 60% من قيمة أراضي الكويت");
    }
  }

  // ---------- computer player ----------
  // Returns the next action for the current AI player, or null to end the turn.
  // the area the current player landed on and left unbought → goes to auction at end of turn
  pendingAuction() { const pl = this.cur(), id = pl.landed; if (!id) return null; const p = this.P(id); return p.buyable && p.owner == null ? id : null; }
  aiStep() {
    const pl = this.cur(), pi = pl.idx;
    if (this.winner) return null;
    if (!pl.rolled) return { type: "roll" };
    if (this.rules.deals && Math.random() < 0.7) { const d = this.aiDeal(pi); if (d) return { type: "card", ...d }; }
    if (this.rules.deals && this.actsLeft(pi) > 0 && pl.hand.length && (pl.cash < CFG.reserveAI + 80 || pl.hand.length > this.handMax())) {
      const c = [...pl.hand].filter((k) => k !== "no").sort((a, b) => DEALS[b].v - DEALS[a].v)[0];
      if (c) return { type: "bank", card: c };
    }
    const reserve = CFG.reserveAI + this.round * 10;
    if (this.canBuy(pl.pos) && pl.cash - this.P(pl.pos).price >= reserve) return { type: "buy", id: pl.pos };
    if (this.canTakeover(pl.pos) && pl.cash - this.takeoverPrice(this.P(pl.pos)) >= reserve * 2) return { type: "takeover", id: pl.pos };
    const mort = this.owned(pi).find((p) => this.canUnmortgage(p.id) && pl.cash - this.unmortgageCost(p) >= reserve * 2);
    if (mort) return { type: "unmortgage", id: mort.id };
    const builds = this.owned(pi).filter((p) => this.canBuild(p.id) && pl.cash - this.buildCost(p) >= reserve * 1.5);
    if (builds.length && Math.random() < 0.8) { builds.sort((a, b) => b.price - a.price); return { type: "build", id: builds[0].id }; }
    return null;
  }
  aiTarget(pi, reserve) {
    const pl = this.players[pi];
    const dist = this.dijkstra(pl.pos, pi);
    let best = null, bv = -Infinity;
    for (const id of this.ids) {
      const p = this.P(id);
      if (!p.buyable || p.owner != null || pl.cash - p.price < reserve || id === pl.pos) continue;
      const d = dist[id]; if (!isFinite(d)) continue;
      const v = p.price * (1 + this.govShare(pi, p.gov) * 0.3) / (1 + d * 1.5);
      if (v > bv) { bv = v; best = id; }
    }
    return best;
  }
  dijkstra(src, pi) {
    this._prev = {};
    const d = {}; for (const id of this.ids) d[id] = Infinity; d[src] = 0;
    const q = [src], seen = new Set();
    while (q.length) {
      q.sort((a, b) => d[a] - d[b]); const u = q.shift();
      if (seen.has(u)) continue; seen.add(u);
      for (const v of this.P(u).n) {
        const p = this.P(v);
        const w = this.moveCost(u, v) + (p.owner != null && p.owner !== pi ? this.toll(p) / 40 : 0);
        if (d[u] + w < d[v]) { d[v] = d[u] + w; this._prev[v] = u; q.push(v); }
      }
    }
    return d;
  }
  path(src, dst, pi) {
    this._prev = {};
    const d = this.dijkstra(src, pi); const out = [dst];
    if (!isFinite(d[dst])) return [src];
    let cur = dst;
    while (cur !== src) { cur = this._prev[cur]; if (cur == null) return [src]; out.push(cur); }
    return out.reverse();
  }
}
