import assert from 'node:assert/strict';
import { Group } from 'three';
import { createTownStore } from '../src/town/townStore.js';
import { createRailway } from '../src/town/railway.js';

let raw, town, rail;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
function reload() {
  town = createTownStore(storage);
  rail = createRailway(town, new Group());
}
function start(...routes) {
  raw = null;
  reload();
  for (const site of town.getState().missions.regions) site.mapped = true;
  town.getState().region = routes;
  town.save();
  reload();
}
const site = i => rail.get()[i];
const power = () => town.economy.balance().power;
const hub = { level: 3, trips: 3, workshop: true };
const small = { level: 1 };
const cash = () => town.economy.balance();
start(hub, hub, small);
assert.equal(site(0).fleet, 1);
assert.ok(rail.upgradeTransport('terminal', 9));
rail.toggleService(0, 1);
assert.equal(rail.upgradeTransport('shuttle'), null);
assert.equal(site(0).service.remaining, 30);
assert.equal(rail.upgradeTransport('terminal', 0), null);
assert.ok(rail.upgradeTransport('terminal', 0));
assert.equal(cash().credits, 90);
rail.tick(30);
assert.equal(site(0).journey.ids.length, 3);
assert.equal(site(0).traffic[1].overflow, 2);
assert.equal(rail.upgradeTransport('terminal', 1), null);
rail.tick(30);
rail.update();
assert.equal(site(1).journey.ids.length, 5);
assert.equal(rail.shuttles.filter(s => s.node.visible).length, 2);
assert.equal(power(), 104);
reload();
assert.equal(site(1).journey.ids.length, 5);
assert.equal(site(1).journey.craft, 1);
assert.equal(site(0).traffic[1].arrived, 3);
rail.tick(2);
assert.equal(site(0).journey, null);
rail.tick(10);
assert.equal(site(1).traffic[0].arrived, 5);
town.prepareImport(town.exportTown())();
reload();
assert.equal(site(0).service, null);
assert.equal(site(1).expanded, true);
assert.equal(site(0).fleet, 2);
rail.tick(20);
assert.equal(site(1).traffic[0].arrived, 5);
assert.equal(power(), 104);

start(small, small, small);
cash().credits = 59;
assert.ok(rail.upgradeTransport('shuttle'));
assert.equal(cash().alloy, 20);
cash().credits = 180;
assert.equal(rail.upgradeTransport('shuttle'), null);
assert.equal(rail.upgradeTransport('shuttle'), null);
assert.ok(rail.upgradeTransport('shuttle'));
assert.equal(cash().credits, 60);
assert.equal(rail.boardPassenger(2, 0, 3), null);
assert.match(rail.boardPassenger(1, 0, 2), /Arrival gate/);
assert.match(rail.boardPassenger(2, 1, 3), /Departure gate/);
assert.equal(rail.boardPassenger(1, 2, 2), null);
assert.equal(rail.boardPassenger(0, 1, 1), null);
reload();
assert.deepEqual(rail.get().map(r => r.journey.craft), [2, 1, 0]);
assert.equal(power(), 101);
rail.tick(12);
for (const site of rail.get()) {
  assert.equal(site.journey.host, null);
  assert.equal(site.visits, 0);
  assert.equal(site.traffic[site.journey.to].arrived, 1);
}
rail.tick(20);
assert.ok(rail.get().every(r => !r.journey));
rail.toggleService(0, 1);
assert.equal(site(0).service.remaining, 20);
rail.boardPassenger(2, 1, 3);
rail.tick(20);
assert.equal(site(0).traffic[1].blocked, 1);
assert.equal(site(0).traffic[1].skipped, 1);
assert.equal(power(), 98);
start({ ...small, fleet: 99, expanded: 'yes', traffic: [null, { boarded: -3 }] }, small);
assert.equal(site(0).fleet, 1);
assert.equal(site(0).expanded, false);
assert.equal(site(0).traffic[1].boarded, 0);
// A delegate can host a visitor at the exact boundary of their homecoming.
for (const from of [0, 1]) {
  start({ ...small, fleet: 2 }, small, small);
  const to = 1 - from;
  rail.boardPassenger(to, 2, to + 1);
  rail.tick(20);
  rail.boardPassenger(from, to, from + 1);
  rail.tick(12);
  assert.equal(site(from).journey.host, to + 1);
}
console.log('PASS transport purchases, seat limits, concurrent flights, gate conflicts, imports and traffic counters');
