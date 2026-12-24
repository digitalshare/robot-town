import { factoryCost, orderSize, products, packingTime } from '../town/industry.js';
import { lines, describe } from '../town/region.js';
import { contractPrice, dispatchBlock, mills } from '../town/supply.js';
import { affected } from '../town/emergencies.js';
import { el } from './dom.js';

export function setupIndustry(find, railway, render) {
  const toggle = find('industry'), panel = find('factories');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    render();
  };
  const cards = mills.map(({ to, output }, i) => {
    const feedback = el('p', { 'aria-live': 'polite' });
    const action = el('button', { onclick: () => {
      const { mode, price } = action.dataset;
      feedback.textContent = railway.factoryAction(i, mode, Number(price)) || '';
      render();
    } });
    const recipe = el('p'), state = el('p'), totals = el('p'), quote = el('strong');
    const progress = el('progress', { max: packingTime, 'aria-label': products[i] + ' packing' });
    const card = el('div', { className: 'factory' }, el('b', { text: lines[i].name + ' · ' + products[i] }),
      recipe, quote, state, progress, action, feedback, totals);
    panel.append(card);
    return routes => {
      const r = routes[i], f = r.factory;
      card.hidden = !r.level;
      if (card.hidden) return;
      const linked = routes[to].level > 0;
      const price = contractPrice(routes, i);
      const mode = !f.built ? 'build' : f.remaining ? 'cancel' : 'sign';
      const reason = railway.factoryCheck(i, mode);
      recipe.textContent = r.supply.output + ' ' + output + ' stored · Pack 2 in ' + packingTime +
        's → ' + (linked ? lines[to].name : 'Undeveloped site');
      quote.textContent = !linked ? '' : f.remaining || f.cargo ?
        (f.remaining + Number(!!f.cargo)) + ' pending · ' + (f.rate || f.cargo) + ' cr each' :
        'Offer · ' + orderSize + ' shipments × ' + price + ' cr';
      const paused = r.sheltered || affected(routes, i, 'quake');
      const packing = f.processing ? (paused ? 'Packing paused' : 'Packing · ' + Math.ceil(f.processing) + 's') :
        f.ready ? 'Packed' : f.remaining ? paused ? 'Factory paused' : 'Waiting for exports' : '';
      const delivery = f.cargo ? 'Airborne · ' + Math.ceil(r.supply.transit) + 's' :
        f.ready && f.remaining ? dispatchBlock(routes, i) : '';
      state.textContent = [packing, delivery].filter(Boolean).join(' · ');
      progress.hidden = !f.processing;
      progress.value = packingTime - f.processing;
      action.dataset.mode = mode;
      action.dataset.price = price;
      action.disabled = !!reason;
      action.textContent = reason || (mode === 'build' ? 'Build factory · ' + describe(factoryCost) :
        mode === 'cancel' ? 'Cancel unshipped orders' : 'Sign contract · ' + price * orderSize + ' cr total');
      totals.textContent = f.built ? f.delivered + ' delivered · ' + f.earned + ' cr earned' : '';
    };
  });
  return routes => {
    const pending = routes.reduce((sum, r) => sum + r.factory.remaining + Number(!!r.factory.cargo), 0);
    toggle.textContent = 'Factories and contracts' + (pending ? ' · ' + pending + ' pending' : '');
    if (panel.hidden) return;
    find('factory-empty').hidden = routes.some(r => r.level);
    cards.forEach(update => update(routes));
  };
}
