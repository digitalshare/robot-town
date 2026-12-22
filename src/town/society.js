import { facilities } from '../buildings/facilities.js';
import { MAX_EXPANSIONS } from '../data/layout.js';
import { freeCells } from './plots.js';

const goals = ['repair', 'pickup', 'survey'];
const titles = ['Repair lines', 'Deliver crates', 'Survey the grid'];
const count = n => Number.isSafeInteger(n) && n > 0 ? Math.min(n, 1e9) : 0;

export function ambition(type, achievements = 0, progress = 0) {
  const first = type === 'hauler' ? 1 : type === 'sentinel' ? 2 : 0;
  const index = (first + achievements) % goals.length;
  return { kind: goals[index], title: titles[index], achievements, progress };
}

export function creditGoal(bot, kind) {
  const goal = bot.profile.goal;
  if (goal.kind !== kind || ++goal.progress < 3) return;
  bot.profile.goal = ambition(bot.entity.type, goal.achievements + 1);
  bot.profile.memory.unshift('Achieved goal · ' + goal.title);
  bot.profile.memory.length = Math.min(5, bot.profile.memory.length);
}

export function societyState(raw) {
  const bonds = [];
  for (const pair of Array.isArray(raw?.bonds) ? raw.bonds.slice(0, 500) : []) {
    if (typeof pair?.a === 'string' && typeof pair.b === 'string' && pair.a !== pair.b && count(pair.jobs)) {
      bonds.push({ a: pair.a, b: pair.b, jobs: count(pair.jobs) });
    }
  }
  return { surveys: count(raw?.surveys), cooldown: Math.min(40, count(raw?.cooldown)), bonds,
    permit: Object.hasOwn(facilities, raw?.permit) ? raw.permit : null,
    ready: raw?.ready === true, last: typeof raw?.last === 'string' ? raw.last.slice(0, 150) : '' };
}

export function createSociety(bots) {
  let state = societyState();
  function prune() {
    state.bonds = state.bonds.filter(p => bots.has(p.a) && bots.has(p.b));
  }
  function bond(a, b) {
    return state.bonds.find(p => (p.a === a && p.b === b) || (p.b === a && p.a === b));
  }
  function partner(id) {
    let best;
    for (const p of state.bonds) {
      if ((p.a === id || p.b === id) && (!best || p.jobs > best.jobs)) best = p;
    }
    if (!best) return null;
    const friend = bots.get(best.a === id ? best.b : best.a);
    return friend ? friend.entity.name + ' · ' + best.jobs + (best.jobs === 1 ? ' shared job' : ' shared jobs') : null;
  }
  function complete([first, second], kind) {
    const a = first.entity.id, b = second.entity.id;
    const pair = bond(a, b);
    if (pair) pair.jobs++;
    else {
      state.bonds.unshift({ a, b, jobs: 1 });
      if (state.bonds.length > 500) state.bonds.pop();
    }
    if (kind === 'survey') {
      state.surveys++;
      state.cooldown = 40;
      if (state.permit) state.ready = true;
    }
    state.last = first.entity.name + ' and ' + second.entity.name +
      (kind === 'survey' ? ' surveyed the grid.' : ' repaired the line.');
    creditGoal(first, kind);
    creditGoal(second, kind);
  }
  return {
    get state() { return state; },
    restore(raw) { state = societyState(raw); prune(); },
    prune, complete, partner,
    affinity(a, b) { return Math.min(12, (bond(a, b)?.jobs || 0) * 4); },
  };
}

// One permit covers one named facility. Never trade, demolish or replace a building.
export function proposal(bank) {
  const { power, alloy } = bank.balance();
  const plants = bank.plants();
  if (power < 55) return 'solar';
  if (alloy < 12) return 'foundry';
  if (power >= bank.capacity() * 0.9) return 'storage';
  return Object.keys(plants).sort((a, b) => plants[a] - plants[b])[0];
}

export function develop(store, state) {
  const key = state.permit;
  if (!key || !state.ready) return '';
  if (store.conflict || !store.saved) return 'Waiting for local saving to resume.';
  const project = facilities[key];
  for (const [item, amount] of Object.entries(project.cost)) {
    if (store.economy.balance()[item] < amount) return 'Waiting for ' + amount + ' ' + (item === 'goods' && amount === 1 ? 'good' : item) + '.';
  }
  const town = store.getState();
  const site = () => freeCells(store.getGrid(), town.placements)[0];
  if (!site()) {
    if (town.expansions >= MAX_EXPANSIONS) return 'Waiting for an empty plot.';
    store.expand();
  }
  const plot = site();
  if (!plot) return 'Waiting for an empty plot.';
  // The construction commit captures the permit and building in one save.
  state.permit = null;
  state.ready = false;
  const result = store.buildFacility(key, plot.x, plot.z);
  if (!result.ok) {
    state.permit = key;
    state.ready = true;
    return result.errors[0];
  }
  state.last = 'Crew built ' + project.name + ' at ' + plot.x + ', ' + plot.z + '.';
  store.save();
  return state.last;
}
