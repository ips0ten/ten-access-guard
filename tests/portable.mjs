import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { captureFocus, compareFocus } from '../src/focus.mjs';

const engine = process.env.PLAYWRIGHT_ENGINE ?? 'chromium';
const engines = new Map([['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]);
const kind = engines.get(engine);
if (!kind) throw new Error('Choose chromium, firefox, or webkit');
const executablePath = process.env.PLAYWRIGHT_BROWSER_BIN;
const scoped = process.env.E2E_ISOLATED_NO_SANDBOX === '1';
const browser = await kind.launch({ executablePath, ...(engine === 'chromium'
  ? { chromiumSandbox: !scoped, args: ['--disable-background-networking'] } : {}) });
const named = target => ({ focus: 'named', target });
const results = [];

try {
  for (const broken of [false, true]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try {
      // Firefox rejects even intercepted navigations in offline mode. Fulfill
      // only our synthetic fixture documents; send nothing to the network.
      await ctx.route('**/*', async route => {
        const { origin, pathname: name } = new URL(route.request().url());
        if (origin !== 'http://fixture.test' || !['/search.html', '/list.html'].includes(name)) {
          return route.abort();
        }
        const body = await readFile(new URL('../fixtures' + name, import.meta.url));
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
      });
      const page = await ctx.newPage();
      const q = { targets: { query: '#query' }, selectionFor: ['query'] };
      const want = { ...named('query'), selection: { start: 2, end: 6, direction: 'backward' } };
      await page.goto('http://fixture.test/search.html' + (broken ? '?broken' : ''));
      await page.keyboard.press('Tab');
      await page.locator('#query').evaluate(e => e.setSelectionRange(2, 6, 'backward'));
      const searchBefore = await page.evaluate(captureFocus, q);
      await page.keyboard.press('Enter');
      await page.evaluate(() => window.finishFixtureRequest());
      await page.locator('#done').waitFor();
      const searchAfter = await page.evaluate(captureFocus, q);
      const search = compareFocus({ id: 'rtl-search-replace', action: 'enter', before: want, after: want }, searchBefore, searchAfter);
      assert.equal(search.pass, !broken);
      if (broken) assert.equal(search.mismatches[0].observed.direction, 'forward');
      results.push({ broken, ...search });

      await page.goto('http://fixture.test/list.html' + (broken ? '?broken' : ''));
      const options = { targets: { 'remove-green': '#remove-green', filter: '#filter' } };
      for (let n = 0; n < 3; n++) await page.keyboard.press('Tab');
      const listBefore = await page.evaluate(captureFocus, options);
      await page.keyboard.press('Enter');
      const listAfter = await page.evaluate(captureFocus, options);
      const list = compareFocus({ id: 'list-remove-second', action: 'enter', before: named('remove-green'), after: named('filter') }, listBefore, listAfter);
      assert.equal(list.pass, !broken);
      assert.equal(await page.locator('#green').count(), 0);
      assert.equal(await page.locator('#blue').count(), 1);
      if (broken) assert.equal(list.observed.after.focus, 'document');
      results.push({ broken, ...list });
    } finally { await ctx.close(); }
  }
  console.log(JSON.stringify({ engine, version: browser.version(), results }, null, 2));
} finally { await browser.close(); }
