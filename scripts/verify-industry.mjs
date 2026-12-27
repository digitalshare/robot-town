import assert from 'node:assert/strict';
import { Group } from 'three';
import { createRegion } from '../src/town/region.js';
import { createTownStore } from '../src/town/townStore.js';
import { createRailway } from '../src/town/railway.js';
import { census, factoryStaff, lotSeconds } from '../src/town/population.js';
import { factoryAccounts, packingRate } from '../src/town/industry.js';
import { packingForecast, contractPrice, marketQuote, storageLimit } from '../src/town/supply.js';

let raw, town, rail;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
const site = i => rail.get()[i];
const mill = i => site(i).supply;
const factory = () => site(0).factory;
const balance = () => town.economy.balance();
const quote = () => contractPrice(rail.get(), 0);
const sign = () => assert.equal(rail.factoryAction(0, 'sign', quote()), null);
function reload() {
  town = createTownStore(storage);
  rail = createRegion(town);
}
function start(source = {}, destination = {}) {
  raw = null;
  reload();
  for (const site of town.getState().missions.regions) site.mapped = true;
  town.getState().region = [
    { level: 1, supply: { input: 0, output: 6 }, ...source },
    { level: 1, supply: { input: 0 }, ...destination },
    { level: 1, supply: { input: 0 } },
  ];
  town.save();
  reload();
}

start();
assert.equal(factory().built, false);
assert.ok(rail.factoryAction(0, 'sign', quote()));
balance().goods = 0;
assert.ok(rail.factoryAction(0, 'build'));
assert.equal(balance().credits, 180);
balance().goods = 4;
assert.equal(rail.factoryAction(0, 'build'), null);
assert.ok(rail.factoryAction(0, 'build'));
assert.deepEqual([balance().credits, balance().goods, balance().alloy], [135, 3, 16]);
rail.toggleSupply(0);
assert.ok(rail.factoryAction(0, 'sign', quote()));
rail.toggleSupply(0);
rail.toggleBarter(0);
assert.ok(rail.factoryAction(0, 'sign', quote()));
rail.toggleBarter(0);
const price = quote();
mill(1).input++;
assert.notEqual(quote(), price);
assert.match(rail.factoryAction(0, 'sign', price), /Price changed/);
mill(1).input--;
sign();
rail.toggleSupply(0);
rail.toggleBarter(0);
assert.ok(!mill(0).enabled && !mill(0).barter);
rail.tick(6);
assert.equal(mill(0).output, 4);
const scene = createRailway(town, new Group());
const crate = scene.root.getObjectByName('factory-crate');
assert.ok(crate.visible);
const x = crate.position.x;
rail.tick(3);
scene.update();
assert.ok(crate.position.x > x);
town.save();
reload();
assert.equal(factory().processing, 6);
rail.tick(7);
assert.equal(factory().cargo, price);
assert.equal(mill(0).transit, 11);
assert.equal(marketQuote(rail.get(), 1).space, 4);
assert.equal(balance().credits, 135);
town.save();
reload();
rail.tick(11);
assert.equal(balance().credits, 135 + price);
assert.equal(mill(1).input, 2);
assert.equal(factory().delivered, 1);
reload();
rail.tick(30);
assert.equal(factory().delivered, 3);
assert.equal(factory().earned, 3 * price);
assert.equal(balance().credits, 135 + 3 * price);
assert.equal(mill(0).output, 0);
assert.equal(mill(1).output, 2);
assert.equal(mill(1).input, 5);
assert.equal(site(0).trips, 0);
assert.equal(balance().ledger.filter(line => line.includes('Contract +')).length, 3);
console.log('PASS factory cost, price lock, packing animation, reservations, delivery and downstream production');

const built = { factory: { built: true } };
start(built);
sign();
rail.tick(57);
assert.equal(factory().earned, 3 * price);
rail.tick(120);
assert.equal(factory().delivered, 3);
start(built);
sign();
rail.tick(10);
assert.equal(rail.factoryAction(0, 'cancel'), null);
rail.tick(20);
assert.ok(factory().ready);
assert.equal(mill(0).output, 4);
assert.equal(mill(0).transit, 0);
sign();
rail.tick(1);
const payment = factory().cargo;
assert.equal(mill(0).output, 2);
town.prepareImport(town.exportTown())();
reload();
assert.equal(factory().remaining, 0);
assert.equal(factory().cargo, payment);
rail.tick(60);
assert.equal(balance().credits, 180 + payment);
assert.equal(factory().delivered, 1);
assert.ok(factory().ready);
reload();
rail.tick(60);
assert.equal(balance().credits, 180 + payment);
console.log('PASS long ticks, cancellation, packed stock, imports and single settlement');

