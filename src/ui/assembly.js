import { el } from './dom.js';
import { personality } from '../town/community.js';
import { surplus, trust, willing } from '../town/diplomacy.js';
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
      const decision = (text, action) => el('button', { text, onclick: () => {
        railway.togglePact(i, j, action);
        render();
      } });
      const approve = decision('Approve talks', 'approve'), dismiss = decision('Dismiss', 'dismiss');
      const card = el('div', { className: 'pact' },
        el('b', { text: lines[i].name + ' ↔ ' + lines[j].name }), status, history, button, approve, dismiss);
      find('pacts').append(card);
      agreements.push(routes => {
        card.hidden = !routes[i].level || !routes[j].level;
        if (card.hidden) return;
        const p = routes[i].pacts[j];
        const established = trust(p) === 3;
        const pending = p.requester !== null;
        card.classList.toggle('pending', pending);
        button.hidden = pending;
        approve.hidden = dismiss.hidden = !pending;
        approve.disabled = dismiss.disabled = store.conflict;
        status.textContent = pending ?
          lines[p.requester].name + ' requests aid · ' + routes[p.requester].supply.unserved + ' missed service' :
          p.active ? (established ? 'Established · 2 kits per emergency' : 'Active · 1 kit per emergency') :
          p.talks ? 'Negotiating · ' + Math.ceil(p.talks) + 's' :
          willing(routes, i, j) ? 'Delegates ready' :
          (p.declined ? 'Declined. ' : '') + 'Needs surplus kits, a shared friendship or previous aid.';
        history.textContent = 'Trust ' + trust(p) + '/3 · Kits sent → ' + p.sent + ' · ← ' + p.received;
        button.disabled = store.conflict;
        button.textContent = p.active ? 'End agreement' : p.talks ? 'Cancel talks' : 'Propose mutual aid';
        button.setAttribute('aria-pressed', String(p.active || p.talks > 0));
      });
    }
  }
  return routes => {
    const pending = routes.reduce((n, r) => n + Object.values(r.pacts).filter(p => p.requester !== null).length, 0);
    toggle.textContent = 'Regional assembly' + (pending ? ' · ' + pending + ' pending' : '');
    if (panel.hidden) return;
    for (const update of delegates) update(routes);
    for (const update of agreements) update(routes);
    find('no-partners').hidden = routes.filter(r => r.level).length >= 2;
  };
}
