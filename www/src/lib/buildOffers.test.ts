import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BUILD_OFFERS,
  BUILD_OFFER_STATES,
  BUILD_PLATFORM_ORDER,
  RELEASES_URL,
  emphasisStatesByOffer,
  offersForPlatform,
  parseBuildOfferState,
  resolveBuildOffer,
  buildOfferUrl,
  type BuildChoice,
  type BuildOfferState,
  type VisitorPlatform,
} from "./buildOffers";

/**
 * The Build Offer's decision table, tested as a table.
 *
 * The expectations are written out as *offers and orders*, not read back from
 * the resolver, so a change that quietly stops emphasising the Intel build, or
 * starts guessing an architecture on a Mac, fails here instead of shipping. The
 * version is passed in, so nothing in this file pins a release — the module is
 * forbidden a version literal of its own (asserted at the bottom).
 */

const VERSION = "9.9.9";

/** `[what the browser established, what the visitor said, what must happen]`. */
interface Case {
  name: string;
  platform: VisitorPlatform;
  choice?: BuildChoice | null;
  state: BuildOfferState;
  emphasised: string | null;
  offers: string[];
}

const CASES: Case[] = [
  {
    name: "Windows: one installer, emphasised, nothing else to read",
    platform: "windows",
    state: "windows",
    emphasised: "windows-x64",
    offers: ["windows-x64"],
  },
  {
    name: "Windows: a stated x64 choice is the default, so it changes nothing",
    platform: "windows",
    choice: "x64",
    state: "windows",
    emphasised: "windows-x64",
    offers: ["windows-x64"],
  },
  {
    name: "Windows: a package choice is another platform's business and is ignored",
    platform: "windows",
    choice: "deb",
    state: "windows",
    emphasised: "windows-x64",
    offers: ["windows-x64"],
  },
  {
    name: "macOS with nothing stated: Apple Silicon emphasised, Intel one control away",
    platform: "macos",
    state: "macos",
    emphasised: "macos-aarch64",
    offers: ["macos-aarch64", "macos-x64"],
  },
  {
    name: "macOS: stating Apple Silicon is the default state, not a new one",
    platform: "macos",
    choice: "aarch64",
    state: "macos",
    emphasised: "macos-aarch64",
    offers: ["macos-aarch64", "macos-x64"],
  },
  {
    name: "macOS: the Intel switch moves the emphasis and the order",
    platform: "macos",
    choice: "x64",
    state: "macos:x64",
    emphasised: "macos-x64",
    offers: ["macos-x64", "macos-aarch64"],
  },
  {
    name: "macOS: a Linux package choice cannot move a Mac onto a .deb",
    platform: "macos",
    choice: "appimage",
    state: "macos",
    emphasised: "macos-aarch64",
    offers: ["macos-aarch64", "macos-x64"],
  },
  {
    name: "Linux with nothing stated: the .deb is emphasised, the other two sit beside it",
    platform: "linux",
    state: "linux",
    emphasised: "linux-deb",
    offers: ["linux-deb", "linux-rpm", "linux-appimage"],
  },
  {
    name: "Linux: a stated .deb is the default state",
    platform: "linux",
    choice: "deb",
    state: "linux",
    emphasised: "linux-deb",
    offers: ["linux-deb", "linux-rpm", "linux-appimage"],
  },
  {
    name: "Linux: stating the RPM moves it first and keeps the others in order",
    platform: "linux",
    choice: "rpm",
    state: "linux:rpm",
    emphasised: "linux-rpm",
    offers: ["linux-rpm", "linux-deb", "linux-appimage"],
  },
  {
    name: "Linux: stating the AppImage moves it first and keeps the others in order",
    platform: "linux",
    choice: "appimage",
    state: "linux:appimage",
    emphasised: "linux-appimage",
    offers: ["linux-appimage", "linux-deb", "linux-rpm"],
  },
  {
    name: "Linux: a Mac architecture choice is not a Linux package and is ignored",
    platform: "linux",
    choice: "aarch64",
    state: "linux",
    emphasised: "linux-deb",
    offers: ["linux-deb", "linux-rpm", "linux-appimage"],
  },
  {
    name: "A phone: no emphasis at all, every offer visible",
    platform: "mobile",
    state: "mobile",
    emphasised: null,
    offers: BUILD_OFFERS.map((offer) => offer.id),
  },
  {
    name: "An unrecognised browser: no emphasis at all, every offer visible",
    platform: "unknown",
    state: "unknown",
    emphasised: null,
    offers: BUILD_OFFERS.map((offer) => offer.id),
  },
  {
    name: "An unrecognised browser cannot be talked into an emphasis by a choice",
    platform: "unknown",
    choice: "x64",
    state: "unknown",
    emphasised: null,
    offers: BUILD_OFFERS.map((offer) => offer.id),
  },
];

