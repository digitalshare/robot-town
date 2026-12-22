import * as THREE from 'three';
import { GRID } from '../data/layout.js';
import { box, cyl, MAT } from '../materials/palette.js';
import { robotMeshFor } from '../interior/robotTypes.js';
import { terrainHeight } from './foothills.js';
import { quadcopter } from './fleetModels.js';
import { createMissions, sites, base, leg, work, phase } from './missions.js';

const smooth = THREE.MathUtils.smoothstep;
function landing(site) {
  return new THREE.Vector3(site.x, Math.max(0, terrainHeight(site.x, site.z, GRID.bounds)) + .45, site.z);
}

function station(site) {
  const group = new THREE.Group();
  group.position.copy(landing(site));
  group.add(cyl(3.1, 3.7, 2, MAT.dark, 12, 0, -1, 0));
  group.add(cyl(2.9, 3, .12, MAT.teal, 12, 0, .06, 0));
  group.add(cyl(2.65, 2.7, .14, MAT.wallDark, 12, 0, .14, 0));
  for (const side of [-1, 1]) {
    group.add(box(.24, .05, 2.8, MAT.wallWhite, side * .8, .23, 0));
    group.add(cyl(.14, .22, 2.5, MAT.dark, 8, side * 3.3, 1, 0));
    group.add(cyl(.18, .18, .44, MAT.orange, 8, side * 3.3, 2.4, 0));
  }
  group.add(box(1.6, .05, .23, MAT.wallWhite, 0, .23, 0));
  return group;
}

export function createExpedition(store, parent) {
  const missions = createMissions(store);
  const root = new THREE.Group();
  parent.add(root);
  const dock = station(base);
  const drone = quadcopter();
  drone.forward = new THREE.Vector3(-1, 0, 0);
  drone.kind = 'Explorer';
  root.add(dock, drone.node);
  const terrain = sites.map((site, i) => {
    const pad = station(site);
    const signal = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.89, 32),
      new THREE.MeshBasicMaterial({ color: 0x54f7ff, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    signal.rotation.x = -Math.PI / 2;
    signal.position.copy(pad.position);
    root.add(pad, signal);
    const survivor = site.survivor ? robotMeshFor(site.survivor, 'orange') : null;
    if (survivor) root.add(survivor);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.3;
      const rock = cyl(.18, .9, 1.8 + (j % 3), [MAT.orange, MAT.cyanSoft, MAT.teal][i],
        5, 5 * Math.cos(a), .3, 5 * Math.sin(a));
      rock.rotation.z = .4 * Math.cos(a);
      pad.add(rock);
    }
    return { pad, signal, survivor };
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.24, 2, 1, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x54e7ff, transparent: true, opacity: .24, side: THREE.DoubleSide, depthWrite: false }));
  const cable = cyl(.045, .045, 1, MAT.dark, 6);
  const harness = box(1.1, .12, .68, MAT.orange);
  root.add(beam, cable, harness);
  const direction = new THREE.Vector3();
  let time = 0;
  function update(dt) {
    time += dt;
    const { flight, regions } = missions.get();
    const p = drone.node.position;
    const destination = flight ? terrain[flight.index].pad.position : dock.position;
    const elapsed = flight?.elapsed ?? 0;
    const inbound = elapsed >= leg + work;
    const t = inbound ? 2 * leg + work - elapsed : Math.min(leg, elapsed);
    const travel = smooth(t, 1.8, leg - 1.8);
    p.lerpVectors(dock.position, destination, travel);
    p.y += THREE.MathUtils.lerp(3.5, 4.5, travel);
    p.y = THREE.MathUtils.lerp(p.y, 18, smooth(Math.min(t, leg - t), 0, 2));
    drone.state = phase(flight);
    drone.animate(dt * (flight ? 1 : .04));
    drone.cargo.visible = inbound && flight.kind === 'collect';
    if (flight) {
      direction.subVectors(destination, dock.position).setY(0).normalize();
      const yaw = Math.atan2(direction.x, direction.z) + Math.PI * smooth(elapsed, leg + 1, leg + work);
      drone.forward.set(Math.sin(yaw), 0, Math.cos(yaw));
      drone.node.rotation.set(.13 * Math.sin(travel * Math.PI), yaw, 0, 'YXZ');
    }
    cable.visible = harness.visible = false;
    beam.visible = Boolean(flight) && elapsed >= leg && !inbound;
    beam.scale.y = p.y - destination.y;
    beam.position.copy(destination);
    beam.position.y += beam.scale.y / 2;
    terrain.forEach(({ pad, signal, survivor }, i) => {
      const r = regions[i], active = flight?.index === i;
      pad.visible = r.mapped || (active && elapsed >= leg);
      signal.visible = !r.mapped || !r.rescued && Boolean(survivor);
      signal.material.color.setHex(r.mapped ? 0xff952e : 0x54f7ff);
      signal.position.y = pad.position.y + .45 + (time % 2) * 1.7;
      signal.scale.setScalar(1 + (time % 2) * .55);
      signal.material.opacity = .96 - (time % 2) * .36;
      if (!survivor) return;
      survivor.visible = r.mapped && !r.rescued;
      survivor.position.copy(pad.position);
      survivor.position.y += .26;
      if (active && flight.kind === 'rescue') {
        const lift = smooth(elapsed, leg + 1, leg + work);
        survivor.position.lerp(direction.copy(p).addScaledVector(THREE.Object3D.DEFAULT_UP, -3), lift);
        cable.visible = harness.visible = elapsed >= leg;
        harness.position.copy(survivor.position).y += 1.12;
        const length = p.y - harness.position.y;
        cable.scale.y = length;
        cable.position.copy(harness.position).y += length / 2;
      }
    });
  }
  update(0);
  return { ...missions, root, drone, update };
}
