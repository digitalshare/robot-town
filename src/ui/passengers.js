import { lines, autoReserve } from '../town/region.js';
import { residentName } from '../town/population.js';
import { fare, roundTrip, travelPhase } from '../town/passengers.js';

function options(select, entries) {
  const keys = entries.map(([key]) => key).join(',');
  if (select.dataset.keys === keys) return;
  const prior = select.value;
  select.replaceChildren(...entries.map(([key, label]) => new Option(label, key)));
  if (entries.some(([key]) => String(key) === prior)) select.value = prior;
  select.dataset.keys = keys;
}

export function setupPassengers(find, railway, render) {
  const toggle = find('passengers'), panel = find('travel'), info = find('itinerary');
  const origin = find('origin'), destination = find('destination'), rider = find('rider');
  const board = find('board-passenger'), bar = find('flight');
  bar.max = roundTrip;
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    render();
  };
  origin.onchange = destination.onchange = rider.onchange = render;
  board.onclick = () => {
    railway.boardPassenger(Number(origin.value), Number(destination.value), Number(rider.value));
    render();
  };
  return routes => {
    const from = routes.findIndex(r => r.journey);
    const trip = routes[from]?.journey;
    toggle.textContent = 'Passenger network' + (trip ? ' · ' + travelPhase(trip) : '');
    if (panel.hidden) return;
    const sites = routes.flatMap((r, i) => r.level ? [[i, lines[i].name]] : []);
    find('booking').hidden = !!trip || sites.length < 2;
    bar.hidden = find('chase').hidden = !trip;
    const count = routes.reduce((sum, r) => sum + r.visits, 0);
    find('visits').textContent = 'Completed visits · ' + count;
    if (trip) {
      info.textContent = residentName(trip) + ' · ' + lines[from].name + ' ↔ ' + lines[trip.to].name +
        ' · ' + travelPhase(trip) + ' · Home in ' + Math.ceil(roundTrip - trip.elapsed) + 's' +
        (trip.host ? ' · Met ' + residentName({ id: trip.host }) + ' (+1 bond)' : '');
      bar.value = trip.elapsed;
      return;
    }
    if (sites.length < 2) {
      info.textContent = 'Develop two settlements to open a passenger route.';
      return;
    }
    options(origin, sites);
    const i = Number(origin.value);
    options(destination, sites.filter(([j]) => j !== i));
    options(rider, routes[i].residents.map(bot => [bot.id, residentName(bot)]));
    const error = railway.passengerCheck(i, Number(destination.value), Number(rider.value));
    info.textContent = error || 'Visit a delegate to gain one bond point. Round trips take ' +
      roundTrip + 's and keep ' + autoReserve + ' power in reserve.';
    board.textContent = 'Book round trip · ' + fare + ' power';
    board.disabled = !!error;
  };
}
