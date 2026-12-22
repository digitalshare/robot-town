import assert from 'node:assert/strict';
import * as THREE from 'three';
import R from '@dimforge/rapier3d-compat';
import { GRID } from '../src/data/layout.js';
import { createPhysics, STEP } from '../src/town/physics.js';
import { createWeather, lightCycle } from '../src/core/weather.js';
import { createTownStore } from '../src/town/townStore.js';
import { createTownManager } from '../src/town/townManager.js';
import { createTownRobots } from '../src/town/townRobots.js';

await R.init();
const parent = new THREE.Group();
const bot = x => ({ node: new THREE.Group(), height: 2, agent: { x, z: 0, r: 0.5 } });
const a = bot(-3), b = bot(3);
a.node.position.set(-3, 0.25, 0);
b.node.position.set(3, 0.25, 0);
const physics = createPhysics(parent, GRID, [], new Map([[1, a], [2, b]]), () => 0.25);
const ball = physics.drop(0, 0);
let bounced = false;
for (let i = 0; i < 240; i++) {
  const prev = ball.position.y;
  physics.step();
  if (ball.position.y > prev + 0.01) bounced = true;
}
assert.ok(bounced && Math.abs(ball.position.y - 0.99) < 0.03);
b.node.visible = false;
for (let i = 0; i < 120; i++) {
  a.agent.x += 2 * STEP;
  physics.step();
}
assert.ok(ball.position.x > 2);
assert.equal(b.body.isEnabled(), false);
physics.kick({ node: ball, point: ball.position.clone().addScalar(0.2) });
physics.step();
assert.ok(ball.position.y > 1);
physics.clear();
assert.equal(parent.children.length, 0);
b.node.visible = true;
for (let i = 0; i < 90; i++) {
  a.agent.x += STEP;
  b.agent.x -= STEP;
  physics.step();
  assert.ok(b.agent.x - a.agent.x > 0.98);
}
physics.dispose();
console.log('PASS: bounce, push, kick, cleanup, disabled robots and head-on collision');

const scene = new THREE.Scene();
scene.fog = new THREE.Fog();
scene.background = new THREE.Color();
const sun = new THREE.DirectionalLight();
const weather = createWeather(scene, sun, new THREE.HemisphereLight());
const camera = new THREE.PerspectiveCamera();
function runWeather() {
  for (let i = 0; i < 180; i++) weather.update(STEP, camera, scene.position, GRID.bounds);
}
weather.setHour(12);
runWeather();
const noon = sun.intensity;
weather.setHour(0);
runWeather();
assert.ok(sun.intensity < noon / 5);
assert.equal(lightCycle(0).day, lightCycle(24).day);
weather.setMode('Rain');
runWeather();
assert.ok(scene.children[0].visible);
weather.setMode('Fog');
runWeather();
assert.ok(!scene.children[0].visible && scene.fog.far < 40);
weather.setHour(23.99);
weather.toggle();
runWeather();
assert.ok(weather.hour < 1);
console.log('PASS: day/night, precipitation, fog and clock rollover');

const townStore = createTownStore(null);
townStore.seedTownRobots();
const buildings = new THREE.Group();
const manager = createTownManager({ buildingsGroup: buildings, townStore });
const transitions = new Set();
const robots = createTownRobots({
  parent: manager.town, townStore, buildings, getGrid: manager.getGrid,
  onBuildingTransition: event => transitions.add(event.direction),
});
const initial = robots.positions();
robots.dropBall();
for (let i = 0; i < 60 * 75; i++) robots.update(STEP);
assert.notDeepEqual(robots.positions(), initial);
assert.ok(transitions.has('enter') && transitions.has('exit'));
manager.expand();
robots.update(STEP);
assert.ok(robots.count() && robots.positions().flat().every(Number.isFinite));
robots.dispose();
console.log('PASS: outdoor navigation, building entry and exit, expansion and disposal');
