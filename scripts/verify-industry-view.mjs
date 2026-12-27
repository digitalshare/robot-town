import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 2, trips: 1, warehouse: true, supply: { input: 0, output: 4 } };
state.region[1] = { level: 1, trips: 2 };
state.region[2] = { level: 1 };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5225, hmr: false } });
let browser;
try {
  await server.listen();
  mkdirSync('shots', { recursive: true });
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: .75 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), fixture);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__TOWN_READY__, null, { timeout: 60000 });
  await page.evaluate(() => {
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-industry'])
      document.querySelector(selector).click();
    document.querySelector('#rail-industry').scrollIntoView();
  });
  const card = page.locator('.factory').first();
  const button = card.locator('.factory-action');
  assert.match(await button.innerText(), /Build factory/);
  await button.evaluate(node => node.click());
  assert.match(await button.innerText(), /Sign contract/);
  await button.evaluate(node => node.click());
  assert.match(await card.innerText(), /3 pending/);
  await card.locator('.factory-upgrade').evaluate(node => node.click());
  await card.locator('.factory-racks').evaluate(node => node.click());
  assert.match(await card.innerText(), /125% packing speed/);
  assert.match(await card.innerText(), /14 alloy/);
  await page.locator('#rail-profit').evaluate(node => node.click());
  assert.equal(await page.locator('#rail-net').innerText(), '-100 cr');
  await page.locator('#rail-profit').evaluate(node => node.scrollIntoView());
  await page.screenshot({ path: 'shots/industry.png' });
  await button.evaluate(node => node.click());
  assert.match(await button.innerText(), /Sign contract/);
  const floor = card.locator('.factory-floor');
  await floor.selectOption('19');
  assert.match(await card.innerText(), /Waiting for 19 cr/);
  assert.match(await card.innerText(), /2\/3 packable/);
  assert.match(await card.innerText(), /Short 1 power/);
  await floor.selectOption('9');
  await page.waitForFunction(() => document.querySelector('.factory-action').textContent.includes('Cancel orders and auto-renew'));
  await button.evaluate(node => node.click());
  assert.equal(await floor.inputValue(), '0');
  assert.deepEqual(errors, []);
  console.log('PASS factory construction, pricing, renewals, forecasts, shortages and cancellation');
} finally {
  await browser?.close();
  await server.close();
}
