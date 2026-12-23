import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
state.missions.regions[0].mapped = state.missions.regions[1].mapped = true;
state.region[0] = { level: 1, pacts: { 1: { talks: 2 } } };
state.region[1] = { level: 1, supply: { kits: 0, input: 0, service: 57 } };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5219 } });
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
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-diplomacy']) {
      document.querySelector(selector).click();
    }
    document.querySelector('#rail-assembly').scrollIntoView({ block: 'center' });
  });
  assert.equal(await page.locator('.delegate:visible').count(), 2);
  assert.equal(await page.locator('.pact:visible').count(), 1);
  await page.waitForFunction(() => document.querySelector('.pact').textContent.includes('Kits sent → 1'),
    null, { timeout: 90000 });
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/assembly.png' });
  const button = page.locator('.pact:visible button');
  assert.equal(await button.textContent(), 'End agreement');
  await button.click();
  assert.equal(await button.textContent(), 'Propose mutual aid');
  await button.click();
  assert.equal(await button.textContent(), 'Cancel talks');
  assert.deepEqual(errors, []);
  console.log('PASS assembly delegates, automatic aid, withdrawal and proposal controls');
} finally {
  await browser?.close();
  await server.close();
}
