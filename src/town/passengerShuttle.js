import * as THREE from 'three';
import { MAT, box, cyl, rbox } from '../materials/palette.js';
import { animateRobot } from '../interior/robotRig.js';
import { arrivalOffset, deck, gateX, waitingZ, boardingTime } from './passengerTerminal.js';
import { expandedSeats } from './transport.js';
import { flightTime, returnAt, roundTrip, travelPhase } from './passengers.js';
import { residentName } from './population.js';
import { robotMeshFor } from '../interior/robotTypes.js';

export function passengerShuttle(lines, height, craft) {
  const node = new THREE.Group(), forward = new THREE.Vector3();
  node.name = 'passenger-shuttle-' + craft;
  const trim = [MAT.teal, MAT.orange, MAT.cyan][craft];
  node.add(rbox(2.6, .72, 4.8, MAT.wallWhite, 0, -.42, 0, .32),
    rbox(2.4, .32, 4.2, trim, 0, -.84, 0, .14),
    rbox(2.5, .45, 3.9, trim, 0, 1.54, 0, .2),
    box(2.1, .18, .1, MAT.solar, 0, -.38, -2.4),
    box(2.18, .4, .1, MAT.solar, 0, .18, 1.86),
    box(6, .25, 1.15, MAT.dark, 0, -.4, 0));
  const passengers = Array.from({ length: expandedSeats }, (_, i) => {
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
    update(routes, dt = 0) {
      const from = routes.findIndex(r => r.journey?.craft === craft);
      node.visible = from >= 0;
      if (!node.visible) return;
      const j = routes[from].journey, a = lines[from], b = lines[j.to];
      const time = j.elapsed;
      const leg = Math.min(time, roundTrip - time);
      const t = THREE.MathUtils.clamp((leg - boardingTime) / (flightTime - boardingTime), 0, 1);
      const u = t * t * (3 - 2 * t);
      const sign = time < returnAt ? 1 : -1;
      const arrivalX = b.x + (routes[0].fleet > 1 ? arrivalOffset : 0);
      const heading = Math.atan2(sign * (arrivalX - a.x), sign * (b.z - a.z));
      const angle = heading * THREE.MathUtils.smoothstep(Math.min(t, 1 - t), 0, .24);
      this.docked = 1 - THREE.MathUtils.smoothstep(Math.min(t, 1 - t), 0, .2);
      forward.set(Math.sin(angle), 0, Math.cos(angle));
      node.position.set(THREE.MathUtils.lerp(a.x, arrivalX, u) + gateX,
        height + deck + .06 + (16 + 5 * craft) * Math.sin(Math.PI * t), THREE.MathUtils.lerp(a.z, b.z, u));
      node.rotation.set(.08 * Math.sin(t * Math.PI), angle, 0, 'YXZ');
      fans.forEach((fan, i) => { fan.rotation.y = (i ? 1 : -1) * j.elapsed * 32; });
      // Walk in single file through the open rear hatch. A closed
      // destination keeps everyone aboard for the full turnaround.
      const homeGate = 1 - THREE.MathUtils.smoothstep(leg, 0, boardingTime);
      const awayGate = j.arrived ? THREE.MathUtils.smoothstep(Math.min(time - flightTime, returnAt - time), 0, boardingTime) : 0;
      const outside = Math.max(homeGate, awayGate);
      passengers.forEach((bot, i) => {
        bot.visible = i < j.ids.length;
        if (!bot.visible) return;
        bot.name = residentName({ id: j.ids[i] });
        const wide = j.ids.length > 3;
        bot.position.x = wide ? (i % 2 ? .48 : -.48) * (1 - outside) : 0;
        const row = wide ? Math.floor(i / 2) : i;
        bot.position.z = THREE.MathUtils.lerp(1.18 - row * .88, waitingZ(i), outside);
        bot.rotation.y = time >= roundTrip - boardingTime || (time >= flightTime && time < flightTime + boardingTime) ? Math.PI : 0;
        animateRobot(bot, dt, { moving: outside > 0 && outside < 1, vx: 0, vz: 1 });
      });
      this.kind = j.ids.map(id => residentName({ id })).join(', ') + ' · ' + (j.elapsed < returnAt ? b.name : a.name);
      this.state = travelPhase(j);
    },
  };
}
