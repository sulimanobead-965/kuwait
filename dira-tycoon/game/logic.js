// ديرة تايكون — قواعد اللعبة (بدون رسوم). المبالغ بالألف دينار.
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
    this.plots = {};
    for (const p of data.plots)
      this.plots[p.id] = { ...p, price: p.price, owner: null, level: 0, buyable: p.type !== "حكومي" };
    this.ids = Object.keys(this.plots);
    this.govPlots = {};
    for (const p of Object.values(this.plots)) (this.govPlots[p.gov] ||= []).push(p.id);
    const starts = ["C02", "J01", "A12", "F08", "H03", "M02"];
    this.players = players.map((pl, i) => ({ ...pl, idx: i, cash: CFG.startCash, pos: starts[i % starts.length], rolled: false, skip: 0, out: false }));
    this.turn = 0; this.round = 1; this.log = []; this.winner = null;
    this.event = EVENTS[0]; this.listeners = [];
    this.say(`بدأت اللعبة: ${this.rounds} جولة. الدور على ${this.cur().name}.`);
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const f of this.listeners) f(type, data); }
  say(msg) { this.log.push({ round: this.round, msg }); this.emit("log", msg); }
  cur() { return this.players[this.turn]; }
  P(id) { return this.plots[id]; }

  // ---------- economy ----------
  ownsGov(pi, gov) { return this.govPlots[gov].every((id) => this.plots[id].owner === pi || !this.plots[id].buyable); }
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
    let cands = this.ids.filter((id) => d[id] === steps);
    if (!cands.length) { const max = Math.max(...Object.values(d).filter((x) => x <= steps)); cands = this.ids.filter((id) => d[id] === max && id !== pl.pos); }
    if (!cands.length) cands = [pl.pos];
    const target = cands[rnd(cands.length)];
    const path = [target]; while (path[0] !== pl.pos && par[path[0]]) path.unshift(par[path[0]]);
    if (path[0] !== pl.pos) path.unshift(pl.pos);
    pl.rolled = true;
    this.say(`🎯 القرعة: ${pl.name} ينتقل إلى ${this.P(target).name}.`);
    this.emit("change");
    const pool = this.ids.filter((id) => d[id] >= 1 && d[id] <= 6);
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
    if (!pl.out && Math.random() < CFG.cardChance) card = this.applyCard(CARDS[rnd(CARDS.length)]);
    this.emit("change");
    return card;
  }
  applyCard(c) {
    const pl = this.cur();
    this.say(`🃏 بطاقة ديوانية لـ ${pl.name}: ${c.title} — ${c.text}`);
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
    if (this.winner || !p.buyable || p.owner != null || !pl.rolled || pl.cash < p.price) return false;
    return pl.pos === id;
  }
  buyReason(id) {
    const pl = this.cur(), p = this.P(id);
    if (!p.buyable) return "منطقة حكومية لا تُباع";
    if (p.owner != null) return "مملوكة";
    if (!pl.rolled) return "اسحب القرعة أولاً";
    if (pl.pos !== id) return "تشتري المنطقة التي تنزل فيها فقط";
    if (pl.cash < p.price) return "المال لا يكفي";
    return "";
  }
  buy(id) {
    if (!this.canBuy(id)) return false;
    const pl = this.cur(), p = this.P(id);
    pl.cash -= p.price; p.owner = pl.idx;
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
    if (this.winner || p.owner !== pl.idx || p.mortgaged || p.level >= 4 || !pl.rolled || pl.cash < this.buildCost(p)) return false;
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
    return "";
  }
  build(id) {
    if (!this.canBuild(id)) return false;
    const pl = this.cur(), p = this.P(id), c = this.buildCost(p);
    pl.cash -= c; p.level += 1;
    this.say(`${pl.name} بنى ${LEVELS[p.level]} في ${p.name} بـ ${c}.`);
    this.emit("build", { id }); this.emit("change");
    return true;
  }
  takeoverPrice(p) { return Math.round(p.price * 1.5); }
  canTakeover(id) {
    const pl = this.cur(), p = this.P(id);
    return !this.winner && p.owner != null && p.owner !== pl.idx && p.level === 0 && pl.pos === id &&
      pl.rolled && pl.cash >= this.takeoverPrice(p);
  }
  takeover(id) {
    if (!this.canTakeover(id)) return false;
    const pl = this.cur(), p = this.P(id), c = this.takeoverPrice(p), prev = p.owner;
    this.pay(pl.idx, prev, c); p.owner = pl.idx;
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
  canUnmortgage(id) { const p = this.P(id); return !this.winner && p.owner === this.turn && p.mortgaged && this.cur().cash >= this.unmortgageCost(p); }
  unmortgage(id) {
    if (!this.canUnmortgage(id)) return false;
    const p = this.P(id), pl = this.cur(); pl.cash -= this.unmortgageCost(p); p.mortgaged = false;
    this.say(`${pl.name} فكّ رهن ${p.name} بـ ${this.unmortgageCost(p)}.`);
    this.emit("own", { id }); this.emit("change"); return true;
  }
  canSellBuilding(id) { const p = this.P(id); return !this.winner && p.owner === this.turn && p.level > 0; }
  sellBuilding(id, pi = this.turn) {
    const p = this.P(id), pl = this.players[pi]; if (p.owner !== pi || !p.level) return false;
    const v = Math.round(this.buildCost(p) / 2); p.level -= 1; pl.cash += v;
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
    if (a.cash < amount) this.liquidate(from, amount);
    const paid = Math.min(amount, Math.max(0, a.cash));
    a.cash -= paid; if (to != null) this.players[to].cash += paid;
    if (a.cash <= 0 && paid < amount) this.bankrupt(from);
  }
  liquidate(pi, need) {
    const pl = this.players[pi];
    for (const p of this.owned(pi).sort((x, y) => x.level - y.level)) while (p.level && pl.cash < need) this.sellBuilding(p.id, pi);
    for (const p of this.owned(pi)) { if (pl.cash >= need) break; if (!p.mortgaged) this.mortgage(p.id, pi); }
    const mine = this.owned(pi).sort((x, y) => this.plotValue(x) - this.plotValue(y));
    for (const p of mine) {
      if (pl.cash >= need) break;
      const v = Math.round(this.plotValue(p) * 0.5);
      pl.cash += v; p.owner = null; p.level = 0; p.mortgaged = false;
      this.say(`${pl.name} باع ${p.name} للبنك بـ ${v} ليسدد ديونه.`);
      this.emit("own", { id: p.id }); this.emit("build", { id: p.id });
    }
  }
  bankrupt(pi) {
    const pl = this.players[pi]; if (pl.out) return;
    pl.out = true; pl.cash = 0;
    for (const p of this.owned(pi)) { p.owner = null; p.level = 0; p.mortgaged = false; this.emit("own", { id: p.id }); this.emit("build", { id: p.id }); }
    this.say(`💥 أفلس ${pl.name} وخرج من اللعبة.`);
    this.emit("change"); this.checkWin();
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
    let i = this.turn;
    do {
      i = (i + 1) % this.players.length;
      if (i === 0) { this.endRound(); if (this.winner) return; }
      const q = this.players[i];
      if (!q.out && q.skip > 0) { q.skip -= 1; this.say(`${q.name} محجوز ويفقد هذا الدور.`); continue; }
      if (!q.out) break;
    } while (true);
    this.turn = i; this.cur().rolled = false; this.cur().landed = null;
    this.say(`الدور على ${this.cur().name}.`);
    this.emit("turn"); this.emit("change");
  }
  endRound() {
    for (const pl of this.players) {
      if (pl.out) continue;
      const inc = this.owned(pl.idx).reduce((s, p) => s + this.income(p), 0);
      pl.cash += inc;
      if (inc) this.say(`${pl.name} حصّل دخلاً ${inc} من أملاكه.`);
    }
    if (this.round >= this.rounds) { this.finish(); return; }
    this.round += 1;
    this.event = { ...EVENTS[rnd(EVENTS.length)] };
    if (this.event.id === "boom") {
      const g = Object.keys(GOV)[rnd(6)];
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
    const reserve = CFG.reserveAI + this.round * 10;
    if (this.canBuy(pl.pos) && pl.cash - this.P(pl.pos).price >= reserve) return { type: "buy", id: pl.pos };
    if (this.canTakeover(pl.pos) && pl.cash - this.takeoverPrice(this.P(pl.pos)) >= reserve * 2) return { type: "takeover", id: pl.pos };
    const mort = this.owned(pi).find((p) => p.mortgaged && pl.cash - this.unmortgageCost(p) >= reserve * 2);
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
