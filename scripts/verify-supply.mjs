import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion, regionState } from '../src/town/region.js';
import { Group } from 'three';
import { createRailway } from '../src/town/railway.js';
import { advanceSupply, capacity, marketQuote, haulTime } from '../src/town/supply.js';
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

// A manual order pays the displayed price once and cannot use inbound slots.
const market = regionState([{ level: 1 }, { level: 1 }], missions);
town.getState().region = market;
const origin = market[0].supply, receiver = market[1].supply;
Object.assign(origin, { transit: haulTime, output: 4 });
receiver.input = 1;
const bank = town.economy.balance();
bank.credits = 100;
const before = bank.credits;
const bid = marketQuote(market, 0).sell;
let ask = 0;
for (let n = 0; n < 3; n++) {
  const price = marketQuote(market, 1).buy;
  assert.equal(rail.tradeLocal(1, 'buy', price), null);
  ask += price;
}
assert.equal(bank.credits, before - ask);
assert.equal(marketQuote(market, 1).space, 0);
assert.match(rail.tradeLocal(1, 'buy', marketQuote(market, 1).buy), /space/);
assert.match(rail.tradeLocal(0, 'sell', bid), /Price changed/);
const current = marketQuote(market, 0).sell;
assert.equal(rail.tradeLocal(0, 'sell', current), null);
assert.equal(origin.output, 2);
assert.equal(bank.credits, before - ask + current);
assert.match(rail.tradeLocal(0, 'sell', current), /Price changed/);
assert.equal(origin.output, 2);
const scene = new Group();
const flight = createRailway(town, scene);
const craft = flight.freight[0].node;
assert.ok(craft.visible);
const start = craft.position.clone();
flight.tick(haulTime / 2);
flight.update();
const midpoint = craft.position.clone();
assert.ok(midpoint.y > start.y && midpoint.z > start.z);
town.save();
reload();
const resumed = createRailway(town, new Group());
assert.deepEqual(resumed.freight[0].node.position, midpoint);
resumed.tick(haulTime / 2);
resumed.update();
assert.equal(resumed.freight[0].node.visible, false);
assert.equal(mill(1).input, capacity);
assert.equal(town.economy.balance().credits, before - ask + current);
assert.equal(rail.tradeLocal(0, 'sell', marketQuote(rail.get(), 0).sell), null);
assert.match(rail.tradeLocal(0, 'sell', marketQuote(rail.get(), 0).sell), /Waiting/);
town.economy.balance().credits = 0;
assert.match(rail.tradeLocal(0, 'buy', marketQuote(rail.get(), 0).buy), /Insufficient/);
console.log('PASS market repricing, reservation, receipt and drone recovery');

// Seven residents can exhaust the kit reserve. Always protect the last mill input.
const district = regionState([{ level: 3, housing: true, trips: 3 }], missions);
const city = district[0], stock = city.supply;
Object.assign(stock, { output: capacity, input: 1 });
assert.equal(city.residents.length, 7);
const happy = satisfaction(city);
advanceSupply(district, 60);
assert.equal(stock.kits, 1);
advanceSupply(district, 60);
assert.equal(stock.input, 1);
assert.equal(stock.unserved, 6);
assert.ok(satisfaction(city) < happy);
stock.input = 2;
advanceSupply(district, 59);
const restored = regionState(JSON.parse(JSON.stringify(district)), missions);
advanceSupply(restored, 1);
assert.equal(restored[0].supply.kits, 1);
assert.equal(restored[0].supply.unserved, 0);
assert.equal(restored[0].supply.input, 1);
assert.equal(satisfaction(restored[0]), happy);
console.log('PASS upkeep demand, shortage, protected input and service recovery');

// A service failure alone can change migration even with both mills supplied.
const neighborhoods = regionState([{ level: 2, trips: 2 }, { level: 1 }], missions);
const [source, destination] = neighborhoods;
destination.workshop = destination.housing = true;
destination.supply.batches = civicTarget;
const healthy = marketQuote(neighborhoods, 0).buy;
Object.assign(source.supply, { service: 59, input: 1, kits: 0 });
advanceSupply(neighborhoods, 1);
assert.equal(source.supply.input, 1);
assert.equal(source.supply.unserved, 3);
assert.ok(marketQuote(neighborhoods, 0).buy > healthy);
const mover = source.residents.at(-1);
assert.equal(settle(neighborhoods, 1).bot, mover);
assert.equal(destination.residents.at(-1).origin, 0);
console.log('PASS missed service affects demand and relocation');
