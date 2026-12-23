// Each relationship is stored once, at the home of the lower resident ID.
// A household is local, while friendships can span the whole rail network.
export const gatheringTime = 46;
export const friendship = 2;
export const household = 4;

export function restoreCommunities(routes, raw) {
  const ids = new Set(routes.flatMap(r => r.residents.map(bot => bot.id)));
  routes.forEach((r, i) => {
    const old = raw?.[i]?.community;
    const local = new Set(r.residents.map(bot => bot.id));
    const c = r.community = {
      pairs: !!r.level && old?.pairs === true,
      meetings: r.level && Number.isSafeInteger(old?.meetings) ? Math.max(0, Math.min(old.meetings, 1e8)) : 0,
      bonds: [], households: [],
    };
    if (!r.level) return;
    if (Array.isArray(old?.bonds)) {
      for (const edge of old.bonds.slice(0, ids.size * local.size)) {
        if (!local.has(edge?.a) || !ids.has(edge.b) || edge.a >= edge.b ||
            !Number.isInteger(edge.points) || edge.points < 1 || bond(c, edge.a, edge.b)) continue;
        c.bonds.push({ a: edge.a, b: edge.b, points: Math.min(99, edge.points) });
      }
    }
    if (Array.isArray(old?.households)) {
      for (const pair of old.households.slice(0, local.size)) {
        if (!Array.isArray(pair)) continue;
        const [a, b] = pair;
        if (!local.has(a) || !local.has(b) || a >= b || mate(c, a) || mate(c, b)) continue;
        if (bond(c, a, b)?.points >= household) c.households.push([a, b]);
      }
    }
  });
}

function bond(c, a, b) {
  return c.bonds.find(edge => edge.a === a && edge.b === b);
}

export function mate(c, id) {
  return c.households.find(pair => pair.includes(id))?.find(other => other !== id);
}

export function relocate(source, destination, id) {
  const c = source.community;
  destination.community.bonds.push(...c.bonds.filter(edge => edge.a === id));
  c.bonds = c.bonds.filter(edge => edge.a !== id);
  c.households = c.households.filter(pair => !pair.includes(id));
}

export function contacts(routes, id) {
  return routes.flatMap(r => r.community.bonds)
    .filter(edge => edge.a === id || edge.b === id)
    .map(edge => ({ id: edge.a === id ? edge.b : edge.a, points: edge.points }))
    .sort((x, y) => y.points - x.points || x.id - y.id);
}

export function gather(r) {
  if (r.residents.length < 2) return false;
  const c = r.community;
  const ids = r.residents.map(bot => bot.id).sort((a, b) => a - b);
  const candidates = [];
  for (const a of ids) {
    for (const b of ids) {
      if (a >= b) continue;
      const points = bond(c, a, b)?.points || 0;
      candidates.push({ a, b, points, together: mate(c, a) === b });
    }
  }
  // Keep established households together. Give unpaired neighbors with
  // the strongest connection first choice, with stable ID tie breaks.
  candidates.sort((x, y) => Number(y.together) - Number(x.together) || y.points - x.points);
  const paired = new Set();
  function connect(a, b, gain) {
    let edge = bond(c, a, b);
    if (!edge) {
      edge = { a, b, points: 0 };
      c.bonds.push(edge);
    }
    edge.points = Math.min(99, edge.points + gain);
    if (edge.points >= household && !mate(c, a) && !mate(c, b)) c.households.push([a, b]);
  }
  for (const { a, b } of candidates) {
    if (c.pairs && (paired.has(a) || paired.has(b))) continue;
    paired.add(a);
    paired.add(b);
    connect(a, b, c.pairs ? 2 : 1);
  }
  // An odd guest joins a different conversation each round.
  if (paired.size < ids.length) {
    const guest = ids.find(id => !paired.has(id));
    const neighbor = [...paired][c.meetings % paired.size];
    connect(Math.min(guest, neighbor), Math.max(guest, neighbor), 1);
  }
  c.meetings = Math.min(1e8, c.meetings + 1);
  return true;
}

// Blend the individual work routes into a meeting around the commons.
export function gatheringWeight(r) {
  if (r.residents.length < 2) return 0;
  const distance = Math.abs(r.time - gatheringTime);
  return Math.max(0, Math.min(1, (10 - distance) / 4));
}