start(built, { supply: { input: 6, output: 6 } });
sign();
rail.tick(90);
assert.ok(factory().ready);
assert.equal(mill(0).output, 4);
assert.equal(factory().delivered, 0);
mill(1).input = 4;
rail.tick(12);
assert.equal(factory().delivered, 1);
assert.equal(mill(1).input, 6);
start({ ...built, supply: { output: 2, depot: true } });
sign();
rail.tick(23);
assert.equal(factory().delivered, 1);
assert.equal(factory().remaining, 2);
assert.equal(factory().processing, 0);
start({ factory: { built: true, remaining: 8, rate: 1000, cargo: 15, processing: -2 } });
assert.equal(factory().remaining, 0);
assert.equal(factory().processing, 0);
assert.equal(factory().cargo, 0);
console.log('PASS full storage, express depot, input shortage and invalid saves');

// Storms ground new orders, but an already airborne delivery still pays.
start(built);
sign();
rail.toggleEmergencies();
rail.tick(30);
assert.equal(factory().delivered, 1);
assert.equal(factory().ready, true);
assert.equal(mill(0).transit, 0);
rail.tick(35);
assert.equal(site(0).emergency.phase, 'recovery');
rail.tick(12);
assert.equal(factory().delivered, 2);

// A grounded link that never supplied the receiver can propagate a warning.
start(built);
rail.toggleEmergencies();
rail.tick(20);
sign();
rail.tick(45);
assert.equal(site(0).emergency.source, 0);
assert.equal(site(0).emergency.site, 1);
assert.equal(factory().delivered, 0);
rail.tick(12);
assert.equal(factory().delivered, 1);

start({ ...built, emergency: { enabled: true, incidents: 2, site: 0, kind: 'quake', phase: 'warning', remaining: 5 } });
sign();
rail.tick(20);
assert.equal(factory().processing, 10);
rail.tick(30);
assert.equal(factory().processing, 10);
rail.tick(22);
assert.equal(factory().delivered, 1);
console.log('PASS airborne orders, grounding, contract cascades and packing interruptions');

// Seed only the first mill. The three independent contracts must carry its
// production around the loop, even when the whole period is one long tick.
function loop(steps) {
  start({ supply: { input: 1 } });
  for (let i = 0; i < 3; i++) {
    assert.equal(rail.factoryAction(i, 'build'), null);
    assert.equal(rail.factoryAction(i, 'sign', contractPrice(rail.get(), i)), null);
  }
  for (let i = 0; i < steps; i++) rail.tick(171 / steps);
  assert.equal(mill(0).input, 2);
  assert.equal(site(2).factory.delivered, 1);
  assert.equal(balance().credits, 45 + rail.get().reduce((sum, r) => sum + r.factory.earned, 0));
  return rail.get().map(r => [r.factory, r.supply]);
}
assert.deepEqual(loop(1), loop(171));
console.log('PASS autonomous three-factory production chain and tick equivalence');

// An upgrade changes the rate of the remaining work, never the order price.
start({ level: 1, housing: true, warehouse: true });
assert.equal(rail.factoryAction(0, 'build'), null);
assert.equal(factory().tier, 0);
const locked = quote();
sign();
rail.tick(5);
assert.equal(factory().processing, 10);
assert.equal(rail.factoryAction(0, 'upgrade', 0), null);
assert.equal(factoryStaff(site(0)), 1);
assert.equal(packingRate(site(0)), 1.25);
assert.equal(lotSeconds(site(0), 75), 75);
assert.equal(census(site(0)).seeking, 1);
assert.equal(factory().processing, 10);
const budget = balance().credits;
assert.ok(rail.factoryAction(0, 'upgrade', 0));
assert.equal(balance().credits, budget);
rail.tick(2);
assert.equal(factory().processing, 7.5);
assert.equal(rail.factoryAction(0, 'upgrade', 1), null);
assert.equal(packingRate(site(0)), 1.5);
assert.equal(census(site(0)).seeking, 0);
assert.ok(rail.factoryAction(0, 'upgrade', 2));
assert.equal(rail.factoryAction(0, 'racks'), null);
assert.ok(rail.factoryAction(0, 'racks'));
assert.equal(storageLimit(site(0)), 14);
assert.equal(balance().credits, 30);
assert.deepEqual(factoryAccounts(site(0)), { invested: 150, earned: 0, net: -150, pending: 3 * locked });
reload();
assert.equal(factory().tier, 2);
assert.equal(factory().rate, locked);
rail.tick(5);
assert.ok(factory().ready);
rail.tick(12);
assert.deepEqual(factoryAccounts(site(0)), { invested: 150, earned: locked, net: locked - 150, pending: 2 * locked });
rail.factoryAction(0, 'cancel');
assert.equal(factoryAccounts(site(0)).pending, 0);
mill(0).input = 13;
mill(0).output = 14;
town.prepareImport(town.exportTown())();
reload();
assert.equal(mill(0).input, 13);
assert.equal(mill(0).output, 14);
assert.equal(marketQuote(rail.get(), 0).space, 1);
assert.equal(factoryAccounts(site(0)).net, locked - 150);
console.log('PASS machinery, staffing, work preservation, locked prices, expanded racks and net credits');

