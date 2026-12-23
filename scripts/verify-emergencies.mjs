import { routine } from '../src/town/population.js';
import { Group } from 'three';
import { createRailway } from '../src/town/railway.js';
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

// The same effect group follows the incident, independent of camera visits.
start(empty, empty);
const scene = new Group();
const view = createRailway(town, scene);
assert.equal(scene.getObjectByName('regional-emergency'), undefined);
view.toggleEmergencies();
view.update();
const effects = scene.getObjectByName('regional-emergency');
const pin = effects.children.find(n => n.isSprite);
const dust = effects.getObjectByName('windblown-dust');
const debris = effects.getObjectByName('tremor-debris');
const crew = effects.getObjectByName('response-team');
assert.ok(pin.visible && effects.visible);
assert.ok(!dust.visible && !debris.visible && !crew.visible);
view.tick(20);
view.update();
assert.ok(dust.visible && !debris.visible);
const before = dust.instanceMatrix.array.slice();
view.tick(.25);
view.update(.25);
assert.notDeepEqual(before, dust.instanceMatrix.array);
view.visit(0);
assert.equal(effects.visible, false);
view.visit(-1);
view.tick(44.75);
view.update();
assert.equal(effects.visible, false);
const first = effects.position.clone();
view.tick(140);
view.update();
assert.notDeepEqual(effects.position, first);
assert.ok(!dust.visible && debris.visible);
mill(1).kits = 8;
view.dispatchResponse(1, 2);
view.toggleEmergencies();
view.update();
assert.ok(crew.visible && !pin.visible && !debris.visible);
const responders = crew.children.filter(bot => bot.getObjectByName('shipment'));
assert.equal(responders.length, 2);
assert.ok(responders.every(bot => bot.getObjectByName('shipment').visible));
const initial = responders[0].position.x;
view.tick(4);
view.update(.1);
assert.ok(responders[0].position.x > initial);
assert.ok(responders.every(bot => !bot.getObjectByName('shipment').visible));
town.save();
reload();
const resumed = createRailway(town, new Group());
assert.equal(mill(1).kits, 6);
assert.equal(event().team, 12);
const team = resumed.root.getObjectByName('response-team');
assert.ok(team.visible);
resumed.tick(11);
resumed.update(.1);
assert.ok(team.children[1].position.x < responders[0].position.x);
resumed.tick(1);
resumed.update();
assert.equal(resumed.root.getObjectByName('regional-emergency').visible, false);
assert.equal(event().team, 0);
assert.equal(mill(1).kits, 6);
console.log('PASS map warning, dust, tremor, interior isolation, response team, reload and departure');

// Preparedness is per settlement. Purchases pay once and protect reserves.
const readiness = i => rail.get()[i].preparedness;
start(empty);
rail.setResponsePolicy(0, 'network');
rail.buildPreparedness(1, 0);
assert.deepEqual(readiness(0), { level: 0, policy: 'manual' });
assert.equal(readiness(1).level, 0);
const funds = town.economy.balance();
funds.credits = 74;
rail.buildPreparedness(0, 0);
assert.equal(funds.credits, 74);
funds.credits = 105;
rail.buildPreparedness(0, 0);
rail.buildPreparedness(0, 0);
assert.equal(funds.credits, 70);
assert.equal(readiness(0).policy, 'manual');
rail.setResponsePolicy(0, 'local');
rail.buildPreparedness(0, 1);
rail.buildPreparedness(0, 2);
assert.equal(funds.credits, 40);
assert.equal(funds.alloy, 14);
assert.equal(funds.goods, 3);
rail.toggleEmergencies();
rail.tick(19);
assert.equal(mill(0).kits, 8);
town.save();
reload();
assert.deepEqual(readiness(0), { level: 2, policy: 'local' });
rail.tick(1);
assert.equal(event().phase, 'recovery');
assert.equal(event().team, 16);
assert.equal(mill(0).kits, 6);
assert.match(town.economy.balance().ledger[0], /Auto response/);
rail.dispatchResponse(0, 1);
assert.equal(mill(0).kits, 6);
town.prepareImport(town.exportTown())();
reload();
assert.deepEqual(readiness(0), { level: 2, policy: 'manual' });
assert.equal(event().enabled, false);
assert.equal(mill(0).kits, 6);

// Check the live policy on both ends, including a withdrawn pact.
const shared = { level: 1, policy: 'network' };
const needy = { ...empty, preparedness: shared, supply: { input: 0, kits: 1 }, pacts: { 1: { active: true } } };
const partner = { ...empty, preparedness: shared };
for (const mode of ['local', 'manual', 'withdraw', 'accept', 'manual dispatch']) {
  start(needy, partner);
  rail.toggleEmergencies();
  rail.tick(19);
  if (mode === 'local') rail.setResponsePolicy(0, 'local');
  if (mode === 'manual') rail.setResponsePolicy(1, 'manual');
  if (mode === 'withdraw') rail.togglePact(0, 1);
  if (mode === 'manual dispatch') rail.dispatchResponse(1, 1);
  rail.tick(1);
  const served = mode === 'accept' || mode === 'manual dispatch';
  assert.equal(mill(1).kits, served ? 6 : 8);
  assert.equal(event().responses, Number(served));
  assert.equal(event().phase, served ? 'recovery' : 'impact');
}

