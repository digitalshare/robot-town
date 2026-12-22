// Each band includes the original blocks and every eastward expansion.
export const districts = [
  { name: 'North', z: -32, facility: 'solar', benefit: '+0.14 peak power/s per solar terrace' },
  { name: 'Central', z: 0, facility: 'foundry', benefit: '+0.02 alloy/s per alloy works' },
  { name: 'South', z: 32, facility: 'storage', benefit: '+18 capacity per battery bank' },
];
export const districtFor = z => districts[z < -16 ? 0 : z > 16 ? 2 : 1];

export function specialties(placements) {
  const counts = { solar: 0, foundry: 0, storage: 0 };
  for (const p of placements) {
    if (p.facility === districtFor(p.z).facility) counts[p.facility]++;
  }
  return counts;
}
