import { advanceDiplomacy, requestAid, reviewProposals } from './diplomacy.js';
import { kitDemand } from './community.js';
// Regional industry has its own warehouses and short-haul service.
// Nothing here debits the town or changes a paid train's manifest.
export const mills = [
  { input: 'power', output: 'alloy', to: 1 },
  { input: 'alloy', output: 'goods', to: 2 },
  { input: 'goods', output: 'power', to: 0 },
];
export const batchTime = 30;
export const haulTime = 12;
export const capacity = 6;
export const storageLimit = r => r.warehouse ? capacity + 4 : capacity;
export const serviceTime = 60;
export const kitYield = 8;

// An incoming load already owns two slots, including after dispatch is disabled.
export function marketQuote(routes, i) {
  const r = routes[i], s = r.supply;
  const source = routes[mills.findIndex(m => m.to === i)];
  const dest = routes[mills[i].to];
  const reserved = source.supply.transit ? 2 : 0;
  const localDemand = r.residents.length + s.unserved;
  const scarcity = dest.level ? Math.max(0, 4 - dest.supply.input - (s.transit ? 2 : 0)) : 0;
  return {
    buy: 12 + Math.max(0, capacity - s.input) + localDemand,
    sell: 5 + scarcity + Math.max(0, capacity - s.output) / 2,
    space: storageLimit(r) - s.input - reserved,
  };
}

function serviceResidents(r) {
  const s = r.supply;
  const demand = kitDemand(r);
  if (s.kits < demand && s.input > 1) {
    s.input--;
    s.kits += kitYield;
  }
  const shortage = Math.max(0, demand - s.kits);
  s.kits = Math.max(0, s.kits - demand);
  s.service = 0;
  s.unserved = 0;
  return shortage;
}

export function restoreSupply(routes, raw) {
  routes.forEach((r, i) => {
    const old = r.level && raw?.[i]?.supply;
    const bounded = (value, max, fallback = 0) =>
      Number.isInteger(value) && value >= 0 && value <= max ? value : fallback;
    const transit = old?.transit;
    r.supply = {
      enabled: old?.enabled === true,
      input: bounded(old?.input, storageLimit(r), 2),
      output: bounded(old?.output, storageLimit(r)) & ~1,
      progress: Number.isFinite(old?.progress) && old.progress >= 0 && old.progress < batchTime ? old.progress : 0,
      transit: routes[mills[i].to].level && Number.isFinite(transit) && transit > 0 && transit <= haulTime ? transit : 0,
      kits: bounded(old?.kits, kitYield, kitYield),
      unserved: bounded(old?.unserved, 7),
      service: Number.isFinite(old?.service) && old.service >= 0 && old.service < serviceTime ? old.service : 0,
      batches: bounded(old?.batches, 1e8),
    };
  });
}

export function dispatchBlock(routes, i) {
  const s = routes[i].supply;
  const mill = mills[i];
  const destination = routes[mill.to];
  if (s.transit) return 'In transit · ' + Math.ceil(s.transit) + 's';
  if (!s.enabled) return 'Dispatch off';
  if (!destination.level) return 'Destination undeveloped';
  if (destination.supply.input > storageLimit(destination) - 2) return 'Destination stocked';
  if (s.output < 2) return 'Waiting for output';
  return null;
}

export function advanceSupply(routes, dt) {
  let changed = false;
  // Advance to the next arrival or completed batch. A delivery at the end
  // of a tick cannot retroactively power production during that tick.
  while (dt > 0) {
    let step = dt;
    for (const [i, r] of routes.entries()) {
      if (!r.level) continue;
      const s = r.supply;
      if (!dispatchBlock(routes, i)) {
        s.output -= 2;
        s.transit = haulTime;
        changed = true;
      }
      step = Math.min(step, serviceTime - s.service, r.government.remaining);
      for (const p of Object.values(r.pacts)) {
        if (p.talks) step = Math.min(step, p.talks);
      }
      if (s.transit) step = Math.min(step, s.transit);
      if (s.input && s.output < storageLimit(r)) step = Math.min(step, batchTime - s.progress);
    }
    for (const r of routes) {
      if (!r.level) continue;
      const s = r.supply;
      if (s.input && s.output < storageLimit(r)) {
        s.progress += step;
        if (s.progress >= batchTime - 1e-8) {
          s.progress = 0;
          s.input--;
          s.output += 2;
          s.batches = Math.min(1e8, s.batches + 1);
          changed = true;
        }
      }
    }
    for (const [i, r] of routes.entries()) {
      const s = r.supply;
      if (!s.transit) continue;
      s.transit -= step;
      if (s.transit < 1e-8) {
        s.transit = 0;
        const dest = routes[mills[i].to].supply;
        dest.input = Math.min(storageLimit(routes[mills[i].to]), dest.input + 2);
        changed = true;
      }
    }
    if (advanceDiplomacy(routes, step)) changed = true;
    // Settle all local claims before releasing any surplus to partners.
    const requests = [];
    let serviced = false;
    for (const [i, r] of routes.entries()) {
      if (!r.level) continue;
      r.supply.service += step;
      if (r.supply.service >= serviceTime - 1e-8) {
        serviced = true;
        const shortage = serviceResidents(r);
        if (shortage) requests.push({ i, shortage });
        changed = true;
      }
    }
    for (const { i, shortage } of requests) {
      const r = routes[i];
      const missing = requestAid(routes, i, shortage);
      const served = kitDemand(r) - missing;
      // A household kit serves two residents. Households have priority.
      r.supply.unserved = r.residents.length - served - Math.min(served, r.community.households.length);
    }
    if (serviced) reviewProposals(routes, requests);
    dt -= step;
  }
  return changed;
}
