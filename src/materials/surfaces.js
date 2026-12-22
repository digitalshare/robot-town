import * as THREE from 'three';

// One repeat covers eight world units, independent of block and road length.
// Linear RGB stores aggregate brightness, roughness and height independently.
export function surface(color, kind) {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 47;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const concrete = kind === 'concrete';
  const turf = kind === 'grass';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const joint = concrete && (x % 64 === 0 || y % 64 === 0);
      const grain = noise();
      const wave = Math.sin(x * Math.PI / 32) * Math.cos(y * Math.PI / 64);
      const value = turf ? 156 + 85 * grain + 13 * wave
        : concrete ? 212 + 28 * grain : 145 + 95 * grain;
      const i = (y * size + x) * 4;
      data[i] = joint ? 90 : value;
      data[i + 1] = concrete || turf ? 232 : 145 + 95 * grain;
      data[i + 2] = joint ? 0 : 155 + 95 * grain;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({
    color, map: texture, roughnessMap: texture, bumpMap: texture,
    bumpScale: concrete ? 0.022 : 0.012,
  });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vMapUv = (modelMatrix * vec4(position, 1.0)).xz / 8.0;
      vRoughnessMapUv = vBumpMapUv = vMapUv;
    `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture2D(map, vMapUv).rrr;')
      .replace('#include <bumpmap_pars_fragment>',
        THREE.ShaderChunk.bumpmap_pars_fragment.replaceAll(').x', ').b'));
  };
  return mat;
}
