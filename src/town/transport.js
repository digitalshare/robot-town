export const dispatchPolicies = {
  fixed: 'Fixed rotation',
  demand: 'Passenger demand',
  work: 'Commuter reliability',
};
export const maxFleet = 3;
export const seats = 3;
export const expandedSeats = 5;
export const interval = 60;
export const upgrades = {
  shuttle: { credits: 60, alloy: 6, goods: 2 },
  terminal: { credits: 30, alloy: 3 },
};

export const capacity = (routes, from, to) =>
  routes[from].expanded && routes[to].expanded ? expandedSeats : seats;
export const spacing = routes => interval / routes[0].fleet;

export function freeShuttle(routes) {
  for (let n = 0; n < routes[0].fleet; n++) {
    if (!routes.some(r => r.journey?.craft === n)) return n;
  }
  return -1;
}

// One departure pad per home and a separate arrivals pad for larger fleets.
export function trafficBlock(routes, from, to) {
  if (freeShuttle(routes) < 0) return 'All shuttles busy';
  if (routes[from].journey) return 'Departure gate busy';
  if (routes.some(r => r.journey?.to === to)) return 'Arrival gate busy';
  return null;
}

export function restoreTransport(routes, raw) {
  const policy = raw?.[0]?.dispatchPolicy;
  routes[0].dispatchPolicy = typeof policy === 'string' && Object.hasOwn(dispatchPolicies, policy) ? policy : 'fixed';
  const switches = raw?.[0]?.trafficSwitches;
  routes[0].trafficSwitches = Number.isSafeInteger(switches) && switches > 0 ? switches : 0;
  const fleet = raw?.[0]?.fleet;
  routes[0].fleet = Number.isInteger(fleet) && fleet >= 1 && fleet <= maxFleet ? fleet : 1;
  routes.forEach((r, i) => {
    r.expanded = !!r.level && raw?.[i]?.expanded === true;
    r.traffic = routes.map((_, to) => {
      const entry = raw?.[i]?.traffic?.[to];
      const stats = { flights: 0, boarded: 0, arrived: 0, overflow: 0, skipped: 0, blocked: 0, assigned: 0, missed: 0 };
      for (const key of Object.keys(stats)) {
        if (Number.isSafeInteger(entry?.[key]) && entry[key] > 0) stats[key] = entry[key];
      }
      return stats;
    });
    r.journey = null;
  });
}
