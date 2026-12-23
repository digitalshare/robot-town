import { incidentActive } from './emergencies.js';
import { introduce } from './community.js';

export const fare = 3;
export const flightTime = 12;
export const visitTime = 8;
export const returnAt = flightTime + visitTime;
export const roundTrip = returnAt + flightTime;

// Only one shuttle serves the region. Keep the passenger on the home
// census so their berth and employment stay reserved throughout the trip.
export function restorePassengers(routes, raw) {
  let busy = false;
  routes.forEach((r, i) => {
    const saved = raw?.[i], j = saved?.journey;
    r.visits = r.level && Number.isSafeInteger(saved?.visits) && saved.visits > 0 ? saved.visits : 0;
    r.journey = null;
    if (busy || !r.level || !Number.isInteger(j?.to) || j.to === i || !routes[j.to]?.level ||
        !r.residents.some(bot => bot.id === j.id) || !Number.isFinite(j.elapsed) ||
        j.elapsed < 0 || j.elapsed >= roundTrip) return;
    const host = j.elapsed >= flightTime && routes.some(site => site.residents.some(bot => bot.id === j.host)) &&
      j.host !== j.id ? j.host : null;
    r.journey = { to: j.to, id: j.id, elapsed: j.elapsed, host };
    busy = true;
  });
}

function closed(routes, i) {
  const e = routes[0].emergency;
  return routes[i].sheltered || (incidentActive(e) && e.site === i);
}

export function boardingBlock(routes, from, to, id) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to || !routes[from]?.level || !routes[to]?.level)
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
      introduce(home, destination);
      home.visits++;
    }
    return true;
  }
  if (j.elapsed >= roundTrip - 1e-8) {
    home.journey = null;
    return true;
  }
  return false;
}
