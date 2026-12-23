import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 1 };
state.region[1] = { level: 1 };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5224, hmr: false } });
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
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-passengers', '#rail-board-passenger']) {
      document.querySelector(selector).click();
    }
    document.querySelector('#rail-travel').scrollIntoView({ block: 'center' });
  });
  assert.match(await page.locator('#rail-itinerary').innerText(), /WR-01 · Copper Ridge ↔ Relay Basin/);
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/passengers.png' });
  await page.locator('#rail-chase').evaluate(node => node.click());
  await page.waitForFunction(() => document.querySelector('#exit-fleet').textContent.includes('Passenger shuttle'), null, { timeout: 60000 });
  await page.screenshot({ path: 'shots/passenger-flight.png' });
  await page.keyboard.press('Escape');
  await page.locator('#exit-fleet').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('PASS passenger booking, itinerary, chase camera and exit');
} finally {
  await browser?.close();
  await server.close();
}
