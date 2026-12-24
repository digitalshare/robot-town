import { mills } from './mills.js';

export const factoryCost = { credits: 45, alloy: 4, goods: 1 };
export const packingTime = 15;
export const orderSize = 3;
export const products = ['Alloy coils', 'Component kits', 'Power cells'];

export function restoreIndustry(routes, raw) {
  routes.forEach((r, i) => {
    const old = raw?.[i]?.factory;
    const built = !!r.level && old?.built === true;
    const linked = built && routes[mills[i].to].level;
    const price = n => Number.isInteger(n) && n >= 9 && n <= 19 ? n : 0;
    const cargo = linked && r.supply.transit ? price(old.cargo) : 0;
    const remaining = linked && !r.supply.enabled && !r.supply.barter && price(old.rate) &&
      Number.isInteger(old.remaining) && old.remaining > 0 && old.remaining <= orderSize - Number(!!cargo)
      ? old.remaining : 0;
    const processing = built && Number.isFinite(old.processing) && old.processing > 0 &&
      old.processing <= packingTime ? old.processing : 0;
    const total = n => built && Number.isSafeInteger(n) && n > 0 ? n : 0;
    r.factory = { built, remaining, rate: remaining ? old.rate : 0, cargo, processing,
      ready: built && !processing && old.ready === true, delivered: total(old?.delivered), earned: total(old?.earned) };
  });
}

// A started lot owns its two exports. Cancellation stops new commitments,
// leaving a packed lot on the line for the next order.
export function startPacking(r) {
  const f = r.factory;
  if (!f?.remaining || f.ready || f.processing || r.supply.output < 2) return false;
  r.supply.output -= 2;
  f.processing = packingTime;
  return true;
}

export function cancelOrder(f) {
  f.remaining = f.rate = 0;
}

export function loadOrder(f) {
  f.ready = false;
  f.cargo = f.rate;
  f.remaining--;
  if (!f.remaining) f.rate = 0;
}

export function settleOrder(r, i, onArrival) {
  const f = r.factory;
  if (!f?.cargo) return;
  const price = f.cargo;
  f.cargo = 0;
  f.delivered++;
  f.earned += price;
  onArrival?.(i, price);
}
