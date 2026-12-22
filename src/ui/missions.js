import { el } from './dom.js';
import { assignment, duration, phase, reserve, sites } from '../town/missions.js';

export function setupMissions(store, missions, locate) {
  const panel = document.querySelector('#missions');
  const tab = document.querySelector('[data-view=missions]');
  const flight = panel.querySelector('progress');
  const title = panel.querySelector('strong');
  const auto = panel.querySelector('#auto-missions');
  const message = panel.querySelector('#mission-message');
  const log = panel.querySelector('#mission-log');
  const follow = panel.querySelector('[data-camera=Expedition]');
  const cards = sites.map((site, index) => {
    const location = el('button', { type: 'button', className: 'mission-location' });
    const action = el('button', { type: 'button' });
    const detail = el('small');
    const recruit = el('button', { type: 'button', text: 'Welcome to housing' });
    const card = el('div', { className: 'mission-card' },
      el('div', { className: 'sim-row' }, location, action), detail, recruit);
    panel.querySelector('#mission-sites').append(card);
    location.onclick = () => locate(site.x, site.z);
    action.onclick = () => {
      message.textContent = missions.launch(index, action.dataset.kind) || '';
      render();
    };
    recruit.onclick = () => {
      message.textContent = missions.recruit(index) || 'Rescued ' + site.survivor + ' joined housing.';
      render();
    };
    return state => {
      const r = state.regions[index];
      const job = assignment(state, index);
      const label = r.mapped ? site.name : 'Signal 0' + (index + 1);
      location.textContent = '⌖ ' + label;
      location.title = 'Center map on ' + label;
      card.dataset.active = String(state.flight?.index === index);
      action.dataset.kind = job.kind;
      action.textContent = r.cooldown > 0 ? 'Restocking · ' + Math.ceil(r.cooldown) + 's' : job.title;
      action.disabled = Boolean(state.flight || r.cooldown || store.economy.balance().power < job.cost);
      detail.textContent = job.cost + ' power → ' + job.reward;
      recruit.hidden = !r.rescued || r.joined;
    };
  });
  auto.onclick = () => {
    const state = missions.get();
    state.auto = !state.auto;
    store.save();
    message.textContent = '';
    render();
  };
  function render() {
    const state = missions.get();
    const f = state.flight;
    const remaining = f ? Math.ceil(duration - f.elapsed) : 0;
    tab.textContent = f ? 'Missions · ' + phase(f) + ' · ' + remaining + 's' : 'Missions';
    if (panel.hidden) return;
    const mapped = state.regions.filter(r => r.mapped).length;
    const rescued = state.regions.filter(r => r.rescued).length;
    title.textContent = mapped + '/3 charted · ' + rescued + '/2 rescued';
    const target = f && (state.regions[f.index].mapped ? sites[f.index].name : 'Signal 0' + (f.index + 1));
    panel.querySelector('#mission-target').textContent = f ? assignment(state, f.index).title + ' · ' + target : '';
    flight.value = f ? f.elapsed / duration : 0;
    follow.disabled = !f;
    auto.setAttribute('aria-pressed', String(state.auto));
    auto.textContent = state.auto ? 'Auto dispatch on' : 'Auto dispatch off';
    for (const update of cards) update(state);
    log.textContent = state.last ? 'Last return · ' + state.last : 'Chart a signal to reveal its resources and any stranded crew.';
    panel.querySelector('#mission-help').textContent = state.auto ?
      'Rescues first, then scans and supplies. Keeps ' + reserve + ' power in reserve.' :
      'Flights take ' + duration + 's. Auto dispatch spends power at launch and keeps ' + reserve + ' in reserve.';
  }
  render();
  return render;
}
