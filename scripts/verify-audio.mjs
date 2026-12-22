import assert from 'node:assert/strict';
import { build } from 'vite';
import { chromium } from 'playwright';

// Render the same Web Audio graph as the app, without audio hardware or a WebGL scene.
const output = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, lib: { entry: 'src/core/soundscape.js', name: 'Sound', formats: ['iife'] } },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: output[0].output[0].code });
  const results = await page.evaluate(async () => {
    async function render(channel, x, wetness = 0, fault = false, steps = false) {
      const ctx = new OfflineAudioContext(2, 48000, 48000);
      const audio = Sound.createSoundscape(ctx);
      const camera = {
        getWorldPosition(v) { v.set(x, 0, 1); },
        getWorldQuaternion(q) { q.identity(); },
      };
      const robot = { visible: true, userData: { stepIndex: 0 }, position: { x: 0, y: 0, z: 0, distanceToSquared(v) { return v.lengthSq(); } } };
      const crew = {
        traffic: { cars: [], drone: { node: robot } },
        operations: { report: () => ({ fault, stock: 1, delivered: 0 }) },
      };
      audio.mix({ town: 0, sky: 0, music: 0, [channel]: 90, master: 80 }, channel !== 'mute');
      const update = () => audio.update(camera, null, crew, { wetness, darkness: 0, haze: 0 }, 'manufacturing', [robot]);
      update();
      if (steps) { robot.userData.stepIndex++; update(); }
      audio.schedule();
      const buffer = await ctx.startRendering();
      return [0, 1].map(i => {
        const samples = buffer.getChannelData(i);
        return Math.sqrt(samples.reduce((total, s) => total + s * s, 0) / samples.length);
      });
    }
    return {
      left: await render('town', 5), right: await render('town', -5),
      silent: await render('mute', 0), fault: await render('town', 0, 0, true),
      footsteps: await render('town', 0, 0, true, true),
      dry: await render('sky', 0), rain: await render('sky', 0, 1), music: await render('music', 0),
    };
  });
  for (const pair of Object.values(results)) assert.ok(pair.every(v => Number.isFinite(v) && v < 1));
  assert.ok(results.left[0] > results.left[1] * 3);
  assert.ok(results.right[1] > results.right[0] * 3);
  assert.deepEqual(results.silent, [0, 0]);
  assert.deepEqual(results.fault, [0, 0]);
  assert.ok(results.footsteps[0] > .00001);
  assert.ok(results.rain[0] > results.dry[0]);
  assert.ok(results.music.every(v => v > .001));
  console.log('PASS stereo direction, quiet startup, factory shutdown, footfalls, rain and music', results);
} finally {
  await browser.close();
}
