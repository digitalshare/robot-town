import { validFloor, machinery, rackCost, factoryCost, orderSize, restoreIndustry, cancelOrder } from './industry.js';
import { jobMatches, reconcileWorkers } from './commuting.js';
import { nextDeparture, rotateDepartures } from './dispatch.js';
import { dispatchPolicies, capacity, freeShuttle, maxFleet, spacing, upgrades, trafficBlock } from './transport.js';
import { timetable, sameRoute, schedule, passengerDemand, validPair, restorePassengers, fare, boardingBlock, advancePassenger, flightTime, roundTrip } from './passengers.js';
import { incidentActive, restoreEmergency, toggleHazards, respond, hazards, facilities, policies, preparednessState } from './emergencies.js';
import { restoreCouncil, resolution } from './regionalCouncil.js';
import { restoreDiplomacy, talksSeconds, termSeconds, disputed, mediationSeconds } from './diplomacy.js';
import { restoreCommunities, gather, gatheringTime, festivalDue } from './community.js';
import { plannerState, advancePlan, developmentState, works, buildTime, fundingGap } from './planning.js';
import { contractPrice, restoreSupply, advanceSupply, marketQuote, mills, depotTime } from './supply.js';
import { baseBeds, restorePopulation, settle, projects, lotSeconds, residentName, moveInterval, cycle } from './population.js';
import { sites } from './missions.js';

export const lines = [
  { name: sites[0].name, z: -26, x: -78, industry: 'Smelter', cost: { goods: 1 }, cargo: { alloy: 6 } },
  { name: sites[1].name, z: 10, x: -91, industry: 'Fabricator', cost: { alloy: 4 }, cargo: { goods: 2 } },
  { name: sites[2].name, z: 25, x: -74, industry: 'Exchange', cost: { goods: 1 }, cargo: { credits: 32 } },
];
export const stages = [
  { name: 'Survey site', homes: baseBeds[0] },
  { name: 'Outpost', homes: baseBeds[1], seconds: 75, trips: 0, cost: { credits: 45, alloy: 4 } },
  { name: 'Settlement', homes: baseBeds[2], seconds: 55, trips: 1, cost: { credits: 65, alloy: 6, goods: 1 } },
  { name: 'Trade hub', homes: baseBeds[3], seconds: 35, trips: 3, cost: { credits: 90, alloy: 8, goods: 2 } },
];
export const legTime = 9;
export const tripTime = 2 * legTime + 2;
export const freightPower = 4;
export const trainCost = r => freightPower - Number(!!r.substation);
export const autoReserve = 40;
export function describe(items) {
  return Object.entries(items).map(([key, n]) =>
    n + ' ' + (key === 'credits' ? 'cr' : key === 'goods' && n === 1 ? 'good' : key)).join(' · ');
}

export function regionState(raw, missions) {
  const routes = lines.map((_, index) => {
    const r = raw?.[index];
    if (!missions?.regions?.[index]?.mapped || !Number.isInteger(r?.level) || r.level < 1 || r.level >= stages.length) {
      return { level: 0, trips: 0, stock: 0, progress: 0, auto: false, elapsed: null };
    }
    const whole = (v, max) => Number.isInteger(v) ? Math.max(0, Math.min(v, max)) : 0;
    return {
      level: r.level, trips: whole(r.trips, 1e8), stock: whole(r.stock, r.level),
      progress: Number.isFinite(r.progress) && r.progress >= 0 && r.progress < 1 ? r.progress : 0,
      auto: r.auto === true, elapsed: Number.isFinite(r.elapsed) && r.elapsed >= 0 && r.elapsed < tripTime ? r.elapsed : null,
    };
  });
  restorePopulation(routes, raw);
  restoreCommunities(routes, raw);
  routes.forEach((r, i) => {
    for (const key of Object.keys(works)) r[key] = !!r.level && raw?.[i]?.[key] === true;
    r.racks = r.warehouse && raw[i].factory?.built === true && raw[i].racks === true;
    r.sheltered = raw?.[i]?.sheltered === true;
    r.preparedness = preparednessState(r, raw?.[i]?.preparedness);
    r.development = developmentState(r, raw?.[i]?.development);
  });
  restoreSupply(routes, raw);
  restoreIndustry(routes, raw);
  // Commuter validation needs the full job count including factory positions.
  restorePassengers(routes, raw);
  restoreDiplomacy(routes, raw);
  routes.forEach((r, i) => { r.plan = plannerState(r, raw?.[i]?.plan); });
  routes[0].emergency = restoreEmergency(routes, raw?.[0]?.emergency);
  routes[0].council = restoreCouncil(routes, raw?.[0]?.council);
  return routes;
}

