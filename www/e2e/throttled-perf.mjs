#!/usr/bin/env node
/**
 * LCP and CLS for `/`, under the condition the budget names and under none.
 *
 * The spec's rendering budgets are "LCP ≤ 2.0 s **on a mid-range phone over
 * 4G**" and "CLS ≈ 0". `agent_browser` — the browser the flow reports use — has
 * no network- or CPU-throttling command, so a number taken through it alone is an
 * unthrottled lab number and does not answer the budget. This script drives the
 * same Chromium over the DevTools Protocol and applies Lighthouse's standard
 * mobile surrogate:
 *
 *   - 390x844 at DPR 3, mobile viewport
 *   - 150 ms RTT, 1.6 Mbps down / 750 kbps up
 *   - 4x CPU slowdown
 *   - **an empty HTTP cache** (`Network.setCacheDisabled`), because a first-time
 *     visitor has one and a warm-cache run hides the font swap entirely
 *
 * It is a **lab** measurement, not field data (no CrUX/RUM): it says what one
 * cold load does on a synthetic slow link, which is what the budget is written
 * against.
 *
 * It measures four profiles twice each (a repeat, so a flaky single number is
 * visible as one), plus one diagnostic profile with every `.woff2` blocked — the
 * control that shows whether CLS comes from font swap, and the reading to compare
 * a "the fonts stopped loading" fix against.
 *
 * Every run also records a **font proof**: `document.fonts.check` per family and
 * the width of one string in the web font against the same string in the
 * metric-matched fallback. A fix for the swap that quietly stopped loading the
 * fonts would report a perfect CLS and mean nothing; two *equal* widths would say
 * the fallback is what rendered.
 *
 * Usage, from `www/` with a preview server already serving `dist`:
 *
 *   node e2e/throttled-perf.mjs http://127.0.0.1:4399/
 *
 * The browser is taken from `CHROME_PATH`, else from the first Chromium that
 * exists under the usual Playwright/agent-browser caches. Nothing here is a
 * dependency of the site: it uses only Node built-ins (Node 22+ for the global
 * `WebSocket`).
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PERF_DEBUG_PORT || 9333);
const PROFILE = join(tmpdir(), "gridline-www-perf-profile");
const URL_TO_MEASURE = process.argv[2] || "http://127.0.0.1:4399/";
const OBSERVER = readFileSync(join(HERE, "perf-observer.js"), "utf8");

/** Where a Chromium may already be, so this needs no install step of its own. */
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  join(homedir(), "Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"),
].filter(Boolean);

const CHROME = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
if (!CHROME) {
  console.error(
    "No Chromium found. Set CHROME_PATH to a Chrome/Chromium binary and run this again.",
  );
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One CDP session over a flattened browser WebSocket. */
class Cdp {
  #ws;
  #nextId = 1;
  #pending = new Map();
  #listeners = new Map();

  static async connect(wsUrl) {
    const cdp = new Cdp();
    cdp.#ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      cdp.#ws.addEventListener("open", resolve, { once: true });
      cdp.#ws.addEventListener("error", reject, { once: true });
    });
    cdp.#ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && cdp.#pending.has(message.id)) {
        const { resolve, reject } = cdp.#pending.get(message.id);
        cdp.#pending.delete(message.id);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
        return;
      }
      for (const handler of cdp.#listeners.get(message.method) ?? []) handler(message.params);
    });
    return cdp;
  }

  send(method, params = {}, sessionId) {
    const id = this.#nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.#ws.send(JSON.stringify(payload));
    return new Promise((resolve) => this.#pending.set(id, { resolve, reject: () => {} }));
  }

  on(method, handler) {
    if (!this.#listeners.has(method)) this.#listeners.set(method, []);
    this.#listeners.get(method).push(handler);
  }

  close() {
    this.#ws.close();
  }
}

async function browserWebSocket() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (response.ok) {
        const body = await response.json();
        if (body.webSocketDebuggerUrl) return body.webSocketDebuggerUrl;
      }
    } catch {
      /* the endpoint is not up yet */
    }
    await sleep(100);
  }
  throw new Error("the DevTools endpoint never answered");
}

const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
const PHONE = { width: 390, height: 844, deviceScaleFactor: 3, mobile: true };
const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };

const PROFILES = {
  "mobile-4g": {
    label: "390x844 DPR3, 150 ms RTT / 1.6 Mbps down / 750 kbps up, 4x CPU, cold cache",
    viewport: PHONE,
    network: SLOW_4G,
    cpu: 4,
  },
  "mobile-unthrottled": {
    label: "390x844 DPR3, no network or CPU throttle, cold cache",
    viewport: PHONE,
    network: null,
    cpu: 1,
  },
  "mobile-4g-fonts-blocked": {
    label: "as mobile-4g with every .woff2 blocked — the control for the font swap",
    viewport: PHONE,
    network: SLOW_4G,
    cpu: 4,
    blockFonts: true,
  },
  "desktop-4g": {
    label: "1440x900, the same 4G / 4x CPU surrogate, cold cache",
    viewport: DESKTOP,
    network: SLOW_4G,
    cpu: 4,
  },
  "desktop-unthrottled": {
    label: "1440x900, no network or CPU throttle, cold cache",
    viewport: DESKTOP,
    network: null,
    cpu: 1,
  },
};

