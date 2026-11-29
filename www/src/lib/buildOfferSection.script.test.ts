import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { RELEASES_URL, buildOfferById, buildOfferUrl } from "./buildOffers";
import {
  BUILT_INDEX,
  BUILT_LANDING_SCRIPT,
  BUILD_HINT,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";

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
const required = REQUIRE_BUILT_SITE;
const BUILT_SCRIPT = BUILT_LANDING_SCRIPT;
const built = builtPage(BUILT_INDEX) && builtPage(BUILT_SCRIPT);

const builtHtml = readBuiltPage(BUILT_INDEX);
const landingScript = readBuiltPage(BUILT_SCRIPT);

const PAGE_SOURCE = readFileSync(join(WWW_ROOT, "src", "pages", "index.astro"), "utf8");
const VERSION = /const version = "([^"]+)"/.exec(PAGE_SOURCE)?.[1] ?? "";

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

/** The platform groups, in the order the document now reads them. */
function groupOrder(window: Window): string[] {
  return [...window.document.querySelectorAll("[data-build-offer-group]")].map(
    (group) => group.getAttribute("data-build-offer-group") ?? "",
  );
}

/** The group the page has promoted, if any. */
const detectedGroup = (window: Window) =>
  window.document
    .querySelector("[data-build-offer-group][data-build-offer-detected]")
    ?.getAttribute("data-build-offer-group") ?? null;

/** The first build of one platform's list: the one the page sets as its card. */
function firstOfferIn(window: Window, platform: string): string {
  const group = window.document.querySelector(`[data-build-offer-group="${platform}"]`);
  const offer = group?.querySelector("[data-build-offer]");
  return offer?.getAttribute("data-build-offer") ?? "";
}

/** Every offer's `data-build-offer-group` ancestor, so a moved offer is still listed. */
function listedOffers(window: Window): string[] {
  return [...window.document.querySelectorAll("[data-build-offer-list] [data-build-offer]")].map(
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

  describe("the detected platform takes the top slot, and every other build stays a row", () => {
    // The layout change this file has to hold: the detected platform's group is
    // moved to the top of the section, and the one build the resolver chose is
    // moved to the top of its own list. Both are DOM moves rather than CSS
    // `order`, so the reading order a keyboard follows is the order a visitor
    // sees. Nothing is hidden and nothing is dropped.
    const SERVED_ORDER = ["macos", "windows", "linux"];

    it("puts a Windows visitor's installer first, above the other platforms", () => {
      const window = visit(WINDOWS);

      expect(detectedGroup(window)).toBe("windows");
      expect(groupOrder(window)[0]).toBe("windows");
      expect(firstOfferIn(window, "windows")).toBe("windows-x64");
      expect(listedOffers(window)).toHaveLength(6);
    });

    it("puts a Mac visitor's Apple Silicon image first, with the Intel build next", () => {
      const window = visit(MACOS);

      expect(detectedGroup(window)).toBe("macos");
      expect(groupOrder(window)[0]).toBe("macos");
      expect(firstOfferIn(window, "macos")).toBe("macos-aarch64");
      // The other architecture is the next row, not a hidden alternative.
      const rows = [...window.document.querySelectorAll('[data-build-offer-list] [data-build-offer]')];
      expect(rows[1]?.getAttribute("data-build-offer")).toBe("macos-x64");
    });

    it("puts a Linux visitor's .deb first, with the other two packages beside it", () => {
      const window = visit(LINUX);

      expect(detectedGroup(window)).toBe("linux");
      expect(groupOrder(window)[0]).toBe("linux");
      expect(firstOfferIn(window, "linux")).toBe("linux-deb");
      expect(listedOffers(window)).toHaveLength(6);
    });

    it("promotes whichever build the visitor picks, keeping it the first row", () => {
      const window = visit(LINUX);
      (window.document.querySelector('[data-build-choice="appimage"]') as HTMLElement).click();

      expect(visitorState(window)).toBe("linux:appimage");
      expect(firstOfferIn(window, "linux")).toBe("linux-appimage");
      expect(groupOrder(window)[0]).toBe("linux");
      // The build it displaced is still a row in the same list.
      expect(listedOffers(window)).toContain("linux-deb");
      expect(listedOffers(window)).toContain("linux-rpm");
      expect(listedOffers(window)).toHaveLength(6);
    });

    it("gives a browser it cannot identify no promotion at all, in the served order", () => {
      for (const browser of [IPHONE, ANDROID, IPAD_DESKTOP_MODE, UNKNOWN]) {
        const window = visit(browser);

        expect(detectedGroup(window), "an unidentified visitor was given a platform").toBeNull();
        expect(groupOrder(window), "an unidentified visitor's platforms were reordered").toEqual(SERVED_ORDER);
        expect(listedOffers(window)).toHaveLength(6);
        // Every row keeps the position it was served in.
        const served = visit({ platform: "", userAgent: "" });
        expect(listedOffers(window)).toEqual(listedOffers(served));
      }
    });

    it("keeps every alternative in the page, so emphasis never narrows the offer", () => {
      for (const browser of [WINDOWS, MACOS, LINUX, IPHONE, UNKNOWN]) {
        const window = visit(browser);
        const links = [...window.document.querySelectorAll("[data-build-offer]")] as HTMLAnchorElement[];

        expect(links).toHaveLength(6);
        for (const link of links) {
          expect(link.getAttribute("href"), `${link.id} lost its link`).toContain("/download/v");
          expect(link.closest("[data-build-offer-list]"), `${link.id} was taken out of its list`).not.toBeNull();
        }
      }
    });
  });

  describe("the switch is a keyboard-reachable in-page control", () => {
    const switches = (window: Window) =>
      [...window.document.querySelectorAll("[data-build-choice]")] as HTMLAnchorElement[];

    it("is a real link to the build it names, reachable with a keyboard", () => {
      const window = visit(MACOS);
      const controls = switches(window);

      expect(controls.length, "the section has no switch").toBeGreaterThan(0);
      for (const control of controls) {
        const choice = control.getAttribute("data-build-choice") ?? "";
        const target = control.getAttribute("href") ?? "";

        expect(control.tagName, `the ${choice} switch is not a link`).toBe("A");
        expect(target.startsWith("#"), `the ${choice} switch is not an in-page link`).toBe(true);
        expect(
          window.document.querySelector(target),
          `the ${choice} switch points at an id the page does not serve`,
        ).not.toBeNull();

        // A keyboard can land on it, and the target is what it names.
        control.focus();
        expect(window.document.activeElement, `the ${choice} switch takes no focus`).toBe(control);
        expect(control.tabIndex, `the ${choice} switch is out of the tab order`).toBe(0);
      }
    });

    it("comes after the builds it switches between, in every platform that has one", () => {
      const window = visit(LINUX);

      for (const group of [...window.document.querySelectorAll("[data-build-offer-group]")]) {
        const list = group.querySelector("[data-build-offer-list]");
        const control = group.querySelector("[data-build-choice]");
        if (!list || !control) continue;
        const position = list.compareDocumentPosition(control);
        expect(
          (position & 4) !== 0,
          `the ${group.getAttribute("data-build-offer-group")} switch is read before the builds it names`,
        ).toBe(true);
      }
    });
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