// A simultaneous service consumes the only spare kit above the reserve.
// Backup systems shorten the outage without authorizing an extra debit.
start({ ...empty, preparedness: { level: 2, policy: 'local' }, supply: { input: 0, kits: 3, service: 40 } });
rail.toggleEmergencies();
rail.tick(20);
assert.equal(mill(0).kits, 2);
assert.equal(event().phase, 'impact');
assert.equal(event().remaining, 20);
reload();
rail.tick(20);
assert.equal(event().phase, 'recovery');
assert.equal(event().responses, 0);
start({ ...empty, preparedness: { level: 9, policy: 'network' } });
assert.deepEqual(readiness(0), { level: 0, policy: 'manual' });
console.log('PASS construction reserves, local and shared dispatch, automatic recovery, manual overrides and imports');

// Two eligible partners compete by surplus. A single large tick must pay once.
start({ ...needy, pacts: { 1: { active: true }, 2: { active: true } } }, partner, partner);
rail.toggleEmergencies();
const network = structuredClone(rail.get());
advanceSupply(network, 36);
for (let t = 0; t < 36; t++) advanceSupply(rail.get(), 1);
assert.deepEqual(rail.get(), network);
assert.equal(mill(1).kits, 8);
assert.equal(mill(2).kits, 6);
assert.equal(event().responses, 1);

// A conflicting tab cannot grant new permissions or spend response kits.
start(partner);
rail.toggleEmergencies();
raw += ' ';
town.save();
assert.equal(town.conflict, true);
rail.setResponsePolicy(0, 'manual');
rail.buildPreparedness(0, 1);
rail.tick(20);
assert.deepEqual(readiness(0), shared);
assert.equal(mill(0).kits, 8);
assert.equal(event().phase, 'impact');
console.log('PASS shared donor selection, tick equivalence and conflicting saves');

// A connected empty mill receives one warning. No secondary chain or
// automatic second response can occur, including across reloads.
const linked = { level: 1, supply: { input: 0, enabled: true } };
start(linked, linked, linked);
rail.toggleEmergencies();
rail.tick(65);
assert.equal(event().source, 0);
assert.equal(event().site, 1);
assert.equal(event().remaining, 20);
assert.equal(event().kind, 'storm');
assert.equal(event().history[0].outage, 45);
reload();
rail.evacuate(1);
assert.equal(rail.get()[1].sheltered, false);
rail.tick(65);
assert.equal(event().phase, 'recovery');
assert.equal(event().history.length, 2);
assert.equal(event().history[0].source, 0);
assert.equal(event().history[0].donor, null);
assert.equal(event().incidents, 2);
rail.tick(120);
assert.equal(event().site, 2);
assert.equal(event().source, null);
assert.equal(event().kind, 'quake');

// A delivery in transit protects the destination even if the shipment
// hasn't landed by the all-clear. Stopping hazards also suppresses spread.
for (const guard of ['transit', 'disabled', 'stock', 'manual']) {
  start(linked, empty);
  rail.toggleEmergencies();
  rail.tick(61);
  if (guard === 'transit') mill(0).transit = 8;
  if (guard === 'disabled') rail.toggleEmergencies();
  if (guard === 'stock') mill(1).input = 1;
  if (guard === 'manual') rail.dispatchResponse(0, 1);
  rail.tick(4);
  assert.equal(event().phase, 'recovery');
  assert.equal(event().history[0].outage, guard === 'manual' ? 41 : 45);
}

// Shelter pauses movement, gatherings and milling. Existing household
// membership, kit service and resident identities survive the all-clear.
start({ ...linked, level: 2, trips: 2, time: 29, supply: { enabled: true, input: 1, service: 50 },
  community: { households: [[1, 2]], bonds: [{ a: 1, b: 2, points: 5 }] } }, empty);
const people = structuredClone(rail.get()[0].residents);
const social = structuredClone(rail.get()[0].community);
rail.toggleEmergencies();
rail.evacuate(1);
assert.equal(routine(rail.get()[0], 0).action, 'Sheltering');
rail.tick(21);
town.save();
reload();
assert.ok(rail.get()[0].sheltered);
assert.equal(mill(0).progress, 0);
assert.ok(mill(0).kits < 8);
rail.tick(44);
assert.equal(event().phase, 'recovery');
assert.equal(rail.get()[0].sheltered, false);
assert.equal(event().history[0].evacuated, people.length);
assert.deepEqual(rail.get()[0].residents, people);
assert.deepEqual(rail.get()[0].community, social);
rail.tick(2);
assert.equal(mill(0).progress, 2);
assert.notEqual(routine(rail.get()[0], 0).action, 'Sheltering');

start(partner);
rail.toggleEmergencies();
rail.tick(20);
assert.equal(event().history[0].automatic, true);
assert.equal(event().history[0].donor, 0);
assert.equal(event().history[0].outage, 0);
start(linked, linked, linked);
rail.toggleEmergencies();
const long = structuredClone(rail.get());
advanceSupply(long, 1800);
for (let t = 0; t < 1800; t++) advanceSupply(rail.get(), 1);
assert.deepEqual(rail.get(), long);
assert.equal(event().history.length, 12);
const history = structuredClone(event().history);
town.prepareImport(town.exportTown())();
reload();
assert.deepEqual(event().history, history);
assert.equal(event().enabled, false);
console.log('PASS single-hop cascades, prevention, shelter, identity, history retention and imports');
