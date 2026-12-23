import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

const festival = process.argv.includes('--festival');
let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
state.missions.regions[0].mapped = true;
state.region[0] = { level: 2, trips: 2, time: 42, community: {
  pairs: true, meetings: festival ? 2 : 1, bonds: [{ a: 1, b: 2, points: 2 }],
} };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5217 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: .75 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, fixture);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__TOWN_READY__, null, { timeout: 60000 });
  await page.evaluate(() => {
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-visit']) {
      document.querySelector(selector).click();
    }
    document.querySelector('#rail-community').scrollIntoView({ block: 'center' });
  });
  assert.match(await page.textContent('#rail-personality'), /Host/);
  if (festival) {
    await page.evaluate(() => document.querySelector('#rail-festival').click());
    await page.waitForFunction(() => document.querySelector('#rail-gathering').textContent.includes('Lantern festival'));
  }
  await page.waitForFunction(() => document.querySelector('#rail-housemate').textContent.includes('WR-02'),
    null, { timeout: 90000 });
  assert.match(await page.textContent('#rail-contacts'), festival ? /WR-02 · Housemate · 5 points/ : /WR-02 · Housemate · 4 points/);
  assert.match(await page.textContent('#rail-housemate'), /Sharing 1 kit/);
  if (festival) assert.match(await page.textContent('#rail-festival-info'), /1 held/);
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: festival ? 'shots/festival.png' : 'shots/community.png' });
  await page.click('#rail-open');
  assert.equal(await page.getAttribute('#rail-open', 'aria-pressed'), 'true');
  await page.selectOption('#rail-resident', '2');
  assert.match(await page.textContent('#rail-housemate'), /WR-01/);
  assert.match(await page.textContent('#rail-personality'), /Loyal/);
  assert.deepEqual(errors, []);
  console.log('PASS gathering, mutual household, format controls and resident picker');
} finally {
  await browser?.close();
  await server.close();
}
