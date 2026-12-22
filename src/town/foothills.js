import * as THREE from 'three';
import { tree } from './forest.js';

// Leave the playable road grid and every turbine foundation level.
export function terrainHeight(x, z, bounds) {
  const edge = Math.max(bounds.minX - x, x - bounds.maxX, Math.abs(z) - bounds.maxZ);
  const apron = THREE.MathUtils.smoothstep(edge, 3, 14);
  const rise = THREE.MathUtils.smoothstep(edge, 16, 82);
  const ridge = 13 + 6 * Math.sin(x * .074 + z * .046) + 4 * Math.cos(z * .13 - x * .039)
    + 2 * Math.sin(x * .21 + z * .17) + .9 * Math.cos(x * .37 - z * .28);
  const pad = Math.hypot(Math.max(0, Math.abs(x) - 42), z + 78);
  return -.24 + apron * (.34 + rise * ridge * THREE.MathUtils.smoothstep(pad, 4, 15));
}

export function foothills(bounds) {
  const width = bounds.sx + 370;
  const surface = new THREE.PlaneGeometry(width, 472, Math.ceil(width / 4), 118);
  surface.rotateX(-Math.PI / 2);
  surface.translate(bounds.cx, 0, 0);
  const position = surface.attributes.position;
  const colors = [];
  const grass = new THREE.Color(0x63946a), rock = new THREE.Color(0x586978);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const y = terrainHeight(x, z, bounds);
    position.setY(i, y);
    color.copy(grass).lerp(rock, THREE.MathUtils.smoothstep(y, 2, 18))
      .multiplyScalar(.93 + .1 * Math.sin(x * .3 + z * .24));
    colors.push(color.r, color.g, color.b);
  }
  surface.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  surface.computeVertexNormals();
  const land = new THREE.Mesh(surface, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, flatShading: true,
  }));
  land.receiveShadow = true;
  const pine = tree(1, 1);
  const grove = new THREE.InstancedMesh(pine.geometry, pine.material, 150);
  const pose = new THREE.Object3D();
  for (let i = 0; i < grove.count; i++) {
    const x = 92 * Math.sin(i * 28.9);
    const z = -88 - 32 * (0.5 + 0.5 * Math.sin(i * 7.2));
    pose.position.set(x, terrainHeight(x, z, bounds) - .35, z);
    pose.rotation.y = i;
    pose.scale.setScalar(1.1 + .8 * Math.cos(i * 43.4));
    pose.updateMatrix();
    grove.setMatrixAt(i, pose.matrix);
  }
  grove.castShadow = grove.receiveShadow = true;
  land.add(grove);
  return land;
}
