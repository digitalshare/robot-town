import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 1, supply: { input: 0, enabled: true }, emergency: {
  enabled: true, site: 0, phase: 'impact', kind: 'storm', incidents: 1, remaining: 2,
} };
state.region[1] = { level: 1, supply: { input: 0 } };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5223, hmr: false } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: .75 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), fixture);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__TOWN_READY__, null, { timeout: 60000 });
  await page.evaluate(() => {
    document.querySelector('#economy summary').click();
    document.querySelector('[data-view=regions]').click();
  });
  await page.waitForFunction(() => document.querySelector('#rail-risk').textContent.includes('Cascade from Copper Ridge'));
  await page.locator('#rail-evacuate').evaluate(node => node.click());
  assert.match(await page.locator('#rail-risk').innerText(), /1 sheltered/);
  await page.locator('#rail-responders button:visible').evaluate(node => node.click());
  await page.locator('#rail-history-toggle').evaluate(node => node.click());
  const dashboard = page.locator('#rail-history');
  assert.equal(await dashboard.locator('.disaster-entry').count(), 2);
  assert.match(await dashboard.innerText(), /Cascade from Copper Ridge/);
  assert.match(await dashboard.innerText(), /1 sheltered/);
  await dashboard.evaluate(node => node.scrollIntoView({ block: 'center' }));
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/disaster-history.png' });
  assert.deepEqual(errors, []);
  console.log('PASS cascade warning, evacuation, response and disaster history');
} finally {
  await browser?.close();
  await server.close();
}
