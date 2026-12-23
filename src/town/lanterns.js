import * as THREE from 'three';
import { MAT, box, cyl } from '../materials/palette.js';

// Two poles carry a drooping cable behind the commons. The clock drives the
// swing and the chase lights, so reopening a cutaway restores the same phase.
export function lanterns(parent, x) {
  const group = new THREE.Group();
  group.name = 'lantern-festival';
  group.position.set(x - 7, 0, -1.75);
  parent.add(group);
  const colors = [MAT.teal, MAT.orange, MAT.cyanSoft];
  for (const side of [-1, 1]) {
    group.add(cyl(.065, .1, 4, MAT.wallGray, 8, side * 3.5, 2, 0));
    group.add(cyl(.2, .28, .38, MAT.dark, 8, side * 3.5, .19, 0));
  }
  const lamps = [];
  const y = n => 3.35 + .65 * ((n - 5) / 5) ** 2;
  for (let i = 1; i <= 10; i++) {
    const dx = (i - 5.5) * .7, h = (y(i) + y(i - 1)) / 2;
    const wire = box(.74, .04, .04, MAT.dark, dx, h, 0);
    wire.rotation.z = Math.atan2(y(i) - y(i - 1), .7);
    const lamp = new THREE.Group();
    lamp.position.set(dx, h, 0);
    lamp.add(cyl(.19, .19, .4, colors[i % 3], 8, 0, -.32, 0),
      cyl(.2, .2, .06, MAT.dark, 8, 0, -.54, 0),
      cyl(.04, .04, .14, MAT.dark, 6, 0, -.06, 0));
    group.add(wire, lamp);
    lamps.push(lamp);
  }
  const lights = Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;
    const light = cyl(.09, .1, .04, MAT.teal, 8, .76 * Math.cos(angle), .06, 1.75 + .76 * Math.sin(angle));
    group.add(light);
    return light;
  });
  return (active, t) => {
    group.visible = active;
    if (!active) return;
    lamps.forEach((lamp, i) => { lamp.rotation.x = .24 * Math.sin(t * 2 + i * .45); });
    lights.forEach((light, i) => { light.material = colors[(i + Math.floor(t * 3)) % 3]; });
  };
}
