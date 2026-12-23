import { pact, surplus } from './diplomacy.js';

export const hazards = {
  storm: { name: 'Dust storm', effect: 'Outbound drone launches paused' },
  quake: { name: 'Tremor', effect: 'Mill production paused' },
};
const durations = { warning: 20, impact: 45, recovery: 120 };
export const responseCost = 2;
export const responseSeconds = 16;

// One shared clock. Rotate through developed sites without relying on wall time.
export function restoreEmergency(routes, raw) {
  const developed = i => Number.isInteger(i) && !!routes[i]?.level;
  const site = developed(raw?.site) ? raw.site : null;
  const valid = site !== null && typeof raw.phase === 'string' && Object.hasOwn(durations, raw.phase) &&
    Number.isFinite(raw.remaining) && raw.remaining > 0 && raw.remaining <= durations[raw.phase] &&
    (raw.kind === 'storm' || raw.kind === 'quake');
  const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  return {
    team: valid && raw.phase === 'recovery' && raw.responses > 0 && Number.isFinite(raw.team) &&
      raw.team > 0 && raw.team <= responseSeconds ? raw.team : 0,
    enabled: valid && raw.enabled === true,
    site: valid ? site : null,
    kind: valid ? raw.kind : null,
    phase: valid ? raw.phase : null,
    remaining: valid ? raw.remaining : 0,
    incidents: valid ? Math.max(1, count(raw.incidents)) : 0,
    responses: valid ? Math.min(count(raw.responses), count(raw.incidents)) : 0,
  };
}

function warn(routes) {
  const e = routes[0].emergency;
  for (let offset = 1; offset <= routes.length; offset++) {
    const i = ((e.site ?? -1) + offset) % routes.length;
    if (!routes[i].level) continue;
    e.site = i;
    e.team = 0;
    e.kind = e.kind === 'storm' ? 'quake' : 'storm';
    e.incidents++;
    e.phase = 'warning';
    e.remaining = durations.warning;
    return;
  }
}

export function toggleHazards(routes) {
  const e = routes[0].emergency;
  if (!routes.some(r => r.level)) return;
  e.enabled = !e.enabled;
  if (!e.phase) warn(routes);
}

export function incidentActive(e) {
  return e.phase === 'warning' || e.phase === 'impact';
}

export function affected(routes, i, kind) {
  const e = routes[0].emergency;
  return e.phase === 'impact' && e.site === i && e.kind === kind;
}

function recover(e) {
  e.phase = 'recovery';
  e.remaining = durations.recovery;
}

// A conflicting save passes null to suppress automatic kit spending.
export function advanceEmergency(routes, dt, onDispatch) {
  const e = routes[0].emergency;
  // Deployment is cosmetic. It finishes even if future incidents are off.
  const deployed = e.team > 0;
  e.team = Math.max(0, e.team - dt);
  const departed = deployed && !e.team;
  if (!e.enabled && !incidentActive(e)) return departed;
  e.remaining -= dt;
  if (e.remaining > 1e-8) return departed;
  if (e.phase === 'recovery') warn(routes);
  else if (e.phase === 'warning') {
    const donor = onDispatch === null ? null : automaticDonor(routes);
    if (donor !== null && respond(routes, donor, e.incidents)) {
      onDispatch?.(e, donor);
    } else {
      e.phase = 'impact';
      e.remaining = impactSeconds(routes[e.site]);
    }
  } else recover(e);
  return true;
}

export function canRespond(routes, donor) {
  const e = routes[0].emergency;
  return incidentActive(e) && Number.isInteger(donor) && !!routes[donor]?.level &&
    (donor === e.site || pact(routes, donor, e.site).active) && surplus(routes[donor]) >= responseCost;
}

export function respond(routes, donor, incident) {
  const e = routes[0].emergency;
  if (incident !== e.incidents || !canRespond(routes, donor)) return false;
  routes[donor].supply.kits -= responseCost;
  e.responses++;
  e.team = responseSeconds;
  recover(e);
  return true;
}

export const facilities = [
  { name: 'Response station', cost: { credits: 35, alloy: 3 } },
  { name: 'Backup systems', cost: { credits: 30, alloy: 3, goods: 1 } },
];
export const policies = { manual: 'Manual', local: 'Local only', network: 'Local and aid partners' };

export function preparednessState(r, raw) {
  const level = r.level && Number.isInteger(raw?.level) && raw.level >= 1 && raw.level <= facilities.length ? raw.level : 0;
  const policy = level && typeof raw.policy === 'string' && Object.hasOwn(policies, raw.policy) ? raw.policy : 'manual';
  return { level, policy };
}

export const impactSeconds = r => r.preparedness.level === 2 ? 20 : durations.impact;

// Re-evaluate reserves and agreements after simultaneous service and aid.
export function automaticDonor(routes) {
  const e = routes[0].emergency;
  if (e.phase !== 'warning') return null;
  const policy = routes[e.site].preparedness.policy;
  if (policy === 'manual') return null;
  if (canRespond(routes, e.site)) return e.site;
  if (policy !== 'network') return null;
  let best = null;
  for (const [i, r] of routes.entries()) {
    if (r.preparedness.policy !== 'network' || !canRespond(routes, i)) continue;
    if (best === null || surplus(r) > surplus(routes[best])) best = i;
  }
  return best;
}
