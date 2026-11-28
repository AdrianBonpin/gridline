(function () {
  // Theme handling.
  //
  // The *first paint* is not this file's job: Layout.astro carries a classic
  // inline script in <head> that reads the same key and sets the same `light`
  // class while the parser is still in the head, so a returning visitor never
  // sees the other theme first. This runs afterwards (the tag is deferred) and
  // owns the toggle, the system-change listener and the toggle's icon state; if
  // it never runs, the visitor keeps the theme they chose.
  const html = document.documentElement;
  const stored = localStorage.getItem("gridline-theme");
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

  function applyTheme(theme) {
    if (theme === "light") {
      html.classList.add("light");
      html.removeAttribute("data-theme-auto");
    } else if (theme === "dark") {
      html.classList.remove("light");
      html.removeAttribute("data-theme-auto");
    } else {
      // auto
      html.classList.toggle("light", !systemDark && window.matchMedia("(prefers-color-scheme: light)").matches);
      html.setAttribute("data-theme-auto", "");
    }
    updateToggleIcon();
  }

  function updateToggleIcon() {
    const suns = document.querySelectorAll(".theme-icon-sun");
    const moons = document.querySelectorAll(".theme-icon-moon");
    const isLight = html.classList.contains("light");
    suns.forEach((el) => el.classList.toggle("hidden", !isLight));
    moons.forEach((el) => el.classList.toggle("hidden", isLight));
  }

  applyTheme(stored);

  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const isLight = html.classList.contains("light");
    const next = isLight ? "dark" : "light";
    localStorage.setItem("gridline-theme", next);
    applyTheme(next);
  });

  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (html.hasAttribute("data-theme-auto")) {
        applyTheme("auto");
      }
    });

  // --- Build Offer ------------------------------------------------------------
  //
  // The download section is served complete: every offer, every versioned link,
  // equal weight (`BuildOfferSection.astro`). This script only says **which
  // visitor state applies**. The decision table (which state emphasises which
  // offer) is in the served markup, as each offer's `data-emphasis-in`, computed
  // at build time by `src/lib/buildOffers.ts`, so this file cannot disagree with
  // the page about which build belongs to which machine.
  //
  // Detection is deliberately narrow. A browser reports a platform and nothing
  // more: not an architecture, and not a Linux package format. So a Mac visitor
  // is shown the platform's default (Apple Silicon) with the Intel build one
  // control away, Linux is shown `.deb` first with the RPM and AppImage beside
  // it, and Windows has exactly one build to offer. A phone, a tablet, or an
  // unrecognised browser is `mobile` / `unknown`: nothing is emphasised and the
  // releases page is the destination.
  const releasesUrl = "https://github.com/AdrianBonpin/gridline/releases";
  const version = "0.9.2";
  const choicesUrl = "/#download";

  /** What the browser can honestly establish, and no more. */
  function detectedPlatform() {
    const platform = navigator.platform || "";
    const userAgent = navigator.userAgent || "";
    const looksMobile =
      /Mobi|Android|iPhone|iPad|iPod|Windows Phone/i.test(userAgent) ||
      (/Mac/i.test(platform) && (navigator.maxTouchPoints || 0) > 1);
    if (looksMobile) return "mobile";
    if (/Mac/i.test(platform) || /Macintosh/i.test(userAgent)) return "macos";
    if (/Win/i.test(platform) || /Windows/i.test(userAgent)) return "windows";
    if (/Linux|X11/i.test(platform) || /Linux|X11/i.test(userAgent)) return "linux";
    return "unknown";
  }

  const buildOfferSection = document.querySelector("[data-build-offer-section]");
  if (buildOfferSection) {
    const offers = Array.from(buildOfferSection.querySelectorAll("[data-build-offer]"));
    const switches = Array.from(buildOfferSection.querySelectorAll("[data-build-choice]"));
    // The visitor's own statement (the chip under macOS, the package under
    // Linux). It is ignored unless it names a state of the detected platform.
    let choice = null;

    const statesOf = (offer) => (offer.getAttribute("data-emphasis-in") || "").split(/\s+/);

    const applyBuildOffer = () => {
      const platform = detectedPlatform();
      const stated = choice ? platform + ":" + choice : "";
      const state = stated && offers.some((offer) => statesOf(offer).indexOf(stated) !== -1) ? stated : platform;

      buildOfferSection.setAttribute("data-build-offer-state", state);
      offers.forEach((offer) => {
        offer.toggleAttribute("data-emphasised", statesOf(offer).indexOf(state) !== -1);
      });
      switches.forEach((control) => {
        // The switch that names the offer now emphasised is the current one.
        const href = control.getAttribute("href");
        const target = href ? document.querySelector(href) : null;
        if (target && target.hasAttribute("data-emphasised")) control.setAttribute("aria-current", "true");
        else control.removeAttribute("aria-current");
      });
    };

    switches.forEach((control) => {
      // Without this listener the switch is an ordinary in-page link to the
      // offer it names, which is why it is never hidden or disabled.
      control.addEventListener("click", () => {
        choice = control.getAttribute("data-build-choice");
        applyBuildOffer();
      });
    });

    applyBuildOffer();
  }

  // Nav and hero download buttons. A Windows visitor is the only one who can be
  // sent straight to a file (there is one Windows build); Mac and Linux
  // visitors are sent to the section above rather than guessed at.
  const visitorPlatform = detectedPlatform();
  document.querySelectorAll("a[data-download]").forEach((downloadBtn) => {
    const keepLabel = downloadBtn.hasAttribute("data-download-label");

    if (visitorPlatform === "windows") {
      downloadBtn.href = `${releasesUrl}/download/v${version}/Gridline_${version}_x64-setup.exe`;
      if (!keepLabel) downloadBtn.textContent = "Download for Windows";
    } else if (visitorPlatform === "macos") {
      downloadBtn.href = choicesUrl;
      if (!keepLabel) downloadBtn.textContent = "Download for macOS";
    } else if (visitorPlatform === "linux") {
      downloadBtn.href = choicesUrl;
      if (!keepLabel) downloadBtn.textContent = "Download for Linux";
    } else if (visitorPlatform === "mobile") {
      downloadBtn.href = releasesUrl;
      if (!keepLabel) downloadBtn.textContent = "Get it on GitHub";
    } else {
      downloadBtn.href = releasesUrl;
      if (!keepLabel) downloadBtn.textContent = "Download";
    }
  });

  // Nav scroll background
  const nav = document.getElementById("nav");
  function onScroll() {
    if (!nav) return;
    if (window.scrollY > 40) {
      nav.classList.add("bg-[var(--surface)]", "backdrop-blur-md", "border-b", "border-[var(--border)]");
    } else {
      nav.classList.remove("bg-[var(--surface)]", "backdrop-blur-md", "border-b", "border-[var(--border)]");
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // --- Feature timeline -------------------------------------------------------
  //
  // The timeline is served as an ordered stack (`TimelineSection.astro`). This
  // only turns the pinning on: the stylesheet's sticky rules are scoped to the
  // attribute below *and* to `prefers-reduced-motion: no-preference`, so reduced
  // motion, a blocked script, or a failed script all leave the stack exactly as
  // it was served. Nothing is hidden, and no scroll listener is installed.
  const timeline = document.querySelector("[data-timeline]");
  if (timeline) {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncTimeline = () => {
      timeline.toggleAttribute("data-timeline-pinned", !reducedMotion.matches);
    };
    syncTimeline();
    reducedMotion.addEventListener("change", syncTimeline);
  }

  // Entrance motion is progressive enhancement. The stylesheet's base state is
  // the visible state, so nothing here can hide the page: this only adds the
  // `is-revealed` class that plays the CSS entrance animation (global.css), and
  // `prefers-reduced-motion: reduce` turns that animation off in CSS. Script
  // blocked, failed, or still loading = a plain, fully readable page.
  const hero = document.querySelector(".hero-animate");
  if (hero) hero.classList.add("is-revealed");

  const heroScreenshot = document.querySelector(".hero-screenshot");
  if (heroScreenshot) heroScreenshot.classList.add("is-revealed");

  const sections = document.querySelectorAll(".section-animate");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.15 }
    );
    sections.forEach((section) => observer.observe(section));
  } else {
    sections.forEach((section) => section.classList.add("is-revealed"));
  }
})();
