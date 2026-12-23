import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion, regionState } from '../src/town/region.js';
import { advanceSupply, capacity } from '../src/town/supply.js';
import { civicTarget, lotSeconds, satisfaction, settle } from '../src/town/population.js';

let raw;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
let town = createTownStore(storage);
const missions = town.getState().missions;
for (const site of missions.regions) site.mapped = true;
let rail = createRegion(town);
for (let i = 0; i < 3; i++) assert.equal(rail.build(i, 0), null);
const balance = structuredClone(town.economy.balance());
const reload = () => {
  town = createTownStore(storage);
  rail = createRegion(town);
};
const mill = i => rail.get()[i].supply;
const original = satisfaction(rail.get()[1]);
rail.tick(60);
assert.equal(mill(1).input, 0);
assert.equal(mill(1).output, 4);
assert.ok(satisfaction(rail.get()[1]) < original);
rail.toggleSupply(0);
rail.tick(5);
reload();
assert.equal(mill(0).enabled, true);
assert.equal(mill(0).transit, 7);
assert.equal(mill(0).output, 2);
town.prepareImport(town.exportTown())();
reload();
assert.equal(mill(0).enabled, false);
rail.tick(7);
assert.equal(mill(1).input, 2);
assert.equal(mill(1).progress, 0);
reload();
rail.tick(30);
assert.equal(mill(1).input, 1);
assert.equal(mill(1).output, capacity);
assert.equal(mill(0).output, 2);
assert.equal(mill(0).transit, 0);
assert.deepEqual(town.economy.balance(), balance);

// A closed loop must restart from shortages and remain bounded under backpressure.
for (let i = 0; i < 3; i++) rail.toggleSupply(i);
for (let t = 0; t < 600; t++) rail.tick(1);
for (const r of rail.get()) {
  assert.ok(r.supply.batches >= civicTarget);
  assert.ok(r.supply.input <= capacity && r.supply.output <= capacity);
  assert.ok(lotSeconds(r, 75) < 75);
}
assert.deepEqual(town.economy.balance(), balance);
const state = structuredClone(rail.get());
const split = structuredClone(state);
advanceSupply(state, 120);
for (let n = 0; n < 120; n++) advanceSupply(split, 1);
assert.deepEqual(split, state);

// A paid rail journey and a local transfer can settle independently.
assert.equal(rail.send(0), null);
const alloy = town.economy.balance().alloy;
rail.tick(9);
town.save();
reload();
rail.tick(11);
reload();
assert.equal(town.economy.balance().alloy, alloy + 6);
assert.equal(rail.get()[0].trips, 1);

// A thriving destination may attract an employed worker but never the last one.
const old = regionState([{ level: 2, trips: 2 }, { level: 1 }], missions);
old[0].supply.input = 0;
old[1].housing = old[1].workshop = true;
old[1].supply.batches = civicTarget;
assert.equal(settle(old, 1).from, 0);
assert.equal(settle(old, 1).from, 0);
assert.equal(old[0].residents.length, 1);
assert.equal(old[0].supply.enabled, false);
console.log('PASS independent supply, capacity, transfers, growth, migration, imports and freight');
