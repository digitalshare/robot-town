import { frameTour, shotDuration } from './tour.js';
import * as THREE from 'three';

export function fleetCamera(robots, controls) {
  const camera = new THREE.PerspectiveCamera(54, 1, 0.12, 430);
  const offset = new THREE.Vector3(), target = new THREE.Vector3();
  const exit = document.querySelector('#exit-fleet');
  const next = document.querySelector('#next-shot');
  let seconds = 0;
  next.onclick = () => { seconds = (Math.floor(seconds / shotDuration) + 1) * shotDuration; };
  let mode = null, first = false, subject = null;
  function close() {
    if (!mode) return;
    mode = null;
    subject = null;
    controls.enabled = true;
    exit.hidden = next.hidden = true;
    document.body.classList.remove('touring');
  }
  exit.onclick = close;
  for (const button of document.querySelectorAll('[data-camera]')) {
    button.onclick = () => {
      mode = button.dataset.camera;
      if (mode === 'Passenger') subject = robots.railway.shuttles[Number(button.dataset.craft)];
      if (mode === 'Freight') subject = robots.railway.freight[Number(button.dataset.line)];
      if (mode === 'Rail') subject = robots.railway.trains[Number(button.dataset.line)];
      seconds = 0;
      camera.fov = 54;
      camera.updateProjectionMatrix();
      next.hidden = mode !== 'Tour';
      document.body.classList.toggle('touring', mode === 'Tour');
      first = true;
      document.querySelector('#simulation').open = false;
      document.querySelector('#economy').open = false;
      controls.enabled = false;
      exit.hidden = false;
    };
  }
  function update(dt) {
    if (!mode) return;
    const aspect = window.innerWidth / window.innerHeight;
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    if (mode === 'Tour') {
      exit.textContent = frameTour(camera, seconds) + '   ×';
      seconds += Math.min(0.25, dt);
      return;
    }
    if (mode === 'Rail') {
      if (!subject?.node.visible) return close();
      const pos = subject.node.position;
      camera.position.set(pos.x + 7, pos.y + 5.2, pos.z - 8);
      camera.lookAt(pos.x - 2.8, pos.y + 1.2, pos.z);
      exit.textContent = subject.kind + ' · ' + subject.state + '   ×';
      return;
    }
    const fleet = robots.traffic;
    const expedition = mode === 'Expedition';
    const passenger = mode === 'Passenger';
    const regionalFlight = mode === 'Freight' || passenger;
    if (regionalFlight && !subject?.node.visible) return close();
    const air = mode === 'Drone' || expedition || regionalFlight;
    const aircraft = regionalFlight ? subject : expedition ? robots.expedition.drone : fleet.drone;
    // Stay with the same taxi when another passenger boards across town.
    if (first || (air ? subject !== aircraft : !fleet.cars.includes(subject))) {
      subject = air ? aircraft : fleet.cars.find(c => c.kind === mode && c.rider) ??
        fleet.cars.find(c => c.kind === mode);
      first = true;
    }
    const position = subject.node.position;
    const direction = subject.forward;
    offset.set(direction.z, 0, -direction.x).multiplyScalar(passenger ? 12 : air ? 6 : 2.7);
    offset.addScaledVector(direction, passenger ? -6 : air ? -12 : -8);
    const docked = passenger ? subject.docked : 0;
    offset.y = passenger ? 4 + docked * 2 : air ? 7.5 : 5.7;
    const alpha = first ? 1 : 1 - Math.exp(-5 * Math.min(dt, 0.25));
    camera.position.lerp(offset.add(position), alpha);
    target.copy(position).addScaledVector(direction, air ? 2 - docked * 4.5 : 2.1);
    target.y += air ? -1.5 + docked * 1.6 : 0.55;
    camera.lookAt(target);
    const info = passenger ? 'Passenger shuttle' : regionalFlight ? 'Local freight' : subject.rider?.entity.name ?? (expedition ? 'West range' : air ? 'Air link' : Math.round(subject.battery) + '%');
    exit.textContent = subject.kind + ' · ' + subject.state + ' · ' + info + '   ×';
    first = false;
  }
  return { camera, close, update, get active() { return mode !== null; } };
}