async function measure(cdp, name, profile) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });

  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Network.enable", {}, sessionId);
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true }, sessionId);
  if (profile.blockFonts) {
    await cdp.send("Network.setBlockedURLs", { urls: ["*.woff2"] }, sessionId);
  }
  await cdp.send("Emulation.setDeviceMetricsOverride", profile.viewport, sessionId);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu }, sessionId);
  if (profile.network) {
    await cdp.send("Network.emulateNetworkConditions", profile.network, sessionId);
  }
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: OBSERVER }, sessionId);

  const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
  const started = performance.now();
  await cdp.send("Page.navigate", { url: URL_TO_MEASURE }, sessionId);
  await loaded;
  const loadWallClockMs = Math.round(performance.now() - started);
  // Let the hero's island hydrate and any deferred panel settle before CLS is
  // read, so a shift caused by something arriving late is still counted.
  await sleep(2500);

  const read = async (expression) =>
    (await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId))
      .result.value;

  const beforeScroll = await read("JSON.parse(JSON.stringify(window.__perf))");

  // Walk the whole page: the pinned timeline and every lazily loaded panel run,
  // and a shift they cause is a shift. Then read CLS again.
  await read(`(async () => {
    const step = Math.round(window.innerHeight * 0.8);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 800));
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 400));
    return true;
  })()`);

  const afterScroll = await read("JSON.parse(JSON.stringify(window.__perf))");
  const finalState = await read(`JSON.parse(JSON.stringify({
    hydrated: !document.querySelector('astro-island').hasAttribute('ssr'),
    scriptRequests: performance.getEntriesByType('resource').filter((e) => e.initiatorType === 'script').length,
    scriptTransferBytes: performance.getEntriesByType('resource').filter((e) => e.initiatorType === 'script').reduce((total, e) => total + (e.transferSize || 0), 0),
    fontRequests: performance.getEntriesByType('resource').filter((e) => /\\.woff2$/.test(e.name)).map((e) => ({ name: e.name.split('/').pop(), start: Math.round(e.startTime), end: Math.round(e.responseEnd) })),
    // Proof the web fonts are still the faces the page renders — a fix for a font
    // swap that quietly stopped loading the font would measure "CLS 0" and mean
    // nothing. \`check\` is the font-loading API's own answer; the widths compare
    // the same string in the web font and in the metric-matched fallback, so two
    // identical numbers would mean the fallback is what rendered.
    fontProof: (() => {
      const families = [
        ['Literata Variable', 'Literata Fallback'],
        ['Outfit Variable', 'Outfit Fallback'],
        ['Space Mono', 'Space Mono Fallback'],
      ];
      const probe = document.createElement('span');
      probe.textContent = 'The quick brown fox jumps over 1,234 lazy dogs';
      probe.style.cssText = 'position:absolute;left:-9999px;top:0;font-size:100px;white-space:nowrap';
      document.body.appendChild(probe);
      const width = (family) => {
        probe.style.fontFamily = '"' + family + '"';
        return Math.round(probe.getBoundingClientRect().width * 100) / 100;
      };
      const proof = families.map(([family, fallback]) => ({
        family,
        fallback,
        loaded: document.fonts.check('400 1em "' + family + '"'),
        webFontWidth: width(family),
        fallbackWidth: width(fallback),
      }));
      probe.remove();
      return proof;
    })(),
  }))`);

  await cdp.send("Target.closeTarget", { targetId });
  return { name, profile: profile.label, loadWallClockMs, beforeScroll, afterScroll, finalState };
}

/**
 * One discarded navigation first.
 *
 * The first renderer a brand-new profile starts reports a `performance.timeOrigin`
 * hundreds of minutes in the past, which makes its paint entries meaningless
 * (10,091,744 ms for an LCP that took 1.3 s). One warm-up navigation fixes the
 * clock; nothing that warm-up loads is part of any measurement, because every
 * measured run disables the cache.
 */
async function warmUp(cdp) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
  await cdp.send("Page.navigate", { url: URL_TO_MEASURE }, sessionId);
  await loaded;
  await sleep(500);
  await cdp.send("Target.closeTarget", { targetId });
}

const engine = execFileSync(CHROME, ["--version"], { encoding: "utf8" }).trim();
const child = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--hide-scrollbars",
    "about:blank",
  ],
  { stdio: "ignore", detached: true },
);

const results = [];
try {
  const cdp = await Cdp.connect(await browserWebSocket());
  await warmUp(cdp);
  for (const [name, profile] of Object.entries(PROFILES)) {
    results.push(await measure(cdp, name, profile));
    results.push(await measure(cdp, `${name}-repeat`, profile));
  }
  cdp.close();
} finally {
  child.kill("SIGKILL");
  try {
    rmSync(PROFILE, { recursive: true, force: true });
  } catch {
    /* best effort: the profile is a temp directory */
  }
}

const output = {
  measuredAt: new Date().toISOString(),
  url: URL_TO_MEASURE,
  engine,
  method:
    "Chrome DevTools Protocol (Emulation.setCPUThrottlingRate + Network.emulateNetworkConditions + " +
    "Network.setCacheDisabled), LCP/CLS from PerformanceObserver in the page. Lab measurement, not field data.",
  results,
};
const destination = join(HERE, "reports", "performance.json");
writeFileSync(destination, `${JSON.stringify(output, null, 2)}\n`);

for (const result of results) {
  const { beforeScroll: before, afterScroll: after } = result;
  console.log(
    `${result.name.padEnd(28)} LCP ${String(before.lcp).padStart(6)} ms   FCP ${String(before.fcp).padStart(6)} ms   ` +
      `CLS ${after.cls.toFixed(4)} (${after.shiftCount} shift${after.shiftCount === 1 ? "" : "s"})   load ${result.loadWallClockMs} ms`,
  );
}
console.log(`\nwrote ${destination}`);
