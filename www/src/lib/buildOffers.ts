/**
 * The Build Offer: which release file a visitor is shown first, and where the
 * rest of them sit.
 *
 * One table (`BUILD_OFFERS`) says what the release contains. One pure resolver
 * (`resolveBuildOffer`) turns "what the browser could establish, plus what the
 * visitor said" into **exactly one emphasised offer** and the ordered list of
 * everything else. Nothing here touches the DOM, and nothing here carries a
 * release version: the asset names are functions of the version the page states,
 * so the site has one version statement per file the release check reads and no
 * third literal.
 *
 * Two rules the resolver exists to hold, both from the spec's Build Offers
 * decision and the project's Linux support claims:
 *
 * 1. **Nothing is claimed from information the browser does not have.** A
 *    browser reports a platform, not an architecture, and no browser reports a
 *    Linux package format. So macOS emphasises `aarch64` (the common case)
 *    while `x64` stays one stated choice away, and Linux emphasises `.deb`
 *    while `.rpm` and the AppImage stay beside it. Windows has exactly one
 *    build, so a Windows visitor needs no architecture claim at all.
 * 2. **A guess that cannot be made produces no emphasis at all.** A phone, a
 *    tablet, or anything unrecognised gets every offer with equal weight and
 *    the releases page as the honest destination (`emphasised: null`), never a
 *    platform chosen by elimination.
 *
 * The no-JS page is the default: `BuildOfferSection.astro` renders every offer
 * from this table with equal weight and a versioned link, and marks each one
 * with the states in which it would be emphasised (`emphasisStatesByOffer`).
 * The page's script only has to say which state the visitor is in; the decision
 * itself is this module's, so a script cannot disagree with the served markup.
 */

/** Where every release asset lives. The site's single release destination. */
export const RELEASES_URL = "https://github.com/AdrianBonpin/gridline/releases";

/** The platforms Gridline publishes a build for. */
export type BuildPlatform = "windows" | "macos" | "linux";

/**
 * What a browser can honestly establish. `mobile` and `unknown` are not
 * platforms the release has a build for — they are the states in which the page
 * must stop guessing.
 */
export type VisitorPlatform = BuildPlatform | "mobile" | "unknown";

/**
 * A visitor's own statement of what they have, used when the browser cannot
 * know. Values are the distinguishing part of an offer (`aarch64` / `x64` for
 * the two Mac builds, the package format for Linux).
 */
export type BuildChoice = "aarch64" | "x64" | "deb" | "rpm" | "appimage";

/** One release file the page offers. */
export type BuildOfferId =
  | "macos-aarch64"
  | "macos-x64"
  | "windows-x64"
  | "linux-deb"
  | "linux-rpm"
  | "linux-appimage";

export interface BuildOffer {
  id: BuildOfferId;
  platform: BuildPlatform;
  /** The visitor choice that puts this offer first on its platform. */
  choice: BuildChoice;
  /** Mono label above the title: the platform and the distinguishing token. */
  label: string;
  title: string;
  /**
   * The name this build answers to in its platform's switch, where the choice
   * is between files rather than between machines: the two Mac chips by name
   * ("Apple Silicon" / "Intel"), the three Linux packages by format (".deb" /
   * ".rpm" / "AppImage"). The rows beside the switch carry the long names.
   */
  switchLabel: string;
  /** One line naming the machine this file is for (prose, no markup). */
  detail: string;
  /** One line naming what to do with the file once it is downloaded. */
  hint: string;
  /** The release asset's file name for a given release version. */
  assetName: (version: string) => string;
}

/**
 * Every file the release publishes for desktop, in presentation order: macOS,
 * Windows, Linux, each group emphasising its first entry.
 *
 * The order inside a group is the order a visitor with no choice stated should
 * read it, which is why macOS leads with `aarch64` and Linux with `.deb`.
 */
