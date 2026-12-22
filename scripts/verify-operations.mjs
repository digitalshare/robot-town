import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOperations } from '../src/town/operations.js';
import { robotMeshFor } from '../src/interior/robotTypes.js';
import { animateRobot } from '../src/interior/robotRig.js';
import { createTownStore } from '../src/town/townStore.js';

const store = createTownStore(null);
store.seedTownRobots();
assert.deepEqual(new Set(store.allRobots().map(r => r.type)), new Set(['hauler', 'sentinel', 'unit']));
const bots = new Map();
for (const [id, type, x, z] of [
  ['carrier', 'hauler', 24, 5], ['west', 'unit', 20, -4], ['south', 'unit', 27, 5],
  ['low', 'sentinel', 14, -11], ['worn', 'unit', 35, 15],
]) {
  const node = robotMeshFor(type);
  bots.set(id, { entity: { id, name: id, type }, node, phase: 'street', nameFor: () => 'Factory',
    agent: { x, z, moving: false } });
  animateRobot(node, 0.1, { moving: true, vx: 2, vz: 0 }, '', true);
  assert.ok(node.getObjectByName('shipment').visible);
  const bounds = new THREE.Box3().setFromObject(node);
  assert.ok(bounds.max.y < 2.65 && bounds.max.y > 1.4);
}
const ops = createOperations(bots, null, () => 12);
ops.rebuild({ bounds: () => ({ minX: -49, maxX: 49, minZ: -49, maxZ: 49 }), isFree: () => true });
for (const b of bots.values()) Object.assign(b.profile, { energy: 98, wear: 0 });
bots.get('low').profile.energy = 5;
bots.get('worn').profile.wear = 90;
const advance = seconds => {
  for (let i = 0; i < seconds * 60; i++) ops.tick(1 / 60);
};
ops.triggerFault();
bots.get('south').agent.x = 15;
advance(2);
assert.equal(ops.report().progress, 0);
assert.equal(ops.report().repairTime, 0);
assert.equal(ops.report().responders.length, 2);
assert.equal(ops.status('carrier').action, 'Deliver to warehouse');
Object.assign(bots.get('carrier').agent, { x: 5, z: 43 });
bots.get('south').agent.x = 27;
advance(6);
assert.equal(ops.report().fixes, 1);
assert.equal(ops.report().delivered, 1);
assert.ok(ops.report().progress > 0);
assert.equal(ops.status('low').energy, 100);
assert.equal(ops.status('worn').wear, 0);
assert.ok(ops.status('west').memory.some(m => m.includes('south')));
console.log('PASS: specialist rigs, load transfer, shared repair, power and maintenance');

const originalFetch = globalThis.fetch;
try {
  const signal = new AbortController().signal;
  globalThis.fetch = async (url, request) => {
    assert.match(url, /robots\/south\/chat$/);
    assert.match(JSON.parse(request.body).message, /Joint repair completed/);
    return Response.json({ text: 'charge' });
  };
  await ops.requestGoal('south', signal);
  advance(1);
  assert.equal(ops.status('south').action, 'Recharge');
  const before = ops.status('west');
  globalThis.fetch = async () => Response.json({ text: 'unexpected output' });
  await assert.rejects(ops.requestGoal('west', signal), /No valid assignment/);
  assert.deepEqual(ops.status('west'), before);
  console.log('PASS: simulated agent response, robot-scoped context and invalid goal rejection');
} finally {
  globalThis.fetch = originalFetch;
}
