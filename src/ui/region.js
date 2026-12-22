import { lines, stages, describe, freightPower, trainPhase, tripTime } from '../town/region.js';

export function setupRegion(store, railway, locate) {
  const panel = document.querySelector('#regions');
  const find = id => panel.querySelector('#rail-' + id);
  const select = find('site'), send = find('send'), build = find('build'), auto = find('auto');
  const message = find('message');
  const index = () => select.selectedIndex;
  lines.forEach((_, i) => select.add(new Option('Signal 0' + (i + 1), i)));
  let chosen = false;
  select.onchange = () => { chosen = true; message.textContent = ''; render(); };
  find('locate').onclick = () => {
    const line = lines[index()];
    locate(line.x - 3, line.z, 2.4);
  };
  find('home').onclick = () => locate(0, 0, 1);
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
    find('stage').textContent = line.industry + ' · ' + stage.homes +
      (stage.homes === 1 ? ' local robot · ' : ' local robots · ') + r.trips + (r.trips === 1 ? ' round trip' : ' round trips');
    find('offer').textContent = describe(line.cost) + ' + ' + freightPower + ' power → ' + describe(line.cargo);
    find('service').hidden = !r.level;
    if (r.level) {
      const inTransit = r.elapsed !== null;
      const countdown = Math.ceil((1 - r.progress) * stage.seconds);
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
      find('cost').textContent = describe(next.cost) + ' · ' + next.homes + (next.homes === 1 ? ' robot · ' : ' robots · ') +
        next.seconds + 's per lot' + (reason ? ' · ' + reason : '');
      build.textContent = (r.level ? 'Upgrade to ' : 'Build ') + next.name.toLowerCase();
      build.dataset.level = r.level;
      build.disabled = Boolean(reason);
    }
  }
  return render;
}
