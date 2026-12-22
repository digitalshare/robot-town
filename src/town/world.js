import { councilState } from './council.js';
import { societyState } from './society.js';
const limit = 8 * 3600;
const coordinate = n => Number.isFinite(n) && Math.abs(n) <= 1000 ? n : null;
const bounded = (n, max, fallback = 0) => Number.isFinite(n) ? Math.max(0, Math.min(n, max)) : fallback;

export function worldState(raw) {
  const crew = [];
  for (const b of Array.isArray(raw?.crew) ? raw.crew : []) {
    if (typeof b?.id !== 'string') continue;
    crew.push({
      achievements: Math.floor(bounded(b.achievements, 1e9)), goalProgress: Math.floor(bounded(b.goalProgress, 2)),
      id: b.id, energy: bounded(b.energy, 100, 60), wear: bounded(b.wear, 100),
      jobs: Math.floor(bounded(b.jobs, 1e9)),
      memory: Array.isArray(b.memory) ? b.memory.filter(m => typeof m === 'string').slice(0, 5).map(m => m.slice(0, 160)) : [],
      preference: ['pickup', 'service', 'charge', 'repair', 'patrol'].includes(b.preference) ? b.preference : null,
      task: ['survey', 'pickup', 'delivery', 'service', 'charge', 'repair'].includes(b.task) ? b.task : null,
      slot: Math.floor(bounded(b.slot, 3)), x: coordinate(b.x), z: coordinate(b.z),
      history: Array.isArray(b.history) ? b.history.filter(id => typeof id === 'string').slice(0, 5) : [],
      visit: typeof b.visit === 'string' ? b.visit : null,
    });
  }
  return {
    council: councilState(raw?.council), society: societyState(raw?.society),
    savedAt: bounded(raw?.savedAt, 8.64e15), hour: bounded(raw?.hour, 24, 10) % 24,
    mode: ['Clear', 'Rain', 'Fog'].includes(raw?.mode) ? raw.mode : 'Clear',
    running: raw?.running !== false, crew, fault: raw?.fault === true,
    wear: bounded(raw?.wear, 26), fixes: Math.floor(bounded(raw?.fixes, 1e9)),
  };
}

// Use the live production rules without stepping physics or writing intermediate saves.
export function catchUp(savedAt, now, weather, operations, bank) {
  if (!savedAt || now <= savedAt) return null;
  const seconds = Math.min(limit, Math.floor((now - savedAt) / 1000));
  if (!seconds) return null;
  const before = { ...bank.balance() };
  const cloud = weather.mode === 'Clear' ? 0 : 1;
  for (let i = 0; i < seconds; i++) {
    operations.advanceProduction(1, cloud, false);
    weather.advance(1);
  }
  const after = bank.balance();
  return { seconds, power: Math.round(after.power - before.power), alloy: after.alloy - before.alloy,
    crates: after.crates - before.crates };
}

export function startWorld(store, weather, operations) {
  const saved = store.getState().world;
  weather.setHour(saved.hour);
  if (saved.running) weather.toggle();
  weather.setMode(saved.mode);
  operations.restore(saved);
  const session = { away: null };
  let hiddenAt = 0;
  store.onSave(() => ({
    savedAt: hiddenAt || Date.now(), hour: weather.hour, running: weather.running, mode: weather.mode,
    ...operations.snapshot(),
  }));
  function resume(from) {
    const report = catchUp(from, Date.now(), weather, operations, store.economy);
    if (report && report.seconds >= 10) session.away = report;
    store.save();
  }
  resume(saved.savedAt);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      store.save();
    } else if (hiddenAt) {
      const from = hiddenAt;
      hiddenAt = 0;
      resume(from);
    }
  });
  window.addEventListener('pagehide', store.save);
  return session;
}
