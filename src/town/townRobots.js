import { createRailway } from './railway.js';
import { createExpedition } from './expedition.js';
import { createTraffic } from './traffic.js';
import { animateRobot } from '../interior/robotRig.js';
import { createOperations } from './operations.js';
import { createPhysics, STEP } from './physics.js';
import * as THREE from 'three';
import { BUILDINGS, CHARGING_PADS, computeTrees, inBlock } from '../data/layout.js';
import { MAT, unitBox } from '../materials/palette.js';
import { disposeGroup } from './dispose.js';
import { occupiedRects } from './plots.js';
import { clampRobotScale, robotMeshFor, typeForRobot } from '../interior/robotTypes.js';
import { createAvoidance, inflateRects } from '../helpers/avoidance.js';
import { outlineFor } from '../helpers/outline.js';

const SPEED = 2.4;
const RADIUS = 0.5;
const ARRIVE = 0.18;
const WAIT_RANGE = [0.5, 1.6];
const MIN_TARGET_DIST = 6; // streets are big; short hops look like jitter
const MAX_TOWN_ROBOTS = 160;
const BOUND_INSET = 2;
const CELL = 4;

const HEADING_RESPONSE = 7;
const HEADING_DEADBAND = 0.25;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TYPE_HEIGHT = { unit: 1.9, hauler: 1.6, sentinel: 2.5 };

// Buildings get a wider apron than trees: the grass pad already stands 0.35 off
// the footprint, and a bot walking through that hedge reads as a clip.
const BUILDING_PAD = 0.75;
const TREE_PAD = 0.3;
const PAD_OBSTACLE = 3.2;
const PAD_PAD = 0.5;
const SEED_CLEARANCE = 1.85; // 0.35 grass-pad apron + 1.5 of walking room
const BUILDING_STAY_RANGE = [15, 30];
const BUILDING_VISIT_INTERVAL = [4, 12];
const PLAN_LENGTH = 3;

const round2 = (v) => Math.round(v * 100) / 100;
const asRect = (b) => ({
  x: (b.minX + b.maxX) / 2,
  z: (b.minZ + b.maxZ) / 2,
  w: b.maxX - b.minX,
  d: b.maxZ - b.minZ,
});

function surfaceY(grid, x, z) {
  if (inBlock(grid, x, z)) return grid.slabTop;
  const hw = grid.roadWidth / 2;
  const onX = grid.linesX.some((lx) => Math.abs(x - lx) <= hw);
  const onZ = grid.linesZ.some((lz) => Math.abs(z - lz) <= hw);
  if (onX && onZ) return 0.12;
  if (onZ) return 0.09;
  if (onX) return 0.06;
  return 0;
}

function buildingSites(state) {
  const sites = new Map();
  for (const b of BUILDINGS) sites.set(b.id, { x: b.x, z: b.z, footprint: b.footprint });
  for (const p of state.placements) {
    // A custom robot's buildingId is its library entry's id, not the placement id.
    if (!sites.has(p.libraryId)) sites.set(p.libraryId, { x: p.x, z: p.z, footprint: p.footprint });
  }
  return sites;
}

function seedSpot(site, index) {
  if (!site) return { x: 0, z: 0 };
  const angle = GOLDEN_ANGLE * index;
  const rad = Math.max(site.footprint[0], site.footprint[1]) / 2 + SEED_CLEARANCE;
  return { x: site.x + Math.cos(angle) * rad, z: site.z + Math.sin(angle) * rad };
}

