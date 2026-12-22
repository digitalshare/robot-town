import * as THREE from 'three';
import parts from './turbine.json' with { type: 'json' };

function turbineMesh(sections) {
  const positions = [], colors = [];
  for (const [hex, vertices, indices] of sections) {
    const color = new THREE.Color('#' + hex);
    for (const i of indices) {
      positions.push(...vertices.slice(i * 3, i * 3 + 3));
      colors.push(color.r, color.g, color.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.23, roughness: 0.44,
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// A camera-centred sky at far depth. Rotation follows the reflected camera too.
function skyDome() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      horizon: { value: new THREE.Color() }, lightDir: { value: new THREE.Vector3() },
      night: { value: 0 }, cover: { value: 0 }, time: { value: 0 },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 horizon, lightDir;
      uniform float night, cover, time;
      float random2(vec2 v) {
        vec3 p = fract(v.xyx * vec3(.1031,.103,.0973));
        p += dot(p,p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(random2(i),random2(i+vec2(1,0)),f.x),
          mix(random2(i+vec2(0,1)),random2(i+1.),f.x),f.y);
      }
      void main() {
        vec3 d = normalize(direction);
        float up = smoothstep(0., .64, d.y);
        vec3 zenith = mix(vec3(.055,.265,.61),vec3(.001,.004,.022),night);
        vec3 col = mix(horizon,zenith,up*(1.-cover*.7));
        float facing = max(0.,dot(d,lightDir));
        vec3 tint = mix(vec3(1.,.76,.43),vec3(.33,.6,1.),night);
        col += tint*(pow(facing,18.)*.38 + pow(facing,360.)*.72 +
          smoothstep(.99975,.9999,facing)*3.)*(1.-cover*.95);
        vec2 stars = d.xz / (.35+max(d.y,0.))*185.;
        col += night * smoothstep(.09,.35,d.y) * step(.986,random2(floor(stars))) *
          (1.-smoothstep(.02,.22,length(fract(stars)-.5)));
        vec2 uv = d.xz / max(.12,d.y) * 2.2 + vec2(time*.016,0.);
        float clouds = noise2(uv)*.55 + noise2(uv*2.3)*.28 + noise2(uv*5.1)*.17;
        col = mix(col, mix(horizon,vec3(1.),.52*(1.-night)),
          smoothstep(.51-cover*.27,.8,clouds)*smoothstep(.03,.24,d.y));
        vec2 ridge = d.xz * 12.;
        float height = .016 + .102*noise2(ridge) + .028*noise2(ridge*4.) + .009*noise2(ridge*16.);
        col = mix(col,horizon*vec3(.55,.67,.79),
          (1.-smoothstep(height-.002,height,d.y))*smoothstep(-.03,.1,d.y)*(1.-cover));
        gl_FragColor = vec4(mix(horizon,col,smoothstep(-.02,.04,d.y)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = 999;
  return sky;
}

export function installHorizon(scene) {
  const sky = skyDome();
  scene.add(sky);
  const tower = turbineMesh(parts.tower);
  const rotor = turbineMesh(parts.rotor);
  const blades = [-38, 0, 38].map((x, i) => {
    const mast = tower.clone();
    mast.position.set(x, 0, -78);
    mast.rotation.y = -0.28;
    const hub = rotor.clone();
    hub.position.set(0, 20, 2.05);
    hub.rotation.z = i * 1.31;
    mast.add(hub);
    scene.add(mast);
    return hub;
  });
  const u = sky.material.uniforms;
  return (dt, camera, sun, weather) => {
    const step = Math.min(dt, 0.25);
    u.time.value += step;
    u.horizon.value.copy(scene.background);
    u.lightDir.value.subVectors(sun.position, sun.target.position).normalize();
    u.cover.value = Math.max(weather.wetness, weather.haze);
    u.night.value = weather.darkness;
    sky.visible = Boolean(camera.isPerspectiveCamera);
    blades.forEach((b, i) => {
      b.rotation.z -= step * (0.72 + weather.wetness * 0.42 + 0.08 * Math.sin(u.time.value * 0.4 + i));
    });
  };
}
