import * as THREE from 'three';
import { MAT } from '../materials/palette.js';

const night = new THREE.Color(0x0c1a35);
const twilight = new THREE.Color(0xf8a270);
const daylight = new THREE.Color(0xbcdff3);
const cloud = new THREE.Color(0x879eac);
const moon = new THREE.Color(0x8bbcff);
const amber = new THREE.Color(0xff8943);
const white = new THREE.Color(0xffedd2);
const smooth = THREE.MathUtils.smoothstep;

export function lightCycle(hour) {
  const arc = Math.PI * (hour - 6) / 12;
  const altitude = Math.sin(arc);
  return {
    altitude,
    east: Math.cos(arc),
    day: smooth(altitude, -0.15, 0.35),
    glow: 1 - smooth(Math.abs(altitude), 0, 0.43),
  };
}

// Each pair shares a seed. Move both endpoints together so no streak crosses
// the sky when a drop wraps from the pavement back to cloud height.
function makeRain() {
  const geometry = new THREE.BufferGeometry();
  const seeds = [];
  for (let i = 0; i < 8500; i++) {
    const x = Math.random(), y = Math.random(), z = Math.random();
    seeds.push(x, y, z, x, y, z);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, span: { value: 1 }, opacity: { value: 0.35 } },
    vertexShader: `
      uniform float time, span;
      void main() {
        float h = fract(position.y - time * (0.58 + 0.25 * position.x)) * 24.0;
        h += float(gl_VertexID % 2) * 0.74;
        vec3 p = vec3((position.x - 0.5) * span - h * 0.19, h, (position.z - 0.5) * span);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float opacity;
      void main() {
        gl_FragColor = vec4(0.65, 0.84, 1.0, opacity);
        #include <colorspace_fragment>
      }`,
  });
  const rain = new THREE.LineSegments(geometry, material);
  rain.frustumCulled = false;
  rain.layers.set(1);
  rain.visible = false;
  return rain;
}

export function createWeather(scene, sun, sky) {
  const rain = makeRain();
  scene.add(rain);
  const focus = new THREE.Vector3();
  let hour = 10;
  let mode = 'Clear';
  let running = true;
  let water = 0;
  let mist = 0;

  function advance(seconds) {
    if (running) hour = (hour + seconds / 30) % 24;
  }

  function update(dt, camera, target, bounds) {
    const delta = Math.min(0.25, dt);
    advance(delta);
    const { day, glow, altitude, east } = lightCycle(hour);
    water = THREE.MathUtils.damp(water, mode === 'Rain' ? 1 : 0, 3, delta);
    mist = THREE.MathUtils.damp(mist, mode === 'Fog' ? 1 : 0, 2, delta);
    const overcast = Math.max(water, mist);
    const reach = Math.max(bounds.sx, bounds.sz) + 36;
    const side = altitude < 0 ? -1 : 1;
    sun.position.set(-east * side, Math.max(0.18, Math.abs(altitude)), 0.42)
      .normalize().multiplyScalar(reach).add(sun.target.position);
    sun.color.copy(moon).lerp(white, day).lerp(amber, glow * day);
    // Fade directional shadows through the sun/moon handoff at the horizon.
    const horizon = smooth(Math.abs(altitude), 0, 0.12);
    sun.intensity = (0.24 + 2.45 * day) * (1 - 0.79 * overcast) * horizon;
    sky.intensity = 0.21 + 0.45 * day + overcast * 0.12 + 0.25 * (1 - horizon);
    sky.color.copy(moon).lerp(daylight, day).lerp(twilight, glow * 0.38);
    scene.environmentIntensity = 0.06 + 0.2 * day;
    scene.background.copy(night).lerp(daylight, day).lerp(twilight, glow * 0.78)
      .lerp(cloud, overcast * (0.18 + day * 0.68));
    scene.fog.color.copy(scene.background);
    const map = camera.isOrthographicCamera;
    const distance = map ? camera.position.distanceTo(target) : 0;
    scene.fog.near = distance + 34 - water * 48 - mist * 92;
    scene.fog.far = distance + 188 - water * 76 - mist * 129;
    if (!map) {
      scene.fog.near = 6 - 5 * overcast;
      scene.fog.far = 158 - 84 * water - 124 * mist;
    }
    MAT.asphalt.roughness = MAT.asphaltDark.roughness = 1 - water * 0.72;
    rain.visible = water > 0.01;
    if (!rain.visible) return;
    const uniforms = rain.material.uniforms;
    uniforms.time.value += delta;
    uniforms.opacity.value = water * (map ? 0.4 : 0.35);
    if (map) {
      // Cover the orbit footprint, including the far corners when zoomed out.
      const width = (camera.right - camera.left) / camera.zoom;
      const depth = (camera.top - camera.bottom) / camera.zoom;
      const tilt = Math.max(0.3, Math.abs(camera.position.y - target.y) / distance);
      uniforms.span.value = Math.hypot(width, depth / tilt) + 48;
      focus.copy(target);
    } else {
      uniforms.span.value = 54;
      camera.getWorldDirection(focus).multiplyScalar(13).add(camera.position);
    }
    rain.position.set(focus.x, 0, focus.z);
  }

  return {
    update, advance,
    get wetness() { return water; },
    get haze() { return mist; },
    get darkness() { return 1 - lightCycle(hour).day; },
    get hour() { return hour; },
    get mode() { return mode; },
    get running() { return running; },
    toggle() { running = !running; },
    setHour(value) { hour = value; running = false; },
    setMode(value) { mode = value; },
  };
}
