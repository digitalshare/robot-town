import assert from 'node:assert/strict';
import * as THREE from 'three';
import R from '@dimforge/rapier3d-compat';
import { gridForExpansion } from '../src/data/layout.js';
import { createPhysics, STEP } from '../src/town/physics.js';
import { createTraffic } from '../src/town/traffic.js';
import { green } from '../src/town/lanes.js';
import { qualityController } from '../src/core/cinema.js';

await R.init();
const q = qualityController();
for (let i = 0; i < 30; i++) q.sample(0.1);
assert.equal(q.level, 'Eco');
for (let i = 0; i < 72; i++) q.sample(1 / 60);
assert.equal(q.level, 'High');
q.set('Balanced');
for (let i = 0; i < 30; i++) q.sample(0.1);
assert.equal(q.level, 'Balanced');
console.log('PASS: adaptive quality and manual override');

function separated(a, b) {
  const dx = a.node.position.x - b.node.position.x;
  const dz = a.node.position.z - b.node.position.z;
  for (const { forward: f } of [a, b]) {
    for (const [x, z] of [[f.x, f.z], [f.z, -f.x]]) {
      const radius = ({ forward: v }) => 1.88 * Math.abs(x * v.x + z * v.z) + 0.95 * Math.abs(x * v.z - z * v.x);
      if (Math.abs(x * dx + z * dz) >= radius(a) + radius(b)) return true;
    }
  }
  return false;
}

for (const expansion of [0, 4]) {
  const grid = gridForExpansion(expansion);
  const parent = new THREE.Group();
  const bot = { node: new THREE.Group(), phase: 'street', agent: { x: -32, z: 12.66, r: 0.5 },
    profile: { energy: 100 }, height: 1.9 };
  bot.node.position.set(-32, 0.25, 12.66);
  const bots = new Map([[1, bot]]);
  const physics = createPhysics(parent, grid, [], bots, () => 0.25);
  let loaded = 0, delivered = 0, serviced = 0;
  const traffic = createTraffic(parent, grid, bots, { isFree: () => true, sampleTarget: () => ({ x: 0, z: 0 }) }, {
    loadShipment() { loaded++; return true; },
    receiveShipment() { delivered++; },
    returnCargo() { loaded--; },
    serviceLine() { serviced++; },
  }, physics);
  const { cars, stats } = traffic;
  assert.equal(cars.length, 5 + expansion);
  const laps = new Set();
  let sawPassenger = false, sawStop = false;
  for (let i = 0; i < 120 / STEP; i++) {
    const entries = stats.crossings;
    traffic.step(STEP);
    physics.step();
    if (bot.phase === 'riding') {
      sawPassenger = true;
      assert.equal(bot.node.visible, false);
    }
    assert.ok(!(green(traffic.time, true) && green(traffic.time, false)));
    for (const [j, car] of cars.entries()) {
      for (const other of cars.slice(j + 1)) assert.ok(separated(car, other), 'vehicle overlap at tick ' + i);
      if (car.state === 'At signal') sawStop = true;
      if (car.state === 'Charging') laps.add(j);
      assert.ok(car.battery > 0 && car.battery <= 100);
      const p = car.node.position;
      assert.ok(grid.linesX.some(x => Math.abs(x - p.x) <= 3) || grid.linesZ.some(z => Math.abs(z - p.z) <= 3));
    }
    if (entries !== stats.crossings) assert.ok(green(traffic.time, true) || green(traffic.time, false));
  }
  assert.ok(sawPassenger && stats.rides && sawStop);
  assert.ok(stats.air && stats.freight && serviced && stats.charges);
  assert.equal(stats.freight + stats.air, delivered);
  assert.equal(laps.size, cars.length);
  traffic.dispose();
  physics.dispose();
  assert.equal(loaded, delivered);
  assert.equal(parent.children.length, 0);
  console.log('PASS: signals, lane separation, boarding, drop-off, charging and shipments', expansion, stats);
}
