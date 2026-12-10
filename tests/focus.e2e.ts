import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { assertFocus, captureFocus, compareFocus } from '../src/focus.mjs';

const broken = process.env.ACCESS_GUARD_MUTANT === '1';
const url = (fixture: string) => '/' + fixture + '.html' + (broken ? '?broken' : '');
const named = (target: string) => ({ focus: 'named', target });
const search = { targets: { query: '#query', refresh: '#refresh' }, selectionFor: ['query'] };
const list = { targets: { filter: '#filter', 'remove-blue': '#remove-blue', 'remove-green': '#remove-green' } };
const dialog = { targets: { first: '#first', second: '#second', next: '#next', close: '#close' } };
const selection = { start: 2, end: 6, direction: 'backward' };
type Receipt = ReturnType<typeof compareFocus>;

function verify(receipt: Receipt, width: number) {
  const directory = process.env.ACCESS_GUARD_RECEIPTS;
  if (directory) {
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, receipt.id + '-' + width + '.json'), JSON.stringify(receipt, null, 2) + '\n');
  }
  assertFocus(receipt);
}

test.describe('Delayed RTL search replacement', () => {
  test.beforeEach(async ({ app, screen, browser }) => {
    await app.open(url('search'));
    await screen.getByRole('textbox', 'بحث').waitFor();
    await browser.keyboard.press('Tab');
    await browser.evaluate(({ start, end }) => {
      const input = document.querySelector<HTMLInputElement>('#query')!;
      input.setSelectionRange(start, end, 'backward');
      Object.assign(window, { originalFixtureInput: input });
    }, selection);
  });

  test('preserves a backward selection across Enter and an async input replacement', async ({ screen, browser }) => {
    const before = await browser.evaluate(captureFocus, search);
    await browser.keyboard.press('Enter');
    await browser.evaluate(() => (window as any).finishFixtureRequest());
    await screen.getByText('تم التحديث').waitFor();
    const after = await browser.evaluate(captureFocus, search);
    const replaced = await browser.evaluate(() => (window as any).originalFixtureInput !== document.querySelector('#query'));
    const width = await browser.evaluate(() => window.innerWidth);
    const query = { ...named('query'), selection };

    await expect(screen.getByRole('textbox', 'بحث')).toBeFocused();
    expect(replaced).toBe(true);
    verify(compareFocus({ id: 'rtl-search-replace', action: 'enter', before: query, after: query }, before, after), width);
  });

  test('does not steal focus after Tab away while the response is pending', async ({ screen, browser }) => {
    await browser.keyboard.press('Enter');
    const before = await browser.evaluate(captureFocus, search);
    await browser.keyboard.press('Tab');
    await browser.evaluate(() => (window as any).finishFixtureRequest());
    await screen.getByText('تم التحديث').waitFor();
    const after = await browser.evaluate(captureFocus, search);
    const width = await browser.evaluate(() => window.innerWidth);

    verify(compareFocus({ id: 'rtl-search-leave', action: 'tab', before: named('query'), after: named('refresh') }, before, after), width);
  });
});

test.describe('Removal of the second filtered item', () => {
  test('Enter lands on the declared fallback and leaves the first item intact', async ({ app, screen, browser }) => {
    await app.open(url('list'));
    await screen.getByRole('button', 'Remove green mug').waitFor();
    for (let n = 0; n < 3; n++) await browser.keyboard.press('Tab');
    const before = await browser.evaluate(captureFocus, list);
    await browser.keyboard.press('Enter');
    const after = await browser.evaluate(captureFocus, list);
    const width = await browser.evaluate(() => window.innerWidth);
    const count = await screen.getByRole('button', 'Remove green mug').count();

    expect(count).toBe(0);
    await expect(screen.getByRole('button', 'Remove blue mug')).toBeVisible();
    verify(compareFocus({ id: 'list-remove-second', action: 'enter', before: named('remove-green'), after: named('filter') }, before, after), width);
  });
});

test.describe('Native modal focusing and return', () => {
  test.beforeEach(async ({ app, screen, browser }) => {
    await app.open(url('dialog'));
    await screen.getByRole('button', 'Open second image').waitFor();
    await browser.keyboard.press('Tab');
    await browser.keyboard.press('Tab');
    await browser.keyboard.press('Enter');
    await screen.getByRole('dialog', 'Image details').waitFor();
  });

  test('Tab starts from the initial modal control and stays inside it', async ({ browser }) => {
    const before = await browser.evaluate(captureFocus, dialog);
    await browser.keyboard.press('Tab');
    const after = await browser.evaluate(captureFocus, dialog);
    const width = await browser.evaluate(() => window.innerWidth);

    verify(compareFocus({ id: 'dialog-tab-inside', action: 'tab', before: named('next'), after: named('close') }, before, after), width);
  });

  test('Escape returns to the actual second opener, not the first', async ({ browser }) => {
    const before = await browser.evaluate(captureFocus, dialog);
    await browser.keyboard.press('Escape');
    // The native close event is async; wait on the fixture's settled state.
    await browser.evaluate(() => {
      const viewer = document.querySelector('dialog')!;
      if (viewer.dataset.settled) return true;
      return new Promise(resolve => viewer.addEventListener('close', () => resolve(true), { once: true }));
    });
    const after = await browser.evaluate(captureFocus, dialog);
    const width = await browser.evaluate(() => window.innerWidth);

    verify(compareFocus({ id: 'dialog-return-second', action: 'escape', before: named('next'), after: named('second') }, before, after), width);
  });
});
