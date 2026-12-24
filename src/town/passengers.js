import { jobMatches, startAssignments, restoreWorkers } from './commuting.js';
import { incidentActive } from './emergencies.js';
import { introduce, contacts, friendship } from './community.js';

export const seats = 3;
export const interval = 60;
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
  const { from, to, slot, queue, commute } = service;
  return [{ from, to, slot, commute }, ...queue];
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
    pairs.push({ from, to, commute: pair.commute === true, slot: Number.isInteger(slot) && slot >= 0 && slot < 12 ? slot : 0 });
  }
  const time = service.remaining;
  return schedule(pairs, Number.isFinite(time) && time > 0 && time <= interval ? time : interval);
}

export function restorePassengers(routes, raw) {
  routes[0].service = restoreSchedule(routes, raw?.[0]?.service);
  restoreWorkers(routes, raw);
  let busy = false;
  routes.forEach((r, i) => {
    const saved = raw?.[i], j = saved?.journey;
    r.visits = r.level && Number.isSafeInteger(saved?.visits) && saved.visits > 0 ? saved.visits : 0;
    r.journey = null;
    if (busy || !r.level || !Number.isInteger(j?.to) || j.to === i || !routes[j.to]?.level ||
        !Number.isFinite(j.elapsed) ||
        j.elapsed < 0 || j.elapsed >= roundTrip) return;
    const savedIds = Array.isArray(j.ids) ? j.ids : [j.id];
    const ids = [...new Set(savedIds.slice(0, seats))].filter(id => r.residents.some(bot => bot.id === id));
    if (!ids.length) return;
    const host = j.elapsed >= flightTime && routes.some(site => site.residents.some(bot => bot.id === j.host)) &&
      !ids.includes(j.host) ? j.host : null;
    const workers = ids.filter(id => Array.isArray(j.workers) && j.workers.slice(0, seats).includes(id));
    r.journey = { to: j.to, ids, workers, elapsed: j.elapsed, host };
    busy = true;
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
  if (routes.some(r => r.journey)) return 'Shuttle busy';
  if (!routes[from].residents.some(bot => bot.id === id)) return 'Choose a local resident.';
  if (closed(routes, from) || closed(routes, to)) return 'Departures paused during regional emergencies.';
  return null;
}

export function travelPhase(j) {
  return j.elapsed < flightTime ? 'Outbound' : j.elapsed >= returnAt ? 'Returning' :
    j.host ? 'Visiting' : 'Holding for return';
}

export function advancePassenger(routes, home, dt) {
  const j = home.journey;
  const outbound = j.elapsed < flightTime;
  j.elapsed += dt;
  if (outbound && j.elapsed >= flightTime - 1e-8) {
    j.elapsed = flightTime;
    if (!closed(routes, j.to)) {
      const destination = routes[j.to];
      j.host = destination.government.leader;
      for (const id of j.ids) introduce(home, destination, id);
      home.visits += j.ids.length;
      if (j.workers.length) startAssignments(routes, home, j);
    } else {
      j.workers = [];
    }
    return true;
  }
  if (j.elapsed >= roundTrip - 1e-8) {
    home.journey = null;
    return true;
  }
  return false;
}
