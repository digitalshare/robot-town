import * as THREE from 'three';
import { box, MAT } from '../materials/palette.js';
import { buildTime } from './planning.js';

// Fixed lots keep simultaneous projects clear of the passenger platform.
const lots = {
  housing: [-13.4, -3], workshop: [-13.4, 3],
  substation: [-16.9, -3], warehouse: [-16.9, 3],
  settlement: [-8.5, 3.7], hub: [-2, 4],
};

export function constructionKey(r) {
  const d = r.development;
  return [r.preparedness.level, r.housing, r.workshop, r.substation, r.warehouse, r.plan.key,
    d.project, d.upgradeTime > 0].join('/');
}

export function buildDistrict(group, x, route, block) {
  // Keep the response bay clear of passenger traffic on a south apron.
  if (route.preparedness.level) {
    const cx = x - 6;
    block(MAT.wallDark, cx, -.6, 8.4, 5, 1, 4);
    block(MAT.slab, cx, -.06, 8.4, 5, .12, 4);
    for (const side of [-1, 1]) block(MAT.dark, cx + side * 1.8, -5.6, 9.6, .75, 10, .75);
    block(MAT.orange, cx, 1.1, 8.4, 4.2, 2.2, 3.1);
    block(MAT.wallWhite, cx, 2.25, 8.4, 4.5, .22, 3.4);
    block(MAT.solar, cx, .95, 10, 3.4, 1.9, .14);
    for (const side of [-1, 1]) {
      block(MAT.cyanSoft, cx + side * 1.72, 1.9, 10.1, .34, .28, .22);
      if (route.preparedness.level === 2) {
        block(MAT.dark, cx + side * 1.6, 2.72, 8.4, .66, .8, 2.3);
        block(MAT.teal, cx + side * 1.6, 3.15, 8.4, .58, .08, 2.1);
      }
    }
    block(MAT.orange, cx, 2.4, 8.4, 2, .1, .65);
    block(MAT.orange, cx, 2.4, 8.4, .65, .1, 2);
  }
  const active = [];
  const d = route.development;
  const stage = route.level === 1 ? 'settlement' : 'hub';
  const annex = Object.keys(lots).slice(0, 4);
  if (annex.some(key => route[key]) || d.project || route.plan.key) {
    block(MAT.wallDark, x - 15, -.58, 0, 7, 1, 12.8);
    block(MAT.slab, x - 15, -.04, 0, 7, .08, 12.8);
    for (const side of [-1, 1]) {
      block(MAT.dark, x - 17.4, -5.7, side * 5, 1.25, 10, 1.25);
      block(MAT.teal, x - 15, .02, side * 1, 6.8, .04, .12);
    }
  }
  for (const key of annex) {
    if (!route[key]) continue;
    const [dx, z] = lots[key], cx = x + dx;
    const homes = key === 'housing';
    const h = homes ? 3.6 : 2.2;
    block(MAT.wallWhite, cx, h / 2, z, 2.8, h, 3.3);
    block(homes ? MAT.teal : MAT.orange, cx, h, z, 3, .2, 3.5);
    if (key === 'substation') {
      for (const side of [-1, 1]) {
        block(MAT.dark, cx + side * .7, h + .7, z, .28, 1.4, .28);
        for (let k = 0; k < 3; k++) block(MAT.cyanSoft, cx + side * .7, h + .4 + k * .36, z, .53, .12, .53);
      }
    } else if (key === 'warehouse') {
      block(MAT.dark, cx, .9, z + 1.68, 2, 1.8, .1);
      for (const side of [-1, 1]) block(MAT.crate, cx + side * .55, .45, z + 2.15, .9, .9, .9);
    } else {
      for (let y = 1; y < h; y += 1.7) {
        block(MAT.solar, cx, y, z, 2.88, .7, 3.38);
        block(MAT.cyanSoft, cx, y, z + 1.72, 2, .35, .06);
      }
      block(MAT.solar, cx, h + .22, z, 2.25, .28, 2.5);
    }
  }

  function site(key, timer) {
    const [dx, z] = lots[key], cx = x + dx;
    block(MAT.dark, cx, .13, z, 3.1, .26, 3.5);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        block(MAT.orange, cx + side * 1.42, 2, z + end * 1.56, .13, 4, .13);
        for (const y of [1.7, 3.5]) {
          block(MAT.wallGray, cx + side * 1.42, y, z, .12, .12, 3.2);
          block(MAT.wallGray, cx, y, z + end * 1.56, 2.9, .12, .12);
        }
      }
      block(MAT.orange, cx + side * 1.42, 5, z - 1.56, .15, 2, .15);
    }
    block(MAT.orange, cx, 6, z - 1.56, 3.2, .25, .3);
    const frame = box(2.55, 1, 2.85, MAT.wallWhite);
    frame.name = 'construction-' + key;
    const cable = box(.05, 1, .05, MAT.dark);
    const beam = box(1.5, .3, .45, MAT.orange);
    const jib = box(.2, .2, 2, MAT.dark);
    group.add(frame, cable, beam, jib);
    active.push(r => {
      const t = timer(r) / buildTime;
      const h = .15 + t * 3.4;
      frame.scale.y = h;
      frame.position.set(cx, .26 + h / 2, z);
      const arm = cx + Math.sin(t * 6 * Math.PI) * .48;
      const drop = 1 + (4.2 - h) * (.5 + .5 * Math.cos(t * 8 * Math.PI));
      jib.position.set(arm, 6.2, z - .7);
      cable.scale.y = drop;
      cable.position.set(arm, 6.1 - drop / 2, z);
      beam.position.set(arm, 6.1 - drop, z);
    });
  }
  if (route.plan.key) site(route.plan.key, r => r.plan.elapsed);
  if (d.project) site(d.project, r => r.development.workTime);
  if (d.upgradeTime > 0) site(stage, r => r.development.upgradeTime);
  return r => { for (const update of active) update(r); };
}
