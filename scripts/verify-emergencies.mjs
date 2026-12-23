import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion, regionState } from '../src/town/region.js';
import { advanceSupply, dispatchBlock } from '../src/town/supply.js';

let raw, town, rail;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
function reload() {
  town = createTownStore(storage);
  rail = createRegion(town);
}
function start(...sites) {
  raw = null;
  reload();
  for (const site of town.getState().missions.regions) site.mapped = true;
  town.getState().region = sites;
  town.save();
  reload();
}
const event = () => rail.get()[0].emergency;
const mill = i => rail.get()[i].supply;
const empty = { level: 1, supply: { input: 0 } };
start();
rail.toggleEmergencies();
assert.equal(event().enabled, false);
start({}, empty);
rail.tick(600);
assert.equal(event().incidents, 0);
rail.toggleEmergencies();
assert.equal(event().site, 1);
assert.equal(event().kind, 'storm');
rail.tick(19);
town.save();
reload();
assert.equal(event().remaining, 1);
rail.tick(1);
assert.equal(event().phase, 'impact');
rail.tick(45);
assert.equal(event().phase, 'recovery');
rail.tick(120);
assert.equal(event().kind, 'quake');
assert.equal(event().site, 1);

// The first launch is still in flight at impact. A second waits for clearance.
start({ level: 1, supply: { input: 0, output: 4 } }, empty);
rail.toggleEmergencies();
rail.tick(15);
rail.toggleSupply(0);
rail.tick(5);
assert.equal(mill(0).transit, 7);
rail.tick(7);
assert.equal(mill(1).input, 2);
assert.match(dispatchBlock(rail.get(), 0), /grounded/);
rail.tick(37);
assert.equal(mill(0).output, 2);
assert.equal(event().remaining, 1);
rail.tick(2);
assert.equal(mill(0).transit, 11);
assert.equal(mill(0).output, 0);

// Impact pauses a partial batch and leaves other sites and service running.
start({ level: 1, emergency: { enabled: true, incidents: 2, site: 1, kind: 'quake', phase: 'warning', remaining: 2 } },
  { level: 1, supply: { progress: 27, service: 55 } });
rail.tick(2);
rail.tick(20);
assert.equal(mill(1).progress, 29);
assert.equal(mill(1).kits, 7);
town.prepareImport(town.exportTown())();
reload();
assert.equal(event().enabled, false);
assert.equal(event().remaining, 25);
rail.tick(25);
assert.equal(mill(0).batches, 1);
assert.equal(mill(1).batches, 0);
rail.tick(1);
assert.equal(mill(1).batches, 1);
rail.tick(300);
assert.equal(event().incidents, 2);

// Only active partners can help. Keep the Loyal delegate's additional buffer.
start({ level: 1, supply: { kits: 2, input: 0 }, pacts: { 1: { active: true } } },
  { level: 1, supply: { kits: 3, input: 0 } }, empty);
rail.toggleEmergencies();
for (const donor of [0, 1, 2, -1]) rail.dispatchResponse(donor, 1);
assert.equal(event().responses, 0);
mill(1).kits = 4;
rail.dispatchResponse(1, 1);
rail.dispatchResponse(1, 1);
assert.equal(mill(1).kits, 2);
assert.equal(event().responses, 1);
reload();
assert.equal(event().phase, 'recovery');
rail.tick(120);
assert.equal(event().site, 1);
mill(1).kits = 7;
rail.dispatchResponse(1, 1);
assert.equal(mill(1).kits, 7);
rail.toggleEmergencies();
rail.tick(20);
assert.equal(event().phase, 'impact');
rail.dispatchResponse(1, 2);
assert.equal(mill(1).kits, 5);
assert.equal(event().phase, 'recovery');
assert.equal(event().responses, 2);

start(empty, empty, empty);
rail.toggleEmergencies();
const split = structuredClone(rail.get());
advanceSupply(rail.get(), 428);
for (let i = 0; i < 428; i++) advanceSupply(split, 1);
assert.deepEqual(rail.get(), split);
assert.equal(event().site, 2);
const invalid = regionState([{ level: 1, emergency: { ...event(), site: 0, remaining: -3 } }], town.getState().missions);
assert.equal(invalid[0].emergency.enabled, false);
console.log('PASS hazard rotation, recovery, flights, mill timing, kit reserves, partner response, imports and stale actions');
