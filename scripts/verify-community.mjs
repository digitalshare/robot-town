import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createRegion, regionState } from '../src/town/region.js';
import { contacts, gather, mate, festivalDue, festivalActive, kitDemand, personality } from '../src/town/community.js';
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
  pairs: false, meetings: 0, festivals: 0, since: 0, booked: false, households: [[1, 2]],
  bonds: [{ a: 1, b: 2, points: 99 }, { a: 2, b: 3, points: 5 }],
});
console.log('PASS regional friendships, household separation, new households and malformed save recovery');

// Schedule a festival in an ordinary settlement and save on either side
// of its scoring instant. The selected meeting format must survive.
town.getState().region = regionState([{ level: 2, trips: 2, time: 45,
  community: { pairs: true, meetings: 2 }, supply: { service: 10 } }], missions);
rail.bookFestival(0);
assert.ok(festivalDue(local()));
rail.bookFestival(0);
assert.equal(festivalDue(local()), false);
rail.bookFestival(0);
reload();
assert.equal(festivalActive(local()), true);
assert.equal(routine(local(), 0).action, 'Lantern festival');
rail.tick(1);
assert.equal(social().festivals, 1);
assert.equal(social().booked, false);
assert.equal(social().pairs, true);
assert.equal(contacts(rail.get(), 1)[0].points, 3);
assert.equal(contacts(rail.get(), 2).find(e => e.id === 3).points, 2);
assert.equal(personality(1).name, 'Host');
assert.equal(personality(2).name, 'Loyal');
assert.equal(personality(3).name, 'Adventurous');
reload();
assert.ok(festivalActive(local()));
rail.bookFestival(0);
assert.equal(social().booked, false);
rail.tick(11);
assert.equal(festivalActive(local()), false);
assert.equal(social().festivals, 1);
rail.tick(49);
assert.equal(mate(social(), 1), 2);
const beforeChat = contacts(rail.get(), 1)[0].points;
rail.tick(60);
assert.equal(contacts(rail.get(), 1)[0].points, beforeChat + 3);
assert.equal(kitDemand(local()), 2);
local().supply.kits = 1;
local().supply.input = 0;
local().supply.service = 59;
rail.tick(1);
assert.equal(local().supply.unserved, 1);
assert.equal(local().supply.kits, 0);
const hall = regionState([{ level: 2, trips: 2, supply: { batches: 6 } }], missions)[0];
for (let i = 0; i < 3; i++) gather(hall);
assert.ok(festivalDue(hall));
gather(hall);
assert.equal(hall.community.festivals, 1);
assert.equal(festivalDue(hall), false);
console.log('PASS festival booking, cooldown, automatic hall events, trait bonuses and shared kits');

function reunion(points, resident = 3) {
  return regionState([
    { level: 2, trips: 2, residents: [{ id: 1 }, { id: resident }],
      community: { bonds: [{ a: resident, b: 8, points }] } },
    { level: 2, trips: 2, residents: [{ id: 8 }] },
  ], missions);
}
const moving = reunion(2);
assert.equal(settle(moving, 1).friend, 8);
assert.equal(moving[1].residents[1].id, 3);
assert.equal(moving[0].residents.length, 1);
assert.equal(settle(moving, 0).from, -1);
assert.equal(settle(reunion(2, 2), 1).from, -1);
assert.equal(settle(reunion(6, 2), 1).bot.id, 2);
const attached = reunion(10);
attached[0].community.households.push([1, 3]);
assert.equal(settle(attached, 1).from, -1);
const shortage = reunion(10);
shortage[1].supply.input = 0;
assert.equal(settle(shortage, 1).from, -1);
const jobs = reunion(10);
jobs[2] = regionState([null, null, { level: 2, trips: 1,
  residents: [{ id: 10 }, { id: 11 }, { id: 12 }] }], missions)[2];
assert.equal(settle(jobs, 1).bot.id, 12);
console.log('PASS friendship moves, local ties, household protection, supply and job priority');