// Every stored robot walks the streets too. The interior and the town are two
// scenes that never render at once, so the same entity can be drawn in room-local
// coordinates indoors and in global coordinates out here with no zone bookkeeping.
// World snapshots store outdoor positions separately from room-local coordinates.
export function createTownRobots({ townStore, parent, buildings, getGrid, getHour = () => 10, getCloud, onBuildingTransition = null }) {
  const root = new THREE.Group();
  root.name = 'town-robots';
  parent.add(root);

  const expedition = createExpedition(townStore, root);
  const railway = createRailway(townStore, root);
  const bots = new Map();
  const operations = createOperations(bots, buildings, getHour, townStore.economy, getCloud);
  const proxies = [];
  const inside = new Map();
  const outlineOffset = new THREE.Vector3();
  let world = null;
  const savedPositions = new Map(townStore.getState().world.crew.map(b => [b.id, b]));
  let physics, traffic;
  const projected = new THREE.Vector3();
  let elapsed = 0;
  let grid = getGrid();
  let outline = null;
  let selectedId = null;
  let warnedCap = false;

  function clearSelect() {
    if (outline) disposeGroup(outline);
    outline = null;
    selectedId = null;
  }

  function rebuild() {
    for (const bot of bots.values()) {
      if (bot.task?.kind === 'delivery') operations.returnCargo();
    }
    traffic?.dispose();
    physics?.dispose();
    clearSelect();
    inside.clear();
    for (const bot of bots.values()) disposeGroup(bot.node);
    bots.clear();
    proxies.length = 0;
    const rnd = Math.random;

    grid = getGrid();
    const state = townStore.getState();
    const bounds = grid.bounds;
    const occupied = occupiedRects(state.placements);
    const obstacles = [
      ...inflateRects(occupied, BUILDING_PAD),
      ...inflateRects(computeTrees(grid, occupied).map(([x, z, s]) => ({ x, z, w: s, d: s })), TREE_PAD),
      ...inflateRects(CHARGING_PADS.map(([x, z]) => ({ x, z, w: PAD_OBSTACLE, d: PAD_OBSTACLE })), PAD_PAD),
    ].map(asRect);

    world = createAvoidance({
      bounds: {
        minX: bounds.minX + BOUND_INSET,
        maxX: bounds.maxX - BOUND_INSET,
        minZ: bounds.minZ + BOUND_INSET,
        maxZ: bounds.maxZ - BOUND_INSET,
      },
      obstacles,
      pad: 0, // already inflated per source above
      cellSize: CELL,
      speed: SPEED,
      radius: RADIUS,
      arrive: ARRIVE,
      minTargetDist: MIN_TARGET_DIST,
    });

    const sites = buildingSites(state);
    const doors = [];
    for (const building of buildings?.children ?? []) {
      if (!building.userData.isBuilding || !building.userData.id) continue;
      let door = null;
      building.traverse((node) => {
        if (!door && node.userData.isDoor) door = node;
      });
      if (!door) continue;
      const site = sites.get(building.userData.id);
      if (!site) continue;
      const halfX = site.footprint[0] / 2;
      const halfZ = site.footprint[1] / 2;
      const localX = door.position.x;
      const localZ = door.position.z;
      const onXFace = halfX - Math.abs(localX) <= halfZ - Math.abs(localZ);
      const approach = onXFace
        ? { x: site.x + (Math.sign(localX) || 1) * (halfX + BUILDING_PAD + RADIUS + 0.2), z: site.z + localZ }
        : { x: site.x + localX, z: site.z + (Math.sign(localZ) || 1) * (halfZ + BUILDING_PAD + RADIUS + 0.2) };
      doors.push({ buildingId: building.userData.id, ...approach });
    }
    const buildingNames = new Map(
      (buildings?.children ?? [])
        .filter((building) => building.userData.isBuilding && building.userData.id)
        .map((building) => [building.userData.id, building.userData.name ?? building.userData.id])
    );
    const nameFor = (buildingId) => buildingNames.get(buildingId) ?? buildingId;
    const roster = townStore.allRobots();
    if (roster.length > MAX_TOWN_ROBOTS && !warnedCap) {
      warnedCap = true;
      console.warn(`robot-town: ${roster.length} robots in the town, only the first ${MAX_TOWN_ROBOTS} walk outside`);
    }
    const perBuilding = new Map();
    for (const entity of roster.slice(0, MAX_TOWN_ROBOTS)) {
      const index = perBuilding.get(entity.buildingId) ?? 0;
      perBuilding.set(entity.buildingId, index + 1);
      const r = RADIUS * clampRobotScale(entity.scale);
      const spot = seedSpot(sites.get(entity.buildingId), index);
      // Derived, not stored: nudging a blocked seed costs nothing and keeps an
      // idle bot from standing inside a wall it is forbidden to move out of.
      const home = world.isFree(spot.x, spot.z, r) ? spot : world.sampleTarget(spot, { minDist: 0, tries: 32, r });
      const saved = savedPositions.get(entity.id);
      const start = saved && saved.x !== null && saved.z !== null && world.isFree(saved.x, saved.z, r) ? saved : home;
      const agent = world.addAgent({
        id: entity.id,
        x: start.x,
        z: start.z,
        r,
        // Town robots all use the street cycle; room-level wander settings do
        // not prevent a unit from visiting a building entrance.
        wander: true,
        home,
      });

      const node = robotMeshFor(entity.type, entity.accent, entity.scale);
      node.userData.isRobot = true;
      node.userData.robotId = entity.id;
      node.userData.name = entity.name;
      // Enable moving shadows only near a close camera.
      node.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;
        o.receiveShadow = false;
      });
      const height = (TYPE_HEIGHT[typeForRobot(entity.type).type] ?? 1.9) * clampRobotScale(entity.scale);
      const proxy = new THREE.Mesh(unitBox, MAT.dark);
      proxy.scale.set(0.9, height, 0.9);
      proxy.position.y = height / 2;
      proxy.visible = false;
      proxy.userData = { isRobot: true, robotId: entity.id, name: entity.name };
      node.add(proxy);
      node.position.set(agent.x, surfaceY(grid, agent.x, agent.z), agent.z);
      root.add(node);
      proxies.push(proxy);
      const bot = {
        height,
        node,
        agent,
        entity,
        home,
        phase: 'street',
        insideFor: 0,
        visitIn: BUILDING_VISIT_INTERVAL[0] + rnd() * (BUILDING_VISIT_INTERVAL[1] - BUILDING_VISIT_INTERVAL[0]),
        random: rnd,
        doors,
        history: [],
        plan: [],
        nameFor,
      };
      bots.set(entity.id, bot);
      bot.plan = Array.from({ length: PLAN_LENGTH }, () => doors[Math.floor(rnd() * doors.length)]).filter(Boolean);
    }
    savedPositions.clear();
    operations.rebuild(world);
    physics = createPhysics(root, grid, obstacles, bots, surfaceY);
    traffic = createTraffic(root, grid, bots, world, operations, physics);
    root.updateMatrixWorld(true);
  }

  function select(id) {
    const bot = id ? bots.get(id) : null;
    clearSelect();
    if (!bot) return null;
    selectedId = id;
    bot.node.updateWorldMatrix(true, true);
    outline = outlineFor(bot.node);
    outlineOffset.copy(outline.position).sub(bot.node.position);
    root.add(outline);
    return selectedId;
  }

  function pickRobot(raycaster) {
    if (!proxies.length) return null;
    // Non-recursive: one box test per robot instead of every mesh in every model.
    const hit = raycaster.intersectObjects(proxies, false).find(h => h.object.parent.visible);
    if (!hit) return null;
    return { kind: 'robot', id: hit.object.userData.robotId, name: hit.object.userData.name, node: hit.object.parent };
  }

  function update(dt) {
    if (!world || !Number.isFinite(dt)) return;
    elapsed += Math.min(0.15, dt);
    while (elapsed >= STEP) {
      tick(STEP);
      elapsed -= STEP;
    }
    expedition.update(Math.min(dt, 0.15));
    railway.update(Math.min(dt, 0.15));
    for (const bot of bots.values()) {
      if (bot.node.visible) animateRobot(bot.node, Math.min(dt, 0.15), bot.agent,
        bot.task?.arrived ? bot.task.kind : '', bot.task?.kind === 'delivery');
    }
    root.updateMatrixWorld(true);
  }

  function tick(step) {
    expedition.tick(step);
    railway.tick(step);
    operations.tick(step);
    traffic.step(step);
    for (const bot of bots.values()) {
      if (bot.node.visible && bot.phase === 'street' && bot.agent.wander) {
        bot.visitIn -= step;
        if (bot.visitIn <= 0) {
          if (!bot.doors.length) {
            bot.visitIn = BUILDING_VISIT_INTERVAL[0] + bot.random() * (BUILDING_VISIT_INTERVAL[1] - BUILDING_VISIT_INTERVAL[0]);
            continue;
          }
          const door = operations.visit(bot);
          bot.plan = [door, ...Array.from({ length: PLAN_LENGTH - 1 }, () => bot.doors[Math.floor(bot.random() * bot.doors.length)])];
          bot.agent.door = door;
          bot.phase = 'to-building';
          bot.agent.target = { x: door.x, z: door.z };
          bot.agent.wait = 0;
        }
      }
      if (!bot.node.visible) {
        bot.insideFor -= step;
        // Keep the agent parked while its robot is inside the building.
        bot.agent.wait = 1;
      }
    }
    world.step(step, { waitRange: WAIT_RANGE });
    for (const bot of bots.values()) {
      const { node, agent } = bot;
      if (bot.phase === 'riding') continue;
      if (!node.visible && bot.insideFor <= 0) {
        const buildingId = agent.door?.buildingId;
        if (buildingId) inside.get(buildingId)?.delete(bot.entity.id);
        if (buildingId) {
          bot.history.unshift({ buildingId, name: bot.nameFor(buildingId) });
          bot.history = bot.history.slice(0, 5);
          bot.plan = bot.plan.filter((entry) => entry?.buildingId !== buildingId);
        }
        node.visible = true;
        bot.phase = 'street';
        bot.agent.wait = 0;
        bot.visitIn = BUILDING_VISIT_INTERVAL[0] + bot.random() * (BUILDING_VISIT_INTERVAL[1] - BUILDING_VISIT_INTERVAL[0]);
        bot.agent.target = world.sampleTarget(bot.agent, { minDist: MIN_TARGET_DIST, r: bot.agent.r });
        if (outline && selectedId === bot.entity.id) outline.visible = true;
        onBuildingTransition?.({ id: bot.entity.id, buildingId, direction: 'exit' });
      }
      if (node.visible && bot.phase === 'to-building' && agent.justArrived) {
        bot.phase = 'inside';
        bot.insideFor = BUILDING_STAY_RANGE[0] + bot.random() * (BUILDING_STAY_RANGE[1] - BUILDING_STAY_RANGE[0]);
        const buildingId = agent.door?.buildingId;
        if (buildingId) {
          const occupants = inside.get(buildingId) ?? new Set();
          occupants.add(bot.entity.id);
          inside.set(buildingId, occupants);
        }
        node.visible = false;
        if (outline && selectedId === bot.entity.id) outline.visible = false;
        onBuildingTransition?.({ id: bot.entity.id, buildingId, direction: 'enter' });
      }
      if (agent.moving && Math.hypot(agent.vx, agent.vz) > HEADING_DEADBAND) {
        const target = Math.atan2(agent.vx, agent.vz);
        let delta = target - node.rotation.y;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta));
        node.rotation.y += delta * (1 - Math.exp(-HEADING_RESPONSE * step));
      }
    }
    physics.step();
    if (outline && selectedId) {
      const bot = bots.get(selectedId);
      if (bot) {
        outline.visible = bot.node.visible;
        outline.position.copy(bot.node.position).add(outlineOffset);
      }
    }
  }

  // 'object' commits fire on every interior drag, so they are deliberately not
  // a rebuild trigger; the town does not depend on room furniture.
  townStore.subscribe((state, reason) => {
    if (reason === 'expand' || reason === 'building' || reason === 'placement' || reason === 'robot' || reason === 'space') {
      rebuild();
    }
  });

  rebuild();

  return {
    root,
    expedition,
    railway,
    operations,
    get traffic() { return traffic; },
    update,
    rebuild,
    select,
    clearSelect,
    pickRobot,
    pickStreet: ray => physics.pick(ray) ?? pickRobot(ray),
    kick: hit => physics.kick(hit),
    clearBalls: () => physics.clear(),
    dropBall() {
      // Drop just ahead of the selected robot or the nearest moving unit.
      const visible = [...bots.values()].filter(b => b.node.visible);
      visible.sort((a, b) => a.node.position.lengthSq() - b.node.position.lengthSq());
      const bot = visible.find(b => b.entity.id === selectedId) ?? visible.find(b => b.agent.moving) ?? visible[0];
      if (bot) {
        for (let i = 0; i < 8; i++) {
          const angle = bot.node.rotation.y + i * Math.PI / 4;
          const x = bot.agent.x + 2.5 * Math.sin(angle);
          const z = bot.agent.z + 2.5 * Math.cos(angle);
          if (world.isFree(x, z, 0.8)) return physics.drop(x, z);
        }
      }
      return physics.drop(grid.linesX[1], grid.linesZ[1]);
    },
    proxies: () => proxies,
    selectedId: () => selectedId,
    updateShadows(camera, quality) {
      const close = camera.isPerspectiveCamera || camera.zoom > 2;
      const range = quality === 'High' ? 30 : 16;
      if (close && camera.isOrthographicCamera) camera.updateMatrixWorld();
      for (const { node } of bots.values()) {
        let cast = close && quality !== 'Eco' && node.visible;
        if (cast && camera.isPerspectiveCamera) cast = node.position.distanceToSquared(camera.position) < range * range;
        if (cast && camera.isOrthographicCamera) {
          projected.copy(node.position).project(camera);
          cast = Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2;
        }
        if (Boolean(node.userData.casts) === cast) continue;
        node.userData.casts = cast;
        node.traverse(m => { if (m.isMesh && !m.userData.isRobot) m.castShadow = cast; });
      }
    },
    nodeFor: (id) => bots.get(id)?.node ?? null,
    count: () => bots.size,
    positions() {
      return [...bots.values()].map((b) => [round2(b.agent.x), round2(b.agent.z)]);
    },
    targets() {
      return [...bots.values()].map((b) => [round2(b.agent.target.x), round2(b.agent.target.z)]);
    },
    insideRobotIds(buildingId) {
      return new Set(inside.get(buildingId) ?? []);
    },
    visitPlan(id) {
      const bot = bots.get(id);
      if (!bot) return null;
      const current = bot.agent.door?.buildingId
        ? { buildingId: bot.agent.door.buildingId, name: bot.nameFor(bot.agent.door.buildingId) }
        : null;
      return {
        phase: bot.phase,
        current,
        history: bot.history.map((entry) => ({ ...entry })),
        upcoming: bot.plan.map((entry) => ({ buildingId: entry.buildingId, name: bot.nameFor(entry.buildingId) })),
      };
    },
    obstacles() {
      return world ? world.obstacles.list().map((b) => ({ ...b })) : [];
    },
    stats() {
      return {
        robots: bots.size,
        obstacles: world ? world.obstacles.count() : 0,
        selected: selectedId,
        bounds: world ? { ...world.bounds() } : null,
        radius: RADIUS,
        cap: MAX_TOWN_ROBOTS,
      };
    },
    dispose() {
      disposeGroup(expedition.root);
      disposeGroup(railway.root);
      traffic.dispose();
      physics.dispose();
      clearSelect();
      for (const bot of bots.values()) disposeGroup(bot.node);
      bots.clear();
      proxies.length = 0;
      world = null;
    },
  };
}
