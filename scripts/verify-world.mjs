import assert from 'node:assert/strict';
import { createTownStore } from '../src/town/townStore.js';
import { createOperations } from '../src/town/operations.js';
import { catchUp, worldState } from '../src/town/world.js';

let json, writes = 0;
const storage = { getItem: () => json, setItem(_, text) { json = text; writes++; } };
const town = createTownStore(storage);
const bank = town.economy;
const sky = { hour: 12, mode: 'Clear', advance(dt) { this.hour = (this.hour + dt / 30) % 24; } };
const ops = createOperations(new Map(), null, () => sky.hour, bank);
const away = (from, to) => catchUp(from, to, sky, ops, bank);
assert.equal(away(0, 12345), null);
assert.equal(away(2000, 1000), null);
assert.equal(away(1000, 13000).crates, 1);
assert.ok(Math.abs(sky.hour - 12.4) < 1e-8);
assert.equal(away(13000, 1e10).seconds, 28800);
assert.equal(writes, 0);
const s = bank.balance();
assert.deepEqual([s.power, s.alloy, s.crates, s.delivered], [180, 60, 3, 0]);
s.crates = 0;
away(1000, 61000);
assert.equal(ops.report().fault, true);
assert.equal(s.crates, 1);
assert.equal(away(61000, 121000).crates, 0);

const world = { bounds: () => ({ minX: -49, maxX: 49, minZ: -49, maxZ: 49 }), isFree: () => true };
function courier(store) {
  const bot = { entity: { id: 'bot', type: 'hauler', name: 'Otto' }, node: { visible: true, rotation: {} },
    agent: { x: 5, z: 43, moving: false }, phase: 'street' };
  const crew = createOperations(new Map([['bot', bot]]), null, () => 10, store.economy);
  crew.rebuild(world);
  return crew;
}
const crew = courier(town);
crew.restore(worldState({ crew: [{ id: 'bot', task: 'delivery', energy: 71, jobs: 12, wear: 14,
  memory: ['Collected crate'], x: -5, z: 43 }] }));
s.delivered = 24;
town.onSave(() => ({ ...crew.snapshot(), savedAt: 1234, mode: 'Rain', running: false, hour: 21 }));
const file = town.exportTown();
const loaded = createTownStore(storage);
const saved = loaded.getState().world;
assert.deepEqual([saved.savedAt, saved.mode, saved.running, saved.hour], [1234, 'Rain', false, 21]);
const resumed = courier(loaded);
resumed.restore(saved);
assert.deepEqual(resumed.status('bot'), crew.status('bot'));
assert.equal(resumed.report().inTransit, 1);
assert.equal(resumed.report().stock, 0);
loaded.onSave(() => ({ ...resumed.snapshot(), savedAt: 2345 }));
for (let i = 0; i < 100; i++) resumed.tick(1 / 60);
const result = createTownStore(storage);
assert.equal(result.getState().world.crew[0].jobs, 13);
assert.equal(result.getState().world.crew[0].task, null);
assert.equal(result.economy.balance().credits, 235);
assert.equal(result.economy.balance().delivered, 25);
assert.equal(result.economy.balance().crates, 0);
const before = json;
town.save();
assert.equal(town.conflict, true);
assert.equal(json, before);
assert.throws(() => loaded.prepareImport('{}'));
assert.throws(() => loaded.prepareImport('broken'));
const apply = loaded.prepareImport(file);
assert.equal(json, before);
apply();
loaded.save();
assert.equal(createTownStore(storage).economy.balance().delivered, 24);
console.log('PASS offline limits, factory wear, courier recovery, milestone payout and portable saves');
