import { el } from './dom.js';
import { personality } from '../town/community.js';
import { surplus, willing } from '../town/diplomacy.js';
import { residentName } from '../town/population.js';
import { lines } from '../town/region.js';

export function setupAssembly(find, railway, store, render) {
  const toggle = find('diplomacy'), panel = find('assembly');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    render();
  };
  const delegates = lines.map((line, i) => {
    const title = el('b'), vote = el('p'), supplies = el('p');
    const card = el('div', { className: 'delegate' }, title, vote, supplies);
    find('delegates').append(card);
    return routes => {
      const r = routes[i];
      card.hidden = !r.level;
      if (!r.level) return;
      const g = r.government;
      title.textContent = line.name + ' · ' + residentName({ id: g.leader }) + ' · ' + personality(g.leader).name;
      vote.textContent = 'Term ' + g.term + ' · ' + g.votes + '/' + g.turnout + ' votes · Election in ' +
        Math.ceil(g.remaining) + 's';
      supplies.textContent = r.supply.kits + ' kits · ' + surplus(r) + ' available for aid';
    };
  });

  const agreements = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const status = el('p'), history = el('p');
      const button = el('button', { onclick: () => { railway.togglePact(i, j); render(); } });
      const card = el('div', { className: 'pact' },
        el('b', { text: lines[i].name + ' ↔ ' + lines[j].name }), status, history, button);
      find('pacts').append(card);
      agreements.push(routes => {
        card.hidden = !routes[i].level || !routes[j].level;
        if (card.hidden) return;
        const p = routes[i].pacts[j];
        const established = p.sent + p.received >= 3;
        status.textContent = p.active ? (established ? 'Established · 2 kits per emergency' : 'Active · 1 kit per emergency') :
          p.talks ? 'Negotiating · ' + Math.ceil(p.talks) + 's' :
          willing(routes, i, j) ? 'Delegates ready' :
          (p.declined ? 'Declined. ' : '') + 'Needs surplus kits, a shared friendship or previous aid.';
        history.textContent = 'Kits sent → ' + p.sent + ' · ← ' + p.received;
        button.disabled = store.conflict;
        button.textContent = p.active ? 'End agreement' : p.talks ? 'Cancel talks' : 'Propose mutual aid';
        button.setAttribute('aria-pressed', String(p.active || p.talks > 0));
      });
    }
  }
  return routes => {
    if (panel.hidden) return;
    for (const update of delegates) update(routes);
    for (const update of agreements) update(routes);
    find('no-partners').hidden = routes.filter(r => r.level).length >= 2;
  };
}
