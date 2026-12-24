import { cascadeTarget, canRespond, hazards, incidentActive, responseCost, facilities, policies, impactSeconds, automaticDonor } from '../town/emergencies.js';
import { pact, surplus } from '../town/diplomacy.js';
import { fundingGap } from '../town/planning.js';
import { describe, lines } from '../town/region.js';
import { el } from './dom.js';

function setupHistory(find, render) {
  const panel = find('history'), toggle = find('history-toggle');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    render();
  };
  let latest;
  return history => {
    if (panel.hidden || latest === history[0] && panel.childElementCount) return;
    latest = history[0];
    const metric = (label, value) => el('div', {}, el('strong', { text: value }), el('span', { text: label }));
    const totals = el('div', { className: 'disaster-totals' },
      metric('Responses', history.filter(h => h.donor !== null).length),
      metric('Cascades', history.filter(h => h.source !== null).length),
      metric('Outages', history.reduce((n, h) => n + h.outage, 0) + 's'));
    const rows = history.map(h => {
      const action = h.donor === null ? 'Natural recovery' :
        (h.automatic ? 'Automatic' : 'Manual') + ' · 2 kits from ' + lines[h.donor].name;
      const row = el('div', { className: 'disaster-entry' },
        el('b', { text: '#' + h.id + ' · ' + lines[h.site].name + ' · ' + hazards[h.kind].name }),
        el('p', { text: action }),
        el('p', { text: h.outage + 's outage · ' + h.evacuated + ' sheltered' }));
      if (h.source !== null) row.append(el('p', { text: 'Cascade from ' + lines[h.source].name }));
      return row;
    });
    panel.replaceChildren(el('p', { text: latest ? 'Last ' + history.length + ' resolved · Up to 12 shown' :
      'Resolved incidents will appear here.' }), totals, ...rows);
  };
}

export function setupEmergencies(find, railway, store, render) {
  const panel = find('emergencies'), title = find('hazard'), toggle = find('hazards');
  const info = find('impact'), stats = find('responses');
  toggle.onclick = () => { railway.toggleEmergencies(); render(); };
  const prepare = find('prepare'), readiness = find('readiness');
  prepare.onclick = () => {
    readiness.hidden = !readiness.hidden;
    prepare.setAttribute('aria-expanded', String(!readiness.hidden));
    render();
  };
  const stations = lines.map((line, i) => {
    const status = el('p'), gap = el('p');
    const policy = el('select', { 'aria-label': line.name + ' automatic response', onchange: () => {
      railway.setResponsePolicy(i, policy.value);
      render();
    } });
    for (const [key, label] of Object.entries(policies)) policy.add(new Option(label, key));
    const build = el('button', { onclick: () => {
      railway.buildPreparedness(i, Number(build.dataset.level));
      render();
    } });
    const row = el('div', {}, el('b', { text: line.name }), status, policy, build, gap);
    readiness.append(row);
    return routes => {
      const r = routes[i];
      row.hidden = !r.level;
      if (row.hidden) return;
      const { level, policy: mode } = r.preparedness;
      status.textContent = !level ? 'Build a station to unlock automatic response.' :
        level === 1 ? 'Station ready · Backup systems cut outages to 20s.' :
        'Station and backup systems ready · 20s outages';
      policy.hidden = !level;
      policy.disabled = store.conflict;
      policy.value = mode;
      const facility = facilities[level];
      build.hidden = gap.hidden = !facility;
      if (!facility) return;
      const missing = fundingGap(facility.cost, store.economy.balance());
      gap.hidden = !missing;
      if (missing) gap.textContent = 'Needed to keep reserves · ' + describe(missing);
      build.dataset.level = level;
      build.textContent = facility.name + ' · ' + describe(facility.cost);
      build.disabled = !!missing || store.conflict;
    };
  });
  const renderHistory = setupHistory(find, render);
  const evacuate = find('evacuate'), risk = find('risk');
  evacuate.onclick = () => {
    railway.evacuate(Number(evacuate.dataset.incident));
    render();
  };
  const donors = lines.map((line, i) => {
    const button = el('button', { onclick: () => {
      railway.dispatchResponse(i, Number(button.dataset.incident));
      render();
    } });
    find('responders').append(button);
    return (routes, e) => {
      button.hidden = !incidentActive(e) || !routes[i].level || (i !== e.site && !pact(routes, i, e.site).active);
      if (button.hidden) return;
      button.disabled = store.conflict || !canRespond(routes, i);
      button.dataset.incident = e.incidents;
      button.textContent = line.name + ' · ' + surplus(routes[i]) + ' spare · Send ' + responseCost + ' kits';
    };
  });
  return routes => {
    const e = routes[0].emergency;
    panel.hidden = !routes.some(r => r.level);
    if (panel.hidden) return;
    const active = incidentActive(e);
    renderHistory(e.history);
    risk.hidden = !active;
    evacuate.hidden = !active || routes[e.site].sheltered;
    if (active) {
      const r = routes[e.site], next = cascadeTarget(routes);
      evacuate.dataset.incident = e.incidents;
      evacuate.disabled = store.conflict;
      const origin = e.source !== null ? 'Cascade from ' + lines[e.source].name + '. ' : '';
      risk.textContent = origin + (r.sheltered ? r.residents.length - (r.journey?.ids.length ?? 0) + ' sheltered · Mill paused until all-clear.' :
        (next !== null ? 'Cascade risk at ' + lines[next].name + '. ' : '') +
        'Evacuation pauses the mill and resident activity until all-clear and prevents spread.');
    }
    const seconds = Math.ceil(e.remaining) + 's';
    find('incident').hidden = !active && !e.team;
    find('incident').textContent = active ? 'View incident' : 'View response team · ' + Math.ceil(e.team) + 's';
    panel.dataset.phase = e.phase || 'off';
    title.textContent = active ? lines[e.site].name + ' · ' + hazards[e.kind].name :
      e.enabled ? 'Next warning in ' + seconds : 'Regional emergencies';
    if (active) {
      const effect = e.phase === 'impact';
      info.textContent = (effect ? hazards[e.kind].effect + ' · ' + seconds + ' left' :
        'Impact in ' + seconds + ' · ' + (e.kind === 'storm' ? 'Drone launches' : 'Mill production') + ' will pause for ' + impactSeconds(routes[e.site]) + 's') +
        '. Send two spare kits to ' + (effect ? 'restore service.' : 'prevent disruption.');
    } else {
      info.textContent = e.team ? 'Response team servicing ' + lines[e.site].name + '. Normal operations restored.' :
        e.enabled ? 'Service restored. Stock spare kits for the next response.' :
        'Optional dust storms and tremors can interrupt supply. Each gives 20s of warning.';
    }
    toggle.textContent = e.enabled ? 'Stop future emergencies' : 'Enable emergencies';
    toggle.disabled = store.conflict;
    toggle.setAttribute('aria-pressed', String(e.enabled));
    stats.hidden = !e.incidents;
    stats.textContent = e.responses + (e.responses === 1 ? ' response · ' : ' responses · ') +
      e.incidents + (e.incidents === 1 ? ' incident' : ' incidents');
    if (e.phase === 'warning' && routes[e.site].preparedness.policy !== 'manual') {
      const donor = automaticDonor(routes);
      info.textContent += donor === null ? ' Auto response waiting for spare kits.' :
        ' Auto response planned from ' + lines[donor].name + '.';
    }
    if (!readiness.hidden) stations.forEach(update => update(routes));
    donors.forEach(update => update(routes, e));
  };
}
