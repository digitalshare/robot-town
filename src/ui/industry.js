import { factoryStaff } from '../town/population.js';
import { machinery, rackCost, packingRate, factoryAccounts, factoryCost, orderSize, products, packingTime } from '../town/industry.js';
import { lines, describe } from '../town/region.js';
import { packingForecast, storageLimit, contractPrice, dispatchBlock, mills } from '../town/supply.js';
import { affected } from '../town/emergencies.js';
import { el } from './dom.js';

export function setupIndustry(find, railway, render) {
  const toggle = find('industry'), panel = find('factories');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    render();
  };
  const profit = find('profit'), accounts = find('accounts');
  profit.onclick = () => {
    accounts.hidden = !accounts.hidden;
    profit.setAttribute('aria-expanded', String(!accounts.hidden));
    render();
  };
  const rows = lines.map(line => {
    const net = el('strong'), summary = el('p');
    const row = el('div', { className: 'factory-row' },
      el('div', { className: 'econ-power' }, el('b', { text: line.name }), net), summary);
    find('breakdown').append(row);
    return r => {
      row.hidden = !r.factory.built;
      if (row.hidden) return 0;
      const result = factoryAccounts(r);
      net.textContent = result.net + ' cr';
      summary.textContent = result.earned + ' earned · ' + result.invested + ' invested · ' + result.pending + ' pending';
      return result.net;
    };
  });
  const cards = mills.map(({ to, input, output }, i) => {
    const feedback = el('p', { 'aria-live': 'polite' });
    const action = el('button', { className: 'factory-action', onclick: () => {
      const { mode, price } = action.dataset;
      feedback.textContent = railway.factoryAction(i, mode, Number(price)) || '';
      render();
    } });
    const recipe = el('p'), state = el('p'), totals = el('p'), quote = el('strong');
    const progress = el('progress', { max: packingTime, 'aria-label': products[i] + ' packing' });
    const efficiency = el('p', { className: 'factory-speed' });
    const upgrade = el('button', { className: 'factory-upgrade', onclick: () => {
      feedback.textContent = railway.factoryAction(i, 'upgrade', Number(upgrade.dataset.tier)) || '';
      render();
    } });
    const racks = el('button', { className: 'factory-racks', onclick: () => {
      feedback.textContent = railway.factoryAction(i, 'racks') || '';
      render();
    } });
    const forecast = el('p'), shortage = el('p', { className: 'factory-shortage', role: 'status' });
    const minimum = el('select', { className: 'factory-floor', onchange: () => {
      feedback.textContent = railway.factoryAction(i, 'renew', Number(minimum.value)) || '';
      render();
    } }, el('option', { value: '0', text: 'Off' }),
    Array.from({ length: 11 }, (_, j) => el('option', { value: j + 9, text: j + 9 + ' cr or more' })));
    const automation = el('div', {}, el('label', {}, 'Auto-renew ', minimum), forecast, shortage);
    const improvements = el('div', { className: 'factory-options' }, efficiency, upgrade, racks);
    const card = el('div', { className: 'factory' }, el('b', { text: lines[i].name + ' · ' + products[i] }),
      recipe, quote, state, progress, action, feedback, automation, totals, improvements);
    panel.append(card);
    return routes => {
      const r = routes[i], f = r.factory;
      card.hidden = !r.level;
      if (card.hidden) return;
      const linked = routes[to].level > 0;
      const price = contractPrice(routes, i);
      const mode = !f.built ? 'build' : f.remaining ? 'cancel' : 'sign';
      const reason = railway.factoryCheck(i, mode);
      const rate = packingRate(r);
      automation.hidden = !f.built || !linked;
      if (!automation.hidden) {
        minimum.value = String(f.floor);
        minimum.disabled = !!railway.factoryCheck(i, 'renew');
        const { target, missing, seconds } = packingForecast(r);
        const scope = f.remaining ? 'Current order' : 'Next order';
        forecast.textContent = scope + ' · ' + (target - missing) + '/' + target + ' packable' +
          (seconds ? ' · ~' + seconds + 's excluding dispatch delays' : '');
        shortage.textContent = missing ? 'Short ' + missing + ' ' + input + ' for this forecast' : '';
      }
      improvements.hidden = !f.built;
      if (f.built) {
        efficiency.textContent = factoryStaff(r) + '/' + f.tier + ' operators · ' + (100 * rate) + '% packing speed';
        const next = machinery[f.tier];
        upgrade.hidden = !next;
        if (next) {
          const reason = railway.factoryCheck(i, 'upgrade');
          upgrade.dataset.tier = f.tier;
          upgrade.disabled = !!reason;
          upgrade.textContent = next.name + ' · +1 job · ' + (reason || describe(next.cost));
        }
        racks.hidden = r.racks;
        const reason = railway.factoryCheck(i, 'racks');
        racks.disabled = !!reason;
        racks.textContent = reason || 'Warehouse +4 slots · ' + describe(rackCost);
      }
      recipe.textContent = r.supply.output + '/' + storageLimit(r) + ' ' + output + ' · Pack 2 in ' + packingTime / rate +
        's → ' + (linked ? lines[to].name : 'Undeveloped site');
      quote.textContent = !linked ? '' : f.remaining || f.cargo ?
        (f.remaining + Number(!!f.cargo)) + ' pending · ' + (f.rate || f.cargo) + ' cr each' :
        'Offer · ' + orderSize + ' shipments × ' + price + ' cr';
      const paused = r.sheltered || affected(routes, i, 'quake');
      const packing = f.processing ? (paused ? 'Packing paused' : 'Packing · ' + Math.ceil(f.processing / rate) + 's') :
        f.ready ? 'Packed' : f.remaining ? paused ? 'Factory paused' : 'Waiting for exports' : '';
      const delivery = f.cargo ? 'Airborne · ' + Math.ceil(r.supply.transit) + 's' :
        f.ready && f.remaining ? dispatchBlock(routes, i) : '';
      state.textContent = [packing, delivery].filter(Boolean).join(' · ');
      progress.hidden = !f.processing;
      progress.value = packingTime - f.processing;
      action.dataset.mode = mode;
      action.dataset.price = price;
      action.disabled = !!reason;
      action.textContent = f.floor && !f.remaining ? (f.cargo ? 'Awaiting final delivery' :
        price < f.floor ? 'Waiting for ' + f.floor + ' cr · bid ' + price + ' cr' : 'Auto-renew active') : reason || (mode === 'build' ? 'Build factory · ' + describe(factoryCost) :
        mode === 'cancel' ? (f.floor ? 'Cancel orders and auto-renew' : 'Cancel unshipped orders') : 'Sign contract · ' + price * orderSize + ' cr total');
      totals.textContent = f.built ? f.delivered + ' delivered · ' + f.earned + ' cr earned' : '';
    };
  });
  return routes => {
    const pending = routes.reduce((sum, r) => sum + r.factory.remaining + Number(!!r.factory.cargo), 0);
    const shortages = routes.filter(r => (r.factory.remaining || r.factory.floor) && packingForecast(r).missing).length;
    toggle.textContent = 'Factories and contracts' + (pending ? ' · ' + pending + ' pending' : '') +
      (shortages ? ' · Shortages ' + shortages : '');
    if (panel.hidden) return;
    profit.hidden = !routes.some(r => r.factory.built);
    if (!accounts.hidden) find('net').textContent = rows.reduce((sum, update, i) => sum + update(routes[i]), 0) + ' cr';
    find('factory-empty').hidden = routes.some(r => r.level);
    cards.forEach(update => update(routes));
  };
}
