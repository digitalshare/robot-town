import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion, regionState } from '../src/town/region.js';
import { settle } from '../src/town/population.js';
import { advanceSupply } from '../src/town/supply.js';
import { surplus, trust, willing, reputation, disputed } from '../src/town/diplomacy.js';

let raw, town, rail;
const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
function reload() {
  town = createTownStore(storage);
  rail = createRegion(town);
}
function start(...routes) {
  raw = null;
  reload();
  const state = town.getState();
  for (const site of state.missions.regions) site.mapped = true;
  state.region = routes;
  town.save();
  reload();
}
const site = i => rail.get()[i];
const pact = () => site(0).pacts[1];
const office = () => site(0).government;
start({ level: 2, trips: 1, community: { bonds: [{ a: 1, b: 3, points: 5 }, { a: 2, b: 3, points: 4 }] } },
  { level: 1, trips: 2, housing: true, residents: [{ id: 4, origin: 1 }] });
assert.deepEqual(office(), { leader: 3, votes: 2, turnout: 3, term: 1, remaining: 180 });
assert.equal(settle(rail.get(), 1).bot.id, 3);
assert.equal(office().leader, 1);
assert.equal(office().term, 2);
assert.equal(office().turnout, 2);
rail.tick(179);
town.save();
reload();
assert.equal(office().remaining, 1);
rail.tick(1);
assert.equal(office().term, 3);
assert.equal(office().remaining, 180);
assert.equal(site(1).government.turnout, 2);
assert.equal(site(2).government.leader, null);
assert.equal(rail.build(2, 0), null);
assert.equal(site(2).government.leader, site(2).residents[0].id);

start({ level: 1, supply: { kits: 8, input: 0, service: 45 } },
  { level: 1, supply: { kits: 0, input: 0, service: 45 } });
const balance = structuredClone(town.economy.balance());
assert.equal(pact().active, false);
rail.togglePact(0, 2);
assert.equal(site(0).pacts[2].talks, 0);
rail.togglePact(0, 1);
rail.tick(7);
town.save();
reload();
assert.equal(pact().talks, 8);
rail.tick(8);
reload();
assert.equal(pact().active, true);
assert.equal(pact().sent, 1);
assert.equal(site(0).supply.kits, 6);
assert.equal(site(1).supply.unserved, 0);
assert.equal(site(1).supply.kits, 0);
assert.deepEqual(town.economy.balance(), balance);
rail.togglePact(0, 1);
rail.tick(60);
assert.equal(pact().sent, 1);
assert.equal(site(1).supply.unserved, 1);
rail.togglePact(0, 1);
rail.togglePact(0, 1);
assert.equal(pact().talks, 0);
rail.togglePact(0, 1);
rail.tick(15);
town.prepareImport(town.exportTown())();
reload();
assert.equal(pact().active, false);
assert.equal(pact().sent, 1);
assert.equal(pact().talks, 0);
rail.togglePact(0, 1);
town.prepareImport(town.exportTown())();
reload();
assert.equal(pact().talks, 0);

// When all parties have shortages, a cross-site friendship can secure a pact.
const empty = { level: 1, supply: { kits: 0, input: 0 } };
start(empty, empty);
rail.togglePact(0, 1);
rail.tick(15);
assert.ok(pact().declined);
site(0).community.bonds.push({ a: 1, b: 2, points: 2 });
assert.ok(willing(rail.get(), 0, 1));
rail.togglePact(0, 1);
rail.tick(15);
assert.ok(pact().active);
assert.equal(pact().declined, false);

// Both service orders protect a donor's next service, including the
// extra kit retained by a Loyal delegate. No kit can be spent twice.
for (const donor of [0, 1]) {
  const receiver = 1 - donor;
  start(empty, empty);
  pact().active = true;
  const extra = donor === 1 ? 1 : 0;
  site(donor).supply.kits = 2 + extra;
  rail.tick(60);
  assert.equal(site(receiver).supply.unserved, 1);
  assert.equal(surplus(site(donor)), 0);
  site(donor).supply.kits = 3 + extra;
  rail.tick(60);
  assert.equal(site(receiver).supply.unserved, 0);
  assert.equal(site(donor).supply.kits, 1 + extra);
  assert.equal(donor === 0 ? pact().sent : pact().received, 1);
}

start({ level: 1, supply: { kits: 8, input: 0 } },
  { level: 2, trips: 2, supply: { kits: 0, input: 0 } });
Object.assign(pact(), { sent: 3, active: true });
const copy = structuredClone(rail.get());
advanceSupply(rail.get(), 60);
for (let i = 0; i < 60; i++) advanceSupply(copy, 1);
assert.deepEqual(copy, rail.get());
assert.equal(site(1).supply.unserved, 1);
assert.equal(pact().sent, 5);
const bad = regionState([{ level: 1, government: { leader: 999, term: 5 },
  pacts: { 1: { active: 'yes', sent: -1, talks: 900 } } }, empty], town.getState().missions);
