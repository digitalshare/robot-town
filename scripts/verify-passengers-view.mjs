import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 2, trips: 1 };
state.region[1] = { level: 1, trips: 2 };
state.region[2] = { level: 1 };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5224, hmr: false } });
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
    for (const selector of ['#economy summary', '[data-view=regions]', '#rail-passengers', '#rail-passenger-service']) {
      document.querySelector(selector).click();
    }
    document.querySelector('#rail-travel').scrollIntoView({ block: 'center' });
  });
  assert.match(await page.locator('#rail-timetable').innerText(), /Copper Ridge → Relay Basin · 3 interested · 3 seats/);
  await page.locator('#rail-commuting').evaluate(node => node.click());
  assert.equal(await page.locator('#rail-commuting').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#rail-matches').innerText(), /1 outbound · 0 inbound/);
  await page.screenshot({ path: 'shots/commuting.png' });
  await page.evaluate(() => {
    const select = document.querySelector('#rail-destination');
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    document.querySelector('#rail-passenger-service').click();
  });
  assert.match(await page.locator('#rail-timetable').innerText(), /Copper Ridge → Glass Flats/);
  await page.screenshot({ path: 'shots/passenger-service.png' });
  await page.evaluate(() => {
    const select = document.querySelector('#rail-destination');
    select.value = '1';
    select.dispatchEvent(new Event('change'));
  });
  assert.equal(await page.locator('#rail-commuting').getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => {
    document.querySelector('#rail-dashboard').click();
    document.querySelector('#rail-buy-shuttle').click();
    for (const button of [...document.querySelectorAll('#rail-terminals button')].slice(0, 2)) button.click();
    document.querySelector('#rail-dashboard').scrollIntoView();
  });
  assert.match(await page.locator('#rail-frequency').innerText(), /30s/);
  assert.match(await page.locator('#rail-performance').innerText(), /3 interested \/ 5 seats/);
  await page.locator('#rail-dispatch-policy').selectOption('work');
  assert.match(await page.locator('#rail-dispatch-note').innerText(), /renewals/);
  assert.match(await page.locator('#rail-timetable').innerText(), /Forecast in/);
  assert.match(await page.locator('#rail-reliability').innerText(), /No resolved work trips/);
  await page.screenshot({ path: 'shots/transport.png' });
  await page.locator('#rail-dashboard').evaluate(node => node.click());
  await page.locator('#rail-board-passenger').evaluate(node => node.click());
  await page.locator('#rail-passenger-service').evaluate(node => node.click());
  assert.match(await page.locator('#rail-timetable').innerText(), /Copper Ridge → Glass Flats/);
  assert.match(await page.locator('#rail-itinerary').innerText(), /WR-01 · Copper Ridge ↔ Relay Basin/);
  await page.evaluate(() => {
    const select = (id, value) => {
      const node = document.querySelector('#rail-' + id);
      node.value = value;
      node.dispatchEvent(new Event('change'));
    };
    select('origin', '1');
    select('destination', '2');
    document.querySelector('#rail-board-passenger').click();
    select('active-flight', '1');
    document.querySelector('#rail-active-flight').scrollIntoView();
  });
  assert.equal(await page.locator('#rail-chase').getAttribute('data-craft'), '1');
  assert.match(await page.locator('#rail-itinerary').innerText(), /Relay Basin ↔ Glass Flats/);
  await page.screenshot({ path: 'shots/passengers.png' });
  await page.locator('#rail-chase').evaluate(node => node.click());
  await page.waitForFunction(() => document.querySelector('#exit-fleet').textContent.includes('Passenger shuttle'), null, { timeout: 60000 });
  assert.match(await page.locator('#exit-fleet').innerText(), /WR-04/);
  await page.screenshot({ path: 'shots/passenger-flight.png' });
  await page.keyboard.press('Escape');
  await page.locator('#exit-fleet').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('PASS scheduled service, passenger booking, itinerary, chase camera and exit');
} finally {
  await browser?.close();
  await server.close();
}
