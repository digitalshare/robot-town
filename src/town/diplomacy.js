import { contacts, friendship, kitDemand, personality } from './community.js';

export const termSeconds = 180;
export const talksSeconds = 15;
const count = (n, max) => Number.isInteger(n) && n >= 0 ? Math.min(n, max) : 0;

export function elect(r) {
  const ids = r.residents.map(bot => bot.id);
  if (!ids.length) return;
  const tally = new Map(ids.map(id => [id, 0]));
  for (const id of ids) {
    const friend = contacts([r], id).find(tie => tie.points >= friendship && tally.has(tie.id));
    const vote = friend?.id ?? id;
    tally.set(vote, tally.get(vote) + 1);
  }
  const [leader, votes] = [...tally].sort(([a, x], [b, y]) => y - x || a - b)[0];
  r.government = { leader, votes, turnout: ids.length, term: Math.min(1e8, r.government.term + 1), remaining: termSeconds };
}

// Store each bilateral agreement once, on the lower indexed route.
export function restoreDiplomacy(routes, raw) {
  routes.forEach((r, i) => {
    const g = raw?.[i]?.government;
    r.government = { leader: null, votes: 0, turnout: 0, term: 0, remaining: 0 };
    if (r.level) {
      r.government.term = count(g?.term, 1e8);
      if (r.residents.some(bot => bot.id === g?.leader) && r.government.term &&
          Number.isFinite(g.remaining) && g.remaining > 0 && g.remaining <= termSeconds &&
          count(g.turnout, 7) === g.turnout && count(g.votes, 7) === g.votes && g.votes > 0 && g.votes <= g.turnout) {
        Object.assign(r.government, { leader: g.leader, votes: g.votes, turnout: g.turnout, remaining: g.remaining });
      } else elect(r);
    }
    r.pacts = {};
    for (let j = i + 1; j < routes.length; j++) {
      const p = r.level && routes[j].level ? raw?.[i]?.pacts?.[j] : null;
      const talks = Number.isFinite(p?.talks) && p.talks > 0 && p.talks <= talksSeconds ? p.talks : 0;
      const cooldown = Number.isFinite(p?.cooldown) && p.cooldown > 0 && p.cooldown <= termSeconds ? p.cooldown : 0;
      const requester = !talks && !p?.active && !cooldown && (p?.requester === i || p?.requester === j) &&
        routes[p.requester].supply.unserved ? p.requester : null;
      r.pacts[j] = { active: !talks && p?.active === true, talks, declined: !talks && !p?.active && p?.declined === true,
        requester, cooldown, sent: count(p?.sent, 1e8), received: count(p?.received, 1e8) };
    }
  });
}

export function pact(routes, i, j) {
  return routes[Math.min(i, j)].pacts[Math.max(i, j)];
}

export function surplus(r) {
  const buffer = personality(r.government.leader).name === 'Loyal' ? 1 : 0;
  return Math.max(0, r.supply.kits - kitDemand(r) - buffer);
}

export function willing(routes, i, j) {
  const a = routes[i], b = routes[j];
  const p = pact(routes, i, j);
  if (p.sent || p.received || surplus(a) || surplus(b)) return true;
  const neighbors = new Set(b.residents.map(bot => bot.id));
  return a.residents.some(bot => contacts(routes, bot.id).some(tie =>
    tie.points >= friendship && neighbors.has(tie.id)));
}

// Supply steps end at the first election, negotiation or service boundary.
export function advanceDiplomacy(routes, dt) {
  let changed = false;
  for (const [i, r] of routes.entries()) {
    if (!r.level) continue;
    const remaining = r.government.remaining - dt;
    if (remaining <= 1e-8) {
      elect(r);
      changed = true;
    } else r.government.remaining = remaining;
    for (let j = i + 1; j < routes.length; j++) {
      const p = r.pacts[j];
      p.cooldown = Math.max(0, p.cooldown - dt);
      if (!p.talks) continue;
      p.talks -= dt;
      if (p.talks > 1e-8) continue;
      p.talks = 0;
      p.active = willing(routes, i, j);
      p.declined = !p.active;
      changed = true;
    }
  }
  return changed;
}

// Trust follows delivered kits, including transfers recorded by older saves.
export function trust(p) {
  return Math.min(3, p.sent + p.received);
}

// Review only after all service and transfers at this instant have settled.
export function reviewProposals(routes, shortages) {
  for (const [i, r] of routes.entries()) {
    for (const [key, p] of Object.entries(r.pacts)) {
      if (p.requester === null) continue;
      const donor = p.requester === i ? Number(key) : i;
      if (!routes[p.requester].supply.unserved || !surplus(routes[donor])) p.requester = null;
    }
  }
  for (const { i } of shortages) {
    if (!routes[i].supply.unserved) continue;
    const partners = routes.map((r, j) => ({ r, j })).filter(({ r, j }) => j !== i && r.level)
      .map(({ r, j }) => ({ p: pact(routes, i, j), spare: surplus(r) }));
    if (partners.some(({ p }) => p.requester === i || p.talks)) continue;
    const choices = partners.filter(({ p, spare }) => spare && !p.active && !p.cooldown && p.requester === null);
    choices.sort((a, b) => trust(b.p) - trust(a.p) || b.spare - a.spare);
    if (choices.length) {
      choices[0].p.requester = i;
      choices[0].p.declined = false;
    }
  }
}

// Local upkeep gets first claim. Each donor protects the following service
// cycle too. Established partners can send a second kit per emergency.
export function requestAid(routes, i, shortage) {
  for (const [j, donor] of routes.entries()) {
    if (j === i || !donor.level) continue;
    const p = pact(routes, i, j);
    if (!p.active) continue;
    const limit = trust(p) === 3 ? 2 : 1;
    const amount = Math.min(shortage, surplus(donor), limit);
    if (!amount) continue;
    donor.supply.kits -= amount;
    const key = j < i ? 'sent' : 'received';
    p[key] = Math.min(1e8, p[key] + amount);
    shortage -= amount;
    if (!shortage) break;
  }
  return shortage;
}
