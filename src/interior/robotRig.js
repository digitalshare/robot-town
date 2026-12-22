import * as THREE from 'three';
import { MAT, box, cyl } from '../materials/palette.js';
import parts from './robotParts.json' with { type: 'json' };

const rigs = new WeakMap();
const shells = new Map();

function geometry(part) {
  if (shells.has(part)) return shells.get(part);
  const positions = [], colors = [];
  for (const [hex, vertices, indices] of parts[part]) {
    const tint = new THREE.Color('#' + hex);
    for (const index of indices) {
      positions.push(...vertices.slice(index * 3, index * 3 + 3));
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  shells.set(part, geo);
  return geo;
}

export function rigRobot(root, type, accent) {
  const armor = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.42, roughness: 0.33 });
  function joint(parent, part, x, y, z) {
    const mesh = new THREE.Mesh(geometry(part).clone(), armor);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const tracked = type === 'hauler';
  root.userData.tracked = tracked;
  root.userData.stepIndex = 0;
  const lookout = type === 'sentinel';
  const torso = joint(root, tracked ? 'crawler' : 'chest', 0, tracked ? 0.2 : 1, 0);
  const head = joint(torso, 'helmet', 0, tracked ? 0.6 : 0.59, tracked ? 0.38 : 0);
  head.add(box(0.53, 0.095, 0.025, accent, 0, 0, 0.345));
  for (const side of [-1, 1]) head.add(box(0.07, 0.125, 0.03, MAT.screen, side * 0.16, 0, 0.36));
  const mast = lookout ? 0.61 : 0.16;
  head.add(cyl(0.018, 0.03, mast, MAT.dark, 6, -0.23, 0.15 + mast / 2, -0.1));
  const scanner = box(lookout ? 0.58 : 0.09, 0.085, 0.1, accent, -0.23, 0.15 + mast, -0.1);
  head.add(scanner);
  const limbs = [];
  const wheels = [];
  if (tracked) {
    for (const side of [-1, 1]) {
      for (const z of [-0.32, 0, 0.32]) {
        const wheel = cyl(0.153, 0.153, 0.08, MAT.wallDark, 10, side * 0.61, 0, z);
        wheel.rotation.z = Math.PI / 2;
        wheel.add(box(0.21, 0.095, 0.04, accent));
        torso.add(wheel);
        wheels.push(wheel);
      }
    }
    torso.add(box(0.87, 0.56, 0.63, MAT.dark, 0, 0.69, -0.19));
    torso.add(box(0.92, 0.08, 0.67, accent, 0, 1, -0.19));
  } else {
    torso.add(box(0.23, 0.045, 0.03, accent, 0, 0.07, 0.32));
    for (const side of [-1, 1]) {
      const arm = joint(torso, 'arm', side * 0.45, 0.17, 0);
      const wrist = joint(arm, 'wrist', 0, -0.32, 0);
      arm.add(box(0.22, 0.052, 0.27, accent, 0, -0.09, 0));
      const fingers = [-1, 1].map(sign => {
        const claw = box(0.05, 0.14, 0.06, MAT.dark, 0, -0.34, sign * 0.065);
        wrist.add(claw);
        return claw;
      });
      const thigh = joint(root, 'thigh', side * 0.18, 0.68, 0);
      const knee = joint(thigh, 'shin', 0, -0.32, 0);
      limbs.push({ side, arm, wrist, fingers, thigh, knee });
    }
  }
  const cargo = box(0.68, 0.44, 0.56, MAT.crate, 0, tracked ? 1.26 : -0.04, tracked ? -0.19 : 0.57);
  cargo.add(box(0.18, 1.03, 1.03, MAT.orange));
  cargo.name = 'shipment';
  cargo.visible = false;
  torso.add(cargo);
  let stride = 0, time = 0, effort = 0, reach = 0, scan = 0, load = 0;
  rigs.set(root, (dt, speed, action, carrying) => {
    time += dt;
    stride += dt * speed * 4.5;
    // One contact per half stride, with shorter intervals for tread links.
    root.userData.stepIndex = Math.floor(stride * (tracked ? 2 : 1) / Math.PI);
    effort = THREE.MathUtils.damp(effort, Math.min(speed / 2, 1), 14, dt);
    const working = action === 'repair' || action === 'service';
    const charging = action === 'charge';
    reach = THREE.MathUtils.damp(reach, working || action === 'pickup' ? 1 : 0, 9, dt);
    scan = THREE.MathUtils.damp(scan, action === 'survey' ? 1 : 0, 6, dt);
    load = THREE.MathUtils.damp(load, carrying ? 1 : 0, 12, dt);
    const bounce = Math.sin(stride * 2) * effort;
    torso.position.y = tracked ? 0.2 + 0.006 * bounce : 1 + 0.024 * bounce - 0.04 * reach - 0.018 * load;
    torso.rotation.x = 0.07 * effort + 0.14 * reach - 0.06 * load;
    torso.rotation.z = tracked ? 0 : 0.038 * effort * Math.sin(stride);
    torso.rotation.y = 0.09 * Math.sin(stride) * effort + 0.12 * scan * Math.sin(time * 2);
    cargo.visible = carrying;
    head.rotation.y = Math.sin(time * 1.6) * (lookout ? 0.65 : 0.22) * (1 - effort);
    head.rotation.y += scan * 0.56 * Math.sin(time * 2.6);
    head.rotation.x = THREE.MathUtils.damp(head.rotation.x, charging ? 0.38 : 0.24 * reach - 0.19 * scan, 8, dt);
    scanner.rotation.y = time * 2;
    scanner.scale.y = 0.085 * (charging ? 1.5 + Math.sin(time * 6) : 1);
    for (const wheel of wheels) wheel.rotateY(-dt * speed / 0.153);
    for (const { side, arm, wrist, fingers, thigh, knee } of limbs) {
      const swing = side * Math.sin(stride) * effort;
      const lift = Math.max(0, side * Math.cos(stride)) * effort;
      thigh.rotation.x = -0.48 * swing - 0.33 * lift;
      knee.rotation.x = 0.64 * lift;
      const inspect = side === 1 ? scan : 0;
      arm.rotation.z = side * (0.13 * reach + 0.32 * inspect);
      const pose = carrying ? -0.9 : working ? -1.1 + 0.24 * Math.sin(time * 7) * side :
        action === 'pickup' ? -0.98 : 0.44 * swing - 1.25 * inspect;
      arm.rotation.x = THREE.MathUtils.damp(arm.rotation.x, pose, 18, dt);
      wrist.rotation.x = THREE.MathUtils.damp(wrist.rotation.x, carrying ? -0.75 :
        -0.15 - 0.39 * reach - 0.62 * inspect, 12, dt);
      wrist.rotation.y = inspect * Math.sin(time * 5) * 0.42;
      fingers[0].rotation.x = working ? 0.32 * Math.sin(time * 10) : carrying ? -0.18 : 0.15;
      fingers[1].rotation.x = -fingers[0].rotation.x;
    }
  });
}

export function animateRobot(node, dt, agent, action = '', carrying = false) {
  rigs.get(node)?.(dt, agent.moving ? Math.hypot(agent.vx, agent.vz) : 0, action, carrying);
}
