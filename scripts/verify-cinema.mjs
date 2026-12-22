import assert from 'node:assert/strict';
import * as THREE from 'three';
import { frameTour, shotDuration, tourDuration } from '../src/core/tour.js';
import { terrainHeight } from '../src/town/foothills.js';
import { installHorizon } from '../src/town/horizon.js';
import { gridForExpansion, MAX_EXPANSIONS } from '../src/data/layout.js';
import { robotMeshFor } from '../src/interior/robotTypes.js';
import { animateRobot } from '../src/interior/robotRig.js';

const camera = new THREE.PerspectiveCamera(54, 16 / 9, .12, 430);
const labels = new Set();
const last = new THREE.Vector3();
for (let i = 0; i < tourDuration * 60; i++) {
  labels.add(frameTour(camera, i / 60));
  assert.ok(camera.position.y > 2 && camera.projectionMatrix.elements.every(Number.isFinite));
  assert.ok(Math.abs(camera.quaternion.length() - 1) < 1e-6);
  if (i % (60 * shotDuration)) assert.ok(last.distanceTo(camera.position) < .2);
  last.copy(camera.position);
}
assert.equal(labels.size, 5);
frameTour(camera, tourDuration);
const start = camera.position.clone();
frameTour(camera, 0);
assert.deepEqual(camera.position, start);
for (let i = 0; i <= MAX_EXPANSIONS; i++) {
  const { bounds } = gridForExpansion(i);
  for (const x of [-38, 0, 38]) assert.ok(Math.abs(terrainHeight(x, -78, bounds)) < .15);
  for (let x = bounds.minX; x <= bounds.maxX; x += 4) {
    for (let z = bounds.minZ; z <= bounds.maxZ; z += 4) assert.ok(terrainHeight(x, z, bounds) < 0);
  }
}
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const sun = new THREE.DirectionalLight();
const update = installHorizon(scene);
const [sky, mast] = scene.children;
const rotor = mast.children[0];
const angle = rotor.rotation.z;
update(.1, camera, sun, { wetness: 1, haze: 0, darkness: .5 });
assert.ok(sky.visible && rotor.rotation.z < angle);
update(.1, new THREE.OrthographicCamera(), sun, { wetness: 0, haze: 1, darkness: 1 });
assert.equal(sky.visible, false);
for (const type of ['unit', 'hauler', 'sentinel']) {
  const bot = robotMeshFor(type);
  for (const action of ['survey', 'repair', 'charge', 'pickup', 'delivery', '']) {
    for (let i = 0; i < 30; i++) animateRobot(bot, 1 / 60, { moving: !action, vx: 2, vz: .2 }, action, action === 'delivery');
    bot.updateMatrixWorld();
    bot.traverse(m => assert.ok(m.matrixWorld.elements.every(Number.isFinite)));
    assert.equal(bot.getObjectByName('shipment').visible, action === 'delivery');
  }
}
console.log('PASS tour paths and loop, clear terrain, rotating turbines, sky and articulated poses');