export const BUILD_OFFERS: readonly BuildOffer[] = [
  {
    id: "macos-aarch64",
    platform: "macos",
    choice: "aarch64",
    label: "macOS · aarch64",
    switchLabel: "Apple Silicon",
    title: "Apple Silicon",
    detail: "Any Apple M-series Mac, M1 and later.",
    hint: "Open the disk image and drag Gridline to Applications.",
    assetName: (version) => `Gridline_${version}_aarch64.dmg`,
  },
  {
    id: "macos-x64",
    platform: "macos",
    choice: "x64",
    label: "macOS · x64",
    switchLabel: "Intel",
    title: "Intel",
    detail: "Any Intel Mac, Core or Xeon.",
    hint: "Open the disk image and drag Gridline to Applications.",
    assetName: (version) => `Gridline_${version}_x64.dmg`,
  },
  {
    id: "windows-x64",
    platform: "windows",
    choice: "x64",
    label: "Windows · x64",
    switchLabel: "Windows",
    title: "Windows 10 or newer",
    detail: "The x64 installer; an MSI package is on the same release.",
    hint: "Run the installer. No separate runtime is needed.",
    assetName: (version) => `Gridline_${version}_x64-setup.exe`,
  },
  {
    id: "linux-deb",
    platform: "linux",
    choice: "deb",
    label: "Linux · .deb",
    switchLabel: ".deb",
    title: "Debian, Ubuntu and derivatives",
    detail: "x86_64, glibc 2.35 or newer.",
    hint: "sudo apt install ./the downloaded file",
    assetName: (version) => `Gridline_${version}_amd64.deb`,
  },
  {
    id: "linux-rpm",
    platform: "linux",
    choice: "rpm",
    label: "Linux · .rpm",
    switchLabel: ".rpm",
    title: "Fedora, RHEL, openSUSE",
    detail: "x86_64, glibc 2.35 or newer.",
    hint: "sudo dnf install the downloaded file",
    assetName: (version) => `Gridline-${version}-1.x86_64.rpm`,
  },
  {
    id: "linux-appimage",
    platform: "linux",
    choice: "appimage",
    label: "Linux · AppImage",
    switchLabel: "AppImage",
    title: "Any other x86_64 distribution",
    detail: "A portable image, glibc 2.35 or newer.",
    hint: "chmod +x the downloaded file, then run it",
    assetName: (version) => `Gridline_${version}_amd64.AppImage`,
  },
];

/**
 * The most a visitor can tell the page about themselves.
 *
 * `choice` is optional and is ignored unless it names an offer on the platform
 * the browser reported: a Mac visitor cannot select the `.deb`, and no choice
 * can move a phone onto a desktop build.
 */
export interface BuildOfferRequest {
  platform: VisitorPlatform;
  choice?: BuildChoice | null;
}

/**
 * The visitor state as a single string, so the served markup can carry the
 * resolver's answer as data: `windows`, `macos`, `macos:x64`, `linux`,
 * `linux:rpm`, `linux:appimage`, `mobile`, `unknown`.
 *
 * A choice that is already the platform's default collapses into the bare
 * platform (`macos:aarch64` is `macos`), so a state never means two things.
 */
export type BuildOfferState =
  | "windows"
  | "macos"
  | "macos:x64"
  | "linux"
  | "linux:rpm"
  | "linux:appimage"
  | "mobile"
  | "unknown";

export interface ResolvedBuildOffer {
  platform: VisitorPlatform;
  /** The state this resolution answers for; the key the markup is tagged with. */
  state: BuildOfferState;
  /** The choice actually applied, or `null` when it was not this visitor's. */
  choice: BuildChoice | null;
  /**
   * The one offer to emphasise. `null` means "do not emphasise anything":
   * every offer is shown with equal weight instead of guessing.
   */
  emphasised: BuildOfferId | null;
  /** Every offer this visitor may want, the emphasised one first. */
  offers: BuildOfferId[];
  /** The same list without the emphasised offer, in presentation order. */
  alternatives: BuildOfferId[];
}

/** The site's platforms, in the order the download section presents them. */
export const BUILD_PLATFORM_ORDER: readonly BuildPlatform[] = ["macos", "windows", "linux"];

