import { orderSize, packingTime, packingRate, startPacking, loadOrder, settleOrder } from './industry.js';
import { mills } from './mills.js';
import { advanceEmergency, affected, incidentActive } from './emergencies.js';
import { advanceCouncil } from './regionalCouncil.js';
import { advanceDiplomacy, requestAid, reviewProposals, surplus } from './diplomacy.js';
import { kitDemand } from './community.js';
// Regional industry has its own warehouses and short-haul service.
// Contract settlements report earnings to the region on delivery.
export { mills } from './mills.js';
export const batchTime = 30;
export const haulTime = 12;
export const expressTime = 8;
export const depotTime = 20;
export const capacity = 6;
export const storageLimit = r => r.warehouse ? capacity + (r.racks ? 8 : 4) : capacity;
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

export function contractPrice(routes, i) {
  const buyer = routes[mills[i].to];
  return marketQuote(routes, i).sell + 4 + Math.min(3, buyer.supply.unserved);
}

// Estimate packing with current stock and staff, assuming immediate dispatch.
// Each mill batch consumes one input and supplies one two-export package.
export function packingForecast(r) {
  const f = r.factory, s = r.supply;
  const target = f.remaining || orderSize;
  const committed = Number(!!(f.ready || f.processing));
  const stocked = s.output / 2;
  const missing = Math.max(0, target - committed - stocked - s.input);
  const speed = packingRate(r);
  let seconds = f.processing / speed;
  for (let lot = 1; lot <= target - committed - missing; lot++) {
    const available = (lot - stocked) * batchTime - s.progress;
    seconds = Math.max(seconds, available) + packingTime / speed;
  }
  return { target, missing, seconds: Math.ceil(seconds) };
}

function renewContracts(routes) {
  let changed = false;
  for (const [i, r] of routes.entries()) {
    const f = r.factory;
    if (!f?.floor || f.remaining || f.cargo || r.supply.enabled || r.supply.barter || !routes[mills[i].to].level) continue;
    const price = contractPrice(routes, i);
    if (price < f.floor) continue;
    f.rate = price;
    f.remaining = orderSize;
    changed = true;
  }
  return changed;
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
    const linked = r.level && routes[mills[i].to].level;
    const depot = !!linked && old?.depot === true;
    const building = old?.building;
    r.supply = {
      barter: !!linked && !old?.enabled && old?.barter === true,
      exchanges: linked ? bounded(old?.exchanges, 1e8) : 0,
      depot,
      building: linked && !depot && Number.isFinite(building) && building > 0 && building <= depotTime ? building : 0,
      duration: depot && old?.duration === expressTime && transit <= expressTime ? expressTime : haulTime,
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
  if (affected(routes, i, 'storm')) return 'Dust storm · grounded';
  const factory = routes[i].factory;
  if (!s.enabled && !s.barter && !factory?.remaining) return 'Dispatch off';
  if (!destination.level) return 'Destination undeveloped';
  if (destination.supply.input > storageLimit(destination) - 2) return 'Destination stocked';
  if (factory?.remaining) return factory.ready ? null : factory.processing ? 'Packing contract' : 'Waiting for exports';
  if (s.barter) {
    if (destination.supply.input > 1) return 'Partner has enough inputs';
    if (!surplus(destination)) return 'Partner needs its kits';
    if (s.kits >= kitYield) return 'Kit storage full';
  }
  if (s.output < 2) return 'Waiting for output';
  return null;
}

export function advanceSupply(routes, dt, onDispatch, onArrival) {
  let changed = false;
  const quorum = routes.filter(r => r.level).length >= 2;
  // Advance to the next arrival or completed batch. A delivery at the end
  // of a tick cannot retroactively power production during that tick.
  while (dt > 0) {
    let step = dt;
    const e = routes[0].emergency;
    if (e.enabled || incidentActive(e)) step = Math.min(step, e.remaining);
    const paused = e.phase === 'impact' && e.kind === 'quake' ? routes[e.site] : null;
    if (quorum) step = Math.min(step, routes[0].council.remaining);
    if (renewContracts(routes)) changed = true;
    // A kit payment can free storage or fund another link. Resolve
    // these departures before advancing time. Each drone launches once.
    let paid;
    do {
      paid = false;
      for (const [i, r] of routes.entries()) {
        if (!r.level || dispatchBlock(routes, i)) continue;
        const s = r.supply;
        if (s.barter) {
          routes[mills[i].to].supply.kits--;
          s.kits++;
          s.exchanges = Math.min(1e8, s.exchanges + 1);
          paid = true;
        }
        if (r.factory?.remaining) loadOrder(r.factory);
        else s.output -= 2;
        s.duration = s.depot ? expressTime : haulTime;
        s.transit = s.duration;
        changed = true;
      }
    } while (paid);
    for (const r of routes) {
      if (!r.level) continue;
      const s = r.supply;
      step = Math.min(step, serviceTime - s.service, r.government.remaining);
      for (const p of Object.values(r.pacts)) {
        if (p.mediation) step = Math.min(step, p.mediation);
        if (p.talks) step = Math.min(step, p.talks);
      }
      if (!r.sheltered && r !== paused) {
        if (startPacking(r)) changed = true;
        if (r.factory?.processing) step = Math.min(step, r.factory.processing / packingRate(r));
      }
      if (s.building) step = Math.min(step, s.building);
      if (s.transit) step = Math.min(step, s.transit);
      if (!r.sheltered && r !== paused && s.input && s.output < storageLimit(r)) step = Math.min(step, batchTime - s.progress);
    }
    for (const r of routes) {
      if (!r.level) continue;
      const s = r.supply;
      if (!r.sheltered && r !== paused && r.factory?.processing) {
        r.factory.processing -= step * packingRate(r);
        if (r.factory.processing <= 1e-8) {
          r.factory.processing = 0;
          r.factory.ready = true;
          changed = true;
        }
      }
      if (s.building) {
        s.building -= step;
        if (s.building <= 1e-8) {
          s.building = 0;
          s.depot = true;
          changed = true;
        }
      }
      if (!r.sheltered && r !== paused && s.input && s.output < storageLimit(r)) {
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
        settleOrder(r, i, onArrival);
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
    if (quorum && advanceCouncil(routes, step)) changed = true;
    if (advanceEmergency(routes, step, onDispatch)) changed = true;
    dt -= step;
  }
  return changed;
}
