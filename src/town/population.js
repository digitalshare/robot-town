import { relocate, gatheringWeight } from './community.js';

// Residents live exclusively on regional routes. Array order assigns permanent
// berths and gives incumbents first claim on jobs as the district grows.
export const projects = {
  housing: { name: 'Dormitory', cost: { credits: 30, alloy: 3 }, effect: '+2 beds' },
  workshop: { name: 'Workshop', cost: { credits: 40, alloy: 4, goods: 1 }, effect: '+2 jobs' },
};
export const moveInterval = 30;
export const cycle = 60;
export const baseBeds = [0, 1, 3, 5];

export function census(r) {
  const beds = r.level ? baseBeds[r.level] + (r.housing ? 2 : 0) : 0;
  const jobs = r.level ? r.level + Number(r.trips >= 2) + (r.workshop && !r.closed ? 2 : 0) : 0;
  const count = r.residents.length;
  const employed = Math.min(count, jobs);
  return { beds, jobs, count, employed, demand: Math.max(0, jobs - beds),
    openings: Math.min(beds, jobs) - employed, seeking: count - employed };
}

function recruit(routes, origin) {
  const used = new Set(routes.flatMap(r => r.residents.map(bot => bot.id)));
  let id = 1;
  while (used.has(id)) id++;
  return { id, origin };
}

export function restorePopulation(routes, raw) {
  const used = new Set();
  routes.forEach((r, i) => {
    const old = raw?.[i];
    r.residents = [];
    r.housing = !!r.level && old?.housing === true;
    r.workshop = !!r.level && old?.workshop === true;
    r.closed = r.workshop && old.closed === true;
    r.time = r.level && Number.isFinite(old?.time) && old.time >= 0 && old.time < cycle ? old.time : 0;
    if (!Array.isArray(old?.residents)) return;
    for (const bot of old.residents.slice(0, census(r).beds)) {
      if (!Number.isInteger(bot?.id) || bot.id < 1 || bot.id > 999 || used.has(bot.id)) continue;
      used.add(bot.id);
      const origin = Number.isInteger(bot.origin) && routes[bot.origin] ? bot.origin : i;
      r.residents.push({ id: bot.id, origin });
    }
  });
  // Reserve all valid identities before filling legacy or damaged records.
  routes.forEach((r, i) => {
    const target = Array.isArray(raw?.[i]?.residents) ? Number(r.level > 0) : census(r).beds;
    while (r.residents.length < target) r.residents.push(recruit(routes, i));
  });
}

export const civicTarget = 6;

export function satisfaction(r) {
  const { demand, seeking } = census(r);
  const supplied = r.supply.input > 0;
  const missed = Math.min(r.residents.length, r.supply.unserved);
  const penalty = Math.round(25 * missed / Math.max(1, r.residents.length));
  const support = 3 * r.community.households.length;
  return Math.min(100, 40 + support - penalty + (supplied ? 25 : 0) + (demand ? 0 : 10) +
    (seeking ? 0 : 15) + (r.supply.batches >= civicTarget ? 10 : 0));
}

export function settle(routes, i) {
  const r = routes[i];
  if (!census(r).openings) return;
  // Unemployed workers move first. A developed, well-supplied site can
  // also attract a worker from a stalled mill without taking its last operator.
  const source = routes.find(other => census(other).seeking) ??
    routes.find(other => other.residents.length > 1 && (!other.supply.input || other.supply.unserved) &&
      r.supply.input && satisfaction(r) >= satisfaction(other) + 30);
  const bot = source ? source.residents.pop() : recruit(routes, i);
  if (source) relocate(source, r, bot.id);
  r.residents.push(bot);
  return { bot, from: routes.indexOf(source) };
}

export function residentName(bot) {
  return 'WR-' + String(bot.id).padStart(2, '0');
}

// Each bot follows a staggered loop between its berth, shift and the concourse.
// Both the platform and interior use this same saved simulation clock.
export function routine(r, slot) {
  const weight = gatheringWeight(r);
  const task = shift(r, slot);
  if (!weight) return task;
  if (weight === 1) return { room: 'commons', action: r.community.pairs ? 'Pair chats' : 'Open house', position: .5 };
  return { room: 'platform', action: r.time < 46 ? 'To gathering' : 'Returning',
    position: task.position * (1 - weight) + .5 * weight };
}

function shift(r, slot) {
  const t = (r.time + r.residents[slot].id * 13) % cycle;
  const employed = slot < census(r).jobs;
  if (t < 15) return { room: 'home', action: 'Charging', position: 0 };
  if (t < 19 || (employed && t < 23)) {
    return { room: 'platform', action: employed ? 'To work' : 'To job board', position: (t - 15) / 8 };
  }
  if (t < 45) return employed ? { room: 'work', action: 'On shift', position: 1 } :
    { room: 'commons', action: 'Seeking work', position: .5 };
  if (employed && t < 49) return { room: 'platform', action: 'Returning', position: 1 - (t - 45) / 8 };
  if (t < 56) return { room: 'commons', action: 'Socializing', position: .5 };
  return { room: 'platform', action: 'Returning', position: (60 - t) / 8 };
}

export function lotSeconds(r, base) {
  // The first operator maintains the original Phase 14 production rate.
  const civicBonus = r.supply.batches >= civicTarget ? .15 : 0;
  return base / (1 + civicBonus + .1 * Math.max(0, census(r).employed - 1));
}
