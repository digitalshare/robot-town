import * as THREE from 'three';
import { box, cyl, rbox, MAT, unitBox } from '../materials/palette.js';
import { createRegion, lines, stages, trainPhase, legTime, tripTime } from './region.js';
import { disposeGroup } from './dispose.js';

const depot = -56, height = 9.5;
const accents = [MAT.orange, MAT.cyan, MAT.teal];

// Batch fixed architecture by material. Foundations extend below the rolling terrain.
function infrastructure(line, level, accent) {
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
  module(x - 8.5, -3.7, level + 1, 4);
  if (level >= 2) module(x - 8.5, 3.7, level, 4);
  if (level >= 3) module(x - 2, 4, 2, 4.5);
  block(MAT.dark, x - 4.5, 3.2, -4, .22, 6.4, .22);
  block(accent, x - 4.5, 6.5, -4, .55, .55, .55);
  for (let i = 0; i < level; i++) {
    const tank = cyl(.79, .84, 3, MAT.wallGray, 12, x - 2 + i * 2, 1.5, -4.4);
    group.add(tank, cyl(.88, .88, .36, accent, 12, tank.position.x, 2.65, -4.4));
  }
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(unitBox, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function shuttle(line, accent) {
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

export function createRailway(store, parent) {
  const region = createRegion(store);
  const root = new THREE.Group();
  parent.add(root);
  const trains = lines.map((line, i) => shuttle(line, accents[i]));
  const stations = [];
  let time = 0;
  function update(dt) {
    time += dt;
    region.get().forEach((r, i) => {
      const train = trains[i];
      if (stations[i]?.level !== r.level) {
        if (stations[i]) disposeGroup(stations[i].group);
        const group = r.level ? infrastructure(lines[i], r.level, accents[i]) : new THREE.Group();
        root.add(group);
        if (r.level) root.add(train.node);
        train.node.visible = Boolean(r.level);
        const residents = Array.from({ length: stages[r.level].homes }, () => {
          const bot = new THREE.Group();
          bot.add(rbox(.8, .7, .7, MAT.wallWhite, 0, .78, 0, .12),
            box(.66, .24, .12, MAT.solar, 0, .85, .34),
            cyl(.29, .38, .47, accents[i], 8, 0, .25, 0));
          group.add(bot);
          return bot;
        });
        stations[i] = { group, residents, level: r.level };
      }
      train.update(r);
      stations[i].residents.forEach((bot, j, all) => {
        const angle = time * .48 + j * 2 * Math.PI / all.length;
        bot.position.set(lines[i].x - 4.65 + Math.sin(angle), .06, 3.15 * Math.cos(angle));
        bot.rotation.y = Math.atan2(Math.cos(angle), -3.15 * Math.sin(angle));
      });
    });
  }
  update(0);
  return { ...region, root, update, trains };
}
