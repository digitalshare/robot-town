import * as THREE from 'three';
import { MAT, box, cyl, rbox } from '../materials/palette.js';

function enamel(color, metalness = 0.35) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.29 });
}

export function vehicle(kind) {
  const node = new THREE.Group();
  const taxi = kind === 'Taxi';
  const paint = enamel(taxi ? 0xffbc29 : kind === 'Freight' ? 0x197caa : 0xed542d);
  const glass = enamel(0x123144, 0.62);
  const wheels = [];
  const tails = new THREE.MeshStandardMaterial({ color: 0xb7291a, emissive: 0xff1905 });
  node.add(rbox(1.88, 0.72, 3.82, paint, 0, 0.76, 0, 0.2));
  node.add(rbox(1.94, 0.18, 3.86, MAT.dark, 0, 0.48, 0, 0.08));
  node.add(rbox(1.72, 0.74, taxi ? 2.75 : 1.48, glass, 0, 1.32, taxi ? -0.1 : 0.89, 0.24));
  node.add(rbox(1.62, 0.14, taxi ? 2.42 : 1.32, MAT.wallWhite, 0, 1.68, taxi ? -0.1 : 0.89, 0.06));
  node.add(box(0.86, 0.16, 0.29, taxi ? paint : MAT.cyan, 0, 1.83, taxi ? 0 : 0.88));
  for (const side of [-1, 1]) {
    node.add(box(0.48, 0.15, 0.08, MAT.screen, 0.56 * side, 0.84, 1.9));
    node.add(box(0.36, 0.15, 0.08, tails, 0.62 * side, 0.8, -1.9));
    node.add(box(0.04, 0.13, 3.2, MAT.wallWhite, 0.94 * side, 0.92, 0));
    if (taxi) node.add(box(0.06, 0.55, 0.12, paint, 0.86 * side, 1.32, -0.22));
    for (const end of [-1, 1]) {
      const wheel = cyl(0.39, 0.39, 0.23, MAT.dark, 16, side * 0.9, 0.4, end * 1.17);
      wheel.rotation.z = Math.PI / 2;
      wheel.add(cyl(0.21, 0.21, 0.26, MAT.wallGray, 12));
      wheel.add(box(0.34, 0.28, 0.055, paint));
      wheels.push(wheel);
      node.add(wheel);
    }
  }
  const cargo = new THREE.Group();
  if (!taxi) {
    node.add(cargo);
    cargo.add(rbox(1.67, 1.14, 1.85, kind === 'Freight' ? MAT.crate : MAT.wallGray, 0, 1.63, -0.89, 0.09));
    for (const z of [-1.48, -0.32]) cargo.add(box(1.69, 1.18, 0.11, paint, 0, 1.63, z));
    cargo.add(box(0.88, 0.1, 0.06, MAT.cyan, 0, 1.7, -1.83));
  }
  const cabin = box(1.77, 0.13, 1.8, MAT.teal, 0, 1.44, -0.3);
  if (taxi) node.add(cabin);
  return { node, cargo, cabin, animate(speed, dt) {
    for (const wheel of wheels) wheel.rotateY(-speed * dt / 0.39);
    tails.emissiveIntensity = speed < 0.5 ? 3 : 0.45;
  } };
}

export function quadcopter() {
  const node = new THREE.Group();
  const blades = [];
  node.add(rbox(1.55, 0.62, 2.1, MAT.wallWhite, 0, 0, 0, 0.22));
  node.add(box(1, 0.19, 0.16, MAT.cyan, 0, 0, 1.02));
  for (const x of [-1, 1]) {
    const strut = box(0.23, 0.2, 4.9, MAT.dark);
    strut.rotation.y = x * Math.PI / 4;
    node.add(strut);
    for (const z of [-1, 1]) {
      const motor = cyl(0.28, 0.24, 0.39, MAT.orange, 12, x * 1.63, 0.13, z * 1.63);
      const blade = box(2.24, 0.055, 0.17, MAT.dark, 0, 0.24, 0);
      motor.add(blade);
      node.add(motor);
      blades.push(blade);
    }
  }
  const cargo = box(1.27, 0.94, 1.4, MAT.crate, 0, -0.74, 0);
  cargo.add(box(0.2, 1.03, 1.03, MAT.orange));
  node.add(cargo);
  return { node, cargo, animate(dt) {
    blades.forEach((blade, i) => { blade.rotation.y += (i % 2 ? 1 : -1) * dt * 39; });
  } };
}