export function trainPhase(r) {
  if (r.elapsed === null) return 'At depot';
  if (r.elapsed < legTime) return 'Outbound';
  return r.elapsed < tripTime - legTime ? 'Exchanging cargo' : 'Returning';
}

export function createRegion(store) {
  const get = () => store.getState().region;
  const balance = store.economy.balance;
  function save(message) {
    if (message) store.economy.record(message);
    store.save();
  }
  function check(i, action, automatic = false) {
    const r = get()[i];
    if (!Number.isInteger(i) || !r || !store.getState().missions.regions[i].mapped) return 'Chart this site in Missions first.';
    if (store.conflict) return 'Another tab has a newer save.';
    let cost;
    if (action === 'build') {
      const next = stages[r.level + 1];
      if (!next) return 'Fully developed';
      if (r.trips < next.trips) return 'Complete ' + next.trips + (next.trips === 1 ? ' round trip' : ' round trips') + ' to upgrade.';
      cost = next.cost;
    } else if (Object.hasOwn(projects, action)) {
      if (!r.level) return 'Build an outpost first.';
      if (r[action]) return 'Already built';
      cost = projects[action].cost;
    } else {
      if (!r.level) return 'Build an outpost first.';
      if (r.elapsed !== null) return 'Train in transit';
      if (!r.stock) return 'Waiting for local stock';
      cost = { ...lines[i].cost, power: trainCost(r) + (automatic ? autoReserve : 0) };
    }
    for (const [key, n] of Object.entries(cost)) {
      if (balance()[key] < n) return 'Needs ' + describe({ [key]: n });
    }
    return null;
  }

  function pay(items) {
    for (const [key, n] of Object.entries(items)) balance()[key] -= n;
  }
  function build(i, expectedLevel) {
    const error = check(i, 'build');
    if (error) return error;
    const r = get()[i];
    if (r.level !== expectedLevel) return 'Development plan changed';
    const stage = stages[r.level + 1];
    pay(stage.cost);
    r.level++;
    reconcileWorkers(get());
    r.plan = plannerState(r, r.plan);
    r.development.upgradeTime = 0;
    if (r.level === stages.length - 1) r.development.upgrades = false;
    if (r.level === 1) settle(get(), i);
    r.stock++;
    save(lines[i].name + ' · ' + stage.name + ' −' + describe(stage.cost));
    return null;
  }
  function toggleUpgrades(i) {
    const r = get()[i];
    if (!r?.level || !stages[r.level + 1] || store.conflict) return;
    r.development.upgrades = !r.development.upgrades;
    r.development.upgradeTime = 0;
    save();
  }
  function toggleWork(i, key) {
    const r = get()[i];
    if (!r?.level || typeof key !== 'string' || !Object.hasOwn(works, key) || r[key] || store.conflict) return;
    const d = r.development;
    if (d.project && d.project !== key) return;
    d.project = d.project ? null : key;
    d.workTime = 0;
    save();
  }
  function develop(i, r, dt, upgradeSeconds) {
    const d = r.development;
    const project = works[d.project];
    if (project && !fundingGap(project.cost, balance())) {
      d.workTime += dt;
      if (d.workTime >= buildTime - 1e-8) {
        pay(project.cost);
        r[d.project] = true;
        d.project = null;
        d.workTime = 0;
        save(lines[i].name + ' · ' + project.name + ' −' + describe(project.cost));
      }
    }
    const next = stages[r.level + 1];
    if (!d.upgrades || !next || check(i, 'build') || fundingGap(next.cost, balance())) return;
    d.upgradeTime += upgradeSeconds;
    if (d.upgradeTime >= buildTime - 1e-8) build(i, r.level);
  }
  function approveResolution(round) {
    const routes = get(), c = routes[0].council;
    if (store.conflict || round !== c.round || c.approved) return;
    const result = resolution(routes);
    if (!result?.current) return;
    const { key, i, j } = result.motion;
    if (projects[key] && (check(i, key) || fundingGap(projects[key].cost, balance()))) return;
    // Each existing transaction persists the decision with its effect.
    c.approved = true;
    if (key === 'relief') togglePact(Math.min(i, j), Math.max(i, j), 'approve');
    else if (works[key]) toggleWork(i, key);
    else expand(i, key);
  }
  function togglePact(i, j, action = 'toggle') {
    const routes = get();
    if (store.conflict || !Number.isInteger(i) || !Number.isInteger(j) ||
        i >= j || !routes[i]?.level || !routes[j]?.level) return;
    const p = routes[i].pacts[j];
    if (disputed(p)) {
      if (action !== 'mediate' || p.mediation) return;
      p.mediation = mediationSeconds;
      save();
      return;
    }
    if (p.requester !== null) {
      if (action === 'dismiss') p.strain++;
      if (action !== 'approve' && action !== 'dismiss') return;
      p.requester = null;
    } else if (action !== 'toggle') return;
    const stop = p.active || p.talks || action === 'dismiss';
    p.cooldown = stop ? termSeconds : 0;
    p.talks = stop ? 0 : talksSeconds;
    p.active = p.declined = false;
    save();
  }
  function bookFestival(i) {
    const r = get()[i];
    if (!r?.level || store.conflict || r.residents.length < 2 || r.community.since < 2) return;
    if (!r.community.booked && festivalDue(r)) return;
    r.community.booked = !r.community.booked;
    save();
  }
  function toggleGathering(i) {
    const r = get()[i];
    if (!r?.level || store.conflict) return;
    r.community.pairs = !r.community.pairs;
    save();
  }
  function togglePlanner(i) {
    const r = get()[i];
    if (!r?.level || store.conflict) return;
    r.plan = plannerState(r, { enabled: !r.plan.enabled });
    save();
  }
  function expand(i, key) {
    if (!Object.hasOwn(projects, key)) return 'Unknown project';
    const error = check(i, key);
    if (error) return error;
    const project = projects[key];
    pay(project.cost);
    const r = get()[i];
    r[key] = true;
    reconcileWorkers(get());
    r.plan = plannerState(r, r.plan);
    save(lines[i].name + ' · ' + project.name + ' −' + describe(project.cost));
    return null;
  }
  function send(i, automatic = false) {
    const error = check(i, 'send', automatic);
    if (error) return error;
    const r = get()[i], line = lines[i];
    const cost = { ...line.cost, power: trainCost(r) };
    pay(cost);
    r.stock--;
    r.elapsed = 0;
    save(line.name + ' · Sent ' + describe(cost));
    return null;
  }
  function toggle(i) {
    const r = get()[i];
    if (!r?.level) return;
    r.auto = !r.auto;
    save();
  }
  function setWorkshop(i, open) {
    const r = get()[i];
    if (!r?.workshop || store.conflict) return;
    r.closed = !open;
    reconcileWorkers(get());
    r.plan = plannerState(r, r.plan);
    save();
  }
  function tradeLocal(i, side, expected) {
    const routes = get(), r = routes[i];
    if (!r?.level || !Number.isInteger(i) || !['buy', 'sell'].includes(side)) return 'Invalid regional trade.';
    if (store.conflict) return 'Another tab has a newer save.';
    const quote = marketQuote(routes, i);
    const price = quote[side];
    if (price !== expected) return 'Price changed. Check the new quote.';
    const buying = side === 'buy';
    if (buying && quote.space < 1) return 'No unreserved input space.';
    if (buying && balance().credits < price) return 'Insufficient town credits.';
    if (!buying && r.supply.output < 2) return 'Waiting for two exports.';
    if (buying) r.supply.input++;
    else r.supply.output -= 2;
    balance().credits += buying ? -price : price;
    const item = buying ? 'Bought 1 ' + mills[i].input + ' −' : 'Sold 2 ' + mills[i].output + ' +';
    save(lines[i].name + ' · ' + item + price + ' cr');
    return null;
  }
  function factoryCheck(i, action) {
    const routes = get(), r = routes[i];
    if (store.conflict) return 'Another tab has a newer save.';
    if (!Number.isInteger(i) || !r?.level) return 'Develop this site first.';
    const f = r.factory;
    if (action === 'build') {
      if (f.built) return 'Factory already built.';
      if (Object.entries(factoryCost).some(([key, n]) => balance()[key] < n)) return 'Needs ' + describe(factoryCost);
      return null;
    }
    if (!f.built) return 'Build a factory first.';
    if (action === 'upgrade' || action === 'racks') {
      if (action === 'racks' && !r.warehouse) return 'Build a warehouse in Regional infrastructure.';
      if (action === 'racks' && r.racks) return 'Warehouse already expanded.';
      const cost = action === 'upgrade' ? machinery[f.tier]?.cost : rackCost;
      if (!cost) return 'Fully upgraded.';
      return Object.entries(cost).some(([item, n]) => balance()[item] < n) ? 'Needs ' + describe(cost) : null;
    }
    if (action === 'renew') {
      if (!routes[mills[i].to].level) return 'Develop the destination first.';
      return r.supply.enabled || r.supply.barter ? 'Stop auto-send or barter first.' : null;
    }
    if (action === 'sign' && f.floor) return 'Auto-renew active';
    if (action === 'cancel') return f.remaining ? null : 'No pending order.';
    if (action !== 'sign' || f.remaining || f.cargo) return 'Order unavailable.';
    if (!routes[mills[i].to].level) return 'Develop the destination first.';
    if (r.supply.enabled || r.supply.barter) return 'Stop auto-send or barter first.';
    return null;
  }
  function factoryAction(i, action, expected) {
    const error = factoryCheck(i, action);
    if (error) return error;
    const routes = get(), f = routes[i].factory;
    const name = lines[i].name + ' · ';
    if (action === 'build') {
      pay(factoryCost);
      f.built = true;
      save(name + 'Factory −' + describe(factoryCost));
    } else if (action === 'upgrade') {
      if (expected !== f.tier) return 'Factory level changed.';
      const upgrade = machinery[f.tier];
      pay(upgrade.cost);
      f.tier++;
      reconcileWorkers(routes);
      routes[i].plan = plannerState(routes[i], routes[i].plan);
      save(name + upgrade.name + ' −' + describe(upgrade.cost));
    } else if (action === 'racks') {
      pay(rackCost);
      routes[i].racks = true;
      save(name + 'Warehouse racks −' + describe(rackCost));
    } else if (action === 'renew') {
      if (expected !== 0 && !validFloor(expected)) return 'Invalid minimum price.';
      f.floor = expected;
      save(name + (expected ? 'Auto-renew at ' + expected + ' cr or more' : 'Auto-renew off'));
    } else if (action === 'cancel') {
      cancelOrder(f);
      save(name + 'Cancelled unshipped orders');
    } else {
      if (expected !== contractPrice(routes, i)) return 'Price changed. Check the new quote.';
      f.rate = expected;
      f.remaining = orderSize;
      save(name + orderSize + ' shipments at ' + expected + ' cr each');
    }
    return null;
  }
  function receiveOrder(i, price) {
    balance().credits += price;
    store.economy.record(lines[i].name + ' → ' + lines[mills[i].to].name + ' · Contract +' + price + ' cr');
  }
  function toggleBarter(i) {
    const routes = get();
    if (store.conflict || !Number.isInteger(i) || !routes[i]?.level || !routes[mills[i].to].level) return;
    const s = routes[i].supply;
    if (s.enabled || routes[i].factory.floor || routes[i].factory.remaining) return;
    s.barter = !s.barter;
    save();
  }
  function buildDepot(i) {
    const routes = get();
    if (store.conflict || !Number.isInteger(i) || !routes[i]?.level || !routes[mills[i].to].level) return;
    const s = routes[i].supply, partner = routes[mills[i].to].supply;
    if (!s.barter || s.depot || s.building || s.output < 2 || partner.output < 2) return;
    s.output -= 2;
    partner.output -= 2;
    s.building = depotTime;
    save(lines[i].name + ' → ' + lines[mills[i].to].name + ' · Joint depot · 2 exports each');
  }
  function buildPreparedness(i, expectedLevel) {
    const r = get()[i];
    if (store.conflict || !Number.isInteger(i) || !r?.level || expectedLevel !== r.preparedness.level) return;
    const facility = facilities[expectedLevel];
    if (!facility || fundingGap(facility.cost, balance())) return;
    pay(facility.cost);
    r.preparedness.level++;
    save(lines[i].name + ' · ' + facility.name + ' −' + describe(facility.cost));
  }
  function setResponsePolicy(i, policy) {
    const r = get()[i];
    if (store.conflict || !Number.isInteger(i) || !r?.preparedness.level ||
        typeof policy !== 'string' || !Object.hasOwn(policies, policy)) return;
    r.preparedness.policy = policy;
    save();
  }
  function logDispatch(e, donor) {
    store.economy.record(lines[e.site].name + ' · ' + hazards[e.kind].name + ' · Auto response · 2 kits from ' + lines[donor].name);
  }
  function upgradeCheck(key, i) {
    const routes = get();
    if (store.conflict) return 'Another tab has a newer save.';
    if (key === 'shuttle') {
      if (routes[0].fleet === 1 && routes.some(r => r.journey)) return 'Wait for landing to add arrival pads';
      if (routes[0].fleet >= maxFleet) return 'Fleet complete';
      if (routes.filter(r => r.level).length < 2) return 'Develop two settlements';
    } else if (key === 'terminal' && Number.isInteger(i) && routes[i]?.level) {
      if (routes[i].expanded) return 'Terminal expanded';
    } else return 'Invalid transport upgrade';
    const cost = upgrades[key];
    if (Object.entries(cost).some(([item, n]) => balance()[item] < n)) return 'Needs ' + describe(cost);
    return null;
  }
  function upgradeTransport(key, i) {
    const error = upgradeCheck(key, i);
    if (error) return error;
    const routes = get();
    pay(upgrades[key]);
    if (key === 'shuttle') {
      routes[0].fleet++;
      const service = routes[0].service;
      if (service) service.remaining = Math.min(service.remaining, spacing(routes));
    } else routes[i].expanded = true;
    save((key === 'shuttle' ? 'New passenger shuttle' : lines[i].name + ' terminal') + ' · −' + describe(upgrades[key]));
    return null;
  }
  function passengerCheck(from, to, id) {
    if (store.conflict) return 'Another tab has a newer save.';
    return boardingBlock(get(), from, to, id) ||
      (balance().power < autoReserve + fare ? 'Needs ' + (autoReserve + fare) + ' power including reserves.' : null);
  }
  function boardPassenger(from, to, id) {
    return depart(from, to, [id]);
  }
  function depart(from, to, ids, workers = []) {
    const error = passengerCheck(from, to, ids[0]);
    if (error) return error;
    pay({ power: fare });
    const home = get()[from];
    home.journey = { to, ids, workers, elapsed: 0, host: null, arrived: false, craft: freeShuttle(get()) };
    home.traffic[to].flights++;
    home.traffic[to].boarded += ids.length;
    save(ids.map(id => residentName({ id })).join(', ') + ' · ' + lines[from].name + ' → ' + lines[to].name + ' · −' + fare + ' power');
    return null;
  }
  function toggleService(from, to) {
    const routes = get();
    if (store.conflict) return;
    const service = routes[0].service;
    const pairs = timetable(service);
    if (from === undefined && to === undefined) pairs.length = 0;
    else if (validPair(routes, from, to)) {
      const index = pairs.findIndex(p => sameRoute(p, from, to));
      if (index >= 0) pairs.splice(index, 1);
      else pairs.push({ from, to, slot: 0 });
    } else return;
    routes[0].service = schedule(pairs, service?.remaining ?? spacing(routes));
    save();
  }
  function toggleCommuting(from, to) {
    const service = get()[0].service;
    if (!service || store.conflict) return;
    const pair = [service, ...service.queue].find(p => sameRoute(p, from, to));
    if (!pair) return;
    pair.commute = !pair.commute;
    save();
  }
  function setDispatchPolicy(policy) {
    if (store.conflict || typeof policy !== 'string' || !Object.hasOwn(dispatchPolicies, policy)) return;
    const network = get()[0];
    network.dispatchPolicy = policy;
    if (network.service && policy === 'fixed') {
      for (const pair of [network.service, ...network.service.queue]) pair.wait = 0;
    }
    save();
  }
  function scheduledDeparture(service) {
    const { from, to } = service;
    const routes = get(), stats = routes[from].traffic[to];
    const demand = passengerDemand(routes, service);
    const ids = demand.slice(0, capacity(routes, from, to));
    const requests = service.commute ? jobMatches(routes, from, to).filter(id => demand.includes(id)) : [];
    const workers = requests.filter(id => ids.includes(id));
    const skipped = !ids.length || !!passengerCheck(from, to, ids[0]);
    rotateDepartures(routes, service, skipped);
    if (skipped) {
      stats.skipped++;
      stats.missed += requests.length;
      if (ids.length && trafficBlock(routes, from, to)) stats.blocked++;
      save();
      return;
    }
    stats.missed += requests.length - workers.length;
    stats.overflow += demand.length - ids.length;
    depart(from, to, ids, workers);
  }
  function evacuate(incident) {
    const routes = get(), e = routes[0].emergency;
    if (store.conflict || !incidentActive(e) || incident !== e.incidents || routes[e.site].sheltered) return;
    routes[e.site].sheltered = true;
    save(lines[e.site].name + ' · Residents evacuated to sheltered bays');
  }
  function toggleEmergencies() {
    if (store.conflict) return;
    toggleHazards(get());
    save();
  }
  function dispatchResponse(donor, incident) {
    const routes = get(), e = routes[0].emergency;
    if (store.conflict || !respond(routes, donor, incident)) return;
    save(lines[e.site].name + ' · ' + hazards[e.kind].name + ' · 2 kits from ' + lines[donor].name);
  }
  function toggleSupply(i) {
    const r = get()[i];
    if (!r?.level || store.conflict) return;
    if (r.supply.barter || r.factory.floor || r.factory.remaining) return;
    r.supply.enabled = !r.supply.enabled;
    save();
  }
  let nextCheck = 0;
  function tick(dt) {
    const routes = get(), e = routes[0].emergency;
    while (dt > 0) {
      const sheltered = routes[e.site]?.sheltered ? e.site : -1;
      let step = sheltered < 0 ? dt : Math.min(dt, e.remaining);
      const service = routes[0].service;
      if (service) step = Math.min(step, service.remaining);
      // A new hire affects only the part of a long tick after their arrival.
      if (routes.some(r => r.factory.tier)) {
        for (const r of routes) {
          if (r.level && !r.sheltered) step = Math.min(step, moveInterval - r.time % moveInterval);
        }
      }
      for (const r of routes) {
        for (const job of r.commuters) step = Math.min(step, job.remaining);
      }
      for (const home of routes) {
        if (!home.journey) continue;
        const elapsed = home.journey.elapsed;
        step = Math.min(step, (elapsed < flightTime ? flightTime : roundTrip) - elapsed);
      }
      const changed = advance(step, sheltered);
      const expiring = routes.some(r => r.commuters.some(job => job.remaining <= step + 1e-8));
      if (routes.some(r => r.commuters.length)) reconcileWorkers(routes, step);
      let landed = false;
      // Resolve homecomings before selecting hosts for simultaneous arrivals.
      for (const home of routes) {
        if (home.journey?.elapsed >= flightTime && advancePassenger(routes, home, step)) landed = true;
      }
      for (const home of routes) {
        if (home.journey?.elapsed < flightTime && advancePassenger(routes, home, step)) landed = true;
      }
      if (service) service.remaining -= step;
      // Persist the timetable and passenger movement at the same instant.
      if (service && service.remaining <= 1e-8) scheduledDeparture(nextDeparture(routes));
      else if (changed || landed || expiring) save();
      dt -= step;
    }
  }
  function advance(dt, sheltered = -1) {
    nextCheck -= dt;
    const dispatch = nextCheck <= 0;
    if (dispatch) nextCheck = 1;
    const routes = get();
    let changed = advanceSupply(routes, dt, store.conflict ? null : logDispatch, receiveOrder);
    let newlyEligible;
    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      if (!r.level) continue;
      if (r.stock < r.level) {
        const progress = r.progress + dt / lotSeconds(r, stages[r.level].seconds);
        const produced = Math.floor(progress + 1e-9);
        r.stock = Math.min(r.level, r.stock + produced);
        r.progress = r.stock === r.level ? 0 : Math.max(0, progress - produced);
      }
      // Process arrivals and gatherings in clock order even on long ticks.
      const time = r.time + (i === sheltered ? 0 : dt);
      let arrivalAt = (Math.floor(r.time / moveInterval) + 1) * moveInterval;
      let meetingAt = r.time < gatheringTime ? gatheringTime : gatheringTime + cycle;
      r.time = time % cycle;
      while (Math.min(arrivalAt, meetingAt) <= time) {
        if (meetingAt < arrivalAt) {
          if (gather(r)) changed = true;
          meetingAt += cycle;
          continue;
        }
        arrivalAt += moveInterval;
        const arrival = settle(routes, i, sheltered);
        if (!arrival) continue;
        const source = lines[arrival.from]?.name || 'Frontier';
        changed = true;
        const reunion = arrival.friend ? ' · Joined ' + residentName({ id: arrival.friend }) : '';
        store.economy.record(residentName(arrival.bot) + ' · ' + source + ' → ' + lines[i].name + reunion);
      }
      if (r.elapsed === null) {
        if (dispatch && r.auto) send(i, true);
        continue;
      }
      r.elapsed += dt;
      if (r.elapsed < tripTime - 1e-8) continue;
      // Only time after the qualifying delivery counts toward an upgrade.
      if (r.development.upgrades && r.trips + 1 === stages[r.level + 1].trips) {
        newlyEligible ??= [];
        newlyEligible[i] = Math.max(0, r.elapsed - tripTime);
      }
      // A single save commits the return cargo and clears the paid journey.
      r.elapsed = null;
      r.trips++;
      for (const [key, n] of Object.entries(lines[i].cargo)) balance()[key] += n;
      changed = true;
      store.economy.record(lines[i].name + ' · Received ' + describe(lines[i].cargo));
    }
    // Resolve sites in map order against the live shared balance. Each
    // completion resets its permit before expand persists the transaction.
    if (!store.conflict) {
      for (const [i, r] of routes.entries()) {
        const key = advancePlan(r, balance(), dt);
        if (key) expand(i, key);
        if (r.level && !store.conflict) develop(i, r, dt, newlyEligible?.[i] ?? dt);
      }
    }
    return changed;
  }
  return { get, factoryCheck, factoryAction, setDispatchPolicy, upgradeCheck, upgradeTransport, toggleCommuting, toggleService, passengerCheck, boardPassenger, evacuate, buildPreparedness, setResponsePolicy, toggleEmergencies, dispatchResponse, check, build, expand, approveResolution, togglePact, bookFestival, toggleGathering, toggleUpgrades, toggleWork, togglePlanner, setWorkshop, send, toggle, toggleSupply, toggleBarter, buildDepot, tradeLocal, tick };
}
