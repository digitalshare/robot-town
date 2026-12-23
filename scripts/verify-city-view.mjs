import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
state.missions.regions[0].mapped = true;
state.missions.regions[1].mapped = true;
state.region[1] = { level: 1, stock: 1 };
state.region[0] = { level: 2, trips: 1, stock: 1, supply: { transit: 11, output: 2 } };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5215 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 0.75, viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, fixture);
  await page.goto(server.resolvedUrls.local[0]);
  async function open() {
    await page.waitForFunction(() => window.__TOWN_READY__, null, { timeout: 60000 });
    await page.click('#economy summary');
    await page.click('[data-view=regions]');
  }
  await page.waitForFunction(() => window.__TOWN_READY__, null, { timeout: 60000 });
  const receipt = await page.evaluate(() => {
    const click = selector => document.querySelector(selector).click();
    click('#economy summary');
    click('[data-view=regions]');
    click('#rail-network');
    const card = document.querySelector('#rail-mills .mill');
    const buy = card.querySelector('.mill-market button');
    const price = Number(buy.dataset.price);
    buy.click();
    const feedback = card.querySelector('[aria-live]').textContent;
    const follow = card.querySelector('[data-camera=Freight]');
    if (follow.hidden) throw new Error('Flight unavailable');
    follow.click();
    return { price, feedback, next: Number(buy.dataset.price) };
  });
  assert.equal(receipt.next, receipt.price - 1);
  assert.match(receipt.feedback, /Bought 1 power/);
  await page.waitForFunction(() => document.querySelector('#exit-fleet').textContent.includes('2 alloy → Relay Basin'));
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/freight.png' });
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.__town__.transport().camera), false);
  await open();
  const dispatch = page.locator('#rail-mills button').first();
  assert.match(await dispatch.textContent(), /Auto-send alloy → Relay Basin/);
  await dispatch.click();
  assert.equal(await dispatch.getAttribute('aria-pressed'), 'true');
  await page.click('#rail-network');
  const jobs = () => page.textContent('#rail-jobs');
  assert.equal(await jobs(), '2/2 jobs filled');
  await page.click('#rail-workshop');
  assert.equal(await jobs(), '3/4 jobs filled');
  await page.click('#rail-housing');
  await page.click('#rail-visit');
  await page.selectOption('#rail-resident', '3');
  assert.match(await page.textContent('#rail-activity'), /Bay 3 · Technician/);
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/city.png' });
  await page.click('#rail-shift');
  assert.match(await page.textContent('#rail-activity'), /Unassigned/);
  await page.click('#rail-visit');
  await page.reload();
  await open();
  assert.equal(await jobs(), '2/2 jobs filled');
  assert.match(await page.textContent('#rail-beds'), /\/5 beds/);
  await page.click('#rail-shift');
  assert.match(await jobs(), /\/4 jobs filled/);
  await page.click('#rail-network');
  assert.equal(await dispatch.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(errors, []);
  console.log('PASS settlement cutaway, employment controls and reload');
} finally {
  await browser?.close();
  await server.close();
}
