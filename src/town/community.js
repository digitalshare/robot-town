// Each relationship is stored once, at the home of the lower resident ID.
// A household is local, while friendships can span the whole rail network.
export const gatheringTime = 46;
export const friendship = 2;
export const household = 4;
export const civicTarget = 6;

// Traits follow stable IDs, including residents in pre-trait saves.
const traits = [
  { name: 'Adventurous', threshold: 2, effect: 'Moves to join friends at 2 points.' },
  { name: 'Host', threshold: 4, effect: 'Adds a point to each festival connection.' },
  { name: 'Loyal', threshold: 6, effect: 'Gains an extra point in chats with a housemate.' },
];
export const personality = id => traits[id % traits.length];

export function festivalDue(r) {
  return r.community.booked || (r.community.since >= 3 && r.supply.batches >= civicTarget);
}

export function festivalActive(r) {
  if (!gatheringWeight(r)) return false;
  if (r.time < gatheringTime) return festivalDue(r);
  return r.community.festivals > 0 && r.community.since === 0;
}

export const kitDemand = r => r.residents.length - r.community.households.length;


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
    c.festivals = Number.isSafeInteger(old?.festivals) ? Math.max(0, Math.min(old.festivals, c.meetings)) : 0;
    c.since = Number.isInteger(old?.since) && old.since >= 0 && old.since <= 3 ?
      Math.min(old.since, c.meetings) : Math.min(3, c.meetings);
    c.booked = old?.booked === true && c.since >= 2;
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

// Store a cross-site introduction with the lower ID, just like local bonds.
export function introduce(home, destination, id) {
  const { host } = home.journey;
  const a = Math.min(id, host), b = Math.max(id, host);
  const c = (a === id ? home : destination).community;
  const edge = bond(c, a, b);
  if (edge) edge.points = Math.min(99, edge.points + 1);
  else c.bonds.push({ a, b, points: 1 });
}

export function gather(r) {
  if (r.sheltered) return false;
  const c = r.community;
  const ids = r.residents.map(bot => bot.id).filter(id => !r.journey?.ids.includes(id)).sort((a, b) => a - b);
  if (ids.length < 2) return false;
  const festival = festivalDue(r);
  const chats = c.pairs && !festival;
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
  for (const { a, b, together } of candidates) {
    if (chats && (paired.has(a) || paired.has(b))) continue;
    paired.add(a);
    paired.add(b);
    const bonus = festival ? 'Host' : chats && together ? 'Loyal' : null;
    const extra = [a, b].some(id => personality(id).name === bonus);
    connect(a, b, (chats || festival ? 2 : 1) + Number(extra));
  }
  // An odd guest joins a different conversation each round.
  if (paired.size < ids.length) {
    const guest = ids.find(id => !paired.has(id));
    const neighbor = [...paired][c.meetings % paired.size];
    connect(Math.min(guest, neighbor), Math.max(guest, neighbor), 1);
  }
  if (festival) {
    c.booked = false;
    c.since = 0;
    c.festivals = Math.min(1e8, c.festivals + 1);
  } else c.since = Math.min(3, c.since + 1);
  c.meetings = Math.min(1e8, c.meetings + 1);
  return true;
}

// Blend the individual work routes into a meeting around the commons.
export function gatheringWeight(r) {
  if (r.sheltered) return 0;
  if (r.residents.length - (r.journey?.ids.length ?? 0) < 2) return 0;
  const distance = Math.abs(r.time - gatheringTime);
  return Math.max(0, Math.min(1, (10 - distance) / 4));
}
