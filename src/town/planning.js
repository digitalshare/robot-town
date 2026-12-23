import { census, projects } from './population.js';

export const buildTime = 20;
export const reserve = { credits: 40, alloy: 4, goods: 1 };

export function recommendation(r) {
  if (!r.level) return { key: null, reason: 'Build an outpost first.' };
  if (r.housing && r.workshop) return { key: null, reason: 'Both expansions complete.' };
  if (r.closed) return { key: null, reason: 'Workshop closed by player.' };
  const { demand, seeking, openings } = census(r);
  if (demand && !r.housing) return { key: 'housing', reason: 'Open jobs need more beds.' };
  if (openings) return { key: null, reason: 'Waiting for vacant jobs to fill.' };
  if (!r.workshop) return { key: 'workshop', reason: seeking ? 'Residents need work.' : 'All jobs filled.' };
  return { key: null, reason: 'Enough beds for current jobs.' };
}

export function plannerState(r, raw) {
  const enabled = !!r.level && !(r.housing && r.workshop) && raw?.enabled === true;
  const key = enabled ? recommendation(r).key : null;
  const elapsed = key && raw?.key === key && Number.isFinite(raw.elapsed) &&
    raw.elapsed >= 0 && raw.elapsed < buildTime ? raw.elapsed : 0;
  return { enabled, key, elapsed };
}

export function shortfall(key, balance) {
  return fundingGap(projects[key].cost, balance);
}

export function fundingGap(cost, balance) {
  const missing = {};
  for (const [item, floor] of Object.entries(reserve)) {
    const gap = floor + (cost[item] || 0) - balance[item];
    if (gap > 0) missing[item] = gap;
  }
  return Object.keys(missing).length ? missing : null;
}

// Planning work is unpaid. Only the final, rechecked build spends resources.
export function advancePlan(r, balance, dt) {
  const plan = r.plan;
  if (!plan.enabled) return null;
  const { key } = recommendation(r);
  if (key !== plan.key) {
    plan.key = key;
    plan.elapsed = 0;
  }
  if (!key || shortfall(key, balance)) return null;
  plan.elapsed += dt;
  return plan.elapsed >= buildTime - 1e-8 ? key : null;
}

export const works = {
  substation: { name: 'Rail substation', cost: { credits: 35, alloy: 4 }, effect: 'Saves 1 power per train' },
  warehouse: { name: 'Warehouse', cost: { credits: 45, alloy: 5, goods: 1 }, effect: 'Adds 4 input and 4 export slots' },
};

export function developmentState(r, raw) {
  const timer = value => Number.isFinite(value) && value >= 0 && value < buildTime ? value : 0;
  const upgrades = !!r.level && r.level < 3 && raw?.upgrades === true;
  const project = r.level && typeof raw?.project === 'string' && Object.hasOwn(works, raw.project) && !r[raw.project] ? raw.project : null;
  return {
    upgrades, upgradeTime: upgrades ? timer(raw.upgradeTime) : 0,
    project, workTime: project ? timer(raw.workTime) : 0,
  };
}

// Compare the actual bottlenecks at developed sites. An approval always
// stays attached to its original site and project when rankings change.
export function regionalPlan(routes) {
  const proposals = [];
  for (const [i, r] of routes.entries()) {
    if (!r.level) continue;
    if (!r.warehouse) {
      const { input, output } = r.supply;
      const load = Math.max(input, output);
      proposals.push({ i, key: 'warehouse', score: load * 2,
        reason: 'Peak current stock ' + load + '/6' });
    }
    if (!r.substation) {
      proposals.push({ i, key: 'substation', score: Math.min(r.trips, 10) + (r.auto ? 4 : 0),
        reason: r.trips + ' trips' + (r.auto ? ' · recurring trade' : '') });
    }
  }
  return proposals.sort((a, b) => b.score - a.score);
}
