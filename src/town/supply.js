// Regional industry has its own warehouses and short-haul service.
// Nothing here debits the town or changes a paid train's manifest.
export const mills = [
  { input: 'power', output: 'alloy', to: 1 },
  { input: 'alloy', output: 'goods', to: 2 },
  { input: 'goods', output: 'power', to: 0 },
];
export const batchTime = 30;
export const haulTime = 12;
export const capacity = 6;

export function restoreSupply(routes, raw) {
  routes.forEach((r, i) => {
    const old = r.level && raw?.[i]?.supply;
    const bounded = (value, max, fallback = 0) =>
      Number.isInteger(value) && value >= 0 && value <= max ? value : fallback;
    const transit = old?.transit;
    r.supply = {
      enabled: old?.enabled === true,
      input: bounded(old?.input, capacity, 2),
      output: bounded(old?.output, capacity) & ~1,
      progress: Number.isFinite(old?.progress) && old.progress >= 0 && old.progress < batchTime ? old.progress : 0,
      transit: routes[mills[i].to].level && Number.isFinite(transit) && transit > 0 && transit <= haulTime ? transit : 0,
      batches: bounded(old?.batches, 1e8),
    };
  });
}

export function dispatchBlock(routes, i) {
  const s = routes[i].supply;
  const mill = mills[i];
  const destination = routes[mill.to];
  if (s.transit) return 'In transit · ' + Math.ceil(s.transit) + 's';
  if (!s.enabled) return 'Dispatch off';
  if (!destination.level) return 'Destination undeveloped';
  if (destination.supply.input > capacity - 2) return 'Destination stocked';
  if (s.output < 2) return 'Waiting for output';
  return null;
}

export function advanceSupply(routes, dt) {
  let changed = false;
  // Advance to the next arrival or completed batch. A delivery at the end
  // of a tick cannot retroactively power production during that tick.
  while (dt > 0) {
    let step = dt;
    for (const [i, r] of routes.entries()) {
      if (!r.level) continue;
      const s = r.supply;
      if (!dispatchBlock(routes, i)) {
        s.output -= 2;
        s.transit = haulTime;
        changed = true;
      }
      if (s.transit) step = Math.min(step, s.transit);
      if (s.input && s.output < capacity) step = Math.min(step, batchTime - s.progress);
    }
    for (const r of routes) {
      if (!r.level) continue;
      const s = r.supply;
      if (s.input && s.output < capacity) {
        s.progress += step;
        if (s.progress >= batchTime - 1e-8) {
          s.progress = 0;
          s.input--;
          s.output += 2;
          s.batches = Math.min(1e8, s.batches + 1);
          changed = true;
        }
      }
    }
    for (const [i, r] of routes.entries()) {
      const s = r.supply;
      if (!s.transit) continue;
      s.transit -= step;
      if (s.transit < 1e-8) {
        s.transit = 0;
        const dest = routes[mills[i].to].supply;
        dest.input = Math.min(capacity, dest.input + 2);
        changed = true;
      }
    }
    dt -= step;
  }
  return changed;
}