/** Every offer for one platform, in default presentation order. */
export function offersForPlatform(platform: BuildPlatform): BuildOffer[] {
  return BUILD_OFFERS.filter((offer) => offer.platform === platform);
}

/** One offer by its stable id. Throws rather than returning `undefined`. */
export function buildOfferById(id: BuildOfferId): BuildOffer {
  const offer = BUILD_OFFERS.find((candidate) => candidate.id === id);
  if (!offer) throw new Error(`unknown build offer: ${id}`);
  return offer;
}

/** The release URL of one offer's asset at a given release version. */
export function buildOfferUrl(offer: BuildOffer, version: string): string {
  return `${RELEASES_URL}/download/v${version}/${offer.assetName(version)}`;
}

/** The offer that is first on its platform when the visitor states nothing. */
function defaultOffer(platform: BuildPlatform): BuildOffer {
  const group = offersForPlatform(platform);
  if (group.length === 0) throw new Error(`no build offer for platform: ${platform}`);
  return group[0];
}

/**
 * Resolve one visitor state into exactly one emphasised offer and the ordered
 * rest. This is the whole decision table; there is no second copy of it.
 */
export function resolveBuildOffer({ platform, choice }: BuildOfferRequest): ResolvedBuildOffer {
  if (platform === "mobile" || platform === "unknown") {
    // No desktop build can be claimed for this visitor, so every offer is shown
    // with equal weight and nothing is emphasised.
    const all = BUILD_OFFERS.map((offer) => offer.id);
    return {
      platform,
      state: platform,
      choice: null,
      emphasised: null,
      offers: all,
      alternatives: [...all],
    };
  }

  const group = offersForPlatform(platform);
  const fallback = defaultOffer(platform);
  // A choice only applies to the platform the browser reported; anything else
  // is ignored rather than assumed.
  const stated = choice ? (group.find((offer) => offer.choice === choice) ?? null) : null;
  const emphasised = stated ?? fallback;
  const offers = [
    emphasised.id,
    ...group.filter((offer) => offer.id !== emphasised.id).map((offer) => offer.id),
  ];

  return {
    platform,
    state: stated && stated.id !== fallback.id ? (`${platform}:${stated.choice}` as BuildOfferState) : platform,
    choice: stated ? stated.choice : null,
    emphasised: emphasised.id,
    offers,
    alternatives: offers.slice(1),
  };
}

/** Every state the resolver can answer with: the tag table's row names. */
export const BUILD_OFFER_STATES: readonly BuildOfferState[] = [
  ...BUILD_PLATFORM_ORDER.flatMap((platform) => {
    const group = offersForPlatform(platform);
    // The bare platform is the "no choice stated" (default) state.
    return [platform as BuildOfferState, ...group.slice(1).map((offer) => `${platform}:${offer.choice}` as BuildOfferState)];
  }),
  "mobile",
  "unknown",
];

/** Turn a state string back into a request the resolver can answer. */
export function parseBuildOfferState(state: BuildOfferState): BuildOfferRequest {
  const [platform, choice] = state.split(":");
  return {
    platform: platform as VisitorPlatform,
    choice: (choice as BuildChoice | undefined) ?? null,
  };
}

/**
 * The served markup's emphasis table: for every offer, the states in which it
 * is the emphasised one. Derived from the resolver, so the data a visitor's
 * browser reads cannot disagree with the decision table above.
 *
 * An offer with no states (nothing is emphasised for `mobile` / `unknown`) is
 * exactly the offer that is never highlighted.
 */
export function emphasisStatesByOffer(): Record<BuildOfferId, BuildOfferState[]> {
  const table = Object.fromEntries(BUILD_OFFERS.map((offer) => [offer.id, []])) as Record<
    BuildOfferId,
    BuildOfferState[]
  >;

  for (const state of BUILD_OFFER_STATES) {
    const { emphasised } = resolveBuildOffer(parseBuildOfferState(state));
    if (emphasised) table[emphasised].push(state);
  }

  return table;
}
