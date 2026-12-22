import { streetFixtures, contactShadows } from './streetscape.js';
import * as THREE from 'three';
import { MAT, box } from '../materials/palette.js';
import { disposeGroup } from './dispose.js';
import { vehicle, quadcopter } from './fleetModels.js';
import { circuit, green } from './lanes.js';

function pose(car) {
  const leg = car.route[car.index];
  const t = car.distance / leg.length;
  car.node.position.copy(leg.path.getPoint(t));
  car.node.position.y = 0.125;
  car.forward.copy(leg.path.getTangent(t));
  car.node.rotation.y = Math.atan2(car.forward.x, car.forward.z);
}

function station(car, root) {
  const stand = new THREE.Group();
  stand.position.copy(car.route[0].path.getPoint(0));
  const f = car.route[0].path.getTangent(0);
  stand.rotation.y = Math.atan2(f.x, f.z);
  stand.add(box(2.35, 0.03, 5, MAT.solar, 0, 0.01, 0, false));
  for (const side of [-1, 1]) stand.add(box(0.08, 0.04, 5, MAT.teal, 1.14 * side, 0.04, 0, false));
  stand.add(box(0.46, 1.95, 0.75, MAT.dark, -1.94, 1.1, 0));
  stand.add(box(0.5, 0.45, 0.78, MAT.teal, -1.94, 1.87, 0));
  root.add(stand);
}

function airRoute(root, ops, stats) {
  const drone = quadcopter();
  root.add(drone.node);
  const stops = [new THREE.Vector3(-35, 2.59, -4), new THREE.Vector3(35, 7.6, -1),
    new THREE.Vector3(0, 7.2, 34)];
  let from = 0, progress = 0, wait = 2;
  drone.node.position.copy(stops[0]);
  drone.cargo.visible = false;
  drone.kind = 'Cargo drone';
  drone.forward = new THREE.Vector3(1, 0, 0);
  drone.step = dt => {
    drone.animate(dt);
    if (wait > 0) {
      wait -= dt;
      drone.state = from === 0 ? 'Recharging' : 'Docked';
      return;
    }
    const to = (from + 1) % stops.length;
    const a = stops[from], b = stops[to];
    progress = Math.min(1, progress + dt / (7 + a.distanceTo(b) / 10));
    const t = THREE.MathUtils.smoothstep(progress, 0.21, 0.79);
    const climb = THREE.MathUtils.smoothstep(Math.min(progress, 1 - progress), 0, 0.23);
    const p = drone.node.position.lerpVectors(a, b, t);
    p.y += (23 - p.y) * climb;
    drone.forward.subVectors(b, a).setY(0).normalize();
    drone.node.rotation.set(0.13 * Math.sin(t * Math.PI), Math.atan2(drone.forward.x, drone.forward.z), 0, 'YXZ');
    drone.state = drone.cargo.visible ? 'Delivering' : 'In flight';
    if (progress < 1) return;
    if (to === 1) drone.cargo.visible = ops.loadShipment();
    if (to === 2 && drone.cargo.visible) {
      ops.receiveShipment('Drone');
      stats.air++;
      drone.cargo.visible = false;
    }
    progress = 0;
    from = to;
    wait = from === 0 ? 5 : 2;
  };
  return drone;
}

