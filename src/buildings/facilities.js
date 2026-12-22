// Blueprints use the same validated geometry and plot sizes as custom buildings.
const box = (mat, size, pos) => ({ kind: 'box', mat, size, pos });
const tank = (mat, r, h, pos) => ({ kind: 'cyl', mat, r, h, pos, seg: 20 });
const shell = [
  { kind: 'rbox', size: [15, 3.6, 11], pos: [0, 1.8, 0], mat: 'wallWhite' },
  box('wallDark', [15.4, 0.26, 11.4], [0, 3.67, 0]),
  box('dark', [3, 2.6, 0.24], [0, 1.3, 5.51]),
  box('cyan', [3.6, 0.18, 0.3], [0, 2.8, 5.54]),
  ...[-4.8, 4.8].map(x => box('screen', [4, 1.1, 0.2], [x, 2.2, 5.46])),
];

export const facilities = {
  solar: {
    name: 'Solar terrace', description: 'Adds up to 0.7 power per second in sunlight.',
    cost: { credits: 75, alloy: 6, goods: 1 },
    parts: [...shell, ...[-3, 3].flatMap(z => [-3.7, 3.7].flatMap(x => [
      box('dark', [0.45, 1.8, 0.45], [x, 4.65, z]),
      { kind: 'solar', size: [6.8, 4.5], tilt: 0.38, pos: [x, 5.5, z] },
    ]))],
  },
  foundry: {
    name: 'Alloy works', description: 'Adds 65% of the base recycling rate.',
    cost: { credits: 95, alloy: 8, goods: 2 },
    parts: [...shell, ...[-4.6, 0, 4.6].flatMap(x => [
      tank('wallDark', 1.8, 4, [x, 5.7, -1]),
      tank('orange', 1.85, 0.5, [x, 7, -1]),
      tank('dark', 1.5, 0.22, [x, 7.8, -1]),
    ]), box('orange', [15.2, 0.38, 11.2], [0, 3.25, 0])],
  },
  storage: {
    name: 'Battery bank', description: 'Increases stored power capacity by 90.',
    cost: { credits: 60, alloy: 5, goods: 1 },
    parts: [...shell, ...[-4.5, 0, 4.5].flatMap(x => [
      box('dark', [3.6, 2.8, 8.8], [x, 5.16, 0]),
      ...[-2.6, 0, 2.6].map(z => box('teal', [3, 0.12, 1.6], [x, 6.61, z])),
    ])],
  },
};
