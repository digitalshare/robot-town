import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion } from '../src/town/region.js';
import { buildTime, recommendation, reserve } from '../src/town/planning.js';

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
const site = (i = 0) => rail.get()[i];
const balance = () => town.economy.balance();
const funds = () => {
  const { credits, alloy, goods } = balance();
  return { credits, alloy, goods };
};

// Old saves do not opt in. A shortage of beds takes priority over new jobs.
start({ level: 1, trips: 2 });
assert.equal(site().plan.enabled, false);
assert.equal(recommendation(site()).key, 'housing');
rail.tick(60);
assert.equal(site().housing, false);
rail.togglePlanner(0);
rail.tick(9);
town.save();
reload();
assert.equal(site().plan.elapsed, 9);
rail.tick(buildTime - 9);
reload();
assert.equal(site().housing, true);
assert.deepEqual(funds(), { credits: 150, alloy: 17, goods: 4 });
assert.equal(recommendation(site()).key, null);
rail.tick(10);
assert.equal(site().residents.length, 2);
assert.equal(recommendation(site()).key, 'workshop');
rail.tick(buildTime);
reload();
assert.equal(site().workshop, true);
assert.equal(site().plan.enabled, false);
assert.deepEqual(funds(), { credits: 110, alloy: 13, goods: 3 });
rail.tick(120);
assert.equal(balance().ledger.filter(entry => /Dormitory|Workshop/.test(entry)).length, 2);
assert.deepEqual(funds(), { credits: 110, alloy: 13, goods: 3 });

// Two plans cannot both claim the same resources. The second waits.
start({ level: 1 }, { level: 1 });
Object.assign(balance(), { credits: 80, alloy: 8, goods: 2 });
rail.togglePlanner(0);
rail.togglePlanner(1);
rail.tick(buildTime - 1);
rail.tick(1);
assert.equal(site().workshop, true);
assert.equal(site(1).workshop, false);
assert.equal(site(1).plan.elapsed, buildTime - 1);
assert.deepEqual(funds(), reserve);
rail.tick(60);
assert.deepEqual(funds(), reserve);
Object.assign(balance(), { credits: 80, alloy: 8, goods: 2 });
rail.tick(1);
assert.equal(site(1).workshop, true);
assert.deepEqual(funds(), reserve);

// Manual completion and cancellation cannot trigger a second charge.
start({ level: 2, trips: 1 });
assert.equal(recommendation(site()).key, 'workshop');
rail.togglePlanner(0);
rail.tick(19);
assert.equal(rail.expand(0, 'workshop'), null);
assert.equal(site().plan.elapsed, 0);
assert.equal(site().plan.key, 'housing');
rail.setWorkshop(0, false);
rail.tick(60);
assert.equal(site().housing, false);
rail.setWorkshop(0, true);
rail.tick(19);
rail.togglePlanner(0);
reload();
rail.tick(60);
assert.equal(site().housing, false);
assert.equal(balance().ledger.length, 1);

// A transfer keeps the paid train and discards spending permission.
start({ level: 1, stock: 1 });
rail.togglePlanner(0);
rail.tick(10);
assert.equal(rail.send(0), null);
rail.tick(5);
town.prepareImport(town.exportTown())();
reload();
assert.deepEqual(site().plan, { enabled: false, key: null, elapsed: 0 });
assert.equal(site().elapsed, 5);
rail.tick(15);
assert.equal(site().trips, 1);
assert.equal(site().workshop, false);
assert.equal(balance().alloy, 26);
console.log('PASS planner priorities, reserves, competing sites, manual overrides, reload and import');

// A second trade changes priorities during a nearly finished workshop.
start({ level: 1, trips: 1, elapsed: 1, plan: { enabled: true, key: 'workshop', elapsed: 0 } });
rail.tick(18);
assert.equal(site().plan.elapsed, 18);
rail.tick(1);
assert.equal(site().plan.key, 'housing');
assert.equal(site().plan.elapsed, 1);
assert.equal(site().workshop, false);
assert.equal(balance().credits, 180);
town.save();
reload();
assert.equal(site().plan.key, 'housing');

// Invalid timers and undeveloped sites must not create instant construction.
start({ level: 1, plan: { enabled: true, key: 'workshop', elapsed: 500 } },
  { level: 0, plan: { enabled: true, key: 'housing', elapsed: 19 } });
assert.equal(site().plan.elapsed, 0);
assert.equal(site(1).plan.enabled, false);
rail.tick(1);
assert.equal(site().workshop, false);
raw = JSON.stringify({ ...JSON.parse(raw), expansions: 1 });
town.save();
assert.ok(town.conflict);
rail.tick(30);
assert.equal(site().workshop, false);
assert.equal(balance().credits, 180);
console.log('PASS trade-driven replanning, invalid timer recovery and conflicting saves');
