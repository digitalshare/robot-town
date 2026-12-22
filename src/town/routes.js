// Reverse breadth-first paths on a one-metre grid. All robots heading for a
// dock share a field. Local avoidance still controls each individual stride.
export function createRoutes(world) {
  const { minX, maxX, minZ, maxZ } = world.bounds();
  const width = maxX - minX + 1;
  const length = width * (maxZ - minZ + 1);
  const index = (x, z) => x - minX + (z - minZ) * width;
  const point = i => ({ x: minX + i % width, z: minZ + Math.floor(i / width) });
  const free = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    const { x, z } = point(i);
    if (x > minX && z > minZ && x < maxX && z < maxZ && world.isFree(x, z, 0.73)) free[i] = 1;
  }
  const fields = new Map();
  function field(destination) {
    if (fields.has(destination)) return fields.get(destination);
    const from = new Int32Array(length).fill(-1);
    const start = index(destination.x, destination.z);
    if (!free[start]) return null;
    const queue = [start];
    from[start] = start;
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      for (const next of [cell + 1, cell - 1, cell + width, cell - width]) {
        if (!free[next] || from[next] !== -1) continue;
        from[next] = cell;
        queue.push(next);
      }
    }
    fields.set(destination, from);
    return from;
  }
  return (agent, destination) => {
    const from = field(destination);
    if (!from) return null;
    let nearest = -1, distance = Infinity;
    const x = Math.round(agent.x), z = Math.round(agent.z);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const cell = index(x + dx, z + dz);
        const d = (x + dx - agent.x) ** 2 + (z + dz - agent.z) ** 2;
        if (from[cell] >= 0 && d < distance) {
          nearest = cell;
          distance = d;
        }
      }
    }
    if (nearest < 0) return null;
    let next = from[nearest];
    const direction = next - nearest;
    for (let i = 0; i < 5 && from[next] - next === direction; i++) next = from[next];
    return point(next);
  };
}
