import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion } from '../src/town/region.js';
import { Group } from 'three';
import { createRailway } from '../src/town/railway.js';
import { marketQuote, storageLimit } from '../src/town/supply.js';
import { buildTime, recommendation, reserve, regionalPlan } from '../src/town/planning.js';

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

// Earlier housing permissions cannot buy stage upgrades or infrastructure.
start({ level: 1, trips: 3, plan: { enabled: true } });
rail.tick(buildTime);
assert.equal(site().level, 1);
assert.equal(site().development.upgrades, false);
assert.equal(site().development.project, null);

start({ level: 1, trips: 0, stock: 1 });
Object.assign(balance(), { credits: 300, alloy: 50, goods: 12 });
rail.toggleUpgrades(0);
rail.tick(30);
assert.equal(site().development.upgradeTime, 0);
assert.equal(rail.send(0), null);
rail.tick(20);
assert.equal(site().level, 1);
assert.equal(site().development.upgradeTime, 0);
rail.tick(8);
town.save();
reload();
assert.equal(site().development.upgrades, true);
assert.equal(site().level, 1);
rail.tick(12);
assert.equal(site().level, 2);
assert.equal(balance().credits, 235);
rail.tick(60);
assert.equal(site().level, 2);
for (let i = 0; i < 2; i++) {
  assert.equal(rail.send(0), null);
  rail.tick(19);
  rail.tick(1);
}
rail.tick(20);
reload();
assert.equal(site().level, 3);
assert.equal(site().development.upgrades, false);
assert.equal(balance().credits, 145);

// A manual upgrade cannot contribute its progress to the next stage.
start({ level: 1, trips: 3 });
rail.toggleUpgrades(0);
rail.tick(19);
assert.equal(rail.build(0, 1), null);
assert.equal(site().development.upgradeTime, 0);
rail.tick(20);
assert.equal(site().level, 2); // paying 90 would breach the credit reserve
balance().credits = 130;
rail.tick(19);
rail.toggleUpgrades(0);
rail.tick(10);
assert.equal(site().level, 2);
assert.equal(balance().credits, 130);

start({ level: 1, trips: 1, supply: { output: 6 } }, { level: 1, trips: 9 });
assert.equal(regionalPlan(rail.get())[0].key, 'warehouse');
rail.toggleWork(0, 'warehouse');
rail.toggleWork(0, 'substation');
assert.equal(site().development.project, 'warehouse');
rail.toggleWork(1, 'substation');
rail.tick(10);
town.save();
reload();
assert.equal(site().development.workTime, 10);
rail.tick(10);
assert.equal(storageLimit(site()), 10);
assert.equal(site(1).substation, true);
assert.equal(balance().credits, 100);
assert.equal(marketQuote(rail.get(), 0).space, 8);
site().supply.input = 10;
site().supply.output = 10;
site(1).stock = 1;
balance().power = 43;
assert.equal(rail.send(1, true), null);
assert.equal(balance().power, 40);
reload();
assert.equal(site().supply.input, 10);
assert.equal(site().supply.output, 10);
assert.equal(site(1).elapsed, 0);
assert.equal(regionalPlan(rail.get()).length, 2);
rail.toggleWork(0, 'substation');
rail.toggleUpgrades(0);
rail.tick(5);
town.prepareImport(town.exportTown())();
reload();
assert.equal(site().development.project, null);
assert.equal(site().development.upgrades, false);
assert.equal(site().warehouse, true);
assert.equal(site(1).substation, true);
assert.equal(site(1).elapsed, 5);
console.log('PASS upgrade gates, reserve, cancellation, warehouse and substation effects, transfers');

start({ level: 1, trips: 1 });
rail.toggleUpgrades(0);
rail.toggleWork(0, 'warehouse');
rail.togglePlanner(0);
const scene = new Group();
const station = createRailway(town, scene);
station.tick(5);
station.update();
const structure = key => scene.getObjectByName('construction-' + key);
const initialHeight = structure('warehouse').scale.y;
assert.ok(structure('settlement') && structure('workshop'));
station.tick(5);
station.update();
assert.ok(structure('warehouse').scale.y > initialHeight);
station.toggleWork(0, 'warehouse');
station.update();
assert.equal(structure('warehouse'), undefined);
station.visit(0);
assert.equal(structure('workshop'), undefined);
station.visit(-1);
assert.ok(structure('workshop'));
station.tick(10);
station.update();
assert.equal(structure('settlement'), undefined);
assert.equal(structure('workshop'), undefined);
assert.equal(site().level, 2);
assert.ok(site().workshop);
console.log('PASS simultaneous 3D work sites, timer movement, cancellation and completion');

// Storage expansion must affect deliveries, manufacturing and market quotes,
// even when the destination has already filled its six original slots.
start({ level: 1, supply: { output: 2, enabled: true } },
  { level: 1, warehouse: true, supply: { input: 6, output: 6 } });
rail.tick(1);
assert.equal(site().supply.transit, 11);
assert.equal(marketQuote(rail.get(), 1).space, 2);
rail.tick(11);
assert.equal(site(1).supply.input, 8);
rail.tick(18);
assert.equal(site(1).supply.output, 8);

// A public work may finish mid-journey. Never reprice paid freight.
start({ level: 1, stock: 1, trips: 1 });
rail.toggleWork(0, 'substation');
rail.tick(15);
const power = balance().power;
assert.equal(rail.send(0), null);
rail.tick(5);
reload();
assert.equal(site().substation, true);
assert.equal(site().elapsed, 5);
assert.equal(balance().power, power - 4);
rail.tick(15);
assert.equal(balance().power, power - 4);

// All three channels share resources. A manual build must leave other
// projects paused and unpaid when remaining funds fall below the reserve.
start({ level: 1, trips: 1 });
rail.togglePlanner(0);
rail.toggleUpgrades(0);
rail.toggleWork(0, 'warehouse');
rail.tick(19);
assert.equal(rail.expand(0, 'workshop'), null);
rail.tick(1);
assert.equal(site().warehouse, true);
assert.equal(site().level, 1);
assert.equal(site().development.upgradeTime, 19);
assert.equal(balance().credits, 95);
rail.toggleWork(0, 'warehouse');
assert.equal(site().development.project, null);
console.log('PASS extended capacity, in-flight construction and competing project budgets');
