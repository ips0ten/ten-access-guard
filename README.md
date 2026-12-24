# Ten Access Guard

**Keep keyboard focus when the DOM changes.** Compare the focused target and,
when requested, the start, end and direction of a text selection at two explicit
checkpoints. One standalone JS module, no runtime dependencies, no model.
[العربية](docs/README.ar.md) · [Validation evidence](docs/validation.md)

A control can still be focused but lose its backward selection after being
rebuilt. An end-only `toBeFocused()` assertion won't catch that. Access Guard
adds a small JSON receipt with the action label, expected and observed states,
and the mismatched fields. It does not drive the browser or guess what should
happen; keep your existing runner, actions and waiting strategy.

## Use in your test

Copy [`src/focus.mjs`](src/focus.mjs) with [the MIT license](LICENSE) into your
tests. No npm install is required for the helper. With Playwright:

```js
import { captureFocus, compareFocus, assertFocus } from './focus.mjs';

// Arrange first: get keyboard focus onto an input with a backward selection.
const options = { targets: { search: '#search' }, selectionFor: ['search'] };
const selected = { focus: 'named', target: 'search',
  selection: { start: 2, end: 6, direction: 'backward' } };

const before = await page.evaluate(captureFocus, options);
await page.keyboard.press('Enter');
await page.getByTestId('results-ready').waitFor(); // app-specific readiness
const after = await page.evaluate(captureFocus, options);
const receipt = compareFocus({
  id: 'search-refresh', action: 'enter', before: selected, after: selected,
}, before, after);

await testInfo.attach('focus-receipt', {
  body: JSON.stringify(receipt, null, 2), contentType: 'application/json',
});
assertFocus(receipt);
```

With [e2e](https://e2e.com/), use the same `captureFocus` call via
`browser.evaluate`; [these fixtures](tests/focus.e2e.ts) are working examples.
For a list fallback, use `{ focus: 'named', target: 'filter' }` after removal,
without a selection expectation. Omission ignores selection; explicit `null`
requires that no selection was captured. Unregistered focus is `unmapped`;
focus on the body or root is `document`. A selector matching multiple elements
is an error, not a successful match. Aliases should be fixed and distinct.

## What this covers

Use stable CSS selectors and **static** lowercase aliases/action labels. Opt
into selection only for synthetic or approved fields. The receipt stores those
labels, state and numeric offsets, not input values, selectors, accessibility
names, DOM, traces or screenshots. Offsets are DOM UTF-16 code units, not
grapheme or visual RTL positions. Your runner may collect additional
information separately; configure its artifacts accordingly.

This is a pair of DOM checkpoints, not a history of every focus event, a visible
focus check, a keyboard trap audit, or a screen reader test. It covers
light-DOM focus in the current document and supported input/textarea types.
Iframes, shadow trees (including closed roots), `contenteditable`, browser
chrome, virtual focus such as `aria-activedescendant`, and native assistive
technology are outside scope. For a known opaque focus boundary (such as a
closed-shadow host), explicitly declare its static alias in `opaqueTargets`:
`{ targets: { host: "#host" }, opaqueTargets: ["host"] }`. The alias must
be declared in `targets`. When the marked host is active, the receipt returns
`unsupported`, including when the host itself has focus. This is opt-in; the
helper cannot infer a closed root or detect its internal focus changes. Unmarked
closed hosts can still appear as ordinary named focus. Use plain [Playwright focus assertions](https://playwright.dev/docs/api/class-locatorassertions#locator-assertions-to-be-focused)
for a one-off check, [KeyTrail](https://github.com/PerchAnton/keytrail) for
prebuilt Playwright dialog, tabs or form-error journeys, and manual checks plus
an accessibility scanner for wider coverage.

## Run the examples

Requires Node.js 24 (at least 24.8), npm and a supported test browser.
The browser runner dependencies below are only for developing this repo.

```sh
npm ci --ignore-scripts
npm test
npm exec -- playwright-core install chromium
npm run test:gate
npm run test:portable
```

If Linux lacks browser system libraries, see
[Playwright's browser install guide](https://playwright.dev/docs/browsers).
For an existing disposable Chromium, set `CHROMIUM_BIN` when running the e2e
gate and `PLAYWRIGHT_BROWSER_BIN` for the Playwright smoke test. `PLAYWRIGHT_ENGINE=firefox`
selects Firefox for the portability test. To use the pinned Firefox build, run
`npm exec -- playwright-core install firefox`, then
`PLAYWRIGHT_ENGINE=firefox npm run test:portable`. For the pinned WebKit build,
run `npm exec -- playwright-core install webkit`, then
`PLAYWRIGHT_ENGINE=webkit npm run test:portable`. This checks Playwright WebKit,
not Safari. Only in an isolated environment that cannot run a Chromium sandbox,
set `E2E_ISOLATED_NO_SANDBOX=1` explicitly; never use that mode on untrusted
pages. The gate runs a loopback fixture server,
reports a successful exit only when fixed and intentionally broken cases
behave as expected, and saves structured receipts under `.evidence/`.

Run the separate [nested-dialog fixture](tests/nested-dialog-chromium.mjs) with
`node tests/nested-dialog-chromium.mjs` after installing the development
dependencies and Chromium as shown above. To use an existing Chromium, set
`PLAYWRIGHT_BROWSER_BIN`. Verified on Linux Chromium, this fixture checks focus
after each Escape and catches a wrong inner-dialog focus return even when final
focus is correct. It is not run by `npm test` or the portable smoke test.

The separate closed-shadow fixture, `PLAYWRIGHT_BROWSER_BIN=/path/to/chromium node tests/closed-shadow-chromium.mjs`, demonstrates the opt-in boundary and unaffected controls.

Two more opt-in Chromium fixtures use the same dependencies and optional
`PLAYWRIGHT_BROWSER_BIN`:

- `node tests/sibling-frames-chromium.mjs` detects focus returning to the
  wrong same-origin frame despite identical control IDs.
- `node tests/focus-visibility-chromium.mjs` distinguishes a visible focused
  control from offscreen and covered ones. Its synthetic opaque cover can
  hide the control even when viewport intersection is positive and the
  control is the hit-test target.

These fixtures are separate from `npm test` and the portable smoke test.
They do not add frame traversal or visual assertions to the helper.
The visibility fixture was verified on headless Chromium 143 on Linux;
it is not a general visibility or accessibility conformance check.

## Where it came from

[Omnix #9](https://github.com/bibek200620/Omnix-App/issues/9) describes selection
lost after an asynchronous refresh, [Reefglass #108](https://github.com/opethlike/reefglass-aquarium/issues/108)
focus lost after removing a row, and [Guestroll #85](https://github.com/achedon12/guestroll/issues/85)
focus left behind or not restored by a viewer. The fixtures here are original
simplifications, not tests of those repositories, and contain no upstream code.
See the [W3C keyboard guidance](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_focus_persistence)
and [validation evidence](docs/validation.md) for the specific checks.
Built with AI assistance; MIT-licensed.
