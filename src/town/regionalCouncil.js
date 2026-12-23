import { personality } from './community.js';
import { surplus, trust } from './diplomacy.js';
import { census, projects } from './population.js';
import { recommendation, regionalPlan, works } from './planning.js';

export const sessionTime = 60;
const same = (a, b) => a.key === b.key && a.i === b.i && a.j === b.j;

// The first route stores the shared clock even when that site isn't settled.
export function restoreCouncil(routes, raw) {
  const remaining = raw?.remaining;
  const round = Number.isSafeInteger(raw?.round) && raw.round > 0 ? raw.round : 0;
  const votes = [];
  if (round && Array.isArray(raw.votes)) {
    for (const v of raw.votes.slice(0, routes.length)) {
      if (!Number.isInteger(v?.site) || !routes[v.site]?.level || votes.some(b => b.site === v.site) ||
          !Number.isSafeInteger(v.leader) || v.leader <= 0) continue;
      const { site, leader, key, i, j } = v;
      if (key === null) votes.push({ site, leader, key });
      else if (Number.isInteger(i) && routes[i]?.level && typeof key === 'string') {
        if (key === 'relief' && Number.isInteger(j) && j !== i && routes[j]?.level)
          votes.push({ site, leader, key, i, j });
        else if (Object.hasOwn(projects, key) || Object.hasOwn(works, key))
          votes.push({ site, leader, key, i });
      }
    }
  }
  const valid = votes.length >= 2 && votes.length === raw.votes.length;
  return {
    remaining: Number.isFinite(remaining) && remaining > 0 && remaining <= sessionTime ? remaining : sessionTime,
    round: valid ? round : 0, votes: valid ? votes : [], approved: valid && raw.approved === true,
  };
}

function agenda(routes) {
  const items = [];
  for (const [i, r] of routes.entries()) {
    if (!r.level) continue;
    const key = recommendation(r).key;
    if (key && !r.plan.enabled) {
      const { seeking, demand } = census(r);
      items.push({ key, i, score: 4 + 4 * (seeking + demand) });
    }
    for (const [other, p] of Object.entries(r.pacts)) {
      if (p.requester === null) continue;
      const target = p.requester, donor = target === i ? Number(other) : i;
      const missed = routes[target].supply.unserved;
      if (missed && surplus(routes[donor])) items.push({
        key: 'relief', i: target, j: donor, score: 30 + missed * 4 + trust(p),
      });
    }
  }
  for (const { i, key, score } of regionalPlan(routes)) {
    if (score && !routes[i].development.project) items.push({ i, key, score });
  }
  return items;
}

function preference(item, site, trait) {
  const local = item.i === site ? 2 : 0;
  const favored = trait === 'Host' ? 'housing' : trait === 'Loyal' ? 'warehouse' : 'substation';
  return item.score + local + Number(item.key === favored);
}

export function advanceCouncil(routes, dt) {
  const c = routes[0].council;
  c.remaining -= dt;
  if (c.remaining > 1e-8) return false;
  const members = routes.flatMap((r, site) => r.level ? [{ site, leader: r.government.leader }] : []);
  const items = agenda(routes);
  c.remaining = sessionTime;
  c.round++;
  c.approved = false;
  c.votes = members.map(({ site, leader }) => {
    const trait = personality(leader).name;
    const best = items.reduce((a, b) => !a || preference(b, site, trait) > preference(a, site, trait) ? b : a, null);
    if (!best) return { site, leader, key: null };
    const { key, i, j } = best;
    return key === 'relief' ? { site, leader, key, i, j } : { site, leader, key, i };
  });
  return true;
}

export function resolution(routes) {
  const { votes } = routes[0].council;
  for (const motion of votes) {
    if (!motion.key) continue;
    const support = votes.filter(v => same(motion, v)).length;
    if (support > votes.length / 2) {
      return { motion, support, current: agenda(routes).some(item => same(item, motion)) };
    }
  }
  return null;
}
