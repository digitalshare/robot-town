import { assignmentTime, jobMatches } from '../town/commuting.js';
import { lines, autoReserve } from '../town/region.js';
import { residentName } from '../town/population.js';
import { timetable as departures, sameRoute, seats, passengerDemand, interval, fare, roundTrip, travelPhase } from '../town/passengers.js';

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
  const serviceButton = find('passenger-service'), timetable = find('timetable');
  const commuting = find('commuting'), matches = find('matches'), assignments = find('assignments');
  commuting.onclick = () => {
    railway.toggleCommuting(Number(origin.value), Number(destination.value));
    render();
  };
  serviceButton.onclick = () => {
    railway.toggleService(Number(origin.value), Number(destination.value));
    render();
  };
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
    const service = routes[0].service;
    toggle.textContent = 'Passenger network' + (trip ? ' · ' + travelPhase(trip) : service ? ' · Scheduled' : '');
    if (panel.hidden) return;
    const sites = routes.flatMap((r, i) => r.level ? [[i, lines[i].name]] : []);
    find('booking').hidden = sites.length < 2;
    board.hidden = rider.parentElement.hidden = !!trip;
    options(origin, sites);
    const i = Number(origin.value);
    options(destination, sites.filter(([j]) => j !== i));
    const to = Number(destination.value);
    const selected = departures(service).find(pair => sameRoute(pair, i, to));
    commuting.hidden = matches.hidden = !selected;
    if (selected) {
      commuting.setAttribute('aria-pressed', String(!!selected.commute));
      commuting.textContent = 'Commuter priority · ' + (selected.commute ? 'On' : 'Off');
      const outbound = jobMatches(routes, i, to).length;
      const inbound = jobMatches(routes, to, i).length;
      matches.textContent = outbound + ' outbound · ' + inbound + ' inbound job matches. ' +
        'Priority gives workers first seats in both directions for ' + assignmentTime + 's assignments.';
    }
    const jobs = routes.flatMap(r => r.commuters.map(job => residentName(job) + ' → ' +
      lines[job.to].name + ' · ' + Math.ceil(job.remaining) + 's'));
    assignments.hidden = !jobs.length;
    assignments.textContent = jobs.length ? 'Active commuters\n' + jobs.join('\n') : '';
    bar.hidden = find('chase').hidden = !trip;
    const count = routes.reduce((sum, r) => sum + r.visits, 0);
    find('visits').textContent = 'Completed visits · ' + count;
    serviceButton.hidden = timetable.hidden = sites.length < 2;
    serviceButton.textContent = selected ? 'Stop selected route' : 'Schedule selected route';
    if (service) {
      const demand = passengerDemand(routes, service);
      const block = demand.length ? railway.passengerCheck(service.from, service.to, demand[0]) : 'No demand';
      timetable.textContent = 'Next in ' + Math.ceil(service.remaining) + 's · ' + lines[service.from].name +
        ' → ' + lines[service.to].name + ' · ' + demand.length + ' interested · ' + seats + ' seats · ' +
        fare + ' power per flight' + (block ? ' · ' + block : '') +
        service.queue.map((pair, index) => '\nIn ' + (Math.ceil(service.remaining) + (index + 1) * interval) +
          's · ' + lines[pair.from].name + ' → ' + lines[pair.to].name).join('');
    } else {
      timetable.textContent = 'Alternate directions every ' + interval + 's. Up to ' + seats +
        ' residents choose to travel for ' + fare + ' power total per round trip. Busy or blocked flights are skipped.';
    }
    if (trip) {
      info.textContent = trip.ids.map(id => residentName({ id }) + (trip.workers.includes(id) ? ' (work)' : '')).join(', ') + ' · ' + lines[from].name + ' ↔ ' + lines[trip.to].name +
        ' · ' + travelPhase(trip) + ' · Home in ' + Math.ceil(roundTrip - trip.elapsed) + 's' +
        (trip.host ? ' · Met ' + residentName({ id: trip.host }) + ' (+1 bond each)' : '');
      bar.value = trip.elapsed;
      return;
    }
    if (sites.length < 2) {
      info.textContent = 'Develop two settlements to open a passenger route.';
      return;
    }
    options(rider, routes[i].residents.map(bot => [bot.id, residentName(bot)]));
    const error = railway.passengerCheck(i, Number(destination.value), Number(rider.value));
    info.textContent = error || 'Visit a delegate to gain one bond point. Round trips take ' +
      roundTrip + 's and keep ' + autoReserve + ' power in reserve.';
    board.textContent = 'Book round trip · ' + fare + ' power';
    board.disabled = !!error;
  };
}
