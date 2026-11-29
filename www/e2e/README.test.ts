import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The re-run instructions in `www/e2e/README.md`, held to the same standard as
 * the rest of the site's content.
 *
 * The browser flows are **not** a CI job — the spec forbids a headless-browser
 * dependency there — so the only thing CI can check about them is the thing that
 * silently rots: the commands. A preview port, a viewport width or an emulated
 * user agent that changes in the reports but not in the README turns "here is how
 * to reproduce this" into a dead end, and nothing else would notice.
 *
 * The paths asserted here are the ones the reports cite, so a report that points
 * at a screenshot which was renamed fails too.
 *
 * This test uses no browser and no network: it reads two text files.
 */
const E2E = fileURLToPath(new URL(".", import.meta.url));
const readme = readFileSync(join(E2E, "README.md"), "utf8");

/** Fenced code blocks, so a command quoted in prose does not satisfy a check. */
const codeBlocks = [...readme.matchAll(/```[a-z]*\n([\s\S]*?)```/g)].map((match) => match[1]).join("\n");
const commands = codeBlocks.split("\n").map((line) => line.trim());

const lines = readme.split("\n");

/** The line number of the first line containing `needle`, for a useful failure. */
function lineOf(needle: string): number {
  const index = lines.findIndex((line) => line.includes(needle));
  return index === -1 ? -1 : index + 1;
}

describe("the browser-flow README documents how to re-run every flow", () => {
  it("states that the flows are not a CI job", () => {
    expect(readme, "the README does not say the flows are un-gated (line 1)").toMatch(
      /not a CI job/i,
    );
    expect(
      readme,
      "the README does not explain why (the spec forbids a headless-browser dependency in CI)",
    ).toMatch(/No headless-browser dependency in CI/i);
  });

  it("gives the preview build and the static server that serves it", () => {
    expect(commands, "the README does not name `bun run build:www` as the preview build").toContain(
      "bun run build:www                       # writes www/dist (incl. the OG image + schema layout)",
    );
    expect(codeBlocks, "the README does not serve `www/dist`").toContain(
      "python3 -m http.server 4399 --directory dist",
    );
    // The port the reports cite and the commands use is one number, not two.
    expect(readme).toContain("http://127.0.0.1:4399/");
  });

  it("records the viewport widths the reports were measured at", () => {
    // `1440 x 900` and `1440x900` are the same claim; only the spaces differ.
    const widths = readme.replace(/(\d)\s*[x×]\s*(\d)/g, "$1 x $2");
    for (const viewport of ["1440 x 900", "390 x 844"]) {
      expect(
        widths.includes(viewport),
        `the README does not state the ${viewport} viewport used by the reports`,
      ).toBe(true);
    }
    expect(readme, "the README does not give the width of a short viewport that fails to hydrate").toContain(
      "1280x633",
    );
  });

  it("records every emulated platform, its user agent and its init script", () => {
    for (const userAgent of [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      "Mozilla/5.0 (X11; Linux x86_64)",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X)",
      "AcmeFeedReader/2.1",
    ]) {
      expect(
        readme.includes(userAgent),
        `the README does not record the ${userAgent.split("(")[1]?.slice(0, 30) ?? userAgent} user agent`,
      ).toBe(true);
    }
    for (const script of ["win32.js", "linux.js", "unknown.js", "iphone.js"]) {
      expect(readme, `the README does not describe ${script}`).toContain(script);
    }
    // The reason two mechanisms are needed must be stated: the UA flag alone
    // leaves `navigator.platform` on the host, so the page keeps saying macOS.
    expect(readme, "the README does not explain why --user-agent alone is not enough").toMatch(
      /does not\s+touch `navigator\.platform`|touch `navigator\.platform`/,
    );
  });

  it("documents the JavaScript-disabled launch the first flow depends on", () => {
    expect(commands.join("\n"), "the README does not launch with scripting disabled").toContain(
      "--args --blink-settings=scriptEnabled=false",
    );
  });

  it("documents the throttle profile the LCP and CLS numbers were taken under", () => {
    expect(codeBlocks, "the README does not give the perf command").toContain(
      "node e2e/throttled-perf.mjs http://127.0.0.1:4399/",
    );
    for (const fact of ["150 ms RTT", "1.6 Mbps", "4x CPU", "390x844"]) {
      expect(readme, `the performance section does not state "${fact}"`).toContain(fact);
    }
    expect(readme, "the README does not say the cache is disabled for the perf run").toMatch(
      /HTTP cache disabled|setCacheDisabled/i,
    );
  });

  it("cites every report and screenshot it links to", () => {
    const links = [...readme.matchAll(/\]\((\.{1,2}\/[^)]+)\)/g)].map((match) => match[1]);
    expect(links.length, "the README links to nothing under e2e/").toBeGreaterThan(3);
    for (const link of links) {
      const target = join(E2E, link);
      expect(existsSync(target), `the README links to a missing path: ${link}`).toBe(true);
      if (statSync(target).isDirectory()) continue;
      expect(() => readFileSync(target), `the README links to an unreadable file: ${link}`).not.toThrow();
    }
  });
});

describe("every flow report exists and records its engine and viewport", () => {
  const REPORTS = [
    "01-no-javascript.md",
    "02-guided-tour.md",
    "03-build-offer.md",
    "04-roadmap.md",
    "05-console.md",
    "06-performance.md",
  ];

  it("has one report per flow plus the budgets", () => {
    for (const report of REPORTS) {
      expect(() => readFileSync(join(E2E, "reports", report)), `missing report: ${report}`).not.toThrow();
    }
  });

  it("names an engine and a viewport in every flow report", () => {
    for (const report of REPORTS.slice(0, 5)) {
      const text = readFileSync(join(E2E, "reports", report), "utf8");
      expect(text, `${report} does not name the browser engine it ran on`).toMatch(
        /Chrome \d+\.\d+\.\d+/,
      );
      expect(text, `${report} does not name a viewport width`).toMatch(/\d{3,4} x \d{3,4}/);
      expect(text, `${report} does not state a verdict`).toMatch(/\*\*Verdict: (PASS|FAIL)/);
    }
  });

  it("reports the measured budget table with both gzip engines", () => {
    const text = readFileSync(join(E2E, "reports", "06-performance.md"), "utf8");
    // The engine disagreement is the reason this table has two columns; a table
    // with one is the false green this run already produced once.
    expect(text, "the payload table does not name the Node measurement").toMatch(/Node v\d+\.\d+\.\d+/);
    expect(text, "the payload table does not name the Bun measurement").toMatch(/Bun \d+\.\d+\.\d+/);
    for (const budget of ["92,160", "204,800", "66,560", "61,440"]) {
      expect(text, `the payload table does not name the ${budget} B budget`).toContain(budget);
    }
    expect(text, "the LCP/CLS numbers do not say they are a lab measurement").toMatch(
      /lab measurement, not field data/i,
    );
  });
});
