import * as THREE from 'three';
import { MAT } from '../materials/palette.js';
import { rigRobot } from './robotRig.js';

export const MIN_ROBOT_SCALE = 0.8;
export const MAX_ROBOT_SCALE = 1.4;
export const ACCENTS = ['cyan', 'teal', 'leaf', 'orange', 'solar', 'cyanSoft'];

export const ROBOT_TYPES = [
  {
    type: 'unit',
    name: 'SERVICE UNIT',
    accent: 'cyan',
    meta: 'HEIGHT 1.9 · SHOULDER PODS',
    description: 'The standard walker: visor head, backpack and a slim antenna.',
  },
  {
    type: 'hauler',
    name: 'CARGO HAULER',
    accent: 'orange',
    meta: 'HEIGHT 1.6 · TRACKED BASE',
    description: 'Low wide chassis that carries a lidded cargo box on its back.',
  },
  {
    type: 'sentinel',
    name: 'LOOKOUT SENTINEL',
    accent: 'teal',
    meta: 'HEIGHT 2.5 · MAST SCANNER',
    description: 'Tall narrow frame with a mast head that watches over the room.',
  },
];

export const ROBOT_TYPE_KEYS = ROBOT_TYPES.map((t) => t.type);

export function typeForRobot(type) {
  return ROBOT_TYPES.find((t) => t.type === type) ?? ROBOT_TYPES[0];
}

export function clampRobotScale(scale) {
  const value = Number(scale);
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_ROBOT_SCALE, Math.max(MIN_ROBOT_SCALE, Math.round(value * 100) / 100));
}

export function robotMeshFor(type, accent, scale = 1) {
  const spec = typeForRobot(type);
  const mat = MAT[accent] ?? MAT[spec.accent];
  const g = new THREE.Group();
  rigRobot(g, spec.type, mat);
  const size = clampRobotScale(scale);
  if (size !== 1) g.scale.setScalar(size);
  return g;
}