// Hiring occurs at the 30s boundary, halfway through the second packing cycle.
function hiring(steps) {
  start({ housing: true, time: 10, residents: [{ id: 1 }], factory: { built: true, tier: 1 } });
  assert.equal(factoryStaff(site(0)), 0);
  sign();
  for (let i = 0; i < steps; i++) rail.tick(24 / steps);
  assert.equal(factoryStaff(site(0)), 1);
  assert.equal(factory().processing, 5);
  return factory();
}
assert.deepEqual(hiring(1), hiring(24));

start({ ...built, racks: true }, { level: 2, housing: true });
assert.equal(storageLimit(site(0)), 6);
assert.ok(rail.factoryAction(0, 'racks'));
balance().alloy = 0;
assert.ok(rail.factoryAction(0, 'upgrade', 0));
assert.equal(factory().tier, 0);
balance().alloy = 12;
rail.factoryAction(0, 'upgrade', 0);
rail.toggleService(1, 0);
rail.toggleCommuting(1, 0);
rail.tick(72);
assert.equal(site(0).incoming, 1);
assert.equal(factoryStaff(site(0)), 1);
assert.equal(lotSeconds(site(0), 75), 75);
reload();
assert.equal(factoryStaff(site(0)), 1);
rail.toggleService();
rail.tick(120);
assert.equal(factoryStaff(site(0)), 0);
assert.equal(packingRate(site(0)), 1);
console.log('PASS timed recruitment, storage prerequisites, funding checks and commuter employment');

const renew = floor => rail.factoryAction(0, 'renew', floor);
start(built);
assert.equal(factory().floor, 0);
for (const invalid of [8, 20, 9.5, '12', NaN]) assert.ok(renew(invalid));
assert.equal(renew(19), null);
rail.toggleSupply(0);
rail.toggleBarter(0);
assert.equal(mill(0).enabled || mill(0).barter, false);
rail.tick(1);
assert.equal(factory().remaining, 0);
assert.ok(rail.factoryAction(0, 'sign', quote()));
const bid = quote();
assert.equal(renew(bid), null);
rail.tick(1);
assert.equal(factory().rate, bid);
assert.equal(renew(19), null);
reload();
assert.equal(factory().floor, 19);
assert.equal(factory().rate, bid);
rail.tick(45);
assert.equal(factory().cargo, bid);
assert.equal(factory().remaining, 0);
assert.equal(renew(9), null);
rail.tick(10);
assert.equal(factory().remaining, 0);
rail.tick(2);
assert.equal(factory().delivered, 3);
assert.equal(factory().earned, 3 * bid);
assert.equal(factory().remaining, 3);
assert.equal(factory().rate, quote());
assert.equal(rail.factoryAction(0, 'cancel'), null);
rail.tick(2);
assert.equal(factory().floor, 0);
assert.equal(factory().remaining, 0);
renew(9);
rail.tick(1);
town.prepareImport(town.exportTown())();
reload();
assert.equal(factory().floor, 0);
assert.equal(factory().remaining, 0);
console.log('PASS automatic price floors, final delivery, repricing, cancellation, reload and import');

start({ ...built, supply: { input: 1, output: 2, progress: 10 } });
const forecast = () => packingForecast(site(0));
assert.deepEqual(forecast(), { target: 3, missing: 1, seconds: 35 });
sign();
rail.tick(5);
assert.deepEqual(forecast(), { target: 3, missing: 1, seconds: 30 });
rail.tick(11);
assert.deepEqual(forecast(), { target: 2, missing: 1, seconds: 19 });
mill(0).input++;
assert.deepEqual(forecast(), { target: 2, missing: 0, seconds: 49 });
start({ factory: { built: true, floor: 9 }, supply: { enabled: true } });
assert.equal(factory().floor, 0);
assert.ok(renew(9));
console.log('PASS overlapping mill and packing forecasts, input shortages and dispatch conflicts');
