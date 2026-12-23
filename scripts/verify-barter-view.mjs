import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 1, supply: { output: 6, kits: 3 } };
state.region[1] = { level: 1, supply: { input: 0, output: 2, kits: 8 } };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5220 } });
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
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-network']) {
      document.querySelector(selector).click();
    }
    document.querySelector('.mill-link').scrollIntoView({ block: 'center' });
  });
  const link = page.locator('.mill-link').first();
  await link.getByText('Sign barter agreement', { exact: false }).click();
  await link.getByText('1 exchange', { exact: false }).waitFor();
  await link.getByText('Build joint depot', { exact: false }).click();
  assert.match(await link.innerText(), /Building depot/);
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/barter.png' });
  await link.getByText('End barter', { exact: false }).click();
  assert.match(await link.innerText(), /Sign barter agreement/);
  assert.deepEqual(errors, []);
  console.log('PASS barter agreement, exchange, depot approval and withdrawal');
} finally {
  await browser?.close();
  await server.close();
}
