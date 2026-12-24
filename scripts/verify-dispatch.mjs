import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion } from '../src/town/region.js';
import { nextDeparture } from '../src/town/dispatch.js';

let raw, town, rail;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
const site = i => rail.get()[i];
const next = () => nextDeparture(rail.get());
const small = { level: 1 }, large = { level: 2, trips: 2 };
const homes = { level: 2, housing: true }, factory = { level: 1, trips: 2, workshop: true };
function reload() {
  town = createTownStore(storage);
  rail = createRegion(town);
}
function start(...routes) {
  raw = null;
  reload();
  for (const site of town.getState().missions.regions) site.mapped = true;
  town.getState().region = routes;
  town.save();
  reload();
}

start(small, large, large);
rail.toggleService(0, 1);
rail.toggleService(1, 2);
rail.setDispatchPolicy('constructor');
assert.equal(site(0).dispatchPolicy, 'fixed');
assert.equal(next().from, 0);
rail.setDispatchPolicy('demand');
const before = JSON.stringify(rail.get());
assert.equal(next().from, 1);
assert.equal(JSON.stringify(rail.get()), before);
rail.tick(120);
reload();
assert.equal(site(0).trafficSwitches, 2);
assert.equal(site(0).service.wait, 2);
assert.equal(next().from, 0);
rail.tick(60);
assert.equal(site(0).journey.to, 1);
assert.equal(town.economy.balance().power, 101);

// A manual flight reserves the preferred gate. A different pair can fly
// without losing the queued route's direction or counting a false skip.
start({ ...large, fleet: 2 }, small, small);
rail.toggleService(0, 1);
rail.toggleService(1, 2);
rail.setDispatchPolicy('demand');
rail.tick(25);
rail.boardPassenger(2, 1, site(2).residents[0].id);
assert.equal(next().from, 1);
rail.tick(5);
assert.equal(site(1).journey.to, 2);
assert.equal(site(0).service.to, 1);
assert.equal(site(0).traffic[1].skipped, 0);
assert.equal(site(0).trafficSwitches, 1);

// A renewal beats a longer queue of new candidates under the work policy.
start({ ...homes, commuters: [{ id: 3, to: 1, remaining: 100 }] }, factory,
  { level: 3, housing: true });
rail.toggleService(2, 1);
rail.toggleService(0, 1);
rail.toggleCommuting(0, 1);
rail.toggleCommuting(2, 1);
rail.setDispatchPolicy('demand');
assert.equal(next().from, 2);
rail.setDispatchPolicy('work');
assert.equal(next().from, 0);
rail.tick(72);
assert.equal(site(0).traffic[1].assigned, 3);
assert.equal(site(0).commuters[0].remaining, 120);

// Both adaptive policies must respect an emergency at the first destination.
start(small, large, large);
rail.toggleService(1, 0);
rail.toggleService(1, 2);
rail.setDispatchPolicy('demand');
rail.tick(55);
rail.toggleEmergencies();
assert.equal(next().to, 2);
rail.tick(5);
assert.equal(site(1).journey.to, 2);

start(homes, factory, large);
rail.toggleService(2, 1);
rail.toggleService(0, 1);
rail.toggleCommuting(0, 1);
rail.setDispatchPolicy('work');
assert.equal(next().from, 0);
rail.tick(60);
const traffic = () => site(0).traffic[1];
assert.equal(traffic().assigned, 0);
rail.setWorkshop(1, false);
rail.tick(12);
reload();
assert.equal(traffic().assigned, 1);
assert.equal(traffic().missed, 2);
town.prepareImport(town.exportTown())();
reload();
assert.equal(site(0).dispatchPolicy, 'fixed');
assert.equal(site(0).service, null);
rail.tick(20);
assert.equal(traffic().assigned, 1);
assert.equal(traffic().missed, 2);

start(homes, factory);
rail.toggleService(0, 1);
rail.toggleCommuting(0, 1);
town.economy.balance().power = 42;
rail.tick(60);
assert.equal(traffic().missed, 3);
assert.equal(town.economy.balance().power, 42);
assert.equal(site(0).journey, null);

start(factory, homes);
rail.toggleService(1, 0);
rail.toggleCommuting(1, 0);
rail.tick(60);
rail.toggleEmergencies();
rail.tick(12);
assert.equal(site(1).traffic[0].missed, 3);
assert.equal(site(1).traffic[0].assigned, 0);
console.log('PASS dispatch ranking, fairness, congestion, work trip outcomes, reserves and imports');
