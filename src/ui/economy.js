import { hazards, incidentActive } from '../town/emergencies.js';
import { setupRegion } from './region.js';
import { setupMissions } from './missions.js';
import { events, policies } from '../town/council.js';
import { districts, districtFor } from '../town/districts.js';
import { develop, proposal } from '../town/society.js';
import { el } from './dom.js';
import { commodities } from '../town/economy.js';
import { facilities } from '../buildings/facilities.js';
import { MAX_EXPANSIONS } from '../data/layout.js';

export function setupEconomy(store, manager, operations, locate, session, expedition, railway) {
  const renderRegion = setupRegion(store, railway, locate);
  const renderMissions = setupMissions(store, expedition, locate);
  const bank = store.economy;
  const panel = document.querySelector('#economy');
  const clock = document.querySelector('#simulation');
  const find = selector => panel.querySelector(selector);
  const notice = find('[role=status]');
  const sites = find('#project-site');
  const blueprint = find('#blueprint');
  const expand = find('#open-sector');
  const build = find('#build-project');
  const tabs = panel.querySelectorAll('[data-view]');
  const permit = find('#crew-permit');
  let waiting = '';
  permit.onclick = () => {
    const state = operations.society.state;
    state.permit = state.permit ? null : permit.dataset.project;
    state.ready = false;
    waiting = '';
    store.save();
    render();
  };
  function renderCrew() {
    const c = operations.community();
    find('#crew-counts').textContent = c.surveys + (c.surveys === 1 ? ' survey' : ' surveys') +
      ' · ' + c.bonds.length + (c.bonds.length === 1 ? ' pair' : ' pairs');
    find('#survey-progress').value = c.seconds;
    find('#survey-team').textContent = c.team.length ? c.team.join(' + ') +
      (c.seconds ? ' · Scanning together' : ' · Meeting near the labs') :
      c.cooldown ? 'Next survey in ' + Math.ceil(c.cooldown) + ' s' : 'Waiting for two available robots';
    find('#follow-survey').disabled = !c.leader;
    find('#crew-last').textContent = c.last || 'Shared surveys and repairs strengthen partnerships.';
    const key = c.permit || proposal(bank);
    const project = facilities[key];
    const { credits, alloy, goods } = project.cost;
    find('#crew-plan').textContent = (c.permit ? 'Approved · ' : 'Proposed · ') + project.name;
    find('#crew-cost').textContent = credits + ' cr · ' + alloy + ' alloy · ' + goods + (goods === 1 ? ' good' : ' goods');
    permit.dataset.project = key;
    permit.textContent = c.permit ? 'Cancel permit' : 'Approve one ' + project.name.toLowerCase();
    find('#crew-wait').textContent = waiting || (c.permit ? 'Waiting for survey completion.' : project.description);
  }
  const voting = Object.entries(policies).map(([key, policy]) => {
    const bar = el('progress', { 'aria-label': policy.name + ' votes' });
    const count = el('b');
    find('#policy-tally').append(el('div', {}, el('span', { text: policy.name }), bar, count));
    return (tally, total) => {
      bar.max = total || 1;
      bar.value = tally[key];
      count.textContent = tally[key];
    };
  });
  const zones = districts.map(zone => {
    const name = el('b');
    const button = el('button', { type: 'button' }, name, el('small', { text: zone.benefit }));
    button.onclick = () => {
      const match = store.getState().placements.find(p => p.facility === zone.facility && districtFor(p.z) === zone);
      locate(match?.x ?? 0, zone.z);
    };
    find('#district-list').append(button);
    return counts => { name.textContent = zone.name + ' · ' + counts[zone.facility] + ' active'; };
  });

  function renderCouncil(c) {
    const leader = c.candidates[0];
    find('#leader-name').textContent = leader ? 'Leader · ' + leader.name : 'Awaiting residents';
    find('#term-time').textContent = leader ? 'Term ' + c.term + ' · ' + Math.ceil(c.electionIn) + 's' : '';
    find('#election-results').textContent = c.candidates.map(b => b.name + ' (' + b.votes + ')').join(' · ');
    const follow = find('#follow-leader');
    follow.disabled = !c.canFollow;
    follow.textContent = c.canFollow ? 'Follow leader' : 'Leader off the map';
    const policy = policies[c.policy];
    find('#policy-name').textContent = policy?.name || 'No active policy';
    find('#policy-effect').textContent = policy?.effect || '';
    find('#vote-time').textContent = leader ? 'Vote in ' + Math.ceil(c.ballotIn) + 's' : '';
    const total = Object.values(c.tally).reduce((a, b) => a + b, 0);
    for (const update of voting) update(c.tally, total);
    find('#event-time').textContent = leader ? 'Next event in ' + Math.ceil(c.eventIn) + 's' : '';
    const counts = bank.districts();
    for (const update of zones) update(counts);
  }
  let plots = [];
  let lastRefresh = -Infinity;

  function notify(text, error = false) {
    notice.textContent = text;
    notice.dataset.error = String(error);
  }

  const rows = Object.entries(commodities).map(([key, item]) => {
    const count = el('strong');
    const actions = ['buy', 'sell'].map(side => {
      const button = el('button', { id: side + '-' + key, type: 'button' });
      button.onclick = () => {
        const error = bank.trade(key, side, Number(button.dataset.price));
        notify(error || bank.balance().ledger[0], Boolean(error));
        render();
      };
      return button;
    });
    find('#market').append(el('div', { className: 'market-row' },
      el('div', {}, el('b', { text: item.name }), count, el('small', { text: 'Lot of ' + item.lot })),
      ...actions));
    return () => {
      const quote = bank.quote(key);
      count.textContent = Math.floor(bank.balance()[key]);
      for (const [i, side] of ['buy', 'sell'].entries()) {
        const price = quote[side];
        const button = actions[i];
        if (Number(button.dataset.price) === price) continue;
        button.dataset.price = price;
        button.textContent = (i ? 'Sell ' : 'Buy ') + price;
        button.setAttribute('aria-label', side + ' ' + item.lot + ' ' + (key === 'goods' ? 'good' : item.name) + ' for ' + price + ' credits');
      }
    };
  });

  for (const [key, project] of Object.entries(facilities)) {
    blueprint.add(new Option(project.name, key));
  }
  function refreshSites() {
    const prior = sites.value;
    plots = manager.freeCells();
    sites.replaceChildren(...plots.map(p => new Option(districtFor(p.z).name + ' · ' + p.x + ', ' + p.z, p.id)));
    if (plots.some(p => p.id === prior)) sites.value = prior;
    const full = manager.getGrid().expansions >= MAX_EXPANSIONS;
    sites.hidden = build.hidden = !plots.length;
    expand.hidden = Boolean(plots.length) || full;
    find('#plot-help').textContent = plots.length ? 'Choose an empty block' :
      full ? 'All plots are occupied. Remove a custom building to free a plot.' :
        'No empty blocks. Open a sector for three new plots.';
  }
  function render() {
    const s = bank.balance();
    find('#balance').textContent = s.credits.toLocaleString() + ' cr';
    find('#save-warning').hidden = store.saved;
    if (!store.saved) find('#save-warning').textContent = store.conflict ?
      'Another tab changed this town. Export this copy or reload to use the latest save.' :
      'Local save unavailable. Export a backup from World.';
    const council = operations.councilReport();
    const event = events[council.event];
    const emergency = railway.get()[0].emergency;
    const alert = find('#hazard-chip');
    alert.hidden = !incidentActive(emergency);
    if (!alert.hidden) alert.textContent = 'Regions · ' + hazards[emergency.kind].name +
      (emergency.phase === 'warning' ? ' in ' : ' · ') + Math.ceil(emergency.remaining) + 's';
    const chip = find('#event-chip');
    chip.hidden = !event || panel.open;
    if (!chip.hidden) chip.textContent = event.name + ' · ' + Math.ceil(council.remaining) + 's';
    if (!panel.open) return;
    find('#town-event').hidden = !event;
    if (event) find('#town-event').textContent = event.name + ' · ' + Math.ceil(council.remaining) + 's · ' + event.effect;
    find('#delivery-pay').textContent = council.event === 'fair' ? '9' : '5';
    if (!find('#council').hidden) renderCouncil(council);
    renderMissions();
    renderRegion();
    if (!find('#crew').hidden) renderCrew();
    const r = operations.report();
    const away = session.away;
    if (away) {
      const signed = n => (n > 0 ? '+' : '') + n;
      const report = find('#away-report');
      report.hidden = false;
      const time = away.seconds < 60 ? away.seconds + 's' : Math.floor(away.seconds / 60) + ' min';
      report.textContent = 'While away · ' + time + ' simulated · ' + signed(away.power) + ' power · ' +
        signed(away.alloy) + ' alloy · ' + signed(away.crates) + (away.crates === 1 ? ' crate' : ' crates');
    }
    find('#town-level').textContent = 'Town level ' + (1 + Math.floor(s.delivered / 25));
    find('#lifetime').textContent = s.delivered + ' deliveries · ' + r.fixes + ' repairs';
    find('#town-progress').value = s.delivered % 25;
    const remaining = 25 - s.delivered % 25;
    find('#next-level').textContent = remaining + (remaining === 1 ? ' delivery' : ' deliveries') + ' until the next 50 cr bonus';
    find('#save-state').textContent = store.saved ? 'Saved on this device · ' +
      new Date(store.getState().world.savedAt).toLocaleTimeString() : '';
    const cap = bank.capacity();
    find('#grid-power').textContent = Math.floor(s.power) + ' / ' + cap;
    find('progress').max = cap;
    find('progress').value = s.power;
    find('#generation').textContent = '+' + bank.output.toFixed(2) + ' power/s';
    find('#recovery').textContent = s.alloy >= 60 ? 'Recycling paused at 60' : '+' + bank.recovery().toFixed(2) + ' alloy/s';
    const state = r.fault ? 'Repair needed' : r.stock >= 3 ? 'Buffer full' :
      r.shortage || 'Assembly ' + Math.floor(s.progress * 100) + '%';
    find('#supply-line').textContent = state + ' · ' + r.stock + ' ready · ' + r.inTransit + ' in transit';
    for (const update of rows) update();
    const project = facilities[blueprint.value];
    const { credits, alloy, goods } = project.cost;
    const selected = plots.find(p => p.id === sites.value);
    const zone = selected && districtFor(selected.z);
    find('#project-details').textContent = project.description + ' · ' + bank.plants()[blueprint.value] + ' built' +
      (zone?.facility === blueprint.value ? ' · ' + zone.benefit : '');
    find('#project-cost').textContent = credits + ' cr · ' + alloy + ' alloy · ' + goods + (goods === 1 ? ' good' : ' goods');
    const ledger = find('#ledger');
    if (ledger.dataset.version !== JSON.stringify(s.ledger)) {
      ledger.dataset.version = JSON.stringify(s.ledger);
      const items = s.ledger.length ? s.ledger : ['Transactions will appear here.'];
      ledger.replaceChildren(...items.map(text => el('li', { text })));
    }
  }
  for (const button of tabs) button.onclick = () => {
    for (const tab of tabs) {
      tab.setAttribute('aria-pressed', String(tab === button));
      find('#' + tab.dataset.view).hidden = tab !== button;
    }
    notify('');
    refreshSites();
    render();
  };
  blueprint.onchange = () => { notify(''); render(); };
  expand.onclick = () => {
    manager.expand();
    refreshSites();
    notify('Sector opened. Choose a plot below.');
  };
  build.onclick = () => {
    const plot = plots.find(p => p.id === sites.value);
    if (!plot) return;
    const result = store.buildFacility(blueprint.value, plot.x, plot.z);
    if (result.ok) locate(plot.x, plot.z);
    notify(result.ok ? bank.balance().ledger[0] : result.errors[0], !result.ok);
    refreshSites();
    render();
  };
  panel.ontoggle = () => {
    find('#save-warning').hidden = store.saved;
    if (!store.saved) find('#save-warning').textContent = store.conflict ?
      'Another tab changed this town. Export this copy or reload to use the latest save.' :
      'Local save unavailable. Export a backup from World.';
    if (!panel.open) return;
    clock.open = false;
    notify('');
    refreshSites();
    render();
  };
  clock.addEventListener('toggle', () => { if (clock.open) panel.open = false; });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') panel.open = false;
    event.stopPropagation();
  });
  find('#download-town').onclick = () => {
    const file = new Blob([store.exportTown()], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'robot-town-' + Date.now() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  const input = find('#town-file');
  find('#load-town').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return notify('Town file exceeds 8 MB.', true);
    let replace;
    try {
      replace = store.prepareImport(await file.text());
    } catch {
      return notify('Invalid town file. Your town is unchanged.', true);
    }
    if (!confirm('Replace this town with the imported save? Export your current town first to keep a copy.')) return;
    try {
      replace();
      location.reload();
    } catch {
      notify('Could not save the imported town. Check browser storage.', true);
    }
  };
  render();
  return hidden => {
    if (hidden && panel.open) panel.open = false;
    if (panel.hidden !== hidden) panel.hidden = hidden;
    const now = performance.now();
    if (!hidden && now - lastRefresh > 250) {
      lastRefresh = now;
      const state = operations.society.state;
      if (state.ready && state.permit) {
        waiting = develop(store, state);
        if (!state.permit) {
          refreshSites();
          if (find('#crew').hidden) notify(waiting);
          waiting = '';
        }
      }
      render();
    }
  };
}
