import * as THREE from 'three';
import { box, MAT } from '../materials/palette.js';
import parts from './cooling.json' with { type: 'json' };

export function installCooling(buildings) {
  const positions = [], colors = [];
  for (const [hex, vertices, indices] of parts) {
    const color = new THREE.Color('#' + hex);
    for (const i of indices) {
      positions.push(...vertices.slice(i * 3, i * 3 + 3));
      colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.44 });
  const fans = [];
  for (const [id, x, y, z] of [
    ['maintenance', -1.9, 3.89, -1.6], ['manufacturing', 5.9, 5.52, -3.6],
    ['warehouse', -8, 5.2, -2], ['warehouse', 8, 5.2, -2],
  ]) {
    const building = buildings.children.find(b => b.userData.id === id);
    const plant = new THREE.Mesh(geometry, steel);
    plant.position.set(x, y, z);
    plant.castShadow = plant.receiveShadow = true;
    building.add(plant);
    const rotor = new THREE.Group();
    rotor.position.y = 1.07;
    for (let i = 0; i < 3; i++) {
      const blade = box(1.55, 0.055, 0.16, MAT.wallGray, 0, 0, 0, false);
      blade.rotation.y = i * Math.PI / 3;
      rotor.add(blade);
    }
    plant.add(rotor);
    fans.push(rotor);
  }
  return (dt, fault) => fans.forEach((fan, i) => {
    if (!fault || i !== 1) fan.rotation.y += (5 + i) * Math.min(0.15, dt);
  });
}
