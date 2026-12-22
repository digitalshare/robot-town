import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GRID, computeTrees } from '../src/data/layout.js';
import { advanceWind, plantForest } from '../src/town/forest.js';

for (const fps of [15, 30, 60, 144]) {
  const state = { angle: 0, velocity: 0, stiffness: 40 };
  for (let i = 0; i < fps * 5; i++) advanceWind(state, 2, 1 / fps);
  assert.ok(Math.abs(state.angle - 2 / 40) < 0.00001);
  advanceWind(state, 0, 60);
  assert.ok(Math.abs(state.angle) < 0.05);
  for (let i = 0; i < fps * 5; i++) advanceWind(state, 0, 1 / fps);
  assert.ok(Math.abs(state.angle) < 0.00001);
}

const group = new THREE.Group();
const sites = computeTrees(GRID, []);
const update = plantForest(group, GRID, sites);
assert.equal(group.children.length, 2);
assert.equal(group.children.reduce((n, mesh) => n + mesh.count, 0), sites.length);
const initial = group.children.map(mesh => mesh.instanceMatrix.array.slice());
for (let i = 0; i < 60; i++) update(1 / 60);
group.children.forEach((mesh, index) => {
  const current = mesh.instanceMatrix.array;
  assert.notDeepEqual(current, initial[index]);
  for (let i = 0; i < current.length; i += 16) {
    assert.deepEqual(current.slice(i + 12, i + 15), initial[index].slice(i + 12, i + 15));
  }
  mesh.geometry.computeBoundingBox();
  assert.equal(mesh.geometry.boundingBox.min.y, 0);
  assert.ok(mesh.geometry.boundingBox.max.y > 2.5);
});
console.log('PASS: wind equilibrium, damping, tree dimensions and fixed roots');
