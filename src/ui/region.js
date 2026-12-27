import { setupIndustry } from './industry.js';
import { setupPassengers } from './passengers.js';
import { setupEmergencies } from './emergencies.js';
import { affected } from '../town/emergencies.js';
import { setupAssembly } from './assembly.js';
import { contacts, mate, friendship, gatheringTime, gatheringWeight, personality, festivalDue, festivalActive, kitDemand } from '../town/community.js';
import { buildTime, recommendation, reserve, shortfall, fundingGap, works, regionalPlan } from '../town/planning.js';
import { lines, stages, describe, trainCost, trainPhase, tripTime } from '../town/region.js';

import { mills, dispatchBlock, storageLimit, batchTime, marketQuote, serviceTime } from '../town/supply.js';
import { el } from './dom.js';
import { localJobs, satisfaction, civicTarget, census, projects, routine, residentName, lotSeconds, moveInterval } from '../town/population.js';

export function setupRegion(store, railway, locate) {
  const panel = document.querySelector('#regions');
  const find = id => panel.querySelector('#rail-' + id);
  const select = find('site'), send = find('send'), build = find('build'), auto = find('auto');
  const message = find('message');
  const index = () => select.selectedIndex;
  lines.forEach((_, i) => select.add(new Option('Signal 0' + (i + 1), i)));
  const renderIndustry = setupIndustry(find, railway, render);
  const renderPassengers = setupPassengers(find, railway, render);
  const renderEmergencies = setupEmergencies(find, railway, store, render);
  const renderAssembly = setupAssembly(find, railway, store, render);
  const network = find('network'), flows = find('flows');
  network.onclick = () => {
    flows.hidden = !flows.hidden;
    network.setAttribute('aria-expanded', String(!flows.hidden));
    render();
  };
  const cards = mills.map(({ input, output, to }, i) => {
    const name = el('b'), health = el('strong'), inventory = el('p'), status = el('p');
    const toggle = el('button', { onclick: () => { railway.toggleSupply(i); render(); } });
    const agreement = el('button', { onclick: () => { railway.toggleBarter(i); render(); } });
    const depot = el('button', { onclick: () => { railway.buildDepot(i); render(); } });
    const report = el('p');
    const link = el('div', { className: 'mill-link' }, agreement, report, depot);
    const follow = el('button', { text: 'Follow cargo drone', dataset: { camera: 'Freight', line: i } });
    const upkeep = el('p'), feedback = el('p', { 'aria-live': 'polite' });
    function tradeButton(side) {
      return el('button', { onclick: event => {
        const error = railway.tradeLocal(i, side, Number(event.currentTarget.dataset.price));
        feedback.textContent = error || store.economy.balance().ledger[0];
        render();
      } });
    }
    const buy = tradeButton('buy'), sell = tradeButton('sell');
    const body = el('div', {}, inventory, status, toggle, follow, upkeep,
      el('div', { className: 'mill-market' }, buy, sell), feedback, link);
    find('mills').append(el('div', { className: 'mill' },
      el('div', { className: 'econ-power' }, name, health), body));
    return (routes, mapped) => {
      const r = routes[i], s = r.supply;
      name.textContent = mapped[i].mapped ? lines[i].name : 'Signal 0' + (i + 1);
      body.hidden = !r.level;
      health.textContent = r.level ? r.residents.length + (r.residents.length === 1 ? ' bot · ' : ' bots · ') + satisfaction(r) + '% satisfied' : 'Offline';
      if (!r.level) return;
      const capacity = storageLimit(r);
      const production = r.sheltered ? 'Evacuation · mill paused' : affected(routes, i, 'quake') ? 'Tremor · mill paused' : !s.input ? 'Needs ' + input : s.output === capacity ? 'Warehouse full' :
        'Next batch in ' + Math.ceil(batchTime - s.progress) + 's';
      inventory.textContent = s.input + '/' + capacity + ' ' + input + ' → ' + s.output + '/' + capacity +
        ' ' + output + ' · ' + production;
      status.textContent = (s.batches >= civicTarget ? 'Hall open' : 'Hall ' + s.batches + '/' + civicTarget) +
        ' · ' + (dispatchBlock(routes, i) || 'Ready');
      toggle.textContent = (s.enabled ? 'Stop' : 'Auto-send') + ' ' + output + ' → ' +
        (mapped[to].mapped ? lines[to].name : 'Signal 0' + (to + 1));
      follow.hidden = !s.transit;
      const quote = marketQuote(routes, i);
      buy.dataset.price = quote.buy;
      sell.dataset.price = quote.sell;
      buy.textContent = 'Buy 1 ' + input + ' · ' + quote.buy + ' cr';
      sell.textContent = 'Sell 2 ' + output + ' · ' + quote.sell + ' cr';
      buy.disabled = store.conflict || !quote.space || store.economy.balance().credits < quote.buy;
      sell.disabled = store.conflict || s.output < 2;
      upkeep.textContent = s.kits + ' kits · ' + kitDemand(r) + ' due in ' + Math.ceil(serviceTime - s.service) +
        's' + (s.unserved ? ' · Missed service: ' + s.unserved : '');
      const partner = routes[to].supply;
      link.hidden = !routes[to].level;
      agreement.disabled = store.conflict || s.enabled || !!r.factory.floor || !!r.factory.remaining;
      agreement.setAttribute('aria-pressed', String(s.barter));
      agreement.textContent = s.enabled ? 'Stop auto-send to barter' :
        (s.barter ? 'End barter' : 'Sign barter agreement') + ' · ' + lines[to].name;
      report.textContent = s.exchanges + (s.exchanges === 1 ? ' exchange · ' : ' exchanges · ') + (s.depot ? 'Joint depot open · 8s flights' :
        s.building ? 'Building depot · ' + Math.ceil(s.building) + 's' :
        s.barter ? 'Depot stock · ' + s.output + ' ' + output + ' + ' + partner.output + ' ' + mills[to].output :
        'Send 2 ' + output + ' for 1 spare kit');
      depot.hidden = !s.barter || s.depot || !!s.building;
      depot.disabled = store.conflict || s.output < 2 || partner.output < 2;
      depot.textContent = 'Build joint depot · 2 exports each';
      toggle.disabled = store.conflict || !!r.factory.floor || !!r.factory.remaining || s.barter || (!routes[to].level && !s.enabled);
      toggle.setAttribute('aria-pressed', String(s.enabled));
    };
  });
  const board = find('board'), ranked = find('ranked'), upgrades = find('upgrades');
  find('works').onclick = () => {
    board.hidden = !board.hidden;
    find('works').setAttribute('aria-expanded', String(!board.hidden));
    render();
  };
  upgrades.onclick = () => { railway.toggleUpgrades(index()); render(); };
  function timing(cost, elapsed) {
    const gap = fundingGap(cost, store.economy.balance());
    return gap ? 'Waiting for ' + describe(gap) : Math.ceil(buildTime - elapsed) + 's left';
  }
  const rows = new Map();
  function workRow(i, key) {
    const project = works[key];
    const label = el('p'), status = el('p');
    const bar = el('progress', { max: buildTime, 'aria-label': lines[i].name + ' ' + project.name });
    const approve = el('button', { onclick: () => { railway.toggleWork(i, key); render(); } });
    const view = el('button', { text: 'View site', onclick: () => {
      chosen = true;
      select.selectedIndex = i;
      find('locate').click();
    } });
    const node = el('div', { className: 'work-row' },
      el('b', { text: lines[i].name + ' · ' + project.name }), label, status, bar,
      el('div', { className: 'sim-row' }, approve, view));
    return { node, update(r, reason) {
      const d = r.development, approved = d.project === key;
      label.textContent = reason + ' · ' + project.effect;
      status.textContent = describe(project.cost) + (approved ? ' · ' + timing(project.cost, d.workTime) : '');
      bar.hidden = !approved;
      bar.value = approved ? d.workTime : 0;
      approve.disabled = store.conflict || Boolean(d.project && !approved);
      approve.textContent = approved ? 'Cancel project' : 'Approve once';
      approve.setAttribute('aria-pressed', String(approved));
    } };
  }
  function renderBoard(routes) {
    const proposals = regionalPlan(routes);
    const nodes = proposals.map(({ i, key, reason }) => {
      const id = i + key;
      if (!rows.has(id)) rows.set(id, workRow(i, key));
      const row = rows.get(id);
      row.update(routes[i], reason);
      return row.node;
    });
    if (ranked.children.length !== nodes.length || nodes.some((node, i) => ranked.children[i] !== node)) {
      ranked.replaceChildren(...nodes);
    }
    const installed = routes.flatMap((r, i) => Object.keys(works).filter(k => r[k])
      .map(k => lines[i].name + ' · ' + works[k].name));
    find('installed').textContent = installed.length ? 'Completed — ' + installed.join(' / ') :
      nodes.length ? '' : 'Build an outpost to start planning.';
  }
  function renderGrowth(i, r) {
    const next = stages[r.level + 1], d = r.development;
    find('growth').hidden = !next;
    if (!next) return;
    find('next').textContent = next.name;
    const reason = railway.check(i, 'build');
    const remaining = stages.slice(r.level + 1).map(stage => stage.name + ' · ' + describe(stage.cost));
    find('terms').textContent = remaining.join(' / ') + '. ' +
      (reason || (d.upgrades ? timing(next.cost, d.upgradeTime) : '20s per stage. Town reserves apply.'));
    const bar = find('upgrade-progress');
    bar.max = buildTime;
    bar.hidden = !d.upgrades;
    bar.value = d.upgradeTime;
    upgrades.disabled = store.conflict;
    upgrades.setAttribute('aria-pressed', String(d.upgrades));
    upgrades.textContent = d.upgrades ? 'Stop stage upgrades' : 'Auto-upgrade through trade hub';
  }
  let chosen = false;
  find('incident').onclick = () => {
    const e = railway.get()[0].emergency;
    if (e.site === null) return;
    chosen = true;
    select.selectedIndex = e.site;
    railway.visit(-1);
    const line = lines[e.site];
    locate(line.x - 8, line.z + 2, Math.min(5, 3.4 * innerWidth / innerHeight), 11);
    render();
  };
  select.onchange = () => {
    chosen = true;
    message.textContent = '';
    if (railway.interior >= 0) find('locate').click();
    render();
  };
  find('locate').onclick = () => {
    railway.visit(-1);
    const line = lines[index()];
    locate(line.x - 10, line.z + 2, Math.min(3, 2.4 * innerWidth / innerHeight), 9.5);
    render();
  };
  find('home').onclick = () => {
    railway.visit(-1);
    locate(0, 0, 1);
    render();
  };
  const visit = find('visit'), picker = find('resident'), shift = find('shift');
  visit.onclick = () => {
    if (railway.interior >= 0) return find('locate').click();
    const line = lines[index()];
    railway.visit(index());
    locate(line.x - 9, line.z + 2, Math.min(5, 3.4 * innerWidth / innerHeight), 9.5);
    render();
  };
  picker.onchange = render;
  shift.onclick = () => {
    railway.setWorkshop(index(), railway.get()[index()].closed);
    render();
  };
  for (const [key, project] of Object.entries(projects)) {
    const button = document.createElement('button');
    button.id = 'rail-' + key;
    button.onclick = () => {
      message.textContent = railway.expand(index(), key) || project.name + ' built.';
      render();
    };
    find('projects').append(button);
  }

  const planner = find('planner'), progress = find('construction');
  progress.max = buildTime;
  planner.onclick = () => {
    railway.togglePlanner(index());
    render();
  };
  function renderPlan(r) {
    const { enabled, elapsed } = r.plan;
    const { key, reason } = recommendation(r);
    const complete = r.housing && r.workshop;
    const missing = key && shortfall(key, store.economy.balance());
    const running = enabled && key && !missing;
    find('proposal').textContent = key ? projects[key].name : complete ? 'Complete' : 'Idle';
    find('reason').textContent = reason + (key ? ' ' + describe(projects[key].cost) : '') +
      (missing ? ' · Short by ' + describe(missing) : running ? ' · ' + Math.ceil(buildTime - elapsed) + 's left' : '');
    progress.hidden = !enabled || !key;
    progress.value = r.plan.key === key ? elapsed : 0;
    find('budget').hidden = planner.hidden = complete;
    find('budget').textContent = 'Auto-builds the dormitory and workshop as needed. Keeps ' + describe(reserve) + ' in town.';
    planner.disabled = store.conflict;
    planner.textContent = enabled ? 'Stop automatic construction' : 'Enable automatic construction';
    planner.setAttribute('aria-pressed', String(enabled));
  }

  for (const mode of ['open', 'pairs']) {
    find(mode).onclick = () => {
      if (railway.get()[index()].community.pairs !== (mode === 'pairs')) railway.toggleGathering(index());
      render();
    };
  }

  const festival = find('festival');
  festival.onclick = () => { railway.bookFestival(index()); render(); };
  function renderCommunity(i, r, bot) {
    const c = r.community;
    const n = c.households.length;
    find('households').textContent = n + (n === 1 ? ' household' : ' households') + ' · ' + satisfaction(r) + '% satisfied';
    const countdown = Math.ceil((gatheringTime - r.time + 60) % 60);
    const event = r.sheltered ? 'Gatherings paused' : r.residents.length < 2 ? 'Needs two residents' :
      gatheringWeight(r) === 1 ? 'Gathering in the commons' : 'Next gathering in ' + countdown + 's';
    const celebrating = festivalActive(r);
    find('gathering').textContent = (celebrating ? 'Lantern festival' : event) + ' · ' + c.meetings + ' held';
    const automatic = !c.booked && festivalDue(r);
    festival.disabled = store.conflict || automatic || (!c.booked && (r.residents.length < 2 || c.since < 2));
    festival.textContent = c.booked ? 'Cancel lantern festival' : automatic ? 'Hall festival scheduled' :
      c.since < 2 ? 'Festival unlocks in ' + (2 - c.since) + (c.since ? ' gathering' : ' gatherings') : 'Host festival next gathering';
    find('festival-info').textContent = (celebrating || festivalDue(r) ?
      'Festival · All neighbors gain 2 points, plus 1 for a Host.' :
      'Free festivals replace one gathering. Community halls host every fourth gathering.') +
      ' · ' + c.festivals + ' held';
    for (const mode of ['open', 'pairs']) {
      find(mode).setAttribute('aria-pressed', String(c.pairs === (mode === 'pairs')));
      find(mode).disabled = store.conflict;
    }
    find('social-help').textContent = (c.pairs ? 'Pairs gain 2 points. An odd guest gains 1.' :
      'Everyone gains 1 point with each neighbor.') + ' Friends at 2, household at 4 if both are free.';
    const partner = mate(c, bot.id);
    find('housemate').textContent = partner ? 'Sharing 1 kit with ' + residentName({ id: partner }) : 'Independent resident';
    const trait = personality(bot.id);
    find('personality').textContent = trait.name + ' · ' + trait.effect;
    const routes = railway.get();
    const list = find('contacts');
    const labels = contacts(routes, bot.id).map(({ id, points }) => {
      const home = routes.findIndex(route => route.residents.some(other => other.id === id));
      const relation = id === partner ? 'Housemate' : points >= friendship ? 'Friend' : 'Acquaintance';
      return residentName({ id }) + ' · ' + relation + ' · ' + points + (points === 1 ? ' point' : ' points') +
        (home === i ? '' : ' · ' + lines[home].name);
    });
    if (!labels.length) labels.push('No connections yet.');
    if (list.dataset.labels !== labels.join('|')) {
      list.dataset.labels = labels.join('|');
      list.replaceChildren(...labels.map(text => el('li', { text })));
    }
  }

  function renderCity(i, r) {
    renderPlan(r);
    renderGrowth(i, r);
    const { beds, jobs, count, employed, demand, openings, seeking } = census(r);
    find('beds').textContent = count + '/' + beds + ' beds occupied';
    find('jobs').textContent = employed + '/' + jobs + ' jobs filled';
    const needs = [];
    if (r.incoming) needs.push(r.incoming + ' commuting in');
    if (r.commuters.length) needs.push(r.commuters.length + ' commuting out');
    if (demand) needs.push('Beds needed: ' + demand);
    if (seeking) needs.push('Seeking work: ' + seeking);
    if (r.sheltered) needs.push('Migration paused');
    else if (openings) needs.push('Next arrival in ' + Math.ceil(moveInterval - r.time % moveInterval) + 's');
    find('demand').textContent = needs.join(' · ') || (r.workshop && !r.closed ? 'All jobs filled' : 'All workers housed · Add jobs to attract residents');
    for (const [key, project] of Object.entries(projects)) {
      const button = find(key);
      button.hidden = r[key];
      if (button.hidden) continue;
      const reason = railway.check(i, key);
      button.disabled = Boolean(reason);
      button.textContent = project.name + ' ' + project.effect + ' · ' + describe(project.cost) + (reason ? ' · ' + reason : '');
    }
    shift.hidden = !r.workshop;
    shift.textContent = r.closed ? 'Reopen workshop (+2 jobs)' : 'Close workshop (−2 jobs)';
    const inside = railway.interior === i;
    visit.setAttribute('aria-pressed', String(inside));
    visit.textContent = inside ? 'Leave interior' : 'View interior';
    find('inside').hidden = !inside;
    if (!inside) return;
    const ids = r.residents.map(bot => bot.id).join(',');
    if (picker.dataset.ids !== ids) {
      const prior = picker.value;
      picker.replaceChildren(...r.residents.map(bot => new Option(residentName(bot), bot.id)));
      if (r.residents.some(bot => String(bot.id) === prior)) picker.value = prior;
      picker.dataset.ids = ids;
    }
    const j = picker.selectedIndex, bot = r.residents[j];
    railway.highlight(bot.id);
    renderCommunity(i, r, bot);
    const contract = r.commuters.find(job => job.id === bot.id);
    const role = contract ? 'Works at ' + lines[contract.to].name : j >= jobs ? 'Unassigned' : j >= localJobs(r) ? 'Factory operator' : j === 0 ? 'Operator' : j === 1 ? 'Dispatcher' : 'Technician';
    const activity = routine(r, j);
    find('activity').textContent = 'Bay ' + (j + 1) + ' · ' + role + ' · ' + activity.action +
      ' · ' + activity.room + ' · From ' + lines[bot.origin].name;
  }
  find('chart').onclick = () => document.querySelector('[data-view=missions]').click();
  build.onclick = () => {
    const result = railway.build(index(), Number(build.dataset.level));
    if (!result) find('locate').click();
    message.textContent = result || lines[index()].name + ' developed.';
    render();
  };
  send.onclick = () => {
    message.textContent = railway.send(index()) || '';
    render();
  };
  auto.onclick = () => {
    railway.toggle(index());
    message.textContent = '';
    render();
  };

  function render() {
    if (panel.hidden) return;
    const routes = railway.get();
    const mapped = store.getState().missions.regions;
    renderIndustry(routes);
    renderPassengers(routes);
    renderEmergencies(routes);
    renderAssembly(routes);
    if (!board.hidden) renderBoard(routes);
    if (!flows.hidden) cards.forEach(update => update(routes, mapped));
    if (!chosen) {
      const first = mapped.findIndex(site => site.mapped);
      if (first >= 0) {
        select.selectedIndex = first;
        chosen = true;
      }
    }
    const i = index(), r = routes[i], line = lines[i];
    const stage = stages[r.level], next = stages[r.level + 1];
    const total = routes.filter(route => route.level).length;
    find('total').textContent = total + '/3 linked';
    lines.forEach((site, j) => {
      const label = mapped[j].mapped ? site.name + ' · ' + stages[routes[j].level].name : 'Signal 0' + (j + 1) + ' · Uncharted';
      if (select.options[j].text !== label) select.options[j].text = label;
    });
    find('locked').hidden = mapped[i].mapped;
    find('region').hidden = !mapped[i].mapped;
    if (!mapped[i].mapped) return;
    find('stage').textContent = line.industry + ' · ' + r.residents.length +
      (r.residents.length === 1 ? ' local robot · ' : ' local robots · ') + r.trips + (r.trips === 1 ? ' round trip' : ' round trips');
    find('offer').textContent = describe(line.cost) + ' + ' + trainCost(r) + ' power → ' + describe(line.cargo);
    find('service').hidden = !r.level;
    if (r.level) {
      renderCity(i, r);
      const inTransit = r.elapsed !== null;
      const countdown = Math.ceil((1 - r.progress) * lotSeconds(r, stage.seconds));
      find('stock').textContent = 'Local stock ' + r.stock + '/' + r.level +
        (r.stock < r.level ? ' · Restocks in ' + countdown + 's' : ' · Ready');
      find('progress').value = (r.elapsed ?? 0) / tripTime;
      find('follow').dataset.line = String(i);
      const reason = railway.check(i, 'send');
      send.disabled = Boolean(reason);
      find('state').textContent = inTransit ? trainPhase(r) + ' · ' + Math.ceil(tripTime - r.elapsed) + 's to return' :
        (r.auto ? railway.check(i, 'send', true) : reason) || 'At depot · ' + tripTime + 's round trip';
      auto.textContent = r.auto ? 'Stop recurring trade' : 'Enable recurring trade';
      auto.setAttribute('aria-pressed', String(r.auto));
    }
    find('development').hidden = !next;
    if (next) {
      const reason = railway.check(i, 'build');
      const beds = next.homes + (r.housing ? 2 : 0);
      find('cost').textContent = describe(next.cost) + ' · ' + beds + (beds === 1 ? ' bed · ' : ' beds · ') +
        next.seconds + 's base per lot' + (reason ? ' · ' + reason : '');
      build.textContent = (r.level ? 'Upgrade to ' : 'Build ') + next.name.toLowerCase();
      build.dataset.level = r.level;
      build.disabled = Boolean(reason);
    }
  }
  return render;
}
