import { jobMatches, startAssignments, restoreWorkers } from './commuting.js';
import { incidentActive } from './emergencies.js';
import { introduce, contacts, friendship } from './community.js';
import { capacity, freeShuttle, interval, restoreTransport, trafficBlock } from './transport.js';

export const fare = 3;
export const flightTime = 12;
export const visitTime = 8;
export const returnAt = flightTime + visitTime;
export const roundTrip = returnAt + flightTime;

export function sameRoute(pair, from, to) {
  return (pair.from === from && pair.to === to) || (pair.from === to && pair.to === from);
}

export function timetable(service) {
  if (!service) return [];
  const { from, to, slot, queue, commute, wait } = service;
  return [{ from, to, slot, commute, wait }, ...queue];
}

export function schedule(pairs, remaining = interval) {
  const [next, ...queue] = pairs;
  return next ? { ...next, remaining, queue } : null;
}

function restoreSchedule(routes, service) {
  if (!service || !validPair(routes, service.from, service.to)) return null;
  const pairs = [];
  const queue = Array.isArray(service.queue) ? service.queue.slice(0, 2) : [];
  for (const pair of [service, ...queue]) {
    if (!pair || !validPair(routes, pair.from, pair.to)) continue;
    const { from, to, slot } = pair;
    if (pairs.some(p => sameRoute(p, from, to))) continue;
    const wait = Number.isInteger(pair.wait) && pair.wait >= 0 && pair.wait <= 2 ? pair.wait : 0;
    pairs.push({ from, to, wait, commute: pair.commute === true, slot: Number.isInteger(slot) && slot >= 0 && slot < 12 ? slot : 0 });
  }
  const time = service.remaining;
  return schedule(pairs, Number.isFinite(time) && time > 0 && time <= interval ? time : interval);
}

export function restorePassengers(routes, raw) {
  routes[0].service = restoreSchedule(routes, raw?.[0]?.service);
  restoreWorkers(routes, raw);
  restoreTransport(routes, raw);
  routes.forEach((r, i) => {
    const saved = raw?.[i], j = saved?.journey;
    r.visits = r.level && Number.isSafeInteger(saved?.visits) && saved.visits > 0 ? saved.visits : 0;
    if (!r.level || !Number.isInteger(j?.to) || j.to === i || !routes[j.to]?.level ||
        !Number.isFinite(j.elapsed) ||
        j.elapsed < 0 || j.elapsed >= roundTrip) return;
    if (trafficBlock(routes, i, j.to)) return;
    const seats = capacity(routes, i, j.to);
    const savedIds = Array.isArray(j.ids) ? j.ids : [j.id];
    const ids = [...new Set(savedIds.slice(0, seats))].filter(id => r.residents.some(bot => bot.id === id));
    if (!ids.length) return;
    const host = j.elapsed >= flightTime && routes.some(site => site.residents.some(bot => bot.id === j.host)) &&
      !ids.includes(j.host) ? j.host : null;
    const workers = ids.filter(id => Array.isArray(j.workers) && j.workers.slice(0, seats).includes(id));
    const craft = Number.isInteger(j.craft) && j.craft >= 0 && j.craft < routes[0].fleet &&
      !routes.some(site => site.journey?.craft === j.craft) ? j.craft : freeShuttle(routes);
    const arrived = j.elapsed >= flightTime && (host !== null || j.arrived === true);
    r.journey = { to: j.to, ids, workers, elapsed: j.elapsed, host, craft, arrived };
    // Older saves can contain a paid flight predating traffic counters.
    const stats = r.traffic[j.to];
    if (!stats.flights) {
      stats.flights = 1;
      stats.boarded = ids.length;
      stats.arrived = arrived ? ids.length : 0;
    }
  });
}

function closed(routes, i) {
  const e = routes[0].emergency;
  return routes[i].sheltered || (incidentActive(e) && e.site === i);
}

export function validPair(routes, from, to) {
  return Number.isInteger(from) && Number.isInteger(to) && from !== to && routes[from]?.level && routes[to]?.level;
}

// Residents seek an introduction, then a friendship. Established friends
// return less often as their bond deepens, leaving seats for newcomers.
export function passengerDemand(routes, { from, to, slot, commute }) {
  const round = Math.floor(slot / 2);
  const host = routes[to].government.leader;
  const workers = commute ? jobMatches(routes, from, to).filter(id => !routes[from].journey?.ids.includes(id)) : [];
  const visitors = routes[from].residents
    .filter(bot => !workers.includes(bot.id) && !routes[from].journey?.ids.includes(bot.id))
    .map(({ id }) => {
      const points = contacts(routes, id).find(edge => edge.id === host)?.points ?? 0;
      return { id, points };
    })
    .filter(({ id, points }) => {
      if (points < friendship) return true;
      const frequency = points < 5 ? 2 : 3;
      return points < 99 && (round + id) % frequency === 0;
    })
    .sort((a, b) => a.points - b.points || a.id - b.id)
    .map(bot => bot.id);
  return workers.concat(visitors);
}

export function boardingBlock(routes, from, to, id) {
  if (!validPair(routes, from, to))
    return 'Develop two settlements to open a passenger route.';
  const busy = trafficBlock(routes, from, to);
  if (busy) return busy;
  if (!routes[from].residents.some(bot => bot.id === id)) return 'Choose a local resident.';
  if (closed(routes, from) || closed(routes, to)) return 'Departures paused during regional emergencies.';
  return null;
}

export function travelPhase(j) {
  return j.elapsed < flightTime ? 'Outbound' : j.elapsed >= returnAt ? 'Returning' :
    j.arrived ? 'Visiting' : 'Holding for return';
}

export function advancePassenger(routes, home, dt) {
  const j = home.journey;
  const outbound = j.elapsed < flightTime;
  j.elapsed += dt;
  if (outbound && j.elapsed >= flightTime - 1e-8) {
    j.elapsed = flightTime;
    const requested = j.workers.length;
    if (!closed(routes, j.to)) {
      j.arrived = true;
      const destination = routes[j.to];
      const present = id => !destination.journey?.ids.includes(id);
      const leader = destination.government.leader;
      j.host = present(leader) ? leader : destination.residents.find(bot => present(bot.id))?.id ?? null;
      home.traffic[j.to].arrived += j.ids.length;
      if (j.host) {
        for (const id of j.ids) introduce(home, destination, id);
        home.visits += j.ids.length;
      }
      if (j.workers.length) startAssignments(routes, home, j);
    } else {
      j.workers = [];
    }
    home.traffic[j.to].assigned += j.workers.length;
    home.traffic[j.to].missed += requested - j.workers.length;
    return true;
  }
  if (j.elapsed >= roundTrip - 1e-8) {
    home.journey = null;
    return true;
  }
  return false;
}
