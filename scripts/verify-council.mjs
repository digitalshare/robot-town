import assert from 'node:assert/strict';
import { createCouncil, councilState } from '../src/town/council.js';
import { createEconomy, economyState } from '../src/town/economy.js';
import { createOperations } from '../src/town/operations.js';
import { worldState } from '../src/town/world.js';

const town = { placements: [], economy: economyState() };
const bank = createEconomy(() => town, () => {});
const bots = new Map();
for (const [id, role, kind, jobs] of [
  ['a', 'Courier', 'pickup', 1], ['b', 'Courier', 'pickup', 8],
  ['c', 'Technician', 'repair', 3], ['d', 'Scout', 'survey', 4],
]) {
  bots.set(id, { entity: { id }, profile: { role, jobs, goal: { kind, achievements: 0 },
    trait: 'Methodical', shift: id === 'c' ? 1 : 0 } });
}
const council = createCouncil(bots, { affinity: () => 0 }, bank);
const sum = values => values.reduce((n, value) => n + value, 0);
council.tick(0, false);
assert.equal(council.leader, 'b');
assert.equal(council.state.policy, 'pickup');
assert.equal(sum(council.state.candidates.map(c => c.votes)), 4);
assert.equal(sum(Object.values(council.state.tally)), 4);
assert.equal(council.state.tally.pickup, 3);
council.tick(20, false);
assert.equal(council.state.event, 'fair');
bank.receive('Truck');
assert.equal(town.economy.credits, 189);
const saved = worldState({ council: council.state });
council.tick(30, false);
bank.receive('Truck');
assert.equal(town.economy.credits, 194);
assert.equal(council.state.event, null);
assert.equal(saved.council.event, 'fair');
council.tick(10, true);
assert.equal(council.state.policy, 'repair');
town.economy.power = 10;
council.tick(50, false);
assert.equal(council.state.event, 'reserve');
bank.tick(1, 0, 0);
assert.equal(bank.output, 0.98);
bank.tick(1, 0, 0, false);
assert.equal(bank.output, 0.18);
council.tick(10, false);
assert.equal(council.state.policy, 'survey');
council.tick(60, false);
assert.equal(council.state.term, 2);
town.economy.power = 120;
town.economy.alloy = 1;
council.tick(20, false);
assert.equal(council.state.event, 'salvage');
assert.equal(bank.recovery(), 2 / 7);
bots.delete('b');
council.tick(0, false);
assert.notEqual(council.leader, 'b');
assert.equal(council.state.term, 3);
bots.clear();
council.tick(0, false);
assert.equal(council.leader, undefined);
assert.equal(bank.recovery(), 1 / 7);
assert.deepEqual(councilState({ policy: 'invalid', event: 'invalid' }), councilState());

town.placements = [{ facility: 'solar', z: 32 }, { facility: 'storage', z: 0 }, { facility: 'foundry', z: -32 }];
assert.deepEqual(bank.districts(), { solar: 0, storage: 0, foundry: 0 });
assert.equal(bank.capacity(), 270);
town.placements.reverse();
town.placements.forEach((p, i) => { p.z = [0, 32, -32][i]; });
assert.deepEqual(bank.districts(), { solar: 1, storage: 1, foundry: 1 });
assert.equal(bank.capacity(), 288);
assert.equal(bank.recovery(), 1.65 / 7 + 0.02);

const bot = { entity: { id: 'hauler', name: 'Crew', type: 'hauler' }, node: { visible: false }, agent: {} };
const ops = createOperations(new Map([['hauler', bot]]), null, () => 12, bank);
ops.rebuild({ bounds: () => ({ minX: -49, maxX: 49, minZ: -49, maxZ: 49 }), isFree: () => true });
town.economy = economyState();
for (let i = 0; i < 600; i++) ops.tick(1 / 60);
assert.equal(ops.report().stock, 3);
const snapshot = worldState(ops.snapshot());
ops.restore(snapshot);
assert.deepEqual(ops.snapshot().council, snapshot.council);
assert.ok(ops.status('hauler').leader);
console.log('PASS elections, votes, succession, event effects, district bonuses and policy persistence');
