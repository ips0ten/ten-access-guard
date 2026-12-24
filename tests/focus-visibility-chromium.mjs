// Shows why a focused target and positive viewport intersection aren't visual proof.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { captureFocus } from '../src/focus.mjs';

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_BROWSER_BIN,
  chromiumSandbox: process.env.E2E_ISOLATED_NO_SANDBOX !== '1',
  args: ['--disable-background-networking'],
});
const area = { x: 24, y: 24, width: 144, height: 88 };
const cases = [
  ['visible',       [1, 'target', true, true]],
  ['offscreen',     [0, null, false, false]],
  ['opaque',        [1, 'cover', false, false]],
  ['non-hit-cover', [1, 'target', false, false]],
];
const results = [];

try {
  for (const [id, expected] of cases) {
    const context = await browser.newContext({
      viewport: { width: 320, height: 240 }, deviceScaleFactor: 1, serviceWorkers: 'block',
    });
    try {
      await context.route('**/*', route => route.abort());
      const page = await context.newPage();
      await page.setContent(`<!doctype html>
        <title>Focus and visibility fixture</title>
        <style>
          body { margin: 0; min-height: 1200px; background: white; }
          #sticky { position: sticky; top: 0; z-index: 1; }
          #cover { position: absolute; width: 144px; height: 88px;
                   left: 24px; top: 24px; background: #1468b3; }
          #target { position: absolute; left: 48px; top: 48px; width: 96px;
                    height: 40px; border: 0; color: white; background: #1b7938; }
          #target:focus-visible { outline: 4px solid #c02148; outline-offset: 2px; }
        </style>
        <div id="sticky"><div id="cover" hidden></div></div>
        <button id="target">Continue</button>`);
      await page.keyboard.press('Tab');
      const observed = await page.evaluate(captureFocus, { targets: { button: '#target' } });
      assert.deepEqual(observed, { focus: 'named', target: 'button', selection: null }, id);

      const { ratio, hit } = await page.evaluate(async id => {
        const target = document.querySelector('#target');
        const cover = document.querySelector('#cover');
        if (id === 'offscreen') window.scrollTo(0, 800);
        if (id === 'opaque' || id === 'non-hit-cover') cover.hidden = false;
        if (id === 'non-hit-cover') cover.style.pointerEvents = 'none';
        const ratio = await new Promise(resolve => {
          const observer = new IntersectionObserver(([entry]) => {
            observer.disconnect();
            resolve(entry.intersectionRatio);
          });
          observer.observe(target);
        });
        const rect = target.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return { ratio, hit: hit?.id ?? null };
      }, id);
      // Pixel buffer is synthetic and never written to disk or added to receipts.
      const image = await page.screenshot({ clip: area });
      const { buttonPaint, outlinePaint } = await page.evaluate(async bytes => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const colorAt = (x, y, color) => {
          const pixel = ctx.getImageData(x, y, 1, 1).data;
          return color.every((value, i) => value === pixel[i]);
        };
        return {
          buttonPaint: colorAt(32, 40, [27, 121, 56, 255]),
          outlinePaint: colorAt(20, 40, [192, 33, 72, 255]),
        };
      }, [...image]);
      assert.deepEqual([ratio, hit, buttonPaint, outlinePaint], expected, id);
      results.push({ id, focus: observed.target, ratio, hit, buttonPaint, outlinePaint });
    } finally {
      await context.close();
    }
  }
  console.log(JSON.stringify({ engine: 'chromium', version: browser.version(), results }, null, 2));
} finally {
  await browser.close();
}
