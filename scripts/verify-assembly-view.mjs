import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createTownStore } from '../src/town/townStore.js';

let fixture;
const town = createTownStore({ getItem: () => null, setItem: (key, value) => { fixture = { key, value }; } });
const state = town.getState();
for (const site of state.missions.regions) site.mapped = true;
state.region[0] = { level: 1, council: { remaining: .5 }, pacts: { 1: { talks: .25 } } };
state.region[1] = { level: 1, supply: { kits: 0, input: 0, service: 59.5 } };
state.region[2] = structuredClone(state.region[1]);
state.region[1].pacts = { 2: { strain: 2 } };
town.save();
const server = await createServer({ server: { host: '127.0.0.1', port: 5219, hmr: false } });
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
  assert.equal(await page.locator('.delegate:visible').count(), 3);
  assert.equal(await page.locator('.pact:visible').count(), 3);
  await page.waitForFunction(() => document.querySelector('.pact').textContent.includes('Kits sent → 1'),
    null, { timeout: 90000 });
  mkdirSync('shots', { recursive: true });
  await page.screenshot({ path: 'shots/assembly.png' });
  const button = page.locator('.pact').first().locator('button:visible');
  assert.equal(await button.textContent(), 'End agreement');
  await button.evaluate(node => node.click());
  assert.equal(await button.textContent(), 'Propose mutual aid');
  await button.evaluate(node => node.click());
  assert.equal(await button.textContent(), 'Cancel talks');
  // Glass Flats missed service at the same time as the approved transfer.
  assert.equal(await page.locator('#rail-diplomacy').textContent(), 'Regional assembly · 1 pending · 1 dispute');
  const proposal = page.locator('.pact.pending');
  assert.match(await proposal.innerText(), /Glass Flats requests aid/);
  assert.match(await proposal.innerText(), /Trust 0\/3/);
  await proposal.evaluate(node => node.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: 'shots/assembly-request.png' });
  const council = page.locator('#rail-council');
  assert.match(await council.innerText(), /3\/3 · Aid from Copper Ridge to Glass Flats/);
  await council.evaluate(node => node.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: 'shots/regional-council.png' });
  await council.getByText('Approve relief talks').click();
  assert.match(await council.innerText(), /Approved this session/);
  assert.match(await page.locator('.pact').nth(1).innerText(), /Negotiating/);
  assert.equal(await page.locator('.pact.pending').count(), 0);
  const dispute = page.locator('.pact.disputed');
  assert.match(await dispute.innerText(), /Dispute/);
  assert.match(await page.locator('.delegate').nth(1).innerText(), /Reputation 30\/100/);
  await dispute.evaluate(node => node.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: 'shots/dispute.png' });
  await dispute.getByText('Start mediation', { exact: false }).click({ timeout: 60000 });
  assert.match(await dispute.innerText(), /Mediating/);
  assert.deepEqual(errors, []);
  console.log('PASS assembly delegates, automatic aid, withdrawal, proposals and mediation');
} finally {
  await browser?.close();
  await server.close();
}
