# Validation

Each example is original and models one independently reported focus problem.
Its corrected and deliberately defective implementations use the same test and
input. A single final focus assertion still passes on the search mutant; the
extra receipt shows that the range remains `2..6` but `backward` became `forward`.

| Fixture | Defect injected | Report field |
| --- | --- | --- |
| Arabic RTL search | Direction reset after async replacement | `after.selection` |
| Filtered list | Removed focused second button without moving focus | `after.focus`, `after.target` |
| Native dialog | Returned to the first button instead of the actual second opener | `after.target` |

Controls: moving away while the search is pending must not steal focus;
pressing Tab from the dialog's initial control must stay inside. The list test
also confirms the first item remains. All controls pass in both fixture modes.

The little helper is the same across the three surfaces: only CSS targets,
expected states and test actions differ. Playwright itself can assert these
conditions with hand-written observations; the advantage here is a consistent,
minimal JSON receipt across tests and runners, not wider coverage by default.
No real user data, external browser pages or usage metrics were involved.

## Verification snapshot

Node.js 24.22.3, Linux, Chromium 143.0.7499.0, e2e 0.26.1 and its web engine
0.17.2. Eight Node tests passed. The [e2e gate](../evidence/e2e-gate.json) passed
all ten corrected checks at 390 and 1280 CSS pixels, identified the three
injected defects at both widths, and kept four unaffected control checks green.
Here is a [direction-only failure receipt](../evidence/example-rtl-receipt.json).

The independent [Playwright-core 1.65.1 smoke run](../evidence/playwright-chromium.json)
reused the same module for Arabic search and item removal: both correct cases
passed and both deliberate faults were recognized. This snapshot does not
establish Firefox, Safari, native screen reader or production compatibility.

### Firefox portability follow-up

With the pinned Playwright-core 1.65.1 and Firefox 159.0 on Linux, the previous
smoke test stopped at the first navigation with `NS_ERROR_OFFLINE`. The revised
test fulfills only its synthetic fixture routes and aborts other page requests,
rather than setting the whole browser context offline. The same test passed
both corrected cases and caught both injected faults in two identical runs.
The [Firefox receipt](../evidence/playwright-firefox.json) shows the `2..6`
selection stayed backward after a correct refresh and became forward in the
deliberately broken case. The Chromium smoke test and ten corrected e2e checks
also passed. These are not Safari or native assistive technology tests.

### WebKit portability follow-up

The pinned Playwright-core 1.65.1 and headless WebKit 27.2 (Linux WPE)
passed the two unchanged portable cases and caught both injected faults.
Two runs produced identical [receipts](../evidence/playwright-webkit.json):
the Arabic search preserved a backward selection at offsets `2..6` (forward
in the fault case), and second-item removal moved focus to the filter (document
focus in the fault case). This is engine coverage, not a Safari, physical
keyboard, or native assistive-technology test.

### Explicit opaque focus boundaries

A synthetic closed-shadow fixture with two native buttons changed internal
focus from `a` to `b` while the outer document still reported the same host.
The unmarked host assertion passed even though the internal focus changed.
Declaring the host alias as an `opaqueTargets` entry makes both snapshots
`unsupported` and prevents that false pass. Direct host focus is also
intentionally unsupported when marked; an unmarked host, an ordinary button,
and an open-shadow boundary remain unchanged. A malformed or unknown alias
is rejected.

On Linux with Node 24.24.0, Playwright-core 1.65.1 and Chromium Headless Shell
158.0.8127.0 supplied by the pinned npm package `@sparticuz/chromium@158.0.1`
(no runtime dependency), the new fixture failed against the unmodified
module and passed against the opt-in version. Two consecutive runs produced
identical [receipts](../evidence/closed-shadow-chromium.json). The regular
portable Chromium smoke test also passed two corrected cases and caught
two injected faults. No Firefox, WebKit, physical keyboard, or native
assistive-technology behavior was tested in this follow-up.
Reproduce with `PLAYWRIGHT_BROWSER_BIN=/path/to/chromium node tests/closed-shadow-chromium.mjs`.
The fixture models the focus retargeting defined by the
[HTML Standard](https://html.spec.whatwg.org/multipage/interaction.html)
and the closed-root getter in the
[DOM Standard](https://dom.spec.whatwg.org/#dom-element-shadowroot).

### Pull request browser matrix

The [portable focus review workflow](../.github/workflows/access-review.yml)
checks the exact head of same-repository pull requests targeting `stable`,
on separate standard Ubuntu 22.04 runners for Chromium, Firefox and WebKit.
It pins Node 24.24.0 and uses the existing lockfile (Playwright-core 1.65.1).
No deployment, credentials persistence, or paid runners are configured. Each
job must pass the unit suite, the existing portable two-fixture smoke test
(both correct and deliberately defective cases) and the closed-shadow fixture.
Failures are not suppressed; the other matrix jobs continue if one fails.

To reproduce on supported Linux with Node 24.24.0, select one engine:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
export PLAYWRIGHT_ENGINE=firefox  # or chromium or webkit
./node_modules/.bin/playwright-core install --with-deps "$PLAYWRIGHT_ENGINE"
npm run test:portable
node tests/closed-shadow-chromium.mjs
```

The historical closed-shadow script filename and its default Chromium
invocation are retained; `PLAYWRIGHT_ENGINE` now accepts all three engines.
Assertions and the receipt schema are unchanged. The tests fulfill only
synthetic fixture URLs and abort other page requests. The
`serviceWorkers: 'block'` context option is kept as recommended for routing
by [Playwright](https://playwright.dev/docs/api/class-browsercontext#browser-context-route);
its service-worker inspection API is Chromium-only, and these fixtures do
not register service workers.

For this follow-up, the existing local Chromium 158 headless shell was tested
using the sandbox and a pinned Playwright-core 1.65.1 installation. The
configured matrix browsers are a separate check: the pinned Playwright browser
binaries were not installed in this local environment, and the hosted matrix
has not been verified here. A job's actual version and results belong to its
logs; do not infer a successful run from the workflow definition. This matrix
does not exercise Safari, Firefox/WebKit on other operating systems, native
assistive technology, the e2e runner or real customer pages.
