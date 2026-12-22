import * as THREE from 'three';
import models from './trees.json' with { type: 'json' };
import { inBlock } from '../data/layout.js';

const colors = [
  0x63422e, 0x246045, 0x31834b, 0x60a44d, 0x95bb51,
  0x174536, 0x205c48, 0x267456, 0x388859, 0x61a367,
].map(hex => new THREE.Color(hex));

function geometry(species) {
  const { vertices, faces } = models[species];
  const positions = [], shades = [];
  for (const [shade, ...triangle] of faces) {
    for (const i of triangle) {
      positions.push(...vertices[i]);
      shades.push(...colors[shade].toArray());
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  geo.computeVertexNormals();
  return geo;
}

function material() {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
}

export function tree(scale = 1, species = 0) {
  const mesh = new THREE.Mesh(geometry(species), material());
  mesh.scale.setScalar(scale);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// Each trunk pivots at its root. Integrate spring torque and damping in
// small steps so a slow frame or a background tab can't destabilize it.
export function advanceWind(state, force, dt) {
  const duration = Math.min(dt, 0.1);
  const steps = Math.ceil(duration * 120);
  for (let i = 0; i < steps; i++) {
    const h = duration / steps;
    state.velocity += (force - state.stiffness * state.angle - 4 * state.velocity) * h;
    state.angle += state.velocity * h;
  }
}

export function plantForest(parent, grid, sites) {
  const batches = models.map((_, species) => {
    const roots = sites.filter(site => site[3] === species).map(([x, z, size]) => ({
      x, z, size, y: inBlock(grid, x, z) ? grid.slabTop : 0,
      phase: x * 0.18 + z * 0.09, stiffness: 54 / size, angle: 0, velocity: 0,
    }));
    const mesh = new THREE.InstancedMesh(geometry(species), material(), roots.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return { roots, mesh };
  });
  const pose = new THREE.Object3D();
  let time = 0;
  function update(dt) {
    time += Math.min(dt, 0.1);
    for (const { roots, mesh } of batches) {
      roots.forEach((root, i) => {
        const { x, y, z, size, phase } = root;
        const gust = 0.65 + 0.8 * Math.sin(time * 2 - phase) + 0.35 * Math.sin(time * 5 - 2 * phase);
        advanceWind(root, gust * Math.abs(gust), dt);
        pose.position.set(x, y, z);
        pose.scale.setScalar(size);
        pose.rotation.set(root.angle * 0.42, x + z, -root.angle, 'ZXY');
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  update(0);
  return update;
}
