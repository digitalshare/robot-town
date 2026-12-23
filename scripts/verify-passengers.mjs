import assert from 'node:assert/strict';
import { Group } from 'three';
import { createTownStore } from '../src/town/townStore.js';
import { createRailway } from '../src/town/railway.js';
import { contacts, gather } from '../src/town/community.js';
import { routine, settle } from '../src/town/population.js';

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
const small = { level: 1 };
start(small, small);
assert.equal(rail.shuttle.node.visible, false);
for (const args of [[0, 0, 1], [0, 2, 1], [1, 0, 1], [0, 1, 900]]) {
  assert.ok(rail.boardPassenger(...args));
}
town.economy.balance().power = 42;
assert.ok(rail.boardPassenger(0, 1, 1));
town.economy.balance().power = 43;
assert.equal(rail.boardPassenger(0, 1, 1), null);
assert.equal(power(), 40);
assert.ok(rail.boardPassenger(1, 0, 2));
assert.equal(routine(site(0), 0).room, 'shuttle');
rail.tick(6);
rail.update();
assert.ok(rail.shuttle.node.visible);
const halfway = rail.shuttle.node.position.clone();
town.save();
reload();
assert.deepEqual(rail.shuttle.node.position, halfway);
assert.equal(power(), 40);
rail.tick(6);
assert.equal(site(0).journey.host, 2);
assert.equal(site(0).visits, 1);
assert.deepEqual(contacts(rail.get(), 1), [{ id: 2, points: 1 }]);
town.prepareImport(town.exportTown())();
reload();
rail.tick(14);
rail.update();
assert.deepEqual(rail.shuttle.node.position, halfway);
assert.equal(rail.shuttle.state, 'Returning');
rail.tick(6);
rail.update();
assert.ok(!rail.shuttle.node.visible);
assert.equal(site(0).journey, null);
assert.equal(site(0).trips, 0);
assert.equal(site(0).residents[0].id, 1);
assert.equal(power(), 40);
assert.equal(contacts(rail.get(), 1)[0].points, 1);
town.economy.balance().power = 80;
assert.equal(rail.boardPassenger(1, 0, 2), null);
rail.tick(32);
reload();
assert.equal(contacts(rail.get(), 2)[0].points, 2);
assert.equal(site(1).community.bonds.length, 0);
assert.equal(site(1).visits, 1);

// An employed passenger keeps a berth. A job seeker cannot migrate in transit.
start({ level: 2, trips: 1 }, { level: 1, trips: 2, housing: true, residents: [{ id: 4, origin: 1 }] });
assert.equal(rail.boardPassenger(0, 1, 3), null);
assert.ok(gather(site(0)));
assert.deepEqual(contacts(rail.get(), 3), []);
assert.notEqual(settle(rail.get(), 1).bot.id, 3);
assert.equal(site(0).residents[2].id, 3);
rail.tick(32);
assert.ok(!site(0).journey);
assert.equal(contacts(rail.get(), 3)[0].id, 4);

// A warning at the destination cancels the social call, not the return.
start(small, small);
rail.boardPassenger(1, 0, 2);
rail.toggleEmergencies();
rail.tick(12);
assert.equal(site(1).journey.host, null);
assert.equal(site(1).visits, 0);
rail.tick(20);
assert.equal(site(1).journey, null);
assert.ok(rail.boardPassenger(1, 0, 2));
assert.equal(power(), 107);
assert.equal(contacts(rail.get(), 2).length, 0);

start({ level: 1, journey: { to: 1, id: 1, elapsed: 32 } }, small);
assert.equal(site(0).journey, null);
start({ level: 1, journey: { to: 1, id: 1, elapsed: 1 } },
  { level: 1, journey: { to: 0, id: 2, elapsed: 2 } });
assert.ok(site(0).journey);
assert.equal(site(1).journey, null);
console.log('PASS boarding, reserve, reload, import, 3D flight, social visits, migration, emergency closure and invalid saves');
