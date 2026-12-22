export const policies = {
  repair: { name: 'Maintenance', effect: 'Joint repairs take 4 seconds instead of 5.' },
  pickup: { name: 'Manufacturing', effect: 'Assembly takes 10 seconds instead of 12.' },
  survey: { name: 'Exploration', effect: 'Survey cooldown drops from 40 to 25 seconds.' },
};
export const events = {
  reserve: { name: 'Emergency grid support', effect: '+0.8 power per second' },
  salvage: { name: 'Salvage drive', effect: 'Double alloy recovery' },
  fair: { name: 'Trade fair', effect: '+4 credits per delivery' },
};
const choices = Object.keys(policies);
const clamp = (n, max, fallback = 0) => Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : fallback;
const votes = n => Math.floor(clamp(n, 160));

export function councilState(raw) {
  const candidates = [];
  for (const c of Array.isArray(raw?.candidates) ? raw.candidates.slice(0, 3) : []) {
    if (typeof c?.id === 'string' && !candidates.some(other => other.id === c.id)) {
      candidates.push({ id: c.id, votes: votes(c.votes) });
    }
  }
  return {
    term: Math.floor(clamp(raw?.term, 1e9)), candidates,
    electionIn: clamp(raw?.electionIn, 180), ballotIn: clamp(raw?.ballotIn, 60),
    policy: choices.includes(raw?.policy) ? raw.policy : null,
    tally: Object.fromEntries(choices.map(k => [k, votes(raw?.tally?.[k])])),
    event: Object.hasOwn(events, raw?.event) ? raw.event : null,
    remaining: clamp(raw?.remaining, 30), eventIn: clamp(raw?.eventIn, 90, 20),
    previous: Object.hasOwn(events, raw?.previous) ? raw.previous : null,
  };
}

export function createCouncil(bots, society, economy) {
  let state = councilState();
  const leader = () => bots.get(state.candidates[0]?.id);
  const experience = b => b.profile.jobs + 3 * b.profile.goal.achievements;

  function elect() {
    // Each occupation nominates its most experienced member. Every robot gets one vote.
    const nominations = new Map();
    for (const b of bots.values()) {
      const incumbent = nominations.get(b.profile.role);
      if (!incumbent || experience(b) > experience(incumbent)) nominations.set(b.profile.role, b);
    }
    const candidates = [...nominations.values()].map(b => ({ id: b.entity.id, votes: 0 }));
    for (const voter of bots.values()) {
      let best, high = -Infinity;
      for (const candidate of candidates) {
        const b = bots.get(candidate.id);
        const score = society.affinity(voter.entity.id, candidate.id) +
          (voter.profile.goal.kind === b.profile.goal.kind ? 5 : 0) +
          (voter.profile.shift === b.profile.shift ? 2 : 0) +
          (voter.profile.trait === b.profile.trait ? 3 : 0) + Math.min(4, experience(b) / 5);
        if (score > high) { high = score; best = candidate; }
      }
      best.votes++;
    }
    state.candidates = candidates.sort((a, b) => b.votes - a.votes ||
      experience(bots.get(b.id)) - experience(bots.get(a.id)) || a.id.localeCompare(b.id));
    state.term++;
    state.electionIn = 180;
    state.ballotIn = 0;
  }

  function vote(fault) {
    const tally = { repair: 0, pickup: 0, survey: 0 };
    const s = economy.balance();
    const need = fault ? 'repair' : s.power < 50 || s.alloy < 8 ? 'survey' : !s.crates ? 'pickup' : null;
    const agenda = leader().profile.goal.kind;
    for (const b of bots.values()) {
      const p = b.profile;
      // Methodical voters heed shortages. Shift colleagues back the leader's agenda.
      const choice = need && p.trait === 'Methodical' ? need :
        p.shift === leader().profile.shift ? agenda : p.goal.kind;
      tally[choice]++;
    }
    state.tally = tally;
    state.policy = choices.reduce((a, b) => tally[b] > tally[a] ? b : a, agenda);
    state.ballotIn = 60;
  }

  function tick(dt, fault) {
    if (!bots.size) {
      if (state.candidates.length || state.policy || state.event) state = councilState();
      economy.setEvent(null);
      return;
    }
    state.electionIn -= dt;
    state.ballotIn -= dt;
    if (!leader() || state.electionIn <= 1e-8) elect();
    if (!state.policy || state.ballotIn <= 1e-8) vote(fault);
    state.eventIn -= dt;
    state.remaining = Math.max(0, state.remaining - dt);
    if (state.remaining <= 1e-8) state.event = null;
    if (state.eventIn <= 1e-8) {
      const s = economy.balance();
      const priorities = [];
      if (s.power < 50) priorities.push('reserve');
      if (s.alloy < 12) priorities.push('salvage');
      priorities.push('fair', s.alloy < 30 ? 'salvage' : 'reserve');
      state.event = priorities.find(key => key !== state.previous);
      state.previous = state.event;
      state.remaining = 30;
      state.eventIn = 90;
    }
    economy.setEvent(state.event);
  }

  return {
    get state() { return state; },
    get leader() { return leader()?.entity.id; },
    restore(raw) { state = councilState(raw); },
    tick,
  };
}
