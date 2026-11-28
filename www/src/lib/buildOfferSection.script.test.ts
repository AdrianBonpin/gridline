import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { RELEASES_URL, buildOfferById, buildOfferUrl } from "./buildOffers";

/**
 * The Build Offer's *enhanced* path: the served markup plus `landing.js`, run
 * against a real browser-shaped DOM.
 *
 * The resolver tests prove the decision table; the built-HTML tests prove the
 * no-script page. This file proves the two meet: the script detects a platform,
 * reads the emphasis table out of the served attributes, and highlights exactly
 * the offer the resolver chose, with the Intel switch moving the emphasis. It
 * also proves the negative — a phone or an unrecognisable browser is *not* given
 * a desktop build.
 *
 * It reads `www/dist` (the page and the script a visitor is actually served) and
 * skips itself on a checkout that has not built. `GRIDLINE_REQUIRE_BUILT_SITE=1`
 * makes the missing artifact a failure, as in the other built-HTML contracts.
 */
const required = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const BUILT_INDEX = join(WWW_ROOT, "dist", "index.html");
const BUILT_SCRIPT = join(WWW_ROOT, "dist", "landing.js");
const built = existsSync(BUILT_INDEX) && existsSync(BUILT_SCRIPT);

const builtHtml = built ? readFileSync(BUILT_INDEX, "utf8") : "";
const landingScript = built ? readFileSync(BUILT_SCRIPT, "utf8") : "";

const PAGE_SOURCE = readFileSync(join(WWW_ROOT, "src", "pages", "index.astro"), "utf8");
const VERSION = /const version = "([^"]+)"/.exec(PAGE_SOURCE)?.[1] ?? "";

const BUILD_HINT =
  "the built site is missing — run `bun run build:www` before the tests (this file " +
  "runs the served page and script, not the source templates)";

interface Browser {
  /** `navigator.platform`, which is what the script reads first. */
  platform: string;
  userAgent: string;
  /** iPadOS reports a Mac platform; the touch count is what gives it away. */
  maxTouchPoints?: number;
}

/** The served page with the served script run in it, as one browser would. */
function visit(browser: Browser): Window {
  const dom = new JSDOM(builtHtml, {
    url: "https://getgridline.app/",
    runScripts: "outside-only",
  });
  const { window } = dom;

  for (const [key, value] of Object.entries(browser)) {
    Object.defineProperty(window.navigator, key, { value, configurable: true });
  }
  Object.defineProperty(window.navigator, "maxTouchPoints", {
    value: browser.maxTouchPoints ?? 0,
    configurable: true,
  });
  // jsdom implements neither `matchMedia` nor `IntersectionObserver`; the page's
  // script treats the missing observer as "reveal everything", which is the
  // fallback a browser without it gets too.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;

  expect(VERSION, "src/pages/index.astro has no `const version`").not.toBe("");
  window.eval(landingScript);
  return window;
}

const section = (window: Window) =>
  window.document.querySelector("[data-build-offer-section]") as HTMLElement | null;

const visitorState = (window: Window) => section(window)?.getAttribute("data-build-offer-state") ?? null;

/** The offers the page is currently emphasising, by id. */
function emphasised(window: Window): string[] {
  return [...window.document.querySelectorAll("[data-build-offer][data-emphasised]")].map(
    (offer) => offer.getAttribute("data-build-offer") ?? "",
  );
}

const WINDOWS: Browser = {
  platform: "Win32",
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
};
const MACOS: Browser = {
  platform: "MacIntel",
  userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
};
const LINUX: Browser = {
  platform: "Linux x86_64",
  userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
};
const IPHONE: Browser = {
  platform: "iPhone",
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1",
};
const ANDROID: Browser = {
  platform: "Linux armv8l",
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36",
};
const IPAD_DESKTOP_MODE: Browser = {
  platform: "MacIntel",
  userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
  maxTouchPoints: 5,
};
const UNKNOWN: Browser = { platform: "", userAgent: "" };

