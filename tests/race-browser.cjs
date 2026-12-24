const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const url = process.env.TEST_URL || 'http://127.0.0.1:8760/';
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN, args:['--no-sandbox']});
  try {
    for (const [mode, profile] of [['normal', {}], ['mobile', devices['Pixel 7']]]) {
      const ctx = await browser.newContext(profile);
      try {
        await ctx.addInitScript(() => {
          const Native = window.Worker;
          window.aiCalls = [];
          window.Worker = class extends Native {
            constructor(url, options) {
              super(url, options);
              this.isAI = String(url).includes('AiWorker');
              if (this.isAI) {
                this.addEventListener('message', ({data}) => {
                  const call = window.aiCalls.find((item) => item.worker === this && !item.received);
                  if (call) {call.received = true; call.error = data.response.error;}
                });
              }
            }
            postMessage(data, ...rest) {
              if (this.isAI) window.aiCalls.push({worker: this, received:false});
              return super.postMessage(data, ...rest);
            }
          };
        });
        await ctx.route('**/modules/ConfigState.js', async route => {
          const response = await route.fetch();
          const body = (await response.text()).replace('safetyZone: 1, materialOpponent: 6, maxStackSize: 3','safetyZone: 1, materialOpponent: 0, maxStackSize: 1');
          await route.fulfill({response, body});
        });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(url + '#sectHome');
        const cells = page.locator('#sectHome .boardCell');
        const snapshot = () => cells.locator('use').evaluateAll(elements => elements.map(el => el.getAttribute('href')));
        await cells.nth(6).locator('use').waitFor({state:'attached'});
        const initial = await snapshot();
        const move = async (from, to) => {
          const cell = cells.nth(from);
          // The existing board prepares a selection on mouseover.
          await cell.hover();
          await cell.click();
          assert.ok(await cells.nth(to).evaluate(el => el.classList.contains('click')));
          await cells.nth(to).click();
        };
        await move(6,12);
        await page.waitForFunction(() => window.aiCalls.length === 1);
        await page.waitForFunction(initial => {
          const poses = [...document.querySelectorAll('#sectHome .boardCell use')].map(el => el.getAttribute('href'));
          return poses.slice(18).some((v,i) => v !== initial[18+i]);
        }, initial);
        assert.notEqual((await snapshot())[6],initial[6]);
        assert.equal(await page.locator('dialog[open]').count(), 0);
        await move(7,13);
        await page.waitForFunction(() => window.aiCalls[1]?.received === true);
        assert.equal(await page.evaluate(() => window.aiCalls[1].error), false);
        assert.deepEqual(errors, []);
        console.log('PASS',mode);
      } finally {await ctx.close();}
    }
  } finally {await browser.close();}
})().catch(err => {console.error(err); process.exitCode = 1;});