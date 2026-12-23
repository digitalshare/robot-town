import { el } from './dom.js';
import { personality } from '../town/community.js';
import { surplus, trust, willing, disputed, reputation, mediationSeconds } from '../town/diplomacy.js';
import { resolution } from '../town/regionalCouncil.js';
import { fundingGap, works } from '../town/planning.js';
import { projects, residentName } from '../town/population.js';
import { describe, lines } from '../town/region.js';

function motionName({ key, i, j }) {
  if (!key) return 'Abstain';
  if (key === 'relief') return 'Aid from ' + lines[j].name + ' to ' + lines[i].name;
  return (projects[key] || works[key]).name + ' at ' + lines[i].name;
}

function setupCouncil(panel, railway, store, render) {
  const heading = el('b'), outcome = el('strong'), note = el('p');
  const ballots = lines.map(() => el('p'));
  const approve = el('button', { onclick: () => {
    railway.approveResolution(Number(approve.dataset.round));
    render();
  } });
  panel.append(heading, outcome, ...ballots, note, approve);
  return routes => {
    panel.hidden = routes.filter(r => r.level).length < 2;
    if (panel.hidden) return;
    const c = routes[0].council, result = resolution(routes);
    heading.textContent = 'Regional council · Vote in ' + Math.ceil(c.remaining) + 's';
    ballots.forEach((row, n) => {
      const vote = c.votes[n];
      row.hidden = !vote;
      if (vote) row.textContent = lines[vote.site].name + ' · ' + residentName({ id: vote.leader }) +
        ' → ' + motionName(vote);
    });
    outcome.hidden = !c.round;
    approve.hidden = true;
    if (!result) {
      outcome.textContent = c.votes.some(v => v.key) ? 'No majority' : 'No proposals';
      note.textContent = 'Each delegate votes once. A majority recommends a project or relief talks for your approval.';
      return;
    }
    const { motion, support, current } = result;
    outcome.textContent = support + '/' + c.votes.length + ' · ' + motionName(motion);
    if (c.approved || !current) {
      note.textContent = c.approved ? 'Approved this session' : 'Proposal no longer available';
      return;
    }
    const { key } = motion;
    const project = projects[key], work = works[key];
    const gap = project && fundingGap(project.cost, store.economy.balance());
    note.textContent = gap ? 'Needed to keep reserves · ' + describe(gap) :
      project ? 'Build immediately and keep town reserves.' :
      work ? 'Authorize one project. Payment is due at completion.' :
      'Start 15s of talks. Partners share only spare kits.';
    approve.hidden = false;
    approve.disabled = store.conflict || !!gap;
    approve.dataset.round = c.round;
    approve.textContent = project ? 'Build now · ' + describe(project.cost) :
      work ? 'Approve once · ' + describe(work.cost) : 'Approve relief talks';
  };
}

export function setupAssembly(find, railway, store, render) {
  const toggle = find('diplomacy'), panel = find('assembly');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    render();
  };
  const renderCouncil = setupCouncil(find('council'), railway, store, render);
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
      supplies.textContent = 'Reputation ' + reputation(routes, i) + '/100 · ' + r.supply.kits + ' kits · ' + surplus(r) + ' available for aid';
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
      const mediate = decision('Start mediation · ' + mediationSeconds + 's', 'mediate');
      const card = el('div', { className: 'pact' },
        el('b', { text: lines[i].name + ' ↔ ' + lines[j].name }), status, history, button, mediate, approve, dismiss);
      find('pacts').append(card);
      agreements.push(routes => {
        card.hidden = !routes[i].level || !routes[j].level;
        if (card.hidden) return;
        const p = routes[i].pacts[j];
        const established = trust(p) === 3;
        const pending = p.requester !== null;
        card.classList.toggle('pending', pending);
        card.classList.toggle('disputed', disputed(p));
        button.hidden = pending || disputed(p);
        mediate.hidden = !disputed(p) || !!p.mediation;
        mediate.disabled = store.conflict;
        approve.hidden = dismiss.hidden = !pending;
        approve.disabled = dismiss.disabled = store.conflict;
        status.textContent = p.mediation ? 'Mediating · ' + Math.ceil(p.mediation) + 's remaining' :
          disputed(p) ? 'Dispute · New aid talks paused until reconciliation.' :
          pending ?
          lines[p.requester].name + ' requests aid · ' + routes[p.requester].supply.unserved + ' missed service' :
          p.active ? (established ? 'Established · 2 kits per emergency' : 'Active · 1 kit per emergency') :
          p.talks ? 'Negotiating · ' + Math.ceil(p.talks) + 's' :
          willing(routes, i, j) ? 'Delegates ready' :
          (p.declined ? 'Declined. ' : '') + 'Needs surplus kits, a shared friendship or previous aid.';
        history.textContent = (p.strain === 1 ? 'Strained · ' : '') + 'Trust ' + trust(p) + '/3 · Kits sent → ' + p.sent + ' · ← ' + p.received;
        button.disabled = store.conflict;
        button.textContent = p.active ? 'End agreement' : p.talks ? 'Cancel talks' : 'Propose mutual aid';
        button.setAttribute('aria-pressed', String(p.active || p.talks > 0));
      });
    }
  }
  return routes => {
    const pending = routes.reduce((n, r) => n + Object.values(r.pacts).filter(p => p.requester !== null).length, 0);
    const disputes = routes.reduce((n, r) => n + Object.values(r.pacts).filter(disputed).length, 0);
    toggle.textContent = 'Regional assembly' + (pending ? ' · ' + pending + ' pending' : '') +
      (disputes ? ' · ' + disputes + (disputes === 1 ? ' dispute' : ' disputes') : '');
    if (panel.hidden) return;
    renderCouncil(routes);
    for (const update of delegates) update(routes);
    for (const update of agreements) update(routes);
    find('no-partners').hidden = routes.filter(r => r.level).length >= 2;
  };
}
