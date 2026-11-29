# Website browser flows and performance measurement

This directory is the **evidence record** for the landing-page overhaul: the five
browser flows the spec opted into, the performance numbers measured against the
spec's budgets, and the tools to re-run both.

**These flows are not a CI job and must not become one.** The spec's constraint is
explicit — *"No headless-browser dependency in CI. Browser verification runs during
review, not as a gated job."* Nothing in `www/e2e/` is imported by the site, no
test runner drives a browser, and no workflow calls these scripts. The site's own
`bun run test:www` suite contains exactly one thing from this directory: a source
check that this README still documents the commands, viewports and user agents
below (`e2e/README.test.ts`), so re-run instructions cannot rot silently.

Two things here are re-runnable by hand:

| What | Tool | Output |
| :--- | :--- | :--- |
| The five flows | `agent_browser` (the Pi browser tool), driven per the steps below | `reports/*.md` — the record of the last run |
| LCP / CLS under the budget's condition | [`throttled-perf.mjs`](./throttled-perf.mjs) + [`perf-observer.js`](./perf-observer.js) | [`reports/performance.json`](./reports/performance.json) |

Payload (gzip) is not measured here: it is asserted by the site suite on the built
artifact, under both gzip engines, by `src/lib/panel-payload.test.ts`, and printed
by `www/scripts/measure-payload.ts`. Use that script — it is the authority for the
byte budgets, because the two engines disagree by about 1 % on identical bytes.

## 1. Serve a preview build

Everything below runs against the **built** site, not `astro dev`: the flows judge
the artifact the deploy serves.

```bash
# from the repository root
bun run build:www                       # writes www/dist (incl. the OG image + schema layout)

# serve www/dist exactly as static files — no SPA fallback, no dev server, no HMR
cd www && python3 -m http.server 4399 --directory dist
# opens: / , /roadmap/ , /changelog/ , /404.html
```

`python3 -m http.server` is threaded (Python 3.7+), so the performance run is not
serialised behind one request. Any static file server works; what matters is that
`/roadmap/` resolves to `dist/roadmap/index.html`, which is what the deploy's
Caddy `try_files` does.

## 2. The five flows

The engine for every run below: **the Chromium `agent_browser` launches** (Chrome
148.0.7778.167 at the time of the recorded run), driving
`http://127.0.0.1:4399/`. Screenshots are in [`screenshots/`](./screenshots), the
full per-flow record with DOM assertions is in [`reports/`](./reports).

| # | Flow | How it is driven |
| :--- | :--- | :--- |
| 1 | The page renders all content with JavaScript disabled | Fresh session launched with `--args --blink-settings=scriptEnabled=false` |
| 2 | Every Guided Tour stop is reachable and each panel renders | 7 stop buttons, at 1440x900 and at 390x844 |
| 3 | The emphasised build offer follows the user agent, incl. the Intel switch | One fresh session per emulated platform |
| 4 | `/roadmap` renders future sections first, shipped archive below | `http://127.0.0.1:4399/roadmap/` at 1440x900 |
| 5 | The console is clean on every page | `/`, `/roadmap/`, `/changelog/`, `/404.html` |

### Flow 1 — JavaScript disabled

`agent_browser` has no JavaScript switch, but Chromium has one, so this is a real
browser observation rather than an inference from the HTML:

```bash
agent_browser --args --blink-settings=scriptEnabled=false open http://127.0.0.1:4399/
agent_browser eval --stdin <<'JS'
({ scriptStateSet: document.querySelector('[data-build-offer-section]').getAttribute('data-build-offer-state'),
   islandSsr: document.querySelector('astro-island').hasAttribute('ssr'),
   emphasised: [...document.querySelectorAll('[data-build-offer][data-emphasised]')].length,
   sections: ['nav','hero','download','features','timeline','oss','faq']
     .map((id) => { const el = document.getElementById(id); return { id, present: !!el, chars: el ? el.innerText.trim().length : 0 }; }) })
JS
```

`scriptStateSet` must be `null` (only `landing.js` writes that attribute),
`islandSsr` must be `true` (React never hydrated), `emphasised` must be `0` (every
offer with equal weight), and every section present with real text.

### Flow 2 — every Guided Tour stop

Hydration is `client:visible`, so the island only hydrates once the replica is in
the viewport. **At a short viewport it is not**: at 1280x633 (the default headless
window) the replica starts at y=656 and the island stays un-hydrated until the
visitor scrolls. Use 1440x900, or scroll to it first.

