import * as THREE from 'three';
import { MAT, box, cyl } from '../materials/palette.js';
import { robotMeshFor } from '../interior/robotTypes.js';
import { animateRobot } from '../interior/robotRig.js';
import { incidentActive, responseSeconds } from './emergencies.js';

// A camera-facing diamond stays readable as the player orbits the site.
// Generate its alpha mask without a DOM so headless railway tests use the same art.
function beacon() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = Math.abs(x - 31.5), d = dx + Math.abs(y - 31.5);
      if (d > 31) continue;
      const ink = d > 27 || (dx < 3 && ((y > 17 && y < 24) || (y > 27 && y < 45)));
      const tone = ink ? 22 : 255;
      pixels.set([tone, tone, tone, 255], 4 * (64 * y + x));
    }
  }
  const map = new THREE.DataTexture(pixels, 64, 64);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, depthTest: false, toneMapped: false }));
  pin.renderOrder = 10;
  return pin;
}

function particles(parent, storm) {
  const layer = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: storm ? 0xffc272 : 0xb8724a, transparent: true,
      opacity: storm ? .28 : .86, depthWrite: false }), storm ? 100 : 48);
  layer.name = storm ? 'windblown-dust' : 'tremor-debris';
  layer.frustumCulled = false;
  layer.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pose = new THREE.Object3D();
  parent.add(layer);
  return (active, t) => {
    layer.visible = active;
    if (!active) return;
    for (let i = 0; i < layer.count; i++) {
      const u = (i * .618 + t * (storm ? .46 + i % 4 * .08 : .93)) % 1;
      const z = (i * 7.31 % 12) - 6;
      if (storm) {
        pose.position.set(u * 22 - 11, .5 + (i * 1.73 % 5) + .45 * Math.sin(7 * u + i), z + 2 * u);
        const a = Math.sin(Math.PI * u) * (.28 + i % 5 * .16);
        pose.scale.set(3.6 * a, .35 * a, .64 * a);
        pose.rotation.set(0, -.1, .09 * Math.sin(i + t));
      } else {
        const angle = i * 2.4, radius = 1 + (i % 7) * .57 + u;
        pose.position.set(radius * Math.cos(angle), .1 + u * (1 - u) * (3 + i % 5), radius * Math.sin(angle));
        pose.scale.setScalar(.16 * Math.sin(Math.PI * u));
        pose.rotation.set(i, t * 3, 7 * u);
      }
      pose.updateMatrix();
      layer.setMatrixAt(i, pose.matrix);
    }
    layer.instanceMatrix.needsUpdate = true;
  };
}

function responders(parent) {
  const team = new THREE.Group();
  team.name = 'response-team';
  parent.add(team);
  const console = new THREE.Group();
  console.position.x = 1.1;
  console.add(box(1.2, .95, 1.5, MAT.dark, 0, .48, 0),
    box(1.28, .16, 1.58, MAT.orange, 0, 1, 0),
    cyl(.28, .28, .28, MAT.cyanSoft, 12, 0, 1.2, 0));
  team.add(console);
  const crew = [-1, 1].map(side => {
    const bot = robotMeshFor('unit', 'orange', 1);
    const kit = box(.6, .44, .52, MAT.crate);
    kit.add(box(.13, .46, .54, MAT.orange));
    kit.position.set(.28, .24, side * .65);
    team.add(bot, kit);
    return { side, bot, kit };
  });
  return (remaining, dt) => {
    team.visible = remaining > 0;
    if (!team.visible) return;
    const t = responseSeconds - remaining;
    for (const { side, bot, kit } of crew) {
      const returning = remaining < 3;
      const progress = Math.min(1, t / 3, remaining / 3);
      const walking = progress < 1;
      bot.position.set(-4.2 + 3.8 * progress, .06, side * .71);
      bot.rotation.y = returning ? -Math.PI / 2 : Math.PI / 2;
      kit.visible = !walking;
      animateRobot(bot, dt, { moving: walking, vx: 1.27, vz: 0 }, walking ? '' : 'repair', walking && !returning);
    }
  };
}

export function emergencyScene(parent, lines, height) {
  const group = new THREE.Group();
  group.name = 'regional-emergency';
  parent.add(group);
  const pin = beacon();
  group.add(pin);
  const rings = [0, 1].map(() => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.96, 1, 64),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .16;
    group.add(ring);
    return ring;
  });
  const dust = particles(group, true), rubble = particles(group, false);
  const team = responders(group);
  return (e, interior, dt) => {
    const active = incidentActive(e);
    group.visible = interior < 0 && (active || e.team > 0);
    if (!group.visible) return;
    const line = lines[e.site], t = -e.remaining + 60;
    group.position.set(line.x - 5, height, line.z);
    const impact = e.phase === 'impact';
    const color = impact ? 0xff6038 : 0xffcf48;
    pin.visible = active;
    pin.material.color.setHex(color);
    pin.scale.setScalar(3.5 + .2 * Math.sin(t * 4));
    pin.position.y = 10 + .35 * Math.sin(t * 3);
    rings.forEach((ring, i) => {
      const u = (t * (impact ? .9 : .45) + i * .5) % 1;
      ring.visible = active;
      ring.scale.setScalar(1 + 7 * u);
      ring.material.color.setHex(color);
      ring.material.opacity = 1 - u;
    });
    dust(impact && e.kind === 'storm', t);
    rubble(impact && e.kind === 'quake', t);
    team(e.team, dt);
  };
}