describe("resolveBuildOffer: one emphasised offer, everything else beside it", () => {
  for (const testCase of CASES) {
    it(testCase.name, () => {
      const resolved = resolveBuildOffer({ platform: testCase.platform, choice: testCase.choice });

      expect(resolved.state).toBe(testCase.state);
      expect(resolved.emphasised).toBe(testCase.emphasised);
      expect(resolved.offers).toEqual(testCase.offers);
      // The alternatives are the same list without the emphasised offer: no
      // offer is ever dropped, and none is invented.
      expect(resolved.alternatives).toEqual(
        testCase.emphasised ? testCase.offers.filter((id) => id !== testCase.emphasised) : testCase.offers,
      );
    });
  }

  it("never claims an emphasis the browser could not establish", () => {
    for (const platform of ["mobile", "unknown"] as const) {
      expect(resolveBuildOffer({ platform }).emphasised).toBeNull();
    }
  });

  it("emphasises exactly one offer whenever it emphasises anything", () => {
    for (const state of BUILD_OFFER_STATES) {
      const resolved = resolveBuildOffer(parseBuildOfferState(state));
      if (resolved.emphasised === null) {
        expect(resolved.offers, `${state} shows no emphasis, so it must show everything`).toEqual(
          BUILD_OFFERS.map((offer) => offer.id),
        );
        continue;
      }
      expect(resolved.offers, `${state} emphasises ${resolved.emphasised}, so it must offer it`).toContain(
        resolved.emphasised,
      );
      expect(new Set(resolved.offers).size, `${state} offers an id twice`).toBe(resolved.offers.length);
    }
  });

  it("keeps a platform's own offers together: no state crosses platforms", () => {
    for (const platform of BUILD_PLATFORM_ORDER) {
      // A desktop visitor is only ever offered their own platform's files: no
      // state may add another platform's build to the list.
      const ids = offersForPlatform(platform)
        .map((offer) => offer.id)
        .sort();
      for (const state of BUILD_OFFER_STATES) {
        const resolved = resolveBuildOffer(parseBuildOfferState(state));
        if (resolved.platform !== platform) continue;
        expect([...resolved.offers].sort(), `${state} offers another platform's build`).toEqual(ids);
      }
    }
  });
});

describe("the emphasis table the served markup carries", () => {
  const table = emphasisStatesByOffer();

  it("gives every desktop state exactly one emphasised offer", () => {
    for (const state of BUILD_OFFER_STATES) {
      const emphasised = BUILD_OFFERS.filter((offer) => table[offer.id].includes(state)).map((offer) => offer.id);
      if (state === "mobile" || state === "unknown") {
        expect(emphasised, `${state} must not emphasise anything`).toEqual([]);
      } else {
        expect(emphasised, `${state} must emphasise exactly one offer`).toHaveLength(1);
        expect(emphasised[0]).toBe(resolveBuildOffer(parseBuildOfferState(state)).emphasised);
      }
    }
  });

  it("names every state on the offers that win it, and no state twice", () => {
    const seen = new Set<string>();
    for (const offer of BUILD_OFFERS) {
      for (const state of table[offer.id]) {
        expect(seen.has(`${offer.id}:${state}`), `${offer.id} is listed twice for ${state}`).toBe(false);
        seen.add(`${offer.id}:${state}`);
      }
    }
    // Every desktop state is reachable through the markup.
    for (const state of BUILD_OFFER_STATES.filter((state) => state !== "mobile" && state !== "unknown")) {
      expect(BUILD_OFFERS.some((offer) => table[offer.id].includes(state)), `${state} is unreachable`).toBe(true);
    }
  });

  it("leaves the mobile and unknown states emphasising nothing", () => {
    for (const offer of BUILD_OFFERS) {
      expect(table[offer.id]).not.toContain("mobile");
      expect(table[offer.id]).not.toContain("unknown");
    }
  });
});

