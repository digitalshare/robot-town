import * as THREE from 'three';
import { MAT, unitBox } from '../materials/palette.js';
import { green } from './lanes.js';

function batch(root, material, pieces) {
  const mesh = new THREE.InstancedMesh(unitBox, material, pieces.length);
  const matrix = new THREE.Matrix4();
  pieces.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z)));
  mesh.castShadow = material === MAT.dark;
  root.add(mesh);
}

function illuminated(color) {
  return new THREE.MeshStandardMaterial({ color: 0x35434c, emissive: color });
}

export function streetFixtures(root, grid) {
  const poles = [], lamps = [], windows = [], signals = [[], []];
  const lamp = illuminated(0xffdf9c);
  const glass = illuminated(0xffc580);
  const lights = signals.map(() => illuminated(0xffffff));
  for (const x of grid.linesX) {
    for (const z of grid.linesZ) {
      for (const s of [-1, 1]) {
        const px = x + 3.32 * s, pz = z + 3.32 * s;
        poles.push([px, 2.2, pz, 0.15, 4.4, 0.15], [px, 4.45, pz - s * 0.78, 0.24, 0.17, 1.78],
          [px, 3.3, pz, 0.53, 0.8, 0.53]);
        lamps.push([px, 4.32, pz - s * 1.3, 0.39, 0.15, 0.86]);
        signals[0].push([px + s * 0.28, 3.3, pz, 0.09, 0.45, 0.36]);
        signals[1].push([px, 3.3, pz + s * 0.28, 0.36, 0.45, 0.09]);
      }
    }
  }
  // Narrow side windows leave the loading bays and entry doors unobstructed.
  for (const [x, z, width, depth, levels] of [[31, -5, 16, 10, 2], [0, 32.5, 20, 10, 2],
    [35, 8, 8, 8, 1], [30, 30, 11, 9, 3]]) {
    for (let i = 0; i < levels; i++) {
      for (const sign of [-1, 1]) {
        for (let j = 0; j < 5; j++) {
          const pane = [x + sign * (width / 2 + 0.03), 2.04 + i * 1.94, z + (j - 2) * depth / 6, 0.09, 0.77, depth / 8];
          ((i + 2 * j + sign) % 4 === 0 ? poles : windows).push(pane);
        }
      }
    }
  }
  batch(root, MAT.dark, poles);
  batch(root, lamp, lamps);
  batch(root, glass, windows);
  signals.forEach((list, i) => batch(root, lights[i], list));
  return (time, darkness) => {
    lamp.emissiveIntensity = 0.28 + darkness * 4;
    glass.emissiveIntensity = 0.04 + darkness * 1.8;
    lights.forEach((light, i) => {
      light.emissive.setHex(green(time, i === 0) ? 0x20ff72 : 0xff1d08);
      light.emissiveIntensity = 2.1;
    });
  };
}

// One transparent batch keeps contact visible even when the sun is below
// the horizon. Ground the discs on the same surfaces as the physics bodies.
export function contactShadows(root, cars, bots) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 local;
      void main() {
        local = position.xz * 2.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 local;
      void main() {
        float alpha = 1. - smoothstep(0.16, 1., dot(local, local));
        gl_FragColor = vec4(0.008, 0.012, 0.019, alpha * 0.54);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
  const discs = new THREE.InstancedMesh(geometry, material, cars.length + bots.size);
  discs.frustumCulled = false;
  discs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(discs);
  const matrix = new THREE.Matrix4(), size = new THREE.Vector3();
  return () => {
    let count = 0;
    function place(node, height, width, depth) {
      matrix.compose(node.position, node.quaternion, size.set(width, 1, depth));
      matrix.elements[13] = height;
      discs.setMatrixAt(count++, matrix);
    }
    for (const car of cars) place(car.node, 0.14, 3.3, 5.9);
    for (const { node } of bots.values()) {
      if (node.visible) place(node, node.position.y + 0.013, node.scale.x * 1.94, node.scale.x * 1.68);
    }
    discs.count = count;
    discs.instanceMatrix.needsUpdate = true;
  };
}
