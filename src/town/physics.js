import R from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { disposeGroup } from './dispose.js';

export const STEP = 1 / 60;
const BALL_RADIUS = 0.74;
const MAX_BALLS = 12;
// Rapier stores membership in the high 16 bits and the contact mask below.
const ROBOT = 1, PAVEMENT = 2, BALL = 4, CARGO = 8, STATIC = 16, VEHICLE = 32;
const groups = (member, mask = 0xffff) => (member << 16) | mask;

export function createPhysics(parent, grid, obstacles, bots, surfaceY) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  const balls = new Map();
  const { cx, cz, sx, sz, minX, maxX, minZ, maxZ } = grid.bounds;
  function box(x, y, z, width, height, depth) {
    const shape = R.ColliderDesc.cuboid(width / 2, height / 2, depth / 2);
    world.createCollider(shape.setTranslation(x, y, z).setCollisionGroups(groups(STATIC)));
  }
  box(cx, -0.5, cz, sx, 1, sz);
  for (const x of [minX - 0.5, maxX + 0.5]) box(x, 3, cz, 1, 6, sz);
  for (const z of [minZ - 0.5, maxZ + 0.5]) box(cx, 3, z, sx, 6, 1);
  for (const { x, z, w, d } of obstacles) box(x, 2, z, w, 4, d);

  // Only balls collide with raised surfaces. Upright robots step onto curbs
  // using their navigation height instead of hitting a vertical wall.
  function pavement(x, z, width, depth, height) {
    world.createCollider(R.ColliderDesc.cuboid(width / 2, height / 2, depth / 2)
      .setTranslation(x, height / 2, z).setCollisionGroups(groups(PAVEMENT, BALL)));
  }
  for (const x of grid.blockCentersX) {
    for (const z of grid.blockCentersZ) pavement(x, z, grid.slabSize, grid.slabSize, grid.slabTop);
  }
  for (const x of grid.linesX) {
    pavement(x, cz, grid.roadWidth, sz, 0.06);
    for (const z of grid.linesZ) pavement(x, z, grid.roadWidth, grid.roadWidth, 0.12);
  }
  for (const z of grid.linesZ) pavement(cx, z, sx, grid.roadWidth, 0.09);

  for (const bot of bots.values()) {
    const { x, y, z } = bot.node.position;
    bot.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).lockRotations());
    // Fasten loads to the robot chassis. The navigation clearance already
    // covers the mount, so its extra contact volume only interacts with balls.
    const scale = bot.node.scale.x;
    const tracked = bot.entity?.type === 'hauler';
    bot.load = world.createCollider(R.ColliderDesc.cuboid(0.34 * scale, 0.22 * scale, 0.28 * scale)
      .setTranslation(0, (tracked ? 1.46 : 0.96) * scale, (tracked ? -0.19 : 0.57) * scale)
      .setCollisionGroups(groups(CARGO, BALL)).setMass(0).setEnabled(false), bot.body);
    const half = bot.height / 2;
    world.createCollider(R.ColliderDesc.cylinder(half, bot.agent.r)
      .setTranslation(0, half, 0).setFriction(0).setCollisionGroups(groups(ROBOT)).setMass(32), bot.body);
  }

  function remove(mesh) {
    world.removeRigidBody(balls.get(mesh));
    balls.delete(mesh);
    disposeGroup(mesh);
  }

  function drop(x, z) {
    if (balls.size >= MAX_BALLS) remove(balls.keys().next().value);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, 5, z)
      .setCcdEnabled(true).setLinearDamping(0.34).setAngularDamping(0.6));
    world.createCollider(R.ColliderDesc.ball(BALL_RADIUS).setCollisionGroups(groups(BALL)).setMass(1).setRestitution(0.72), body);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0xff6824, roughness: 0.35, emissive: 0x602000 }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS, 0.046, 6, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x777777 }));
    mesh.add(band);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(body.translation());
    parent.add(mesh);
    balls.set(mesh, body);
    return mesh;
  }

  function step() {
    // The navigation solver supplies desired positions. Drive upright bodies
    // towards them and return resolved contacts to navigation each tick.
    for (const { body, node, agent, load, task } of bots.values()) {
      const loaded = task?.kind === 'delivery';
      if (load.isEnabled() !== loaded) load.setEnabled(loaded);
      if (loaded) body.setRotation(node.quaternion, true);
      if (body.isEnabled() !== node.visible) body.setEnabled(node.visible);
      if (!node.visible) continue;
      const p = body.translation();
      const dx = agent.x - p.x, dz = agent.z - p.z;
      if (Math.hypot(dx, dz) > 1) {
        // Rejoining the street after an indoor visit or a navigation reset.
        body.setTranslation({ x: agent.x, y: surfaceY(grid, agent.x, agent.z), z: agent.z }, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      } else {
        body.setLinvel({ x: dx / STEP, y: body.linvel().y, z: dz / STEP }, true);
      }
    }
    world.step();
    // Use the same curb heights as navigation. Allow upward steps immediately
    // and let gravity handle the descent without snagging on vertical edges.
    for (const { node, body, agent } of bots.values()) {
      if (!node.visible) continue;
      const p = body.translation();
      const floor = surfaceY(grid, p.x, p.z);
      if (p.y < floor) {
        p.y = floor;
        body.setTranslation(p, true);
        const v = body.linvel();
        if (v.y < 0) body.setLinvel({ x: v.x, y: 0, z: v.z }, true);
      }
      node.position.copy(p);
      agent.x = node.position.x;
      agent.z = node.position.z;
    }
    for (const [mesh, body] of balls) {
      mesh.position.copy(body.translation());
      mesh.quaternion.copy(body.rotation());
    }
  }

  return {
    step, drop,
    vehicle(node) {
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(node.position.x, node.position.y, node.position.z).setRotation(node.quaternion));
      world.createCollider(R.ColliderDesc.cuboid(0.95, 0.73, 1.88).setTranslation(0, 0.87, 0)
        .setCollisionGroups(groups(VEHICLE, ROBOT | BALL)).setFriction(0), body);
      return () => {
        body.setNextKinematicTranslation(node.position);
        body.setNextKinematicRotation(node.quaternion);
      };
    },
    pick(ray) {
      const hit = ray.intersectObjects([...balls.keys()], false)[0];
      if (!hit) return null;
      return { kind: 'ball', node: hit.object, name: 'KICK BALL', point: hit.point };
    },
    kick({ node, point }) {
      const impulse = node.position.clone().sub(point).setY(0);
      if (impulse.lengthSq() < 0.001) impulse.set(1, 0, 0);
      balls.get(node)?.applyImpulse(impulse.setLength(7).setY(4), true);
    },
    clear() {
      for (const mesh of balls.keys()) remove(mesh);
    },
    dispose() {
      this.clear();
      world.free();
    },
  };
}
