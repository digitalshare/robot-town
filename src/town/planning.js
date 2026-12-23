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
  const cost = projects[key].cost;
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
