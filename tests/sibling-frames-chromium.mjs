// Same-origin Chromium fixture; the top-level helper does not traverse frames.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { captureFocus } from '../src/focus.mjs';

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_BROWSER_BIN,
  chromiumSandbox: process.env.E2E_ISOLATED_NO_SANDBOX !== '1',
  args: ['--disable-background-networking'],
});
const unsupported = { focus: 'unsupported', target: null, selection: null };
const receipts = [];
try {
  for (const broken of [false, true]) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await context.route('**/*', route => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      await page.setContent(`
        <iframe id="a" title="First editor" srcdoc="<input id='editor' aria-label='Editor'>"></iframe>
        <iframe id="b" title="Second editor" srcdoc="<input id='editor' aria-label='Editor'>"></iframe>
      `);
      const first = page.frameLocator('#a');
      const second = page.frameLocator('#b');
      await first.locator('#editor').focus();
      await second.locator('#editor').waitFor();
      await page.keyboard.press('Tab');
      const inspect = () => page.evaluate(() => {
        const frame = document.activeElement;
        const a = document.getElementById('a').contentDocument;
        const b = document.getElementById('b').contentDocument;
        return {
          frame: frame.id,
          activeAlias: frame.contentDocument?.activeElement?.id ?? null,
          targetOwnsFocus: b.hasFocus(),
          targetAlias: b.activeElement?.id ?? null,
          sourceOwnsFocus: a.hasFocus(),
        };
      });
      const expected = {
        frame: 'b', activeAlias: 'editor', targetOwnsFocus: true,
        targetAlias: 'editor', sourceOwnsFocus: false,
      };
      assert.deepEqual(await inspect(), expected);
      assert.deepEqual(await page.evaluate(captureFocus, { targets: { a: '#a', b: '#b' } }), unsupported);

      await page.evaluate(broken => {
        const a = document.getElementById('a').contentDocument;
        requestAnimationFrame(() => {
          const prior = a.getElementById('editor');
          const replacement = prior.cloneNode();
          prior.replaceWith(replacement);
          if (broken) replacement.focus();
          a.body.dataset.mutationComplete = 'true';
        });
      }, broken);
      await first.locator('body[data-mutation-complete="true"]').waitFor({ state: 'attached' });
      const after = await inspect();
      assert.equal(after.activeAlias, 'editor', 'An alias alone cannot distinguish the two frames');
      if (broken) {
        assert.equal(after.frame, 'a');
        assert.equal(after.targetOwnsFocus, false);
        assert.equal(after.sourceOwnsFocus, true);
      } else {
        assert.deepEqual(after, expected);
      }
      assert.deepEqual(await page.evaluate(captureFocus, { targets: { a: '#a', b: '#b' } }), unsupported);
      receipts.push({ broken, evidence: after });
    } finally {
      await context.close();
    }
  }
  console.log(JSON.stringify({ engine: 'chromium', version: browser.version(), receipts }, null, 2));
} finally {
  await browser.close();
}