describe("the offers themselves", () => {
  it("presents six files: two Mac architectures, one Windows installer, three Linux packages", () => {
    expect(BUILD_OFFERS.map((offer) => offer.id)).toEqual([
      "macos-aarch64",
      "macos-x64",
      "windows-x64",
      "linux-deb",
      "linux-rpm",
      "linux-appimage",
    ]);
    expect(offersForPlatform("macos")).toHaveLength(2);
    expect(offersForPlatform("windows")).toHaveLength(1);
    expect(offersForPlatform("linux")).toHaveLength(3);
  });

  it("gives every build a name to answer to in its platform's switch", () => {
    // The switch is the one control that promotes another build of the same
    // platform, so its label is what a visitor reads there: the two Mac chips by
    // name, the three Linux packages by the format the file is in.
    const expected: Record<string, string> = {
      "macos-aarch64": "Apple Silicon",
      "macos-x64": "Intel",
      "windows-x64": "Windows",
      "linux-deb": ".deb",
      "linux-rpm": ".rpm",
      "linux-appimage": "AppImage",
    };
    for (const offer of BUILD_OFFERS) {
      expect(offer.switchLabel, `${offer.id} has no switch label`).toBe(expected[offer.id]);
    }
    // Within a platform the labels are distinct, so none of them is ambiguous.
    for (const platform of BUILD_PLATFORM_ORDER) {
      const labels = offersForPlatform(platform).map((offer) => offer.switchLabel);
      expect(new Set(labels).size, `${platform}'s switch labels collide: ${labels.join(", ")}`).toBe(labels.length);
    }
  });

  it("names both macOS architectures as the two that exist", () => {
    const mac = offersForPlatform("macos");
    const text = mac.map((offer) => `${offer.label} ${offer.title} ${offer.detail}`).join(" ");
    expect(text).toContain("aarch64");
    expect(text).toContain("x64");
    expect(text).toContain("Apple Silicon");
    expect(text).toContain("Intel");
  });

  it("builds every asset URL from the version it is given", () => {
    const expected: Record<string, string> = {
      "macos-aarch64": `Gridline_${VERSION}_aarch64.dmg`,
      "macos-x64": `Gridline_${VERSION}_x64.dmg`,
      "windows-x64": `Gridline_${VERSION}_x64-setup.exe`,
      "linux-deb": `Gridline_${VERSION}_amd64.deb`,
      "linux-rpm": `Gridline-${VERSION}-1.x86_64.rpm`,
      "linux-appimage": `Gridline_${VERSION}_amd64.AppImage`,
    };
    for (const offer of BUILD_OFFERS) {
      const name = offer.assetName(VERSION);
      expect(name, `${offer.id} does not name a versioned release asset`).toBe(expected[offer.id]);
      expect(buildOfferUrl(offer, VERSION)).toBe(`${RELEASES_URL}/download/v${VERSION}/${name}`);
    }
  });

  it("points every offer at the releases page's versioned download path", () => {
    for (const offer of BUILD_OFFERS) {
      expect(buildOfferUrl(offer, VERSION)).toContain(`${RELEASES_URL}/download/v${VERSION}/`);
    }
  });

  it("never carries a release version of its own", () => {
    // The site states its version in exactly two places (`index.astro` and
    // `landing.js`, both read by the release check). A third literal here would
    // ship a download link the release notes do not know about.
    const source = readFileSync(join(fileURLToPath(new URL("../..", import.meta.url)), "src", "lib", "buildOffers.ts"), "utf8");
    expect(source, "buildOffers.ts carries a hard-coded release version").not.toMatch(/\b\d+\.\d+\.\d+\b/);
  });
});

describe("state strings", () => {
  it("round-trips every state through a request", () => {
    for (const state of BUILD_OFFER_STATES) {
      const request = parseBuildOfferState(state);
      expect(resolveBuildOffer(request).state, `${state} does not survive a round trip`).toBe(state);
    }
  });

  it("lists the desktop states before the states that refuse to guess", () => {
    expect([...BUILD_OFFER_STATES]).toEqual([
      "macos",
      "macos:x64",
      "windows",
      "linux",
      "linux:rpm",
      "linux:appimage",
      "mobile",
      "unknown",
    ]);
  });
});
