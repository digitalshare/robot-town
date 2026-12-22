import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export function qualityController() {
  const levels = ['Eco', 'Balanced', 'High'];
  let mode = 'Auto', level = 1, samples = 0, elapsed = 0;
  return {
    get mode() { return mode; },
    get level() { return mode === 'Auto' ? levels[level] : mode; },
    set(value) {
      if (value !== 'Auto' && !levels.includes(value)) return;
      mode = value;
      samples = elapsed = 0;
    },
    sample(dt) {
      if (mode !== 'Auto' || dt <= 0 || !Number.isFinite(dt)) return;
      elapsed += Math.min(dt, 0.25);
      if (++samples < 24 && elapsed < 2) return;
      const fps = samples / elapsed;
      if (fps < 28 && level > 0) level--;
      else if (fps > 54 && level < 2) level++;
      samples = elapsed = 0;
    },
  };
}

export function createCinema(renderer) {
  const quality = qualityController();
  const hdr = Boolean(renderer.extensions.has('EXT_color_buffer_float'));
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthTexture: new THREE.DepthTexture(1, 1),
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const reflection = new THREE.WebGLRenderTarget(1, 1, {
    type: frame.texture.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const uniforms = {
    sunDepth: { value: null }, sunMatrix: { value: new THREE.Matrix4() },
    lightColor: { value: new THREE.Color() },
    imageMap: { value: frame.texture }, depthMap: { value: frame.depthTexture },
    mirror: { value: reflection.texture }, inverseVP: { value: new THREE.Matrix4() },
    mirrorVP: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() },
    forward: { value: new THREE.Vector3() }, sunlight: { value: new THREE.Vector3() },
    fogTint: { value: new THREE.Color() }, pixel: { value: new THREE.Vector2() },
    high: { value: false }, ortho: { value: true }, night: { value: 0 },
    wet: { value: 0 }, mist: { value: 0 }, clock: { value: 0 },
  };
  const composite = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false,
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      #include <packing>
      uniform sampler2D imageMap, depthMap, mirror, sunDepth;
      uniform mat4 sunMatrix;
      uniform vec3 lightColor;
      uniform mat4 inverseVP, mirrorVP;
      uniform vec3 eye, forward, sunlight, fogTint;
      uniform vec2 pixel;
      uniform bool high, ortho;
      uniform float night, wet, mist, clock;
      varying vec2 st;
      vec3 unproject(vec2 uv, float z) {
        vec4 p = inverseVP * vec4(uv * 2. - 1., z * 2. - 1., 1.);
        return p.xyz / p.w;
      }
      float occlusion(vec2 uv, vec3 p) {
        vec3 d = unproject(uv, texture2D(depthMap, uv).r) - p;
        return smoothstep(.06, .5, -dot(forward, d)) * (1. - smoothstep(.7, 3., length(d)));
      }
      float hash(vec3 p) {
        p = fract(p * .1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float cloud(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        vec2 a = vec2(0., 1.);
        return mix(mix(mix(hash(i),hash(i+a.yxx),f.x),mix(hash(i+a.xyx),hash(i+a.yyx),f.x),f.y),
          mix(mix(hash(i+a.xxy),hash(i+a.yxy),f.x),mix(hash(i+a.xyy),hash(i+a.yyy),f.x),f.y),f.z);
      }
      // Depth-tested single scattering. Jitter steps to avoid hard depth bands.
      vec3 shafts(vec3 p, vec3 ray, float dist, float phase) {
        float span = min(55., max(0.,dist));
        float jitter = hash(vec3(gl_FragCoord.xy, 1.));
        float sum = 0.;
        for (int i = 0; i < 12; ++i) {
          vec3 q = p - ray * span * ((float(i)+jitter)/12.);
          vec4 light = sunMatrix * vec4(q,1.);
          vec3 uv = light.xyz / light.w;
          if (any(lessThan(uv,vec3(0.))) || any(greaterThan(uv,vec3(1.)))) continue;
          float depth = unpackRGBAToDepth(texture2D(sunDepth,uv.xy));
          sum += step(uv.z-.0003,depth) * exp(-max(q.y,0.)*.085);
        }
        return lightColor * (sum / 12.) * span * (.00055 + mist*.004 + wet*.001)
          * (.42 + 2.6*phase);
      }
      vec2 ripple(vec2 ground) {
        vec2 cell = floor(ground);
        vec2 delta = fract(ground) - .5;
        float t = fract(clock*1.35 + hash(vec3(cell,1.)));
        float radius = length(delta);
        float ring = (radius-.43*t)*43.;
        return delta * sin(ring) * exp(-abs(ring)*.33) * (1.-t);
      }
      void main() {
        vec3 c = texture2D(imageMap, st).rgb;
        float z = texture2D(depthMap, st).r;
        vec3 p = unproject(st, z);
        vec3 ray = ortho ? forward : normalize(p - eye);
        float dist = ortho ? dot(p - eye, forward) : distance(p, eye);
        float phase = pow(max(0., dot(ray, sunlight)), 7.);
        if (z < 1.) {
          if (high) c += shafts(p,ray,dist,phase);
          float shade = 0.;
          for (int i = 0; i < 8; i++) {
            float angle = float(i) * 2.4;
            vec2 offset = pixel * vec2(cos(angle), sin(angle)) * (1.5 + float(i) * .72);
            shade += occlusion(st + offset, p);
          }
          c *= 1. - shade * .057 * (1. - mist * smoothstep(9., 42., dist));
          if (p.y > .04 && p.y < .145) {
            vec2 d = abs(mod(p.xz, 32.) - 16.);
            vec2 pool = d - vec2(3.32, 2.);
            c += vec3(1., .65, .29) * night * .19 * exp(-dot(pool, pool) * .18);
            if (high && wet > .01 && min(d.x, d.y) < 3.1) {
              vec4 reflected = mirrorVP * vec4(p, 1.);
              vec2 uv = reflected.xy / reflected.w * .5 + .5;
              vec2 waves = ripple(p.xz*1.8) + ripple(p.xz*2.4+.47);
              float pools = smoothstep(.28,.69,cloud(vec3(p.x*.7,1.,p.z*.85)));
              uv += waves * .046 + vec2(sin(p.z*24.),cos(p.x*31.))*.0008;
              float fresnel = pow(1. - abs(ray.y), 4.);
              float edge = smoothstep(0.,.035,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
              vec3 reflectedColor = textureLod(mirror, uv, mix(2.4,.45,pools)).rgb;
              float film = wet * edge * (.13 + .22*pools + .48*fresnel);
              c = mix(c,reflectedColor,film);
            }
          }
        }
        // Integrate moving low-lying haze along the final segment of the ray.
        if (high && mist > .01) {
          float span = min(54., max(dist, 0.));
          float density = 0.;
          for (int i = 0; i < 8; i++) {
            vec3 q = p - ray * span * ((float(i) + .5) / 8.);
            density += exp(-max(q.y, 0.) * .16) * cloud(q * .12 + vec3(clock * .09, 0., 0.));
          }
          c = mix(c, fogTint * (1. + phase), 1. - exp(-density * mist * span * .003));
        }
        c += vec3(1., .74, .43) * phase * .19 * (1. - night);
        // Filter bright HDR neighbourhoods at three scales for soft bloom.
        vec3 bloom = vec3(0.);
        for (int j = 1; j <= 3; j++) {
          float scale = float(j);
          vec3 b = textureLod(imageMap, st, scale).rgb;
          bloom += b * smoothstep(.49, 1.35, max(b.r,max(b.g,b.b))) * .088;
        }
        c += bloom * (0.62 + night);
        c *= 1. - .26 * dot(st - .5, st - .5);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15);
  const mirrored = [new THREE.PerspectiveCamera(), new THREE.OrthographicCamera()];
  function reflect(scene, camera) {
    const view = mirrored[Number(Boolean(camera.isOrthographicCamera))];
    view.copy(camera, false);
    view.layers.disable(1); // Rain streaks are composited only in the direct view.
    view.position.y = 0.2 - camera.position.y;
    view.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    view.up.y *= -1;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    direction.y *= -1;
    view.lookAt(direction.add(view.position));
    view.updateMatrixWorld();
    uniforms.mirrorVP.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    const planes = renderer.clippingPlanes;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.clippingPlanes = [plane];
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(reflection);
    try { renderer.render(scene, view); }
    finally {
      renderer.clippingPlanes = planes;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setRenderTarget(null);
    }
  }
  const size = new THREE.Vector2();
  function render(scene, camera, sun, weather, dt) {
    camera.layers.enable(1);
    quality.sample(dt);
    const high = quality.level === 'High';
    const eco = quality.level === 'Eco';
    const ratio = Math.min(window.devicePixelRatio, high ? 2 : eco ? 0.8 : 1.25);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (eco) {
      renderer.render(scene, camera);
      return;
    }
    renderer.getDrawingBufferSize(size);
    frame.setSize(size.x, size.y);
    uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    uniforms.high.value = high;
    uniforms.ortho.value = Boolean(camera.isOrthographicCamera);
    uniforms.clock.value += Math.min(dt, 0.2);
    uniforms.night.value = weather.darkness;
    uniforms.wet.value = weather.wetness;
    uniforms.mist.value = weather.haze;
    uniforms.fogTint.value.copy(scene.fog.color);
    uniforms.sunlight.value.subVectors(sun.position, sun.target.position).normalize();
    uniforms.eye.value.copy(camera.position);
    camera.getWorldDirection(uniforms.forward.value);
    uniforms.inverseVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    if (high && weather.wetness > 0.01) {
      reflection.setSize(Math.max(1, size.x >> 1), Math.max(1, size.y >> 1));
      reflect(scene, camera);
    }
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    uniforms.sunDepth.value = sun.shadow.map?.texture ?? null;
    uniforms.sunMatrix.value.copy(sun.shadow.matrix);
    uniforms.lightColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    composite.render(renderer);
  }
  return { quality, render };
}
