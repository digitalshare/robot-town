import { census } from './population.js';

// Two departures on a single route bring the shuttle back in the same direction.
export const assignmentTime = 120;

// Home owns the paid assignments. Rebuild workplace counts from those records,
// giving local jobs and beds priority over every cross-settlement match.
export function reconcileWorkers(routes, dt = 0) {
  for (const r of routes) r.incoming = 0;
  for (const home of routes) {
    const jobs = census(home).jobs;
    const seen = new Set();
    home.commuters = home.commuters.filter(job => {
      const site = routes[job.to];
      job.remaining -= dt;
      if (job.remaining <= 1e-8 || !site?.level || site === home ||
          home.residents.findIndex(bot => bot.id === job.id) < jobs ||
          seen.has(job.id) || !census(site).demand) return false;
      seen.add(job.id);
      site.incoming++;
      return true;
    });
  }
}

export function restoreWorkers(routes, raw) {
  routes.forEach((home, i) => {
    const saved = raw?.[i]?.commuters;
    home.commuters = Array.isArray(saved) ? saved.slice(0, home.residents.length)
      .filter(j => Number.isInteger(j?.to) && Number.isFinite(j.remaining) &&
        j.remaining > 0 && j.remaining <= assignmentTime)
      .map(({ id, to, remaining }) => ({ id, to, remaining })) : [];
  });
  reconcileWorkers(routes);
}

export function jobMatches(routes, from, to) {
  const home = routes[from];
  const renewals = home.commuters.filter(job => job.to === to).map(job => job.id);
  const free = home.residents.slice(census(home).jobs)
    .filter(bot => !home.commuters.some(job => job.id === bot.id));
  return renewals.concat(free.slice(0, census(routes[to]).demand).map(bot => bot.id));
}

export function startAssignments(routes, home, trip) {
  const matches = jobMatches(routes, routes.indexOf(home), trip.to);
  trip.workers = matches.filter(id => trip.workers.includes(id));
  for (const id of trip.workers) {
    const job = home.commuters.find(j => j.id === id);
    if (job) job.remaining = assignmentTime;
    else home.commuters.push({ id, to: trip.to, remaining: assignmentTime });
  }
  reconcileWorkers(routes);
}
