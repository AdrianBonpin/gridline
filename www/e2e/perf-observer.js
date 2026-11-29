/**
 * The in-page half of the performance measurement.
 *
 * `throttled-perf.mjs` installs this with `Page.addScriptToEvaluateOnNewDocument`,
 * so it runs before any of the page's own scripts and collects:
 *
 * - **LCP** (`largest-contentful-paint`): the paint time and the element that won.
 * - **CLS** (`layout-shift`): every shift that was not caused by input, with the
 *   nodes that moved and their y before/after, so a shift can be traced to a
 *   cause rather than guessed at.
 * - **FCP** and the navigation timings, for context.
 *
 * Entries are buffered, and `buffered: true` is set on every observer, so an
 * observer created after a paint still sees it.
 */
(() => {
  const perf = {
    lcp: 0,
    lcpElement: null,
    lcpSize: 0,
    fcp: 0,
    cls: 0,
    shiftCount: 0,
    worstShifts: [],
    navigation: null,
  };
  window.__perf = perf;

  try {
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (!last) return;
      perf.lcp = Math.round(last.startTime * 1000) / 1000;
      const element = last.element;
      perf.lcpElement = element
        ? `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""} ${String(element.className ?? "").slice(0, 60)}`.trim()
        : null;
      perf.lcpSize = last.size;
      perf.lcpUrl = last.url || null;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch (error) {
    perf.lcpError = String(error);
  }

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        perf.cls += entry.value;
        perf.shiftCount += 1;
        perf.worstShifts.push({
          value: Math.round(entry.value * 10000) / 10000,
          at: Math.round(entry.startTime * 1000) / 1000,
          sources: (entry.sources || [])
            .map((source) => {
              const node = source.node;
              if (!node) return "?";
              const cls = node.getAttribute ? node.getAttribute("class") : null;
              const before = source.previousRect ? Math.round(source.previousRect.y) : "?";
              const after = source.currentRect ? Math.round(source.currentRect.y) : "?";
              const name = String(cls || "").split(" ").slice(0, 2).join(".");
              return `${node.nodeName}${node.id ? `#${node.id}` : ""}${name ? `.${name}` : ""} y:${before}->${after}`;
            })
            .slice(0, 4),
        });
      }
      perf.worstShifts = perf.worstShifts.sort((a, b) => b.value - a.value).slice(0, 5);
    }).observe({ type: "layout-shift", buffered: true });
  } catch (error) {
    perf.clsError = String(error);
  }

  try {
    new PerformanceObserver((list) => {
      const first = list.getEntries()[0];
      if (first) perf.fcp = Math.round(first.startTime * 1000) / 1000;
    }).observe({ type: "paint", buffered: true });
  } catch (error) {
    perf.paintError = String(error);
  }

  window.addEventListener("load", () => {
    const navigation = performance.getEntriesByType("navigation")[0];
    if (!navigation) return;
    perf.navigation = {
      ttfb: Math.round(navigation.responseStart * 1000) / 1000,
      domContentLoaded: Math.round(navigation.domContentLoadedEventEnd * 1000) / 1000,
      load: Math.round(navigation.loadEventEnd * 1000) / 1000,
      transferSize: navigation.transferSize,
    };
  });
})();
