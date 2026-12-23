import * as THREE from 'three';
import { box, cyl, rbox, MAT } from '../materials/palette.js';
import { haulTime } from './supply.js';

// Flight phase comes entirely from the shipment clock, including after reload.
export function freightDrone(from, to, output, accent, height) {
  const node = new THREE.Group();
  const forward = new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize();
  node.rotation.y = Math.atan2(forward.x, forward.z);
  node.add(rbox(1.8, .7, 2.3, MAT.wallWhite, 0, 0, 0, .2),
    box(1.35, .32, .1, MAT.solar, 0, 0, 1.15),
    box(1.5, .12, 1.9, accent, 0, .38, 0));
  const rotors = [];
  for (const side of [-1, 1]) {
    node.add(box(3.8, .18, .28, MAT.dark, 0, .08, side * .95));
    node.add(rbox(1.42, .88, .88, MAT.crate, 0, -.82, side * .48, .08));
    node.add(box(.22, .96, 1.94, accent, side * .47, -.81, 0));
    for (const end of [-1, 1]) {
      const x = side * 1.85, z = end * .95;
      node.add(cyl(.25, .19, .41, MAT.wallGray, 12, x, .17, z));
      const blade = box(1.78, .06, .17, MAT.dark, x, .43, z);
      rotors.push(blade);
      node.add(blade, cyl(.12, .12, .14, accent, 8, x, .49, z));
    }
  }
  return {
    node, forward, kind: '2 ' + output + ' → ' + to.name, state: '',
    update(remaining, duration = haulTime) {
      node.visible = remaining > 0;
      if (!node.visible) return;
      const t = 1 - remaining / duration;
      const u = t * t * (3 - 2 * t);
      const lift = Math.sin(Math.PI * t);
      node.position.set(
        THREE.MathUtils.lerp(from.x, to.x, u),
        height + 5 + 11 * lift,
        THREE.MathUtils.lerp(from.z, to.z, u)
      );
      node.rotation.x = .12 * Math.sin(2 * Math.PI * t);
      rotors.forEach((blade, i) => { blade.rotation.y = t * 500 * (i % 2 ? -1 : 1); });
      this.state = Math.ceil(remaining) + 's';
    },
  };
}
