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

  // OS-aware download buttons (nav + hero). Any element with [data-download]
  // gets a download URL; labels are only rewritten when the element does NOT
  // opt out via a data-download-label attribute (nav keeps its compact
  // "Download" label, hero gets "Download for macOS" etc.).
  //
  // Detection is only trusted where it is unambiguous: Windows ships a single
  // x64 installer, so a direct link is safe. A browser cannot tell an Intel Mac
  // from Apple Silicon, nor which Linux package a distribution uses, so those
  // visitors are sent to the explicit per-architecture / per-package list in
  // the #download section instead of being guessed at.
  document.querySelectorAll("a[data-download]").forEach((downloadBtn) => {
    const platform = navigator.platform || "";
    const userAgent = navigator.userAgent || "";
    const isMac = /Mac/i.test(platform) && !/iPhone|iPad/i.test(userAgent);
    const isWin = /Win/i.test(platform);
    const isLinux = /Linux/i.test(platform) && !/Android/i.test(userAgent);
    const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(userAgent);
    const keepLabel = downloadBtn.hasAttribute("data-download-label");

    const releasesUrl = "https://github.com/AdrianBonpin/gridline/releases";
    const version = "0.9.2";
    const choicesUrl = "/#download";

    if (isMobile) {
      downloadBtn.href = releasesUrl;
      if (!keepLabel) downloadBtn.textContent = "Get it on GitHub";
    } else if (isMac) {
      downloadBtn.href = choicesUrl;
      if (!keepLabel) downloadBtn.textContent = "Download for macOS";
    } else if (isWin) {
      downloadBtn.href = `${releasesUrl}/download/v${version}/Gridline_${version}_x64-setup.exe`;
      if (!keepLabel) downloadBtn.textContent = "Download for Windows";
    } else if (isLinux) {
      downloadBtn.href = choicesUrl;
      if (!keepLabel) downloadBtn.textContent = "Download for Linux";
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
