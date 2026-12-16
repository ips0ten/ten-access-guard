// Run with Node after installing the repository's pinned dev dependencies.
// Optionally set PLAYWRIGHT_BROWSER_BIN as for tests/portable.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { captureFocus, compareFocus } from '../src/focus.mjs';

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_BROWSER_BIN,
  chromiumSandbox: process.env.E2E_ISOLATED_NO_SANDBOX !== '1',
  args: ['--disable-background-networking'],
});

const markup = `<!doctype html>
<title>Nested modal focus fixture</title>
<button id="page-opener">Edit delivery</button>
<dialog id="parent" aria-labelledby="parent-title">
  <h1 id="parent-title">Edit delivery</h1>
  <button id="child-opener" autofocus>Verify address</button>
  <button id="wrong-opener">Other delivery options</button>
  <dialog id="child" aria-labelledby="child-title">
    <h2 id="child-title">Verify address</h2>
    <button id="child-control" autofocus>Confirm</button>
  </dialog>
</dialog>`;
const named = target => ({ focus: 'named', target });
const targets = {
  'page-opener': '#page-opener',
  'child-opener': '#child-opener',
  'wrong-opener': '#wrong-opener',
  'child-control': '#child-control',
};
const receipts = [];

try {
  for (const broken of [false, true]) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await context.route('**/*', route => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      await page.setContent(markup);
      await page.evaluate(broken => {
        const find = id => document.getElementById(id);
        const parent = find('parent');
        const child = find('child');
        find('page-opener').addEventListener('click', () => parent.showModal());
        find('child-opener').addEventListener('click', () => child.showModal());
        child.addEventListener('close', () => {
          if (broken) find('wrong-opener').focus();
          child.dataset.settled = 'true';
        });
        parent.addEventListener('close', () => { parent.dataset.settled = 'true'; });
      }, broken);

      const currentFocus = () => page.evaluate(captureFocus, { targets });
      const layers = () => page.evaluate(() => ['parent', 'child'].map(id =>
        document.getElementById(id).open));
      const escape = async closed => {
        await page.keyboard.press('Escape');
        await page.locator('#' + closed + '[data-settled="true"]').waitFor({ state: 'attached' });
      };
      await page.locator('#page-opener').focus();
      await page.keyboard.press('Enter');
      assert.deepEqual(await currentFocus(), { ...named('child-opener'), selection: null });
      await page.keyboard.press('Enter');
      assert.deepEqual(await layers(), [true, true]);
      const childBefore = await currentFocus();
      await escape('child');
      assert.deepEqual(await layers(), [true, false]);
      const restored = await currentFocus();
      const first = compareFocus({
        id: 'close-child',
        action: 'escape',
        before: named('child-control'),
        after: named('child-opener'),
      }, childBefore, restored);

      await escape('parent');
      assert.deepEqual(await layers(), [false, false]);
      const last = compareFocus({
        id: 'close-parent',
        action: 'escape',
        before: named(broken ? 'wrong-opener' : 'child-opener'),
        after: named('page-opener'),
      }, restored, await currentFocus());
      assert.equal(first.pass, !broken);
      assert.equal(last.pass, true);
      if (broken) assert.deepEqual(first.mismatches, [
        { checkpoint: 'after', field: 'target', expected: 'child-opener', observed: 'wrong-opener' },
      ]);
      receipts.push({ broken, firstEscape: first, secondEscape: last });
    } finally {
      await context.close();
    }
  }
  console.log(JSON.stringify({ engine: 'chromium', version: browser.version(), receipts }, null, 2));
} finally {
  await browser.close();
}