```bash
agent_browser --session e2e "open http://127.0.0.1:4399/"
agent_browser --session e2e batch --bail <<'JSON'
[["set","viewport","1440","900"],["reload"],["wait","800"]]
JSON
agent_browser --session e2e eval --stdin <<'JS'
(async () => {
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
  const buttons = [...document.querySelectorAll('nav[aria-label="Guided tour"] button')];
  const out = [];
  for (const button of buttons) {
    const label = norm(button.textContent).replace(/^[0-9]+ ?/, "");
    button.click();
    const region = await new Promise((resolve) => {
      let tries = 0;
      const poll = setInterval(() => {
        const found = document.querySelector(`#hero [role="region"][aria-label="${label} panel"]`);
        const pending = document.querySelector("#hero [data-panel-pending]");
        if ((found && !pending) || ++tries > 80) { clearInterval(poll); resolve(found); }
      }, 50);
    });
    out.push({ label, active: norm((buttons.find((b) => b.getAttribute("aria-current") === "step") || {}).textContent), region: region && region.getAttribute("aria-label"), height: region ? Math.round(region.getBoundingClientRect().height) : 0 });
  }
  return out;
})()
JS
```

Repeat with `set viewport 390 844` for the compact layout (expect 340 px-wide
panels and `document.documentElement.scrollWidth === 390`). The visualizer's panel
is the one stop that needs a moment: it is a second on-demand chunk (React Flow)
inside the deferred panel, so read it after the diagram mounts rather than in the
same frame as the click.

### Flow 3 — the emphasised build offer per user agent

`agent_browser --user-agent` replaces **`navigator.userAgent` only**. It does not
touch `navigator.platform`, and the page's detector reads both
(`www/public/landing.js` → `detectedPlatform`). On a Mac host a "Windows" user
agent alone still reports `MacIntel`, so the page correctly keeps saying macOS.
Emulate the pair a real browser on that OS reports — the UA with the launch flag,
the platform with a launch-scoped init script:

```bash
mkdir -p /tmp/gridline-www-e2e/ua
printf 'Object.defineProperty(navigator, "platform", { get: () => "Win32", configurable: true });\n' > /tmp/gridline-www-e2e/ua/win32.js
printf 'Object.defineProperty(navigator, "platform", { get: () => "Linux x86_64", configurable: true });\n' > /tmp/gridline-www-e2e/ua/linux.js
printf 'Object.defineProperty(navigator, "platform", { get: () => "", configurable: true });\n' > /tmp/gridline-www-e2e/ua/unknown.js
printf 'Object.defineProperty(navigator, "platform", { get: () => "iPhone", configurable: true });\nObject.defineProperty(navigator, "maxTouchPoints", { get: () => 5, configurable: true });\n' > /tmp/gridline-www-e2e/ua/iphone.js
```

The user agents used for the recorded run:

| Run | `--user-agent` | init script | Expected state |
| :--- | :--- | :--- | :--- |
| Windows | `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36` | `win32.js` | `windows` → `offer-windows-x64` |
| macOS | *(none — the host is a real Mac, so the default UA/platform is genuine)* | *(none)* | `macos` → `offer-macos-aarch64` |
| macOS, Intel | as macOS, then click the `Intel` switch | *(none)* | `macos:x64` → `offer-macos-x64` |
| Linux | `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36` | `linux.js` | `linux` → `offer-linux-deb` |
| Linux, RPM | as Linux, then click the `.rpm` switch | `linux.js` | `linux:rpm` → `offer-linux-rpm` |
| Mobile | `Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1` | `iphone.js` | `mobile` → nothing emphasised |
| Unknown | `Mozilla/5.0 (compatible; AcmeFeedReader/2.1; +https://example.invalid/bot)` | `unknown.js` | `unknown` → nothing emphasised |

```bash
agent_browser --user-agent "<ua>" --init-script /tmp/gridline-www-e2e/ua/<platform>.js open http://127.0.0.1:4399/
agent_browser eval --stdin <<'JS'
(() => {
  const section = document.querySelector("[data-build-offer-section]");
  const offers = [...document.querySelectorAll("[data-build-offer]")];
  return {
    platform: navigator.platform,
    state: section.getAttribute("data-build-offer-state"),
    emphasised: offers.filter((o) => o.hasAttribute("data-emphasised")).map((o) => o.id),
    allSixPresentAndVisible: offers.length === 6 && offers.every((o) => o.getBoundingClientRect().height > 0 && o.getAttribute("href")),
  };
})()
JS
```

The Intel switch is an ordinary in-page link (`data-build-choice="x64"`), so click
it like a visitor — by its own hook, because the macOS row links name their chip too
(`find role link --name Intel` can land on the row and leave the state unchanged):

```bash
agent_browser click '[data-build-choice="x64"]'
agent_browser click '[data-build-choice="rpm"]'
```

**Every alternative must stay present and visible in every run** — that is the
assertion, not just the emphasised id. The `emphasised` array has exactly one entry
for a known platform and zero for `mobile` / `unknown`.

### Flow 4 — `/roadmap` renders future work first

```bash
agent_browser open http://127.0.0.1:4399/roadmap/
agent_browser eval --stdin <<'JS'
(() => {
  const top = (el) => Math.round(el.getBoundingClientRect().top + window.scrollY);
  const h2 = [...document.querySelectorAll("h2")].filter((h) => h.closest("main, body"));
  return {
    order: h2.map((h) => ({ text: h.textContent.trim(), top: top(h) })),
    archiveHeadingPositions: [...document.querySelectorAll("h3")].map((h) => h.textContent.trim()).filter((t) => /^Shipped/.test(t)),
  };
})()
JS
agent_browser click 'a[href="#-shipped-080"]'      # the repaired dead anchor must resolve
agent_browser get attr '#-shipped-080' id
```

Expected: `In development` above `In the queue` above `Planned` above
`Shipped releases`, and the archive newest-first (`0.9.2`, `0.8.4`, `0.8.1`,
`0.8.0`, …, `0.7.0`, `Shipped — earlier releases (pre-0.7.0)`). The repository
file writes `0.8.0` before `0.8.1`; the page must not.

### Flow 5 — the console is clean on every page

```bash
for page in "" "roadmap/" "changelog/" "404.html"; do
  agent_browser open "http://127.0.0.1:4399/$page"
  agent_browser console --clear
  agent_browser errors --clear
  agent_browser reload
  agent_browser wait 1500
  agent_browser console    # expect: "No console messages."
  agent_browser errors     # expect: "No page errors."
done
```

On `/` also scroll to the bottom and back before reading: that is what makes the
pinned timeline's script and the background field's canvas run, and a failure
there is what this flow exists to catch.

## 3. LCP and CLS under the budget's condition

`agent_browser` cannot throttle the network or the CPU, so it cannot measure
*"LCP ≤ 2.0 s on a mid-range phone over 4G"* — a number taken through it alone is
an unthrottled lab number. [`throttled-perf.mjs`](./throttled-perf.mjs) drives the
same Chromium over the DevTools Protocol and applies Lighthouse's mobile
surrogate (150 ms RTT, 1.6 Mbps down / 750 kbps up, 4x CPU, 390x844 DPR 3) with
**the HTTP cache disabled**, because a first-time visitor has an empty cache and a
warm one hides the font swap completely.

```bash
cd www
node e2e/throttled-perf.mjs http://127.0.0.1:4399/     # writes e2e/reports/performance.json
```

CHROME_PATH selects the browser; without it the script looks in the usual
Playwright/agent-browser caches and refuses to run rather than guessing. Node 22+
is required (global `WebSocket`) and nothing else.

Profiles measured, twice each:

| Profile | Viewport | Network | CPU |
| :--- | :--- | :--- | :--- |
| `mobile-4g` | 390x844 @ DPR 3 | 150 ms RTT, 1.6/0.75 Mbps | 4x |
| `mobile-unthrottled` | 390x844 @ DPR 3 | none | 1x |
| `mobile-4g-fonts-blocked` | 390x844 @ DPR 3 | as `mobile-4g` | 4x (every `.woff2` blocked — the control for the font swap) |
| `desktop-4g` | 1440x900 | 150 ms RTT, 1.6/0.75 Mbps | 4x |
| `desktop-unthrottled` | 1440x900 | none | 1x |

This table is the *setup*; the numbers are the result, and they live in
[`reports/06-performance.md`](./reports/06-performance.md) with the raw record in
[`reports/performance.json`](./reports/performance.json), so the two cannot drift.

Every run also records a **font proof** (`finalState.fontProof`), because the CLS
budget was met by making the fallback face wear the web font's measurements rather
than by stopping the fonts from loading: the proof is the font-loading API's own
answer per family plus one string's width in the web font against the fallback's, and
the `mobile-4g-fonts-blocked` control is what the same proof looks like when the font
really did not arrive.

Two things the method insists on, both learned the hard way:

- **Discard one navigation first.** The first renderer in a brand-new profile
  reports a `performance.timeOrigin` hundreds of minutes in the past, so its paint
  entries read as 10,091,744 ms. The script warms up and throws that run away.
- **A repeat per profile.** Every number in the report has a second measurement
  next to it; a single run is not a measurement.

## 4. What these flows cannot see

Real Safari and real Firefox (one Chromium, so one engine), a real mid-range phone
(emulated CPU and network, not hardware), field data of any kind (no CrUX/RUM — the
LCP/CLS figures are lab numbers), and any per-distribution Linux behaviour. Those
gaps are the spec's own list for this seam, and they stay open.
