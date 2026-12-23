import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion } from '../src/town/region.js';
import { resolution } from '../src/town/regionalCouncil.js';

let raw, town, rail;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
function reload() {
  town = createTownStore(storage);
  rail = createRegion(town);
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
const council = () => site(0).council;
const result = () => resolution(rail.get());
const outpost = { level: 1, supply: { input: 0 } };
start(outpost);
rail.tick(120);
assert.equal(council().round, 0);
assert.equal(council().remaining, 60);

// Equal local needs split the vote, including when the first route is empty.
start({}, outpost, outpost);
rail.tick(59);
town.save();
reload();
assert.equal(council().remaining, 1);
rail.tick(1);
assert.equal(council().round, 1);
assert.deepEqual(council().votes.map(v => v.i), [1, 2]);
assert.equal(result(), null);
rail.approveResolution(1);
assert.equal(council().approved, false);

// Two local votes diverge, and the third delegate breaks the tie.
start(outpost, outpost, { ...outpost, housing: true, workshop: true });
rail.tick(60);
assert.equal(result().support, 2);
assert.equal(result().motion.key, 'workshop');
assert.equal(result().motion.i, 0);

const complete = { ...outpost, housing: true, workshop: true, warehouse: true, substation: true };
start(complete, complete);
rail.tick(60);
assert.ok(council().votes.every(v => v.key === null));
assert.equal(result(), null);

// A housing shortage wins across district lines. Approval protects reserves.
start({ ...outpost, trips: 2 }, outpost, outpost);
rail.tick(60);
assert.equal(result().motion.key, 'housing');
assert.equal(result().support, 3);
assert.equal(site(0).housing, false);
const votes = structuredClone(council());
reload();
assert.deepEqual(council(), votes);
rail.approveResolution(0);
assert.equal(council().approved, false);
const balance = town.economy.balance();
balance.credits = 69;
rail.approveResolution(1);
assert.equal(balance.credits, 69);
assert.equal(council().approved, false);
balance.credits = 70;
rail.approveResolution(1);
rail.approveResolution(1);
assert.equal(balance.credits, 40);
reload();
assert.equal(council().approved, true);
assert.ok(site(0).housing);

// Public works require a separate permit and retain their construction timer.
start({ ...outpost, supply: { input: 0, output: 6 } }, outpost);
rail.tick(60);
assert.equal(result().motion.key, 'warehouse');
assert.equal(site(0).development.project, null);
rail.toggleWork(0, 'substation');
rail.approveResolution(1);
assert.equal(site(0).development.project, 'substation');
assert.equal(council().approved, false);
rail.toggleWork(0, 'substation');
rail.approveResolution(1);
assert.equal(site(0).development.project, 'warehouse');
assert.equal(site(0).warehouse, false);
rail.tick(20);
assert.ok(site(0).warehouse);

// Relief takes priority over development. Dismissal invalidates a stale vote.
const empty = { level: 1, supply: { input: 0, kits: 0 } };
start(empty, outpost, outpost);
rail.tick(60);
assert.equal(result().motion.key, 'relief');
assert.equal(result().motion.i, 0);
assert.equal(result().motion.j, 2);
assert.equal(site(0).pacts[2].talks, 0);
rail.togglePact(0, 2, 'dismiss');
rail.approveResolution(1);
assert.equal(council().approved, false);
assert.equal(site(0).pacts[2].talks, 0);
start(outpost, empty);
rail.tick(60);
rail.approveResolution(1);
assert.equal(site(0).pacts[1].talks, 15);
rail.tick(15);
assert.ok(site(0).pacts[1].active);
town.prepareImport(town.exportTown())();
reload();
assert.ok(!site(0).pacts[1].active);
rail.approveResolution(1);
assert.equal(site(0).pacts[1].talks, 0);

start({ ...outpost, council: { round: 1, remaining: -1, votes: [
  { site: 0, leader: 1, key: 'housing', i: 0 },
  { site: 0, leader: 1, key: 'housing', i: 0 }
] } }, outpost);
assert.equal(council().round, 0);
rail.tick(125);
assert.equal(council().round, 2);
assert.equal(council().remaining, 55);
console.log('PASS council quorum, split votes, housing, reserves, works, relief, expiry and saves');
