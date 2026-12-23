import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 1, supply: { kits: 1 }, pacts: { 1: { active: true } } };
state.region[1] = { level: 1 };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5221, hmr: false } });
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
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-hazards']) {
      document.querySelector(selector).click();
    }
    document.querySelector('#rail-emergencies').scrollIntoView({ block: 'center' });
  });
  const panel = page.locator('#rail-emergencies');
  assert.match(await panel.innerText(), /Copper Ridge · Dust storm/);
  assert.match(await page.locator('#hazard-chip').innerText(), /Dust storm in/i);
  const donors = panel.locator('#rail-responders button:visible');
  assert.equal(await donors.count(), 2);
  assert.ok(await donors.first().isDisabled());
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/emergency.png' });
  await donors.last().click({ timeout: 60000 });
  assert.match(await panel.innerText(), /Next warning in/);
  await page.locator('#hazard-chip').waitFor({ state: 'hidden' });
  await page.locator('#rail-hazards').click({ timeout: 60000 });
  assert.equal(await page.locator('#rail-hazards').textContent(), 'Enable emergencies');
  assert.deepEqual(errors, []);
  console.log('PASS warning, protected local stock, partner response and opt-out');
} finally {
  await browser?.close();
  await server.close();
}
