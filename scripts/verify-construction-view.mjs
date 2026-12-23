import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
state.missions.regions[0].mapped = true;
state.region[0] = { level: 1, trips: 1, stock: 1,
  development: { upgrades: true, upgradeTime: 9, project: 'warehouse', workTime: 7 },
  plan: { enabled: true, key: 'workshop', elapsed: 10 } };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5216 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: .75 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), fixture);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__TOWN_READY__, null, { timeout: 60000 });
  await page.evaluate(() => {
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-works', '#rail-locate']) {
      document.querySelector(selector).click();
    }
  });
  const warehouse = page.locator('.work-row').filter({ hasText: 'Warehouse' });
  assert.equal(await warehouse.locator('button').first().textContent(), 'Cancel project');
  assert.equal(await page.getAttribute('#rail-upgrades', 'aria-pressed'), 'true');
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/construction.png' });
  await page.evaluate(() => {
    document.querySelector('#rail-ranked button[aria-pressed=true]').click();
    document.querySelector('#rail-upgrades').click();
  });
  assert.equal(await page.getAttribute('#rail-upgrades', 'aria-pressed'), 'false');
  assert.equal(await warehouse.locator('button').first().textContent(), 'Approve once');
  await warehouse.locator('button').first().click();
  assert.equal(await warehouse.locator('button').first().textContent(), 'Cancel project');
  assert.deepEqual(errors, []);
  console.log('PASS construction controls, active site view and project reapproval');
} finally {
  await browser?.close();
  await server.close();
}
