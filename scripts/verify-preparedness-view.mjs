import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 1, emergency: {
  enabled: true, site: 0, phase: 'warning', kind: 'quake', incidents: 1, remaining: 6,
} };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5222, hmr: false } });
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
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-incident', '#rail-prepare']) {
      document.querySelector(selector).click();
    }
    const station = document.querySelector('#rail-readiness button');
    station.click();
    const policy = document.querySelector('#rail-readiness select');
    policy.value = 'local';
    policy.dispatchEvent(new Event('change'));
    station.click();
    policy.scrollIntoView({ block: 'center' });
  });
  const row = page.locator('#rail-readiness > div').first();
  assert.match(await row.innerText(), /backup systems ready/);
  assert.equal(await row.locator('select').inputValue(), 'local');
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/preparedness.png' });
  await page.waitForFunction(() => document.querySelector('#rail-responses').textContent.includes('1 response · 1 incident'),
    null, { timeout: 120000 });
  assert.equal(await page.locator('#rail-responders button:visible').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS station construction, backup upgrade, policy selection and automatic dispatch');
} finally {
  await browser?.close();
  await server.close();
}
