import { specialties } from './districts.js';
// Inventory includes unfinished logistics (sealed crates) and warehouse goods.
// Crates are debited on receipt so reloading cancels routes without losing cargo.
const initial = {
  credits: 180, power: 110, alloy: 20, goods: 4, crates: 2,
  delivered: 0, progress: 0, time: 0, recycling: 0,
};
export const commodities = {
  power: { name: 'Power', lot: 10, base: 5, target: 80 },
  alloy: { name: 'Alloy', lot: 2, base: 9, target: 20 },
  goods: { name: 'Goods', lot: 1, base: 23, target: 6 },
};

export function economyState(raw) {
  const state = { ...initial, ledger: [] };
  for (const key of Object.keys(initial)) {
    const n = raw?.[key];
    if (!Number.isFinite(n) || n < 0 || n > 1e9) continue;
    state[key] = ['credits', 'goods', 'alloy', 'crates', 'delivered'].includes(key) ? Math.floor(n) : n;
  }
  state.progress = Math.min(1, state.progress);
  state.recycling = Math.min(1, state.recycling);
  if (Array.isArray(raw?.ledger)) state.ledger = raw.ledger.filter(v => typeof v === 'string').slice(0, 8);
  return state;
}

export function createEconomy(getTown, persist) {
  const balance = () => getTown().economy;
  let elapsed = 0;
  let output = 0;
  let event = null;
  const districts = () => specialties(getTown().placements);
  function recovery(counts = plants(), local = districts(), live = true) {
    return ((1 + counts.foundry * 0.65) / 7 + local.foundry * 0.02) * (live && event === 'salvage' ? 2 : 1);
  }
  function record(text) {
    const s = balance();
    s.ledger.unshift(text);
    s.ledger.length = Math.min(8, s.ledger.length);
  }

  function plants() {
    const counts = { solar: 0, foundry: 0, storage: 0 };
    for (const p of getTown().placements) {
      if (Object.hasOwn(counts, p.facility)) counts[p.facility]++;
    }
    return counts;
  }

  function tick(dt, hour, cloud, autosave = true) {
    const s = balance();
    const counts = plants();
    const local = districts();
    const sun = Math.max(0, Math.sin((hour - 6) * Math.PI / 12));
    output = 0.18 + (1.2 + counts.solar * 0.7 + local.solar * 0.14) * sun * (1 - 0.65 * cloud)
      + (autosave && event === 'reserve' ? 0.8 : 0);
    s.time += dt;
    s.power = Math.min(capacity(counts, local), s.power + dt * output);
    if (s.alloy < 60) {
      s.recycling += dt * recovery(counts, local, autosave);
      const recovered = Math.floor(s.recycling + 1e-10);
      s.recycling = Math.max(0, s.recycling - recovered);
      s.alloy = Math.min(60, s.alloy + recovered);
    }
    if (!autosave) return;
    elapsed += dt;
    if (elapsed >= 5) {
      elapsed = 0;
      persist();
    }
  }

  function quote(key) {
    const item = commodities[key];
    const s = balance();
    const wave = 0.17 * Math.sin(s.time / 27 + item.base);
    const scarcity = Math.max(-1, Math.min(1, 1 - s[key] / item.target));
    const price = Math.max(2, Math.round(item.base * (1 + wave + 0.32 * scarcity)));
    return { buy: price + 2, sell: price - 1 };
  }

  function trade(key, side, expected) {
    if (!Object.hasOwn(commodities, key) || !['buy', 'sell'].includes(side)) return 'Unknown trade';
    const s = balance();
    const { name, lot } = commodities[key];
    const price = quote(key)[side];
    if (price !== expected) return 'Price changed. Check the new quote.';
    const buying = side === 'buy';
    if (buying && s.credits < price) return 'Insufficient credits';
    if (!buying && s[key] < lot) return 'Insufficient ' + name.toLowerCase();
    if (buying && key === 'power' && s.power + lot > capacity()) return 'Battery bank is full';
    s.credits += buying ? -price : price;
    s[key] += buying ? lot : -lot;
    record((buying ? 'Bought ' : 'Sold ') + lot + ' ' + (key === 'goods' ? 'good' : name.toLowerCase()) + (buying ? '  −' : '  +') + price + ' cr');
    persist();
    return null;
  }

  function capacity(counts = plants(), local = districts()) { return 180 + counts.storage * 90 + local.storage * 18; }

  function shortage() {
    const s = balance();
    return s.alloy < 2 ? 'Needs 2 alloy' : s.power < 6 ? 'Needs 6 power' : '';
  }

  function produce() {
    if (shortage()) return false;
    const s = balance();
    s.alloy -= 2;
    s.power -= 6;
    s.crates++;
    return true;
  }

  function receive(source) {
    const s = balance();
    if (s.crates < 1) return false;
    s.crates--;
    s.delivered++;
    const bonus = s.delivered % 25 === 0 ? 50 : 0;
    const payout = event === 'fair' ? 9 : 5;
    s.credits += payout + bonus;
    if (bonus) record('Town level ' + (1 + s.delivered / 25) + '  +50 cr');
    s.goods++;
    record(source + ' delivered 1 good  +' + payout + ' cr');
    persist();
    return true;
  }

  function charge(request, rate) {
    const s = balance();
    const supplied = Math.min(request, s.power / rate);
    s.power = Math.max(0, s.power - supplied * rate);
    return supplied;
  }

  function purchase(project) {
    const s = balance();
    for (const [key, amount] of Object.entries(project.cost)) {
      if (s[key] < amount) return 'Insufficient ' + key;
    }
    for (const [key, amount] of Object.entries(project.cost)) s[key] -= amount;
    record('Built ' + project.name + '  −' + project.cost.credits + ' cr');
    return null;
  }

  return { balance, record, plants, districts, recovery, setEvent(value) { event = value; }, tick, quote, trade, capacity, shortage, produce, receive, charge, purchase,
    get output() { return output; } };
}
