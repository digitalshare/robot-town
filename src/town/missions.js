// Routes stay west of the road network, including after all eastward expansions.
export const sites = [
  { name: 'Copper Ridge', x: -78, z: -38, survivor: 'sentinel', alloy: 8, goods: 0 },
  { name: 'Relay Basin', x: -91, z: -2, survivor: null, alloy: 2, goods: 3 },
  { name: 'Glass Flats', x: -73, z: 37, survivor: 'unit', alloy: 5, goods: 1 },
];
export const base = { x: -58, z: -5 };
export const leg = 10;
export const work = 5;
export const duration = 2 * leg + work;
export const reserve = 40;
const clamp = (n, max) => Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;

export function missionState(raw) {
  const regions = sites.map((site, index) => {
    const r = raw?.regions?.[index];
    const mapped = r?.mapped === true;
    const rescued = Boolean(mapped && site.survivor && r?.rescued === true);
    return { mapped, rescued, joined: rescued && r?.joined === true,
      cooldown: mapped ? clamp(r?.cooldown, 120) : 0,
      trips: mapped ? Math.floor(clamp(r?.trips, 1e8)) : 0 };
  });
  const state = { regions, auto: raw?.auto === true, flight: null,
    last: typeof raw?.last === 'string' ? raw.last.slice(0, 140) : '' };
  const f = raw?.flight;
  if (Number.isInteger(f?.index) && regions[f.index] && !regions[f.index].cooldown &&
      f.kind === assignment(state, f.index).kind && Number.isFinite(f.elapsed) &&
      f.elapsed >= 0 && f.elapsed < duration) {
    state.flight = { index: f.index, kind: f.kind, elapsed: f.elapsed };
  }
  return state;
}

export function assignment(state, index) {
  const r = state.regions[index], site = sites[index];
  if (!r.mapped) return { kind: 'scan', title: 'Chart sector', cost: 6, credits: 12, reward: '12 cr + site access' };
  if (site.survivor && !r.rescued) {
    return { kind: 'rescue', title: 'Recover ' + site.survivor, cost: 12, credits: 30, reward: '30 cr + recruit' };
  }
  const reward = [site.alloy + ' alloy'];
  if (site.goods) reward.push(site.goods + (site.goods === 1 ? ' good' : ' goods'));
  return { kind: 'collect', title: 'Gather supplies', cost: 9, credits: 0, reward: reward.join(' + ') };
}

export function phase(flight) {
  if (!flight) return 'Docked';
  if (flight.elapsed < leg) return 'Outbound';
  if (flight.elapsed >= leg + work) return 'Returning';
  return { scan: 'Mapping', rescue: 'Lifting robot', collect: 'Loading' }[flight.kind];
}

export function createMissions(store) {
  const get = () => store.getState().missions;
  const balance = store.economy.balance;

  function launch(index, expectedKind) {
    const state = get();
    if (state.flight || !Number.isInteger(index) || !state.regions[index]) return 'Drone unavailable';
    if (state.regions[index].cooldown > 0) return 'Site is replenishing';
    const job = assignment(state, index);
    if (job.kind !== expectedKind) return 'Assignment changed';
    if (balance().power < job.cost) return 'Insufficient power';
    balance().power -= job.cost;
    state.flight = { index, kind: job.kind, elapsed: 0 };
    store.save();
    return null;
  }

  function dispatch() {
    const state = get();
    const priority = ['rescue', 'scan', 'collect'];
    const available = sites.map((site, i) => ({ i, job: assignment(state, i) }))
      .filter(({ i, job }) => !state.regions[i].cooldown && balance().power >= reserve + job.cost)
      .sort((a, b) => priority.indexOf(a.job.kind) - priority.indexOf(b.job.kind) ||
        state.regions[a.i].trips - state.regions[b.i].trips);
    if (available.length) launch(available[0].i, available[0].job.kind);
  }

  function complete(state) {
    const { index } = state.flight;
    const job = assignment(state, index);
    const r = state.regions[index], site = sites[index];
    // Commit the cleared flight and its payout in the same town snapshot.
    state.flight = null;
    if (job.kind === 'scan') r.mapped = true;
    if (job.kind === 'rescue') r.rescued = true;
    if (job.kind === 'collect') {
      r.cooldown = 120;
      r.trips++;
      balance().alloy += site.alloy;
      balance().goods += site.goods;
    }
    balance().credits += job.credits;
    state.last = site.name + ' · ' + job.reward;
    store.economy.record(state.last);
    store.save();
  }

  let dispatchIn = 0;
  function tick(dt) {
    const state = get();
    for (const r of state.regions) r.cooldown = Math.max(0, r.cooldown - dt);
    if (state.flight) {
      state.flight.elapsed += dt;
      if (state.flight.elapsed >= duration - 1e-8) complete(state);
    } else if (state.auto && !store.conflict) {
      dispatchIn -= dt;
      if (dispatchIn <= 0) {
        dispatchIn = 1;
        dispatch();
      }
    }
  }

  function recruit(index) {
    const r = get().regions[index];
    if (!r?.rescued || r.joined) return 'No recruit available';
    r.joined = true;
    const result = store.addRobot('housing', { type: sites[index].survivor, accent: 'orange' });
    if (!result.ok) {
      r.joined = false;
      return result.errors[0];
    }
    return null;
  }
  return { get, launch, tick, recruit };
}
