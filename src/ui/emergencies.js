import { canRespond, hazards, incidentActive, responseCost } from '../town/emergencies.js';
import { pact, surplus } from '../town/diplomacy.js';
import { lines } from '../town/region.js';
import { el } from './dom.js';

export function setupEmergencies(find, railway, store, render) {
  const panel = find('emergencies'), title = find('hazard'), toggle = find('hazards');
  const info = find('impact'), stats = find('responses');
  toggle.onclick = () => { railway.toggleEmergencies(); render(); };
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
    const seconds = Math.ceil(e.remaining) + 's';
    find('incident').hidden = !active && !e.team;
    find('incident').textContent = active ? 'View incident' : 'View response team · ' + Math.ceil(e.team) + 's';
    panel.dataset.phase = e.phase || 'off';
    title.textContent = active ? lines[e.site].name + ' · ' + hazards[e.kind].name :
      e.enabled ? 'Next warning in ' + seconds : 'Regional emergencies';
    if (active) {
      const effect = e.phase === 'impact';
      info.textContent = (effect ? hazards[e.kind].effect + ' · ' + seconds + ' left' :
        'Impact in ' + seconds + ' · ' + (e.kind === 'storm' ? 'Drone launches' : 'Mill production') + ' will pause for 45s') +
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
    donors.forEach(update => update(routes, e));
  };
}
