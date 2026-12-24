import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion } from '../src/town/region.js';
import { census, lotSeconds, routine } from '../src/town/population.js';
import { jobMatches } from '../src/town/commuting.js';

let raw, town, rail;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
const home = () => rail.get()[0], work = () => rail.get()[1];
const housing = { level: 2, housing: true };
const factory = { level: 1, trips: 2, workshop: true };
function reload() {
  town = createTownStore(storage);
  rail = createRegion(town);
}
function start(a = housing, b = factory) {
  raw = null;
  reload();
  for (const site of town.getState().missions.regions) site.mapped = true;
  town.getState().region = [a, b, { level: 1, trips: 2 }];
  town.save();
  reload();
  rail.toggleService(0, 1);
}

start();
rail.tick(72);
assert.equal(work().incoming, 0);
assert.equal(census(home()).seeking, 3);
assert.equal(census(work()).demand, 3);

start();
rail.toggleCommuting(1, 0);
reload();
assert.deepEqual(jobMatches(rail.get(), 0, 1), [3, 4, 5]);
rail.tick(60);
assert.deepEqual(home().journey.ids, [3, 4, 5]);
assert.equal(routine(home(), 4).action, 'Commuting');
assert.equal(work().incoming, 0);
assert.equal(town.economy.balance().power, 107);
reload();
rail.tick(12);
reload();
assert.equal(work().incoming, 3);
assert.equal(census(work()).employed, 4);
assert.equal(census(work()).demand, 0);
assert.equal(census(home()).seeking, 0);
assert.equal(census(home()).count, 5);
assert.equal(census(work()).count, 1);
assert.equal(lotSeconds(work(), 75), 75 / 1.3);
assert.equal(lotSeconds(home(), 55), 55 / 1.1);
assert.deepEqual(jobMatches(rail.get(), 0, 2), []);
rail.tick(120);
assert.equal(work().incoming, 3);
assert.equal(home().commuters[0].remaining, 120);
rail.toggleService(0, 1);
rail.tick(119);
town.prepareImport(town.exportTown())();
reload();
assert.equal(work().incoming, 3);
rail.tick(1);
assert.equal(work().incoming, 0);
assert.equal(census(home()).seeking, 3);
assert.equal(lotSeconds(work(), 75), 75);

start();
rail.toggleCommuting(0, 1);
rail.tick(72);
rail.setWorkshop(1, false);
assert.equal(work().incoming, 1);
assert.equal(census(home()).seeking, 2);
assert.equal(rail.expand(0, 'workshop'), null);
assert.equal(work().incoming, 0);
assert.equal(census(home()).seeking, 1);

start();
rail.toggleCommuting(0, 1);
rail.tick(60);
rail.setWorkshop(1, false);
rail.tick(12);
assert.deepEqual(home().journey.workers, [3]);
assert.equal(work().incoming, 1);
assert.equal(rail.expand(1, 'housing'), null);
assert.equal(work().incoming, 0);
assert.equal(census(work()).openings, 1);

start(factory, housing);
rail.toggleService(0, 1);
rail.toggleService(1, 0);
rail.toggleCommuting(1, 0);
rail.tick(60);
rail.toggleEmergencies();
rail.tick(12);
assert.equal(home().incoming, 0);
assert.deepEqual(work().journey.workers, []);

// A second route delays renewal. It cannot hire already assigned workers.
start();
rail.toggleService(0, 2);
rail.toggleCommuting(0, 1);
rail.toggleCommuting(0, 2);
rail.tick(132);
assert.equal(work().incoming, 3);
assert.equal(rail.get()[2].incoming, 0);
rail.tick(60);
assert.equal(work().incoming, 0);
assert.equal(census(home()).seeking, 3);

// Import keeps paid work in transit but cannot authorize the next fare.
start();
rail.toggleCommuting(0, 1);
rail.tick(65);
town.prepareImport(town.exportTown())();
reload();
assert.equal(home().service, null);
rail.tick(7);
assert.equal(work().incoming, 3);
rail.tick(120);
assert.equal(work().incoming, 0);
assert.equal(town.economy.balance().power, 107);

const job = { id: 3, to: 1, remaining: 30 };
start({ ...housing, commuters: [job, job, { ...job, id: 1 }, { ...job, id: 4, remaining: 999 }] });
assert.equal(work().incoming, 1);
assert.equal(home().commuters.length, 1);
console.log('PASS commuter matching, priority, renewal, expiry, production, local hiring, emergencies and saves');
