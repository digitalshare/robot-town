import * as THREE from 'three';

// Each rail pairs a dolly path with an independently moving point of interest.
const shots = [
  ['Northern ridge', 55, [-31, 12, -49], [-16, 17, -41], [-6, 15, -78], [8, 15, -78]],
  ['Main avenue', 56, [15, 2.6, 39], [16, 3.5, 19], [16, 4.4, -9], [17, 4, -25]],
  ['Assembly district', 44, [43, 13, 16], [19, 9, 14], [31, 4, -4], [31, 3, -5]],
  ['Data core', 47, [-15, 9, 16], [-16, 14, -8], [0, 5, 0], [0, 4, 0]],
  ['Sector panorama', 50, [-38, 29, 53], [25, 57, 78], [0, 2, -10], [0, 0, -5]],
].map(([name, fov, ...points]) => ({ name, fov, path: points.map(p => new THREE.Vector3(...p)) }));

export const shotDuration = 8;
export const tourDuration = shots.length * shotDuration;
const aim = new THREE.Vector3();
export function frameTour(camera, seconds) {
  const index = Math.floor(seconds / shotDuration) % shots.length;
  const shot = shots[index];
  const t = seconds % shotDuration / shotDuration;
  const [a, b, c, d] = shot.path;
  const progress = t * (0.7 + 0.3 * t * (3 - 2 * t));
  camera.position.lerpVectors(a, b, progress);
  camera.lookAt(aim.lerpVectors(c, d, progress));
  camera.fov = shot.fov + 2 - 4 * progress;
  camera.updateProjectionMatrix();
  return (index + 1) + '/' + shots.length + ' · ' + shot.name;
}
