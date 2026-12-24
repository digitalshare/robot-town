import { jobMatches } from './commuting.js';
import { boardingBlock, passengerDemand, schedule, timetable } from './passengers.js';
import { capacity, spacing } from './transport.js';

// Preview and dispatch use the same live selection. Never reorder the saved
// timetable while rendering, and use its order to break all ties.
export function nextDeparture(routes) {
  const { service, dispatchPolicy } = routes[0];
  if (!service || dispatchPolicy === 'fixed' || !service.queue.length) return service;
  const pairs = timetable(service);
  const choices = [];
  for (const [index, pair] of pairs.entries()) {
    const { from, to, commute } = pair;
    const demand = passengerDemand(routes, pair);
    if (!demand.length || boardingBlock(routes, from, to, demand[0])) continue;
    const riders = Math.min(demand.length, capacity(routes, from, to));
    const workers = dispatchPolicy === 'work' && commute ? jobMatches(routes, from, to).slice(0, riders) : [];
    const renewals = routes[from].commuters.filter(j => j.to === to && workers.includes(j.id)).length;
    choices.push({ index, urgent: pair.wait >= 2, renewals, workers: workers.length, riders, demand: demand.length });
  }
  choices.sort((a, b) => b.urgent - a.urgent || (a.urgent ? a.index - b.index :
    b.renewals - a.renewals || b.workers - a.workers || b.riders - a.riders || b.demand - a.demand));
  const index = choices[0]?.index;
  if (!index) return service;
  const [chosen] = pairs.splice(index, 1);
  return schedule([chosen, ...pairs], service.remaining);
}

function reverse({ from, to, commute, slot }) {
  return { from: to, to: from, commute, slot: (slot + 1) % 12, wait: 0 };
}

export function rotateDepartures(routes, selected, skipped) {
  const network = routes[0];
  const queue = selected.queue.map(pair => {
    if (network.dispatchPolicy === 'fixed') return pair;
    const wait = Math.min(2, (pair.wait || 0) + 1);
    // Social demand depends on the direction's slot. Advance an idle direction
    // after two passes so it cannot stay empty forever.
    if (wait === 2 && !routes[pair.from].journey && !passengerDemand(routes, pair).length) {
      return reverse(pair);
    }
    return { ...pair, wait };
  });
  if (!skipped && selected !== network.service) {
    network.trafficSwitches++;
  }
  network.service = schedule([...queue, reverse(selected)], spacing(routes));
}
