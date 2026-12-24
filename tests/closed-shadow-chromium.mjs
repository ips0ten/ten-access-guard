import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright-core';
import { captureFocus, compareFocus } from '../src/focus.mjs';

// Keep the original filename, default engine and receipt schema for existing users.
const engine = process.env.PLAYWRIGHT_ENGINE ?? 'chromium';
const engines = new Map([['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]);
const kind = engines.get(engine);
if (!kind) throw new Error('Choose chromium, firefox, or webkit');
const browser = await kind.launch({
  executablePath: process.env.PLAYWRIGHT_BROWSER_BIN,
  ...(engine === 'chromium'
    ? { chromiumSandbox: process.env.E2E_ISOLATED_NO_SANDBOX !== '1', args: ['--disable-background-networking'] }
    : {}),
});
const targets = { host: '#host', plain: '#plain', open: '#open' };
const marked = { targets, opaqueTargets: ['host'] };
const unmarked = { targets };
const named = target => ({ focus: 'named', target, selection: null });
const unsupported = { focus: 'unsupported', target: null, selection: null };
const expectation = { id: 'closed-host', action: 'move-focus', before: named('host'), after: named('host') };

try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await context.route('**/*', async route => {
      if (route.request().url() !== 'http://fixture.test/') return route.abort();
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="en"><title>Fixture</title><div id="host" tabindex="0"></div><button id="plain">Plain</button><div id="open" tabindex="0"></div>' });
    });
    const page = await context.newPage();
    await page.goto('http://fixture.test/');
    await page.evaluate(() => {
      const host = document.querySelector('#host');
      const closed = host.attachShadow({ mode: 'closed' });
      closed.innerHTML = '<button id="a">A</button><button id="b">B</button>';
      const open = document.querySelector('#open').attachShadow({ mode: 'open' });
      open.innerHTML = '<button id="inside">Inside</button>';
      window.focusFixture = where => {
        if (where === 'a' || where === 'b') closed.querySelector('#' + where).focus();
        else if (where === 'inside') open.querySelector('#inside').focus();
        else document.querySelector('#' + where).focus();
        return { active: document.activeElement.id, inner: closed.activeElement?.id ?? null, opaque: host.shadowRoot === null };
      };
    });
    const a = await page.evaluate(() => window.focusFixture('a'));
    const beforeUnmarked = await page.evaluate(captureFocus, unmarked);
    const before = await page.evaluate(captureFocus, marked);
    const b = await page.evaluate(() => window.focusFixture('b'));
    const afterUnmarked = await page.evaluate(captureFocus, unmarked);
    const after = await page.evaluate(captureFocus, marked);
    assert.deepEqual(a, { active: 'host', inner: 'a', opaque: true });
    assert.deepEqual(b, { active: 'host', inner: 'b', opaque: true });
    assert.deepEqual(beforeUnmarked, named('host'));
    assert.deepEqual(afterUnmarked, named('host'));
    const falsePass = compareFocus(expectation, beforeUnmarked, afterUnmarked);
    assert.equal(falsePass.pass, true);
    assert.deepEqual(before, unsupported);
    assert.deepEqual(after, unsupported);
    const guarded = compareFocus(expectation, before, after);
    assert.equal(guarded.pass, false);
    const host = await page.evaluate(() => window.focusFixture('host'));
    assert.deepEqual(host, { active: 'host', inner: null, opaque: true });
    assert.deepEqual(await page.evaluate(captureFocus, unmarked), named('host'));
    assert.deepEqual(await page.evaluate(captureFocus, { targets, opaqueTargets: [] }), named('host'));
    assert.deepEqual(await page.evaluate(captureFocus, marked), unsupported);
    await page.evaluate(() => window.focusFixture('plain'));
    assert.deepEqual(await page.evaluate(captureFocus, marked), named('plain'));
    await page.evaluate(() => window.focusFixture('inside'));
    assert.deepEqual(await page.evaluate(captureFocus, marked), unsupported);
    await assert.rejects(page.evaluate(captureFocus, { targets, opaqueTargets: ['missing'] }), /opaqueTargets must name declared targets/);
    console.log(JSON.stringify({ version: browser.version(), native: { a, b }, unmarked: falsePass, guarded, controls: { directHost: 'unsupported', plain: 'named', open: 'unsupported', unknown: 'rejected' } }, null, 2));
  } finally { await context.close(); }
} finally { await browser.close(); }
