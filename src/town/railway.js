import { nextDeparture } from './dispatch.js';
import { passengerTerminal, arrivalOffset, deck, gateX, waitingZ } from './passengerTerminal.js';
import { capacity } from './transport.js';
import { passengerDemand } from './passengers.js';
import { passengerShuttle } from './passengerShuttle.js';
import { emergencyScene } from './emergencyScene.js';
import { incidentActive } from './emergencies.js';
import { lanterns } from './lanterns.js';
import { festivalActive, gatheringWeight } from './community.js';
import { buildDistrict, constructionKey } from './construction.js';
import * as THREE from 'three';
import { box, cyl, rbox, MAT, unitBox } from '../materials/palette.js';
import { createRegion, lines, trainPhase, legTime, tripTime } from './region.js';
import { civicTarget, census, routine, residentName } from './population.js';
import { robotMeshFor } from '../interior/robotTypes.js';
import { animateRobot } from '../interior/robotRig.js';
import { freightDrone } from './freight.js';
import { mills } from './supply.js';
import { disposeGroup } from './dispose.js';

const depot = -56, height = 9.5;
const accents = [MAT.orange, MAT.cyan, MAT.teal];

// Batch fixed architecture by material. Foundations extend below the rolling terrain.
function infrastructure(line, route, accent, inside, arrivals) {
  const { level } = route;
  const group = new THREE.Group();
  const batches = new Map();
  function block(material, x, y, z, w, h, d) {
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
  }
  const x = line.x;
  group.position.set(0, height, line.z);
  const length = depot - x;
  const center = (x + depot) / 2;
  block(MAT.dark, center, -.46, 0, length + 5, .8, 2.5);
  for (const s of [-1, 1]) {
    block(MAT.wallGray, center, -.02, s * .79, length + 5, .18, .16);
    block(accent, center, -.35, s * 1.26, length + 5, .11, .07);
  }
  for (let i = 0; i < length; i += 8) {
    block(MAT.wallDark, depot - i, -5.6, 0, 1.05, 10, 1.1);
    block(MAT.wallGray, depot - i, -1, 0, 2.1, .6, 2.7);
  }
  block(MAT.dark, depot, -5.2, 2.6, 5, 10.3, 2.7);
  block(MAT.wallWhite, depot, 3, 2.4, 6, .24, 3.2);
  block(accent, depot, 2.83, .9, 6, .14, .1);
  for (const side of [-1, 1]) block(MAT.wallGray, depot + side * 2, 1.5, 3.4, .35, 3, .35);

  block(MAT.wallDark, x - 4, -.65, 0, 15, 1.1, 13);
  block(MAT.slab, x - 4, -.08, 0, 14.8, .16, 12.8);
  for (const side of [-1, 1]) {
    for (const offset of [-10, -4, 2]) block(MAT.dark, x + offset, -5.7, side * 5.2, 1.45, 10, 1.45);
    block(accent, x - 4, -.48, side * 6.52, 15, .18, .09);
  }
  function module(cx, cz, floors, width) {
    const h = floors * 2.1;
    block(MAT.wallWhite, cx, h / 2, cz, width, h, 3.4);
    for (let j = 0; j < floors; j++) {
      block(MAT.dark, cx, 1.18 + j * 2.1, cz, width + .1, .86, 3.5);
      for (const s of [-1, 1]) {
        block(MAT.cyanSoft, cx, 1.2 + j * 2.1, cz + s * 1.77, width * .7, .37, .06);
        block(MAT.screen, cx + s * (width / 2 + .07), 1.2 + j * 2.1, cz, .07, .35, 2.4);
      }
    }
    block(accent, cx, h + .1, cz, width + .4, .24, 3.8);
    block(MAT.solar, cx, h + .36, cz, width * .8, .3, 2.6);
  }
  if (inside) {
    // Open the west wing. Leave the eastern end clear for arriving freight.
    const { beds, jobs } = census(route);
    block(MAT.wallWhite, x - 7, .85, -6, 8.7, 1.7, .22);
    block(MAT.wallWhite, x - 11.2, .85, 0, .22, 1.7, 12);
    block(accent, x - 7, 1.76, -6, 8.7, .1, .25);
    for (const side of [-1, 1]) {
      block(MAT.dark, x - 7, .02, side * 4, 8.4, .04, 3.7);
      block(accent, x - 7, .06, side * 2.1, 8.4, .04, .09);
    }
    for (let j = 0; j < beds; j++) {
      const cx = x + berth(j);
      block(MAT.wallGray, cx, .14, -4, 1, .2, 1.5);
      block(MAT.cyanSoft, cx, .26, -4, .78, .06, 1.2);
      block(MAT.solar, cx, .8, -5.8, .94, .76, .18);
      block(accent, cx, .9, -5.68, .6, .1, .08);
    }
    for (let j = 0; j < jobs; j++) {
      const cx = x + (jobs > 7 ? -10.5 + j : berth(j));
      block(MAT.wallGray, cx, .39, 5, 1, .7, .8);
      block(MAT.solar, cx, 1, 5.25, .96, .6, .13);
      block(j >= jobs - route.factory.tier ? MAT.orange : MAT.screen, cx, 1, 5.17, .78, .4, .05);
      block(accent, cx, 1.28, 5.33, .7, .06, .04);
      block(MAT.dark, cx, .77, 4.78, .75, .06, .27);
      for (const dx of [-.22, 0, .22]) block(MAT.cyanSoft, cx + dx, .81, 4.78, .13, .03, .12);
    }
    for (const side of [-1, 1]) {
      block(MAT.wallGray, x - 10.7, .26, side * 1.5, .65, .5, .65);
      block(MAT.leaf, x - 10.7, .73, side * 1.5, .71, .54, .71);
      block(MAT.solar, x - 3.25, .23, side * 1.35, 1.15, .45, .6);
      block(MAT.teal, x - 3.25, .5, side * 1.35, 1.2, .12, .64);
    }
    block(MAT.teal, x - 10.8, .5, 0, .5, 1, 2);
    block(MAT.screen, x - 10.48, 1.15, 0, .12, .8, 2.4);
  } else {
    if (route.supply.batches >= civicTarget) {
      // Solar community hall on the south edge of the platform.
      module(x + 2, 4.2, 1, 2.1);
      block(MAT.teal, x + 2, 2.77, 4.2, 1.9, .18, 2.3);
    }
    module(x - 8.5, -3.7, level + 1, 4);
    if (level >= 2) module(x - 8.5, 3.7, level, 4);
    if (level >= 3) module(x - 2, 4, 2, 4.5);
    block(MAT.dark, x - 4.5, 3.2, -4, .22, 6.4, .22);
    block(accent, x - 4.5, 6.5, -4, .55, .55, .55);
    for (let i = 0; i < level; i++) {
      const tank = cyl(.79, .84, 3, MAT.wallGray, 12, x - 2 + i * 2, 1.5, -4.4);
      group.add(tank, cyl(.88, .88, .36, accent, 12, tank.position.x, 2.65, -4.4));
    }
  }
  passengerTerminal(block, x, accent, route.expanded);
  if (arrivals) passengerTerminal(block, x + arrivalOffset, MAT.teal, route.expanded, true);
  if (!inside) group.userData.updateSites = buildDistrict(group, x, route, block);
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(unitBox, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function freightTrain(line, accent) {
  const node = new THREE.Group();
  node.add(rbox(5, .55, 2.2, MAT.dark, 0, .36, 0, .16));
  node.add(rbox(2.1, 1.85, 2.25, MAT.wallWhite, -1.4, 1.24, 0, .38));
  node.add(rbox(2.2, .74, 2.3, MAT.solar, -1.44, 1.55, 0, .22));
  node.add(box(.1, .18, 1.6, MAT.cyan, -2.47, .88, 0));
  const load = box(2.35, 1.35, 1.96, accent, 1, 1.28, 0);
  node.add(load);
  for (const side of [-1, 1]) {
    node.add(box(4.8, .14, .08, accent, 0, .5, side * 1.11));
    node.add(box(.22, 1.4, 2, MAT.dark, 1 + side * .78, 1.28, 0));
  }
  return { node, kind: line.name, state: '', speed: 0, update(r) {
    const t = r.elapsed ?? 0;
    const u = THREE.MathUtils.clamp(Math.min(t, tripTime - t) / legTime, 0, 1);
    node.position.set(THREE.MathUtils.lerp(depot, line.x, u * u * (3 - 2 * u)), height, line.z);
    this.speed = (depot - line.x) * 6 * u * (1 - u) / legTime;
    this.state = trainPhase(r);
    load.material = t >= tripTime / 2 ? accent : MAT.crate;
  } };
}

const berth = slot => -10 + slot * 1.1;

export function createRailway(store, parent) {
  const region = createRegion(store);
  const root = new THREE.Group();
  parent.add(root);
  const trains = lines.map((line, i) => freightTrain(line, accents[i]));
  const freight = mills.map(({ to, output }, i) => {
    const drone = freightDrone(lines[i], lines[to], output, accents[i], height);
    root.add(drone.node);
    return drone;
  });
  const shuttles = [];
  const stations = [];
  let showEmergency;
  let interior = -1, selected = null;
  const marker = cyl(.17, 0, .34, MAT.cyanSoft, 4, 0, 0, 0);
  marker.visible = false;
  root.add(marker);
  function highlight(id) { selected = id; }
  function visit(i) {
    interior = region.get()[i]?.level ? i : -1;
    update();
  }
  function update(dt = 0) {
    marker.visible = false;
    const routes = region.get();
    const service = routes[0].service?.remaining <= 8 ? nextDeparture(routes) : null;
    while (shuttles.length < routes[0].fleet) {
      const craft = passengerShuttle(lines, height, shuttles.length);
      shuttles.push(craft);
      root.add(craft.node);
    }
    for (const craft of shuttles) craft.update(routes, dt);
    let waiting = [];
    if (service) {
      const ids = passengerDemand(routes, service);
      if (ids.length && !region.passengerCheck(service.from, service.to, ids[0])) waiting = ids.slice(0, capacity(routes, service.from, service.to));
    }
    const e = region.get()[0].emergency;
    if (incidentActive(e) || e.team) showEmergency ??= emergencyScene(root, lines, height);
    showEmergency?.(e, interior, dt);
    region.get().forEach((r, i) => {
      const train = trains[i];
      const inside = interior === i;
      const { beds, jobs } = census(r);
      const arrivals = routes[0].fleet > 1;
      const layout = [r.level, arrivals, r.expanded, inside, beds, jobs, constructionKey(r), r.supply.batches >= civicTarget].join('/');
      if (stations[i]?.layout !== layout) {
        if (stations[i]) disposeGroup(stations[i].group);
        const group = r.level ? infrastructure(lines[i], r, accents[i], inside, arrivals) : new THREE.Group();
        root.add(group);
        if (r.level) root.add(train.node);
        train.node.visible = Boolean(r.level);
        const residents = Array.from({ length: beds }, () => {
          if (inside) {
            const bot = robotMeshFor('unit', ['orange', 'cyan', 'teal'][i], .8);
            group.add(bot);
            return bot;
          }
          const bot = new THREE.Group();
          bot.add(rbox(.8, .7, .7, MAT.wallWhite, 0, .78, 0, .12),
            box(.66, .24, .12, MAT.solar, 0, .85, .34),
            cyl(.29, .38, .47, accents[i], 8, 0, .25, 0));
          group.add(bot);
          return bot;
        });
        stations[i] = { group, residents, layout, lights: inside ? lanterns(group, lines[i].x) : null };
      }
      const shaking = interior < 0 && e.site === i && e.phase === 'impact' && e.kind === 'quake';
      stations[i].group.position.x = shaking ? .065 * Math.sin(e.remaining * 26) : 0;
      stations[i].group.userData.updateSites?.(r);
      train.update(r);
      freight[i].update(r.supply.transit, r.supply.duration);
      const gathering = gatheringWeight(r);
      const festival = festivalActive(r);
      stations[i].lights?.(festival, r.time);
      stations[i].residents.forEach((bot, j) => {
        const resident = r.residents[j];
        bot.visible = !!resident && !r.journey?.ids.includes(resident.id);
        if (!bot.visible) return;
        bot.name = residentName(resident);
        const { room, position, action } = routine(r, j);
        const x = lines[i].x;
        const place = service?.from === i ? waiting.indexOf(resident.id) : -1;
        if (place >= 0) {
          bot.position.set(x + gateX, deck, waitingZ(place));
          bot.rotation.y = 0;
          if (inside) animateRobot(bot, dt, { moving: false });
          return;
        }
        const angle = j * 2 * Math.PI / r.residents.length;
        if (inside) {
          bot.position.set(x + berth(j), .06 + .24 * Math.max(0, 1 - position * 9), -4 + position * 7.7);
          if (gathering) {
            bot.position.x += (x - 7 + 2 * Math.cos(angle) - bot.position.x) * gathering;
            bot.position.z += 1.25 * Math.sin(angle) * gathering;
            if (festival) bot.position.y += .12 * gathering * Math.abs(Math.sin(r.time * 4 + angle));
          }
          animateRobot(bot, dt, { moving: room === 'platform', vx: 0, vz: 1 });
          if (selected === resident.id) {
            marker.visible = true;
            marker.position.copy(bot.position).add(stations[i].group.position);
            marker.position.y += 2.1 + .08 * Math.sin(r.time * Math.PI);
          }
        } else {
          bot.visible = room === 'platform' || room === 'commons';
          bot.position.set(x - 9.8 + j * .96, .06, position * 3 - 1.5);
        }
        bot.rotation.y = action === 'Returning' || room === 'home' ? Math.PI : 0;
        if (inside && gathering) {
          const facing = Math.atan2(-2 * Math.cos(angle), -1.25 * Math.sin(angle));
          bot.rotation.y = THREE.MathUtils.lerp(bot.rotation.y, facing, gathering);
        }
      });
    });
  }
  update(0);
  return { ...region, root, update, trains, freight, shuttles, get shuttle() { return shuttles[0]; }, visit, highlight, get interior() { return interior; } };
}