assert.equal(bad[0].government.leader, 1);
assert.deepEqual(bad[0].pacts[1], { active: false, sent: 0, received: 0, declined: false, requester: null, cooldown: 0, talks: 0, strain: 0, mediation: 0 });
// A familiar partner wins over a larger warehouse. No permission is implied.
const stocked = { level: 1, supply: { kits: 8, input: 0 } };
start(empty, stocked, { level: 1, supply: { kits: 5, input: 0 } });
const preferred = () => site(0).pacts[2];
preferred().received = 2;
rail.tick(60);
assert.equal(pact().requester, null);
assert.equal(preferred().requester, 0);
assert.equal(site(0).supply.unserved, 1);
reload();
assert.equal(preferred().requester, 0);
rail.togglePact(0, 2);
rail.tick(60);
assert.equal(preferred().received, 2);
assert.equal(preferred().talks, 0);
rail.togglePact(0, 2, 'approve');
assert.equal(preferred().talks, 15);
rail.tick(60);
assert.equal(preferred().received, 3);
assert.equal(trust(preferred()), 3);
assert.equal(site(0).supply.unserved, 0);

start(stocked, empty);
rail.tick(60);
assert.equal(pact().requester, 1);
town.prepareImport(town.exportTown())();
reload();
assert.equal(pact().requester, null);
rail.tick(60);
rail.togglePact(0, 1, 'dismiss');
reload();
assert.equal(pact().cooldown, 180);
rail.togglePact(0, 1, 'approve');
rail.tick(120);
assert.equal(pact().requester, null);
assert.equal(pact().active, false);
rail.tick(60);
assert.equal(pact().requester, 1);
site(1).supply.kits = 2;
rail.tick(60);
assert.equal(pact().requester, null);
assert.equal(pact().sent, 0);
console.log('PASS local elections, migration, negotiation, protected aid, trust, withdrawal, reload and imports');

// Failed negotiations strain relations. A dispute survives save and import,
// and reconciliation grants no agreement or spending permission.
start(empty, empty);
const standing = i => reputation(rail.get(), i);
assert.equal(standing(0), 50);
for (const score of [40, 30]) {
  rail.togglePact(0, 1);
  rail.tick(15);
  reload();
  assert.equal(standing(0), score);
  assert.equal(standing(1), score);
}
assert.ok(disputed(pact()));
site(0).supply.kits = 8;
assert.equal(willing(rail.get(), 0, 1), false);
rail.togglePact(0, 1);
assert.equal(pact().talks, 0);
rail.tick(30);
assert.equal(pact().requester, null);
rail.togglePact(0, 1, 'mediate');
rail.tick(11);
rail.togglePact(0, 1, 'mediate');
assert.equal(pact().mediation, 19);
town.save();
reload();
assert.equal(pact().mediation, 19);
town.prepareImport(town.exportTown())();
reload();
rail.tick(18);
assert.ok(disputed(pact()));
rail.tick(1);
assert.equal(pact().strain, 0);
assert.equal(pact().active, false);
assert.equal(pact().talks, 0);
assert.equal(standing(0), 50);
assert.ok(willing(rail.get(), 0, 1));

// Repeated dismissals trigger the same process. Ordinary withdrawals
// are free, and a delivered kit repairs a single setback.
start(stocked, empty);
rail.tick(60);
rail.togglePact(0, 1, 'dismiss');
rail.tick(180);
assert.equal(pact().requester, 1);
rail.togglePact(0, 1, 'dismiss');
assert.ok(disputed(pact()));
rail.togglePact(0, 1, 'mediate');
rail.tick(30);
assert.equal(pact().cooldown, 0);
rail.tick(30);
rail.togglePact(0, 1, 'dismiss');
assert.equal(standing(0), 40);
rail.togglePact(0, 1);
rail.tick(60);
assert.equal(pact().strain, 0);
assert.equal(standing(0), 55);
assert.equal(standing(1), 50);
rail.togglePact(0, 1);
assert.equal(standing(0), 55);

// A respected exporter wins over a better stocked partner at equal trust.
start(empty, stocked, { level: 1, supply: { input: 0, kits: 5, depot: true, exchanges: 3 } });
assert.equal(standing(2), 66);
rail.tick(60);
assert.equal(preferred().requester, 0);
assert.equal(pact().requester, null);
site(0).pacts[2].received = 20;
assert.equal(standing(2), 100);
assert.equal(standing(0), 50);

// A disputed link can keep trading, even while mediation is underway.
start({ level: 1, supply: { input: 0, output: 2, kits: 3, barter: true },
  pacts: { 1: { strain: 2, active: true, talks: 8, mediation: 99 } } }, stocked);
assert.equal(pact().mediation, 0);
assert.equal(pact().active, false);
assert.equal(pact().talks, 0);
rail.togglePact(0, 1, 'mediate');
const split = structuredClone(rail.get());
advanceSupply(rail.get(), 60);
for (let i = 0; i < 60; i++) advanceSupply(split, 1);
assert.deepEqual(rail.get(), split);
assert.equal(site(0).supply.exchanges, 1);
assert.equal(standing(0), 52);
assert.equal(pact().active, false);
console.log('PASS reputation, aid ranking, disputes, mediation, trade continuity and save recovery');
