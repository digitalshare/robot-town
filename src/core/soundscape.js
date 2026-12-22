import * as THREE from 'three';

const chords = [
  [38, 57, 61, 64], [33, 52, 59, 61], [35, 54, 57, 62], [31, 50, 57, 59],
];
const hz = note => 440 * 2 ** ((note - 69) / 12);
const factory = new THREE.Vector3(31, 2, -4);
const warehouse = new THREE.Vector3(0, 2, 34);
const turbines = [-38, 0, 38].map(x => new THREE.Vector3(x, 20, -78));
const origin = new THREE.Vector3();

// Keep Web Audio's default listener looking down -Z. Transform sources into
// camera space so a map zoom can listen near its orbit target.
export function listenerPose(camera, target, ear, inverse) {
  camera.getWorldQuaternion(inverse);
  if (camera.isOrthographicCamera) {
    ear.set(0, 0, 7 / camera.zoom).applyQuaternion(inverse).add(target);
  } else camera.getWorldPosition(ear);
  inverse.invert();
}

export function createSoundscape(ctx) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -13;
  limiter.ratio.value = 8;
  limiter.connect(ctx.destination);
  function gain(parent, value = 0) {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(parent);
    return g;
  }
  const master = gain(limiter);
  const town = gain(master), sky = gain(master), music = gain(master);
  const smooth = (param, value, tau = .06) => param.setTargetAtTime(value, ctx.currentTime, tau);
  const level = (bus, value) => smooth(bus.gain, value);
  const ear = new THREE.Vector3(), local = new THREE.Vector3(), inverse = new THREE.Quaternion();

  function spatial(parent, radius) {
    const p = ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = radius;
    p.rolloffFactor = 1.6;
    p.connect(parent);
    return p;
  }
  function move(p, point, snap = false) {
    local.subVectors(point, ear).applyQuaternion(inverse);
    if (snap) p.setPosition(local.x, local.y, local.z);
    else {
      smooth(p.positionX, local.x);
      smooth(p.positionY, local.y);
      smooth(p.positionZ, local.z);
    }
  }

  function tone(parent, type, frequency, start = ctx.currentTime) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.connect(parent);
    osc.start(start);
    return osc;
  }

  function note(parent, frequency, volume, start, attack, duration, type = 'sine', end = frequency) {
    const envelope = gain(parent);
    const osc = tone(envelope, type, frequency, start);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(.00001, start + duration);
    if (end !== frequency) {
      osc.frequency.setValueAtTime(frequency, start);
      osc.frequency.exponentialRampToValueAtTime(end, start + duration);
    }
    osc.stop(start + duration + .01);
  }

  const noise = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = noise.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  function texture(parent, type, frequency, q) {
    const volume = gain(parent);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    filter.connect(volume);
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(filter);
    source.start();
    return { volume, filter };
  }
  const wind = texture(sky, 'lowpass', 330, 1.7);
  const rain = texture(sky, 'bandpass', 3700, .66);
  const roof = texture(sky, 'bandpass', 700, 1.1);

  function motor(radius, pitch) {
    const p = spatial(town, radius);
    const bus = gain(p);
    const base = tone(bus, 'triangle', pitch);
    const harmonic = tone(gain(bus, .24), 'sine', pitch * 2.01);
    return (point, frequency, volume) => {
      move(p, point);
      smooth(base.frequency, frequency);
      smooth(harmonic.frequency, frequency * 2.01);
      level(bus, volume);
    };
  }
  const plant = motor(11, 62), drone = motor(10, 144);
  const explorer = motor(10, 122);
  const rail = motor(8, 98);
  const fans = turbines.map(() => motor(12, 45));
  const engines = Array.from({ length: 3 }, () => motor(5, 70));
  const contacts = new WeakMap();
  let lastHit = -1, lastDelivery, lastFault, nextBeat = 0, beat = 0, darkness = 0, wet = 0;
  const left = ctx.createStereoPanner(), right = ctx.createStereoPanner();
  left.pan.value = -.38;
  right.pan.value = .38;
  left.connect(music);
  right.connect(music);

  // Schedule against audio time so slow WebGL frames do not change the tempo.
  function schedule() {
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + .025;
    while (nextBeat < ctx.currentTime + .24) {
      const chord = chords[Math.floor(beat / 8) % chords.length];
      const shift = darkness > .55 ? -5 : 0;
      if (beat % 8 === 0) {
        chord.forEach((n, i) => note(i % 2 ? left : right, hz(n + shift),
          i ? .09 : .14, nextBeat + i * .07, 1.25, 8.2));
      }
      if ([1, 4, 6].includes(beat % 8)) {
        const pitch = chord[1 + beat % 3] + shift + (beat % 8 === 4 ? 12 : 0);
        note(beat % 2 ? right : left, hz(pitch), .048 * (1 - wet * .55), nextBeat, .03, 2.5, 'triangle');
      }
      nextBeat += .72 + darkness * .18;
      beat++;
    }
  }

  function footfalls(nodes, now) {
    let first, second, a = 24 ** 2, b = a;
    for (const node of nodes) {
      const step = node.userData.stepIndex;
      if (step == null) continue;
      const previous = contacts.get(node);
      contacts.set(node, step);
      if (!node.visible || previous == null || previous === step) continue;
      const distance = node.position.distanceToSquared(ear);
      if (distance < a) { second = first; b = a; first = node; a = distance; }
      else if (distance < b) { second = node; b = distance; }
    }
    for (const node of [first, second]) {
      if (!node) continue;
      const p = spatial(town, 3.8);
      move(p, node.position, true);
      const track = node.userData.tracked;
      const pitch = track ? 95 : node.userData.stepIndex % 2 ? 182 : 165;
      note(p, pitch, track ? .075 : .17, now, .004, .135, 'triangle', pitch * .36);
      note(p, pitch * 7, .048, now + .009, .002, .06, 'sine', pitch * 4);
    }
  }

  function update(camera, target, robots, weather, room, indoorNodes) {
    listenerPose(camera, target, ear, inverse);
    const indoor = Boolean(room);
    const now = ctx.currentTime;
    wet = weather.wetness;
    darkness = weather.darkness;
    const gust = .5 + .3 * Math.sin(now * .41) + .2 * Math.sin(now * .93);
    smooth(wind.filter.frequency, 215 + gust * 240 + wet * 170);
    level(wind.volume, (indoor ? .07 : .28) * (.55 + gust + weather.haze));
    level(rain.volume, wet * (indoor ? .015 : .14));
    level(roof.volume, wet * (indoor ? .31 : .105));

    const line = robots.operations.report();
    const working = !line.fault && !line.shortage && line.stock < 3;
    const inPlant = room === 'manufacturing';
    const audible = !indoor || inPlant;
    const point = inPlant ? origin : factory;
    plant(point, working ? 63 + 4 * Math.sin(now * 5) : 46, audible && !line.fault ? working ? .115 : .03 : 0);
    if (audible && working && now - lastHit > 1.2 && point.distanceToSquared(ear) < 65 ** 2) {
      lastHit = now;
      const p = spatial(town, 12);
      move(p, point, true);
      note(p, 122, .2, now, .007, .35, 'triangle', 48);
      note(p, 783, .064, now + .085, .002, .24);
    }
    if (lastFault !== undefined && line.fault !== lastFault && audible) {
      const p = spatial(town, 16);
      move(p, point, true);
      note(p, 440, .13, now, .01, .45);
      note(p, line.fault ? 294 : 660, .12, now + .18, .01, .65);
    }
    if (lastDelivery != null && line.delivered > lastDelivery && (!indoor || room === 'warehouse')) {
      const p = spatial(town, 12);
      move(p, indoor ? origin : warehouse, true);
      note(p, 660, .085, now, .008, .4);
      note(p, 990, .07, now + .11, .01, .6);
    }
    lastFault = line.fault;
    lastDelivery = line.delivered;

    const fleet = robots.traffic;
    const cars = indoor ? [] : [...fleet.cars].sort((a, b) =>
      a.node.position.distanceToSquared(ear) - b.node.position.distanceToSquared(ear));
    engines.forEach((engine, i) => {
      const car = cars[i];
      const speed = car?.speed || 0;
      engine(car?.node.position || origin, 54 + speed * 13, car ? .009 + speed * .009 : 0);
    });
    const flying = ['In flight', 'Delivering'].includes(fleet.drone.state);
    drone(fleet.drone.node.position, 144 + 4 * Math.sin(now * 15), flying && !indoor ? .052 : 0);
    const nearest = robots.railway?.trains.reduce((best, train) => {
      if (!train.node.visible || !train.speed) return best;
      return !best || train.node.position.distanceToSquared(ear) < best.node.position.distanceToSquared(ear) ? train : best;
    }, null);
    rail(nearest?.node.position ?? origin, 70 + (nearest?.speed ?? 0) * 18, nearest && !indoor ? .075 : 0);
    const craft = robots.expedition?.drone;
    if (craft) explorer(craft.node.position, 122 + 5 * Math.sin(now * 13), !indoor && craft.state !== 'Docked' ? .06 : 0);
    fans.forEach((fan, i) => fan(turbines[i], 46 + 9 * wet, indoor ? 0 : .064 + .024 * Math.sin(now * 2.2 + i)));
    footfalls(indoor ? indoorNodes : robots.root.children, now);
  }
  return {
    update, schedule,
    mix(settings, enabled) {
      level(master, enabled ? settings.master / 100 : 0);
      for (const [key, bus] of Object.entries({ town, sky, music })) level(bus, settings[key] / 100);
    },
  };
}
