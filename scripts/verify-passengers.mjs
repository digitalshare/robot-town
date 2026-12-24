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

// A legacy paid trip resumes as a single occupied seat.
start({ level: 1, journey: { to: 1, id: 1, elapsed: 6 } }, small);
assert.deepEqual(site(0).journey.ids, [1]);
assert.equal(site(0).service, null);
const city = { level: 2, trips: 2 };
start(city, small);
rail.toggleService(0, 0);
assert.equal(site(0).service, null);
rail.toggleService(0, 1);
rail.tick(59);
town.save();
reload();
assert.equal(site(0).service.remaining, 1);
const before = power();
rail.tick(1);
assert.equal(power(), before - 3);
assert.deepEqual(site(0).journey.ids, [1, 2, 3]);
rail.update();
assert.match(rail.shuttle.kind, /WR-01, WR-02, WR-03/);
assert.equal(gather(site(0)), false);
for (let i = 0; i < 3; i++) assert.equal(routine(site(0), i).room, 'shuttle');
rail.tick(12);
reload();
assert.equal(site(0).visits, 3);
for (const id of [1, 2, 3]) assert.ok(contacts(rail.get(), id).some(edge => edge.id === 4 && edge.points === 1));
rail.tick(48);
assert.deepEqual(site(1).journey.ids, [4]);
assert.equal(power(), before - 6);
town.prepareImport(town.exportTown())();
reload();
assert.equal(site(0).service, null);
assert.deepEqual(site(1).journey.ids, [4]);
rail.tick(60);
assert.equal(power(), before - 6);

start(city, small);
rail.toggleService(0, 1);
town.economy.balance().power = 42;
rail.tick(60);
assert.equal(site(0).journey, null);
assert.equal(power(), 42);
town.economy.balance().power = 50;
rail.tick(55);
rail.boardPassenger(0, 1, 1);
rail.tick(5);
assert.equal(site(0).journey.elapsed, 5);
assert.equal(power(), 47);
rail.toggleService();
rail.tick(120);
assert.equal(power(), 47);

start({ level: 3, trips: 3, workshop: true }, small);
rail.toggleService(0, 1);
rail.tick(60);
assert.equal(site(0).journey.ids.length, 3);
rail.tick(120);
assert.deepEqual(site(0).journey.ids.slice(0, 2), [4, 5]);
// A closure skips this departure without cancelling the reverse service.
start(city, small);
rail.toggleService(1, 0);
rail.tick(55);
rail.toggleEmergencies();
rail.tick(5);
assert.equal(site(1).journey, null);
assert.equal(site(0).service.from, 0);
assert.equal(power(), 110);

// An established friend skips this slot, then requests the next visit.
start({ level: 1, community: { bonds: [{ a: 1, b: 2, points: 2 }] } }, small);
rail.toggleService(0, 1);
rail.tick(60);
assert.equal(site(0).journey, null);
assert.equal(power(), 110);
rail.tick(120);
assert.deepEqual(site(0).journey.ids, [1]);
assert.equal(power(), 104);
console.log('PASS scheduled service, capacity, demand, automatic fares, skips, legacy journeys and import permissions');

// One shared clock rotates the three distinct pairs, even after reload.
start(small, small, small);
rail.toggleService(0, 1);
rail.tick(15);
rail.toggleService(1, 2);
rail.toggleService(2, 0);
reload();
assert.equal(site(0).service.remaining, 45);
assert.equal(site(0).service.queue.length, 2);
rail.tick(45);
assert.equal(site(0).journey.to, 1);
rail.tick(60);
assert.equal(site(1).journey.to, 2);
reload();
rail.tick(60);
assert.equal(site(2).journey.to, 0);
assert.equal(site(0).service.from, 1);
assert.equal(site(0).service.to, 0);
assert.equal(power(), 101);
rail.toggleService(0, 1);
assert.equal(site(0).service.from, 2);
assert.equal(site(0).service.to, 1);
assert.equal(site(0).service.queue.length, 1);
assert.equal(site(2).journey.to, 0);
town.prepareImport(town.exportTown())();
reload();
assert.equal(site(0).service, null);
assert.equal(site(2).journey.to, 0);

// Old schedules have no queue. The gate and cabin use the same seat order.
start({ ...city, service: { from: 0, to: 1, remaining: 6, slot: 0 } }, small);
rail.update();
const waiting = rail.root.getObjectByName('WR-01');
assert.ok(waiting.visible);
const gate = waiting.getWorldPosition(rail.shuttle.node.position.clone());
rail.tick(6);
rail.update();
const rider = () => rail.shuttle.node.getObjectByName('WR-01');
assert.ok(rider().getWorldPosition(gate.clone()).distanceTo(gate) < 1e-6);
rail.tick(1);
rail.update();
assert.ok(rider().position.z > -3.5 && rider().position.z < 1.18);
rail.tick(5);
rail.update();
assert.equal(rider().position.z, 1.18);
rail.tick(8);
rail.update();
assert.equal(rider().position.z, -3.5);
town.save();
reload();
assert.equal(rider().position.z, -3.5);
rail.tick(6);
rail.update();
assert.equal(rider().position.z, 1.18);
rail.tick(11);
rail.update();
assert.ok(rider().position.z < 1.18);
rail.tick(1);
rail.update();
assert.equal(rail.shuttle.node.visible, false);

start(small, small);
rail.boardPassenger(1, 0, 2);
rail.toggleEmergencies();
rail.tick(15);
rail.update();
assert.equal(rail.shuttle.node.getObjectByName('WR-02').position.z, 1.18);
console.log('PASS three-route rotation, removal, terminal queues, boarding, arrivals and emergency hold');
