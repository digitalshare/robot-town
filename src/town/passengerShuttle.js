import * as THREE from 'three';
import { MAT, box, cyl, rbox } from '../materials/palette.js';
import { seats, flightTime, returnAt, roundTrip, travelPhase, visitTime } from './passengers.js';
import { residentName } from './population.js';
import { robotMeshFor } from '../interior/robotTypes.js';

export function passengerShuttle(lines, height) {
  const node = new THREE.Group(), forward = new THREE.Vector3();
  node.name = 'passenger-shuttle';
  node.add(rbox(2.6, .72, 4.8, MAT.wallWhite, 0, -.42, 0, .32),
    rbox(2.4, .32, 4.2, MAT.teal, 0, -.84, 0, .14),
    rbox(2.5, .45, 3.9, MAT.teal, 0, 1.54, 0, .2),
    rbox(2.48, .58, 1.1, MAT.wallWhite, 0, .17, -1.55, .16),
    box(2.1, .18, .1, MAT.solar, 0, .18, -2.1),
    box(2.18, .4, .1, MAT.solar, 0, .18, 1.86),
    box(6, .25, 1.15, MAT.dark, 0, -.4, 0));
  const passengers = Array.from({ length: seats }, (_, i) => {
    const bot = robotMeshFor('unit', 'orange', .65);
    bot.position.set(0, -.06, 1.18 - i * .88);
    node.add(bot);
    return bot;
  });
  const fans = [];
  for (const side of [-1, 1]) {
    for (const z of [-1, 1.58]) {
      node.add(box(.14, 1.52, .18, MAT.wallWhite, side * 1.12, .64, z));
    }
    node.add(box(.15, .32, 3.1, MAT.teal, side * 1.17, .06, .22),
      box(.33, .15, .12, MAT.cyanSoft, side * .84, -.34, 2.4));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, .16, 8, 28), MAT.wallWhite);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(side * 2.7, -.13, 0);
    const fan = cyl(.25, .25, .28, MAT.orange, 12, side * 2.7, -.13, 0);
    fan.add(box(1.98, .06, .18, MAT.solar), box(.18, .06, 1.98, MAT.solar));
    fans.push(fan);
    node.add(ring, fan);
  }
  return {
    node, forward, kind: 'Passenger shuttle', state: '',
    update(routes) {
      const from = routes.findIndex(r => r.journey);
      node.visible = from >= 0;
      if (!node.visible) return;
      const j = routes[from].journey, a = lines[from], b = lines[j.to];
      const t = Math.min(1, j.elapsed / flightTime, (roundTrip - j.elapsed) / flightTime);
      const u = t * t * (3 - 2 * t);
      const turn = THREE.MathUtils.smoothstep(j.elapsed, flightTime, flightTime + visitTime);
      const angle = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI * turn;
      forward.set(Math.sin(angle), 0, Math.cos(angle));
      node.position.set(THREE.MathUtils.lerp(a.x, b.x, u) + 6,
        height + 6 + 16 * Math.sin(Math.PI * t), THREE.MathUtils.lerp(a.z, b.z, u));
      node.rotation.set(.08 * Math.sin(t * Math.PI), angle, 0, 'YXZ');
      fans.forEach((fan, i) => { fan.rotation.y = (i ? 1 : -1) * j.elapsed * 32; });
      passengers.forEach((bot, i) => { bot.visible = i < j.ids.length; });
      this.kind = j.ids.map(id => residentName({ id })).join(', ') + ' · ' + (j.elapsed < returnAt ? b.name : a.name);
      this.state = travelPhase(j);
    },
  };
}
