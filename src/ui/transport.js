import { lines, describe } from '../town/region.js';
import { timetable, passengerDemand, sameRoute } from '../town/passengers.js';
import { upgrades, capacity, maxFleet, spacing, expandedSeats } from '../town/transport.js';
import { el } from './dom.js';

export function setupTransport(find, railway, render) {
  const toggle = find('dashboard'), panel = find('transport');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    render();
  };
  const buy = (key, i) => {
    railway.upgradeTransport(key, i);
    render();
  };
  const fleet = find('buy-shuttle');
  fleet.onclick = () => buy('shuttle');
  const terminals = lines.map((_, i) => {
    const button = el('button', { onclick: () => buy('terminal', i) });
    find('terminals').append(button);
    return button;
  });
  const rows = [];
  lines.forEach((a, i) => lines.forEach((b, j) => {
    if (j <= i) return;
    const demand = el('strong'), totals = el('p'), congestion = el('p');
    const card = el('div', { className: 'route-stats' }, el('b', { text: a.name + ' ↔ ' + b.name }),
      demand, totals, congestion);
    find('performance').append(card);
    rows.push({ i, j, card, demand, totals, congestion });
  }));

  return routes => {
    const { fleet: size, service } = routes[0];
    const active = routes.filter(r => r.journey).length;
    toggle.textContent = 'Transport dashboard · ' + active + '/' + size + ' flying';
    if (panel.hidden) return;
    const gap = spacing(routes);
    find('frequency').textContent = 'One slot every ' + gap + 's · Separate arrival pads from shuttle 2';
    const reason = railway.upgradeCheck('shuttle');
    fleet.disabled = !!reason;
    fleet.textContent = reason || 'Add shuttle · ' + describe(upgrades.shuttle) + ' · ' + (size < maxFleet ? gap * size / (size + 1) : gap) + 's slots';
    terminals.forEach((button, i) => {
      const r = routes[i];
      button.hidden = !r.level;
      const reason = railway.upgradeCheck('terminal', i);
      button.disabled = !!reason;
      button.textContent = lines[i].name + ' · ' + (r.expanded ? expandedSeats + ' seats' :
        reason || 'Expand · ' + describe(upgrades.terminal));
    });
    const pairs = timetable(service);
    for (const { i, j, card, demand, totals, congestion } of rows) {
      card.hidden = !routes[i].level || !routes[j].level;
      if (card.hidden) continue;
      const pair = pairs.find(p => sameRoute(p, i, j));
      const sum = key => routes[i].traffic[j][key] + routes[j].traffic[i][key];
      const limit = capacity(routes, i, j);
      demand.textContent = pair ? lines[pair.from].name + ' · ' + passengerDemand(routes, pair).length +
        ' interested / ' + limit + ' seats' : 'Unscheduled · ' + limit + ' seats';
      totals.textContent = sum('flights') + ' flights · ' + sum('boarded') + ' boarded · ' + sum('arrived') + ' arrived';
      congestion.textContent = sum('overflow') + ' left behind · ' + sum('skipped') + ' skips (' + sum('blocked') + ' busy)';
    }
  };
}