describe.skipIf(!built && !required)("the served page and script emphasise one build", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} / ${BUILT_SCRIPT} is missing: ${BUILD_HINT}`).toBe(true);
  });

  const TABLE: Array<{ name: string; browser: Browser; state: string; emphasised: string[] }> = [
    { name: "Windows: the installer, direct", browser: WINDOWS, state: "windows", emphasised: ["windows-x64"] },
    { name: "macOS: Apple Silicon", browser: MACOS, state: "macos", emphasised: ["macos-aarch64"] },
    { name: "Linux: the .deb", browser: LINUX, state: "linux", emphasised: ["linux-deb"] },
    { name: "iPhone: nothing guessed", browser: IPHONE, state: "mobile", emphasised: [] },
    { name: "Android: nothing guessed", browser: ANDROID, state: "mobile", emphasised: [] },
    { name: "iPad in desktop mode: nothing guessed", browser: IPAD_DESKTOP_MODE, state: "mobile", emphasised: [] },
    { name: "An unrecognisable browser: nothing guessed", browser: UNKNOWN, state: "unknown", emphasised: [] },
  ];

  for (const testCase of TABLE) {
    it(testCase.name, () => {
      const window = visit(testCase.browser);

      expect(visitorState(window)).toBe(testCase.state);
      expect(emphasised(window)).toEqual(testCase.emphasised);
      // Every offer stays in the page, whatever is emphasised: emphasis never
      // narrows the offer.
      expect(window.document.querySelectorAll("[data-build-offer]")).toHaveLength(6);
    });
  }

  it("the Intel switch moves the emphasis, and switching back restores it", () => {
    const window = visit(MACOS);
    const intel = window.document.querySelector('[data-build-choice="x64"]') as HTMLElement;
    const appleSilicon = window.document.querySelector('[data-build-choice="aarch64"]') as HTMLElement;

    // Nothing is "current" until the visitor says something.
    expect(intel.getAttribute("aria-current")).toBeNull();

    intel.click();
    expect(visitorState(window)).toBe("macos:x64");
    expect(emphasised(window)).toEqual(["macos-x64"]);
    expect(intel.getAttribute("aria-current")).toBe("true");
    expect(appleSilicon.getAttribute("aria-current")).toBeNull();

    appleSilicon.click();
    expect(visitorState(window)).toBe("macos");
    expect(emphasised(window)).toEqual(["macos-aarch64"]);
    expect(appleSilicon.getAttribute("aria-current")).toBe("true");
    expect(intel.getAttribute("aria-current")).toBeNull();
  });

  it("the Linux package switch moves the emphasis among the three packages", () => {
    const window = visit(LINUX);
    const rpm = window.document.querySelector('[data-build-choice="rpm"]') as HTMLElement;

    expect(emphasised(window)).toEqual(["linux-deb"]);
    rpm.click();
    expect(visitorState(window)).toBe("linux:rpm");
    expect(emphasised(window)).toEqual(["linux-rpm"]);
    // The alternatives are still there, and still equally reachable.
    expect(emphasised(window)).not.toContain("linux-deb");
    expect(emphasised(window)).not.toContain("linux-appimage");
  });

  it("a choice on another platform's switch cannot move a Windows visitor", () => {
    const window = visit(WINDOWS);
    const intel = window.document.querySelector('[data-build-choice="x64"]') as HTMLElement;

    intel.click();
    expect(visitorState(window)).toBe("windows");
    expect(emphasised(window)).toEqual(["windows-x64"]);
  });

  describe("the nav and hero buttons follow the same detection", () => {
    const downloadHref = (window: Window) =>
      (window.document.getElementById("hero-download") as HTMLAnchorElement | null)?.getAttribute("href") ?? "";

    it("sends a Windows visitor straight to the installer", () => {
      const window = visit(WINDOWS);
      expect(downloadHref(window)).toBe(buildOfferUrl(buildOfferById("windows-x64"), VERSION));
    });

    it("sends a Mac visitor to the section instead of guessing an architecture", () => {
      const window = visit(MACOS);
      expect(downloadHref(window)).toBe("/#download");
    });

    it("sends a Linux visitor to the section instead of guessing a package", () => {
      const window = visit(LINUX);
      expect(downloadHref(window)).toBe("/#download");
    });

    it("sends an unidentified visitor to the releases page", () => {
      expect(downloadHref(visit(UNKNOWN))).toBe(RELEASES_URL);
      expect(downloadHref(visit(IPHONE))).toBe(RELEASES_URL);
    });
  });
});
