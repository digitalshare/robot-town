import * as THREE from 'three';
import { ROAD_SPACING } from '../data/layout.js';

const HALF = ROAD_SPACING / 2;
const TURN = 5;
const lane = 1.44;

// A leg starts and ends at the midpoints of two streets. Its only junction
// is at the centre, even on a multi-block route that passes straight through.
export function circuit(west, north, east, south) {
  const corners = [];
  for (let x = west; x < east; x += ROAD_SPACING) corners.push(new THREE.Vector3(x, 0, north));
  for (let z = north; z < south; z += ROAD_SPACING) corners.push(new THREE.Vector3(east, 0, z));
  for (let x = east; x > west; x -= ROAD_SPACING) corners.push(new THREE.Vector3(x, 0, south));
  for (let z = south; z > north; z -= ROAD_SPACING) corners.push(new THREE.Vector3(west, 0, z));
  return corners.map((centre, i) => {
    const before = corners[(i + corners.length - 1) % corners.length];
    const after = corners[(i + 1) % corners.length];
    const incoming = centre.clone().sub(before).normalize();
    const outgoing = after.clone().sub(centre).normalize();
    const offset = direction => new THREE.Vector3(-direction.z, 0, direction.x).multiplyScalar(lane);
    const a = centre.clone().add(offset(incoming));
    const b = centre.clone().add(offset(outgoing));
    const path = new THREE.CurvePath();
    const entry = a.clone().addScaledVector(incoming, -TURN);
    const exit = b.clone().addScaledVector(outgoing, TURN);
    path.add(new THREE.LineCurve3(a.clone().addScaledVector(incoming, -HALF), entry));
    const bend = incoming.equals(outgoing) ? a : a.clone().add(offset(outgoing));
    path.add(new THREE.QuadraticBezierCurve3(entry, bend, exit));
    path.add(new THREE.LineCurve3(exit, b.clone().addScaledVector(outgoing, HALF)));
    const length = path.getLength();
    return { path, length, centre, horizontal: incoming.x !== 0, key: centre.x + ',' + centre.z };
  });
}

export function green(time, horizontal) {
  const phase = time % 12;
  return horizontal ? phase < 5 : phase >= 6 && phase < 11;
}
