import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion, regionState } from '../src/town/region.js';
import { contacts, gather, mate } from '../src/town/community.js';
import { census, routine, satisfaction, settle } from '../src/town/population.js';

let raw;
const storage = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
let town = createTownStore(storage);
const missions = town.getState().missions;
for (const site of missions.regions) site.mapped = true;
town.getState().region = [{ level: 2, trips: 2, time: 45 }, { level: 1 }];
town.save();
let rail;
function reload() {
  town = createTownStore(storage);
  rail = createRegion(town);
}
reload();
const local = () => rail.get()[0];
const social = () => local().community;
const funds = structuredClone(town.economy.balance());
const initial = census(local());
assert.equal(social().meetings, 0);
assert.equal(routine(local(), 0).room, 'commons');
rail.tick(1);
assert.equal(social().meetings, 1);
assert.deepEqual(contacts(rail.get(), 1), [{ id: 2, points: 1 }, { id: 3, points: 1 }]);
reload();
rail.tick(1);
assert.equal(social().meetings, 1);
assert.equal(rail.get()[1].community.meetings, 0);
rail.tick(59);
assert.equal(social().meetings, 2);
rail.toggleGathering(0);
const baseline = satisfaction(local());
rail.tick(60);
assert.equal(social().meetings, 3);
assert.equal(mate(social(), 1), 2);
assert.equal(mate(social(), 2), 1);
assert.equal(mate(social(), 3), undefined);
assert.equal(contacts(rail.get(), 1)[0].points, 4);
assert.equal(satisfaction(local()), baseline + 3);
assert.deepEqual(census(local()), initial);
assert.deepEqual(town.economy.balance(), funds);
const original = structuredClone(rail.get());
town.prepareImport(town.exportTown())();
reload();
assert.deepEqual(rail.get(), original);
assert.equal(social().pairs, true);
console.log('PASS legacy defaults, single meeting per cycle, odd groups, households, budgets and transfer');

// A moved resident keeps contacts in both ID directions but frees its old household.
const routes = regionState([
  { level: 2, trips: 1, residents: [{ id: 1 }, { id: 5 }, { id: 3 }] },
  { level: 1, trips: 2, housing: true, residents: [{ id: 2 }] },
], missions);
const [a, b] = routes;
for (let n = 0; n < 4; n++) gather(a);
assert.equal(mate(a.community, 3), 1);
const connections = contacts(routes, 3);
assert.equal(settle(routes, 1).bot.id, 3);
assert.deepEqual(contacts(routes, 3), connections);
assert.equal(mate(a.community, 1), undefined);
assert.equal(mate(b.community, 3), undefined);
assert.deepEqual(regionState(JSON.parse(JSON.stringify(routes)), missions), routes);
for (let n = 0; n < 4; n++) gather(b);
assert.equal(mate(b.community, 3), 2);
assert.equal(contacts(routes, 3).length, 3);
assert.equal(contacts(routes, 5).find(edge => edge.id === 3).points, 4);

const broken = regionState([{ level: 2, community: {
  meetings: -5, pairs: 'true',
  bonds: [{ a: 1, b: 2, points: 400 }, { a: 1, b: 2, points: 10 },
    { a: 2, b: 3, points: 5 }, { a: 1, b: 1, points: 4 }, { a: 3, b: 42, points: 3 }, null],
  households: [[1, 2], [2, 3], [1, 3]],
} }], missions);
assert.deepEqual(broken[0].community, {
  pairs: false, meetings: 0, households: [[1, 2]],
  bonds: [{ a: 1, b: 2, points: 99 }, { a: 2, b: 3, points: 5 }],
});
console.log('PASS regional friendships, household separation, new households and malformed save recovery');