export function createTraffic(parent, grid, bots, navigation, ops, physics) {
  const root = new THREE.Group();
  root.name = 'transport';
  parent.add(root);
  const stats = { rides: 0, freight: 0, air: 0, services: 0, charges: 0, crossings: 0 };
  const cars = [];
  const fixtures = streetFixtures(root, grid);
  const locks = new Map();
  let time = 0;
  function add(kind, west, north, east, south, index) {
    const car = { ...vehicle(kind), kind, route: circuit(west, north, east, south),
      distance: 0, index, forward: new THREE.Vector3(), speed: 0, wait: 0, yieldTime: 0, battery: 66,
      state: 'Departing', rider: null };
    car.node.name = kind;
    car.cargo.visible = kind === 'Service';
    car.cabin.visible = false;
    pose(car);
    root.add(car.node);
    station(car, root);
    car.moveBody = physics.vehicle(car.node);
    cars.push(car);
  }
  add('Freight', -16, -16, 48, 48, 2);
  add('Service', 16, -48, 48, -16, 1);
  add('Taxi', -48, -16, -16, 16, 2);
  add('Taxi', -48, 16, -16, 48, 3);
  add('Taxi', -16, -48, 16, -16, 0);
  for (const x of grid.linesX.slice(4)) add('Taxi', x - 32, -16, x, 16, 1);
  const drone = airRoute(root, ops, stats);
  const shade = contactShadows(root, cars, bots);

  function stop(car) {
    const p = car.node.position;
    if (car.index === 0 && car.battery < 60) {
      car.wait = 5;
      car.state = 'Charging';
      stats.charges++;
      return;
    }
    if (car.kind === 'Freight') {
      if (car.index === 3 && !car.cargo.visible) {
        car.cargo.visible = ops.loadShipment();
        car.state = 'Loading';
        car.wait = car.cargo.visible ? 2 : 15;
      } else if (car.index === 6 && car.cargo.visible) {
        ops.receiveShipment('Truck');
        stats.freight++;
        car.cargo.visible = false;
        car.state = 'Unloading';
        car.wait = 2;
      }
    } else if (car.kind === 'Service' && car.index === 3) {
      car.state = 'Servicing factory';
      ops.serviceLine();
      stats.services++;
      car.wait = 3;
    } else if (car.kind === 'Taxi') {
      const f = car.forward;
      const x = p.x - f.z * 1.9, z = p.z + f.x * 1.9;
      if (car.rider) {
        const b = car.rider;
        if (!navigation.isFree(x, z, b.agent.r)) return;
        b.node.visible = true;
        b.node.userData.inTaxi = false;
        b.phase = 'street';
        b.visitIn = 5;
        b.agent.x = x;
        b.agent.z = z;
        b.agent.target = navigation.sampleTarget(b.agent, { minDist: 6, r: b.agent.r });
        b.node.position.set(x, grid.slabTop, z);
        b.body.setTranslation(b.node.position, true);
        b.agent.wait = 0.3;
        car.rider = null;
        car.cabin.visible = false;
        stats.rides++;
        car.state = 'Dropping off';
        car.wait = 1.5;
      } else {
        const nearby = [...bots.values()].filter(b => b.node.visible && !b.task && b.phase !== 'boarding' &&
          b.profile.energy > 15 && navigation.isFree(x, z, b.agent.r));
        const distance = b => Math.hypot(b.agent.x - x, b.agent.z - z);
        const b = nearby.sort((a, b) => distance(a) - distance(b))[0];
        if (!b || distance(b) > 12) return;
        car.boarding = b;
        b.phase = 'boarding';
        b.agent.door = null;
        b.agent.target = { x, z };
        b.agent.wait = 0;
        car.platform = { x, z };
        car.state = 'Boarding';
        car.wait = 7;
      }
    }
  }

  function advance(car, dt) {
    if (car.wait > 0) {
      car.wait = Math.max(0, car.wait - dt);
      if (car.state === 'Loading' && !car.cargo.visible && ops.loadShipment()) {
        car.cargo.visible = true;
        car.wait = 2;
      }
      if (car.state === 'Charging') {
        const requested = Math.min(100 - car.battery, dt * 20);
        car.battery += ops.chargeVehicle?.(requested) ?? requested;
        if (car.battery < 100) car.wait = Math.max(car.wait, dt);
      }
      const b = car.boarding;
      if (b) {
        if (Math.hypot(b.agent.x - car.platform.x, b.agent.z - car.platform.z) < 1.1) {
          b.phase = 'riding';
          b.node.visible = false;
          b.node.userData.inTaxi = true;
          car.rider = b;
          car.cabin.visible = true;
          car.boarding = null;
          car.wait = 0.65;
        } else if (!car.wait) {
          b.phase = 'street';
          car.boarding = null;
        }
      }
      return;
    }
    const leg = car.route[car.index];
    const p = car.node.position;
    const remaining = leg.length - car.distance;
    const junction = leg.key;
    let limit = 7.8;
    let crossing = false;
    car.state = car.rider ? 'Occupied' : car.cargo.visible && car.kind === 'Freight' ? 'Delivering' : 'Cruising';
    if (car.distance < 11 && locks.get(junction) !== car) {
      if (!green(time, leg.horizontal) || locks.has(junction)) {
        limit = Math.min(limit, Math.max(0, (9.7 - car.distance) * 2));
        if (limit < 0.5) car.state = 'At signal';
      } else if (car.distance >= 9) {
        locks.set(junction, car);
        stats.crossings++;
      }
    }
    if (remaining < 10 && locks.get(junction) === car) locks.delete(junction);
    // Keep a braking gap to pedestrians and to merging traffic. A stopped
    // pedestrian can still move aside under gentle kinematic contact.
    for (const b of bots.values()) {
      if (!b.node.visible) continue;
      const dx = b.agent.x - p.x, dz = b.agent.z - p.z;
      const ahead = dx * car.forward.x + dz * car.forward.z;
      if (ahead > 0 && ahead < 6 && Math.abs(dx * car.forward.z - dz * car.forward.x) < 1.55) {
        crossing = true;
        limit = Math.min(limit, Math.max(car.yieldTime > 2 ? 0.65 : 0, (ahead - 2.75) * 2));
        car.state = 'Yielding';
      }
    }
    car.yieldTime = crossing ? car.yieldTime + dt : 0;
    for (const other of cars) {
      if (other === car || locks.get(junction) === car) continue;
      const dx = other.node.position.x - p.x, dz = other.node.position.z - p.z;
      const ahead = dx * car.forward.x + dz * car.forward.z;
      if (ahead > 0 && ahead < 8 && Math.abs(dx * car.forward.z - dz * car.forward.x) < 2.2) {
        limit = Math.min(limit, Math.max(0, (ahead - 4.7) * 2));
      }
    }
    car.speed = THREE.MathUtils.clamp(limit, car.speed - 12 * dt, car.speed + 4 * dt);
    const stopLine = car.distance < 11 && locks.get(junction) !== car ? 9.8 - car.distance : remaining;
    const moved = Math.max(0, Math.min(car.speed * dt, remaining, stopLine));
    car.distance += moved;
    car.battery = Math.max(0, car.battery - moved * 0.32);
    pose(car);
    car.animate(car.speed, dt);
    car.moveBody();
    if (moved >= remaining) {
      car.index = (car.index + 1) % car.route.length;
      car.distance = 0;
      stop(car);
      if (car.wait) car.speed = 0;
    }
  }

  return {
    cars, drone, stats,
    illuminate(darkness) {
      fixtures(time, darkness);
      shade();
    },
    step(dt) {
      time += dt;
      for (const car of cars) {
        advance(car, dt);
        if (car.rider) {
          const b = car.rider;
          b.node.position.copy(car.node.position);
          b.node.rotation.y = car.node.rotation.y;
          b.agent.x = car.node.position.x;
          b.agent.z = car.node.position.z;
        }
      }
      drone.step(dt);
    },
    get time() { return time; },
    dispose() {
      if (cars[0].cargo.visible) ops.returnCargo();
      if (drone.cargo.visible) ops.returnCargo();
      disposeGroup(root);
    },
  };
}
