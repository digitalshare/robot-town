import { createCouncil } from './council.js';
import { ambition, createSociety, creditGoal } from './society.js';
import { createEconomy, economyState } from './economy.js';
import { createRoutes } from './routes.js';
import { chatWithRobot } from '../ai/robotAgent.js';

// Street-side approaches, outside the padded building and charger footprints.
const pickup = { x: 24, z: 5 };
const delivery = { x: 5, z: 43 };
const workshop = { x: 35, z: 15 };
const survey = [{ x: -6, z: -20 }, { x: 4, z: -20 }];
const repair = [{ x: 20, z: -4 }, { x: 27, z: 5 }];
const chargers = [{ x: 14, z: -11 }, { x: -14, z: 11 }, { x: 24, z: 15 }, { x: -24, z: -17 }];
const duties = { unit: 'Technician', hauler: 'Courier', sentinel: 'Scout' };
const labels = { survey: 'Survey power grid', pickup: 'Collect cargo', delivery: 'Deliver to warehouse', repair: 'Repair assembly line',
  service: 'Maintenance', charge: 'Recharge', patrol: 'Inspect sector' };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function profile(entity) {
  let seed = 0;
  for (const c of entity.id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  return {
    goal: ambition(entity.type),
    trait: ['Methodical', 'Curious', 'Bold'][seed % 3],
    role: duties[entity.type] ?? 'Technician',
    energy: 30 + seed % 71, wear: (seed >>> 8) % 65,
    shift: (seed >>> 9) % 3, memory: [], jobs: 0,
  };
}

function note(bot, event) {
  bot.profile.memory.unshift(event);
  bot.profile.memory.length = Math.min(5, bot.profile.memory.length);
}

function assign(bot, kind, destination) {
  bot.phase = 'working';
  bot.task = { kind, destination, remaining: 0, age: 0, arrived: false, check: 0 };
  bot.agent.door = null;
  bot.agent.wait = 0;
}

function release(bot, message, success = true) {
  note(bot, message);
  if (success) bot.profile.jobs++;
  bot.phase = 'street';
  bot.task = null;
  bot.agent.wait = 0;
  bot.visitIn = 4;
}

export function createOperations(bots, buildings, getHour, economy, getCloud = () => 0) {
  if (!economy) {
    const town = { economy: economyState(), placements: [] };
    economy = createEconomy(() => town, () => {});
  }
  const society = createSociety(bots);
  const council = createCouncil(bots, society, economy);
  const repairDuration = () => council.state.policy === 'repair' ? 4 : 5;
  let surveyTime = 0;
  const factory = buildings?.children.find(b => b.userData.id === 'manufacturing');
  const depot = buildings?.children.find(b => b.userData.id === 'warehouse');
  let route;
  let time = 0, inTransit = 0, unload = economy.balance().delivered;
  const stock = () => economy.balance().crates - inTransit;
  function receiveShipment(source) {
    if (!inTransit || !economy.receive(source)) return;
    inTransit--;
    radio = source + ' · Warehouse received shipment ' + economy.balance().delivered;
  }
  let fault = false, running = 0, fixes = 0, dispatchIn = 0, repairTime = 0;
  let radio = 'Assembly line online';
  const people = new Map();
  const shift = () => Math.floor(getHour() / 8);
  const onDuty = bot => bot.profile.shift === shift();

  function rebuild(world) {
    route = createRoutes(world);
    society.prune();
    surveyTime = 0;
    for (const bot of bots.values()) {
      bot.profile = people.get(bot.entity.id) ?? profile(bot.entity);
      people.set(bot.entity.id, bot.profile);
    }
    for (const id of people.keys()) if (!bots.has(id)) people.delete(id);
    repairTime = 0;
    council.tick(0, fault);
  }

  function dispatch() {
    const crew = [...bots.values()];
    const occupied = new Set(crew.map(b => b.task?.destination));
    const idle = crew.filter(b => b.node.visible && !b.task && b.phase !== 'boarding');
    for (const bot of idle) {
      if (!fault && bot.profile.preference === 'repair') bot.profile.preference = null;
    }
    function recruit(target, type, kind) {
      if (occupied.has(target)) return;
      const teammate = kind === 'pickup' ? null : crew.find(b => b.task?.kind === kind);
      const score = b => distance(b.agent, target) + (b.entity.type === type ? 0 : 14) +
        (onDuty(b) ? 0 : 8) - (b.profile.goal.kind === kind ? 10 : 0) -
        (teammate ? society.affinity(teammate.entity.id, b.entity.id) : 0) - (b.profile.preference === kind ? 40 : 0);
      const chosen = idle.filter(b => !b.task && b.profile.energy > 30 && b.profile.wear < 75 &&
        (!b.profile.preference || b.profile.preference === kind))
        .sort((a, b) => score(a) - score(b))[0];
      if (!chosen) return;
      chosen.profile.preference = null;
      assign(chosen, kind, target);
      radio = chosen.entity.name + ' · ' + labels[kind];
    }
    if (fault) {
      // A small roster must always be able to abandon a survey for emergency work.
      if (idle.filter(b => b.profile.energy > 30 && b.profile.wear < 75 && !b.profile.preference).length < 2) {
        for (const bot of crew) {
          if (bot.task?.kind !== 'survey') continue;
          release(bot, 'Survey paused for repairs', false);
          idle.push(bot);
        }
      }
      for (const point of repair) recruit(point, 'unit', 'repair');
      const pair = crew.filter(b => b.task?.kind === 'repair');
      if (pair.length === 2 && pair.some(b => !b.task.paired)) {
        for (const b of pair) {
          b.task.paired = true;
          note(b, 'Repair request acknowledged by ' + pair.find(other => other !== b).entity.name);
        }
      }
    }
    if (stock() > 0 && !occupied.has(delivery)) recruit(pickup, 'hauler', 'pickup');
    for (const bot of idle.sort((a, b) => a.profile.energy - b.profile.energy)) {
      if (bot.task) continue;
      const p = bot.profile;
      if (p.energy < (p.trait === 'Methodical' ? 30 : 18) || p.preference === 'charge') {
        const port = chargers.filter(c => !occupied.has(c)).sort((a, b) => distance(bot.agent, a) - distance(bot.agent, b))[0];
        if (!port) continue;
        occupied.add(port);
        assign(bot, 'charge', port);
      } else if ((p.wear >= 75 || p.preference === 'service') && !occupied.has(workshop)) {
        occupied.add(workshop);
        assign(bot, 'service', workshop);
      } else continue;
      p.preference = null;
    }
    if (!fault && society.state.cooldown <= 0) {
      const available = idle.filter(b => !b.task && !b.profile.preference && b.profile.energy > 30 && b.profile.wear < 75);
      const needed = survey.filter(point => !occupied.has(point));
      if (available.length >= needed.length) {
        for (const point of needed) recruit(point, 'sentinel', 'survey');
      }
    }
  }

  function work(bot, dt) {
    const { task, agent, profile: p } = bot;
    task.age += dt;
    if (task.age > (task.kind === 'repair' ? 48 : 95)) {
      if (task.kind === 'delivery') inTransit--;
      release(bot, 'Route blocked · job returned to dispatch', false);
      return;
    }
    task.check -= dt;
    if (!task.arrived && task.check <= 0) {
      task.check = 0.22;
      if (distance(agent, task.destination) < 1.12) {
        task.arrived = true;
        task.remaining = task.kind === 'service' ? 5 : 1.4;
      } else {
        const waypoint = route(agent, task.destination);
        if (waypoint) {
          agent.target = waypoint;
          agent.wait = 0;
        }
      }
    }
    if (!task.arrived) return;
    if (distance(agent, task.destination) > 1.6) {
      task.arrived = false;
      return;
    }
    agent.wait = 0.5;
    bot.node.rotation.y = Math.PI;
    if (task.kind === 'survey') {
      bot.node.rotation.y = Math.atan2(-agent.x, -20 - agent.z);
      return;
    }
    if (task.kind === 'repair') {
      bot.node.rotation.y = Math.atan2(31 - agent.x, -4 - agent.z);
      return;
    }
    if (task.kind === 'charge') {
      p.energy += economy.charge(Math.min(100 - p.energy, 13 * dt), 0.04);
      if (p.energy === 100) release(bot, 'Battery restored');
      return;
    }
    task.remaining -= dt;
    if (task.remaining > 0) return;
    if (task.kind === 'service') {
      p.wear = 0;
      release(bot, 'Actuators calibrated');
    } else if (task.kind === 'pickup') {
      inTransit++;
      note(bot, 'Cargo secured at manufacturing');
      assign(bot, 'delivery', delivery);
    } else if (task.kind === 'delivery') {
      creditGoal(bot, 'pickup');
      release(bot, 'Delivered shipment ' + (economy.balance().delivered + 1));
      receiveShipment(bot.entity.name);
    }
  }

  function advanceProduction(dt, cloud, autosave) {
    economy.tick(dt, getHour(), cloud, autosave);
    const state = economy.balance();
    if (!fault && stock() < 3 && !economy.shortage()) {
      state.progress += dt / (autosave && council.state.policy === 'pickup' ? 10 : 12);
      running += dt;
      if (state.progress >= 1 - 1e-10 && economy.produce()) state.progress = Math.max(0, state.progress - 1);
      if (running >= 26) triggerFault();
    }
  }

  function tick(dt) {
    time += dt;
    council.tick(dt, fault);
    advanceProduction(dt, getCloud(), true);
    const state = economy.balance();
    society.state.cooldown = Math.max(0, society.state.cooldown - dt);
    dispatchIn -= dt;
    if (dispatchIn <= 0) {
      dispatchIn = 0.5;
      dispatch();
    }
    const responders = [], surveyors = [];
    for (const bot of bots.values()) {
      const p = bot.profile;
      if (bot.agent.moving && bot.node.visible) {
        p.energy = Math.max(0, p.energy - dt * (bot.task?.kind === 'delivery' ? 0.39 : 0.24));
        p.wear = Math.min(100, p.wear + dt * 0.19);
      }
      // Reserve mode keeps the robot parked until a charger is available.
      if (!bot.task && bot.node.visible && p.energy <= 5) bot.agent.wait = 0.5;
      if (bot.task) work(bot, dt);
      if (bot.task?.kind === 'survey' && bot.task.arrived) surveyors.push(bot);
      if (bot.task?.kind === 'repair' && bot.task.arrived) responders.push(bot);
    }
    surveyTime = surveyors.length === 2 ? surveyTime + dt : 0;
    if (surveyTime >= 4) {
      society.complete(surveyors, 'survey');
      if (council.state.policy === 'survey') society.state.cooldown = 25;
      radio = society.state.last;
      for (const bot of surveyors) release(bot, 'Grid surveyed with ' + surveyors.find(b => b !== bot).entity.name);
      surveyTime = 0;
    }
    repairTime = responders.length === 2 ? repairTime + dt : 0;
    if (repairTime >= repairDuration()) {
      society.complete(responders, 'repair');
      for (const bot of responders) release(bot, 'Joint repair completed');
      radio = 'Repair complete · production resumed';
      fixes++;
      running = repairTime = 0;
      fault = false;
    }
    unload = Math.min(state.delivered, unload + dt / 3);
    factory?.runLine?.(state.progress, fault, time);
    depot?.unload?.(unload);
  }

  function triggerFault() {
    fault = true;
    radio = 'Line offline · requesting two technicians';
    dispatchIn = 0;
  }

  function visit(bot) {
    const p = bot.profile;
    if (p.preference === 'patrol') {
      p.preference = null;
      return bot.doors.reduce((best, door) => distance(bot.agent, door) > distance(bot.agent, best) ? door : best);
    }
    const preferred = !onDuty(bot) ? 'housing' : p.trait === 'Curious' ? 'labs' : bot.entity.buildingId;
    const door = bot.doors.find(d => d.buildingId === preferred);
    if (door && bot.random() < (p.trait === 'Bold' ? 0.3 : 0.68)) return door;
    return bot.doors[Math.floor(bot.random() * bot.doors.length)];
  }

  function status(id) {
    const b = bots.get(id);
    if (!b) return null;
    const p = b.profile;
    const action = b.phase === 'riding' ? 'In taxi' : b.phase === 'boarding' ? 'Meeting taxi' : b.task ? labels[b.task.kind] : b.node.visible && p.energy <= 5 ? 'Waiting for charger' : b.phase === 'inside' ? 'Visiting ' + b.nameFor(b.agent.door.buildingId)
      : b.phase === 'to-building' ? 'Heading to ' + b.nameFor(b.agent.door.buildingId)
      : onDuty(b) ? 'Patrolling' : 'Off shift';
    return { leader: id === council.leader, goal: { ...p.goal }, partner: society.partner(id), role: p.role, trait: p.trait, energy: Math.round(p.energy), wear: Math.round(p.wear),
      shift: p.shift, action, jobs: p.jobs, memory: [...p.memory], preference: p.preference };
  }

  async function requestGoal(id, signal) {
    const bot = bots.get(id);
    if (!bot) throw new Error('Robot unavailable');
    const options = ['charge', 'service', 'pickup', 'patrol'];
    if (fault) options.push('repair');
    const message = 'Choose one next job using your memories and this shift report. Reply with only one word from ' +
      options.join(', ') + '. Report ' + JSON.stringify(status(id));
    const result = await chatWithRobot({ ...bot.entity, building: bot.nameFor(bot.entity.buildingId) }, message, signal);
    const choice = result.text?.trim().toLowerCase();
    if (!options.includes(choice)) throw new Error('No valid assignment returned');
    if (signal.aborted || bots.get(id) !== bot) throw new Error('Assignment cancelled');
    if (bot.task?.kind === 'survey') release(bot, 'Survey reassigned for requested job', false);
    bot.profile.preference = choice;
    if (choice === 'patrol' && bot.phase === 'street') bot.visitIn = 0;
    dispatchIn = 0;
    note(bot, 'AI requested ' + labels[choice]);
  }

  function worker() {
    const active = [...bots.values()].filter(bot => bot.task);
    const bot = active.find(b => b.task.kind === 'repair') ?? active.find(b => b.task.kind === 'delivery') ?? active[0];
    return bot?.entity.id;
  }

  function snapshot() {
    const crew = [];
    for (const { entity, profile, task, agent, history, phase } of bots.values()) {
      const { energy, wear, memory, jobs, preference } = profile;
      const slots = task?.kind === 'charge' ? chargers : task?.kind === 'survey' ? survey : repair;
      crew.push({ id: entity.id, achievements: profile.goal.achievements, goalProgress: profile.goal.progress, energy, wear, memory: [...memory], jobs, preference,
        x: agent.x, z: agent.z, task: task?.kind, slot: slots.indexOf(task?.destination),
        history: history?.map(h => h.buildingId),
        visit: ['inside', 'to-building'].includes(phase) ? agent.door?.buildingId : null });
    }
    return { crew, wear: running, fault, fixes, council: structuredClone(council.state), society: structuredClone(society.state) };
  }

  function restore(saved) {
    society.restore(saved.society);
    council.restore(saved.council);
    running = saved.wear;
    fixes = saved.fixes;
    if (saved.fault) triggerFault();
    const occupied = new Set();
    for (const entry of saved.crew) {
      const bot = bots.get(entry.id);
      if (!bot || bot.task) continue;
      const { energy, wear, memory, jobs, preference, task, slot } = entry;
      bot.profile.goal = ambition(bot.entity.type, entry.achievements, entry.goalProgress);
      Object.assign(bot.profile, { energy, wear, memory: [...memory], jobs, preference });
      const doors = bot.doors || [];
      bot.history = entry.history.filter(id => doors.some(d => d.buildingId === id))
        .map(buildingId => ({ buildingId, name: bot.nameFor(buildingId) }));
      const destination = { pickup, delivery, survey: survey[slot], service: workshop, charge: chargers[slot],
        repair: fault && repair[slot] }[task];
      if (destination && !occupied.has(destination)) {
        if ((task === 'delivery' || task === 'pickup') && stock() < 1) continue;
        if (task === 'delivery') inTransit++;
        occupied.add(destination);
        assign(bot, task, destination);
      } else {
        const door = doors.find(d => d.buildingId === entry.visit);
        if (!door) continue;
        bot.phase = 'to-building';
        bot.agent.door = door;
        bot.agent.target = { x: door.x, z: door.z };
        bot.agent.wait = 0;
      }
    }
    council.tick(0, fault);
  }

  function community() {
    const team = [...bots.values()].filter(b => b.task?.kind === 'survey');
    return { ...society.state, seconds: surveyTime, team: team.map(b => b.entity.name),
      leader: team[0]?.entity.id };
  }

  function councilReport() {
    const { candidates, ...state } = council.state;
    return { ...state, canFollow: Boolean(bots.get(council.leader)?.node.visible), candidates: candidates.map(c => ({ ...c, name: bots.get(c.id)?.entity.name ?? 'Former resident' })) };
  }

  return { councilReport, society, community, rebuild, tick, visit, status, requestGoal, triggerFault, worker, snapshot, restore, advanceProduction,
    loadShipment() {
      const reserved = [...bots.values()].some(b => b.task?.kind === 'pickup') ? 1 : 0;
      if (stock() <= reserved) return false;
      inTransit++;
      return true;
    },
    receiveShipment,
    chargeVehicle: amount => economy.charge(amount, 0.08),
    serviceLine() {
      if (fault) repairTime = Math.min(repairDuration() - 1, repairTime + 2);
      else running = Math.max(0, running - 4);
      radio = 'Maintenance vehicle · diagnostics complete';
    },
    returnCargo: () => { if (inTransit) inTransit--; },
    report: () => ({ stock: stock(), delivered: economy.balance().delivered, inTransit,
      fixes, fault, radio, progress: economy.balance().progress, shortage: economy.shortage(), repairTime, repairDuration: repairDuration(),
      responders: [...bots.values()].filter(b => b.task?.kind === 'repair').map(b => b.entity.name),
    }) };
}
