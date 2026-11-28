import { describe, expect, it } from "vitest";
import { TIMELINE_STEPS } from "./timeline";
import { stopById } from "../components/tour/stops";

/**
 * The timeline is a pure table, and every step is the tour's own stop.
 *
 * The two properties that matter are structural: a step cannot name a panel the
 * tour does not have, and it cannot restate a caption the tour already owns.
 * That is what makes "the timeline's panels reuse the tour's panels rather than
 * duplicating them" true by construction instead of by review.
 */
describe("the feature timeline is data", () => {
  it("has enough steps to walk the product, each named once", () => {
    expect(TIMELINE_STEPS.length).toBeGreaterThanOrEqual(4);
    const ids = TIMELINE_STEPS.map((step) => step.id);
    expect(new Set(ids).size, `the timeline repeats a step id: ${ids.join(", ")}`).toBe(ids.length);
  });

  it("names only stops the Guided Tour actually has", () => {
    for (const step of TIMELINE_STEPS) {
      expect(() => stopById(step.stop), `the timeline names an unknown stop "${step.stop}"`).not.toThrow();
    }
  });

  it("reuses the tour's panel, label and caption instead of restating them", () => {
    for (const step of TIMELINE_STEPS) {
      const stop = stopById(step.stop);
      expect(step.panel, `step "${step.id}" names a different panel than its stop`).toBe(stop.panel);
      expect(step.label, `step "${step.id}" restates the stop's label`).toBe(stop.label);
      expect(step.caption, `step "${step.id}" restates the stop's caption`).toBe(stop.caption);
      expect(step.caption.trim().length, `step "${step.id}" has no caption`).toBeGreaterThan(0);
    }
  });

  it("gives each step its own heading, without repeating one", () => {
    const titles = TIMELINE_STEPS.map((step) => step.title.trim());
    expect(titles.every((title) => title.length > 0), "the timeline has a step with no heading").toBe(true);
    expect(new Set(titles).size, `two steps share a heading: ${titles.join(", ")}`).toBe(titles.length);
  });

  it("leaves the visualizer out of a static sequence", () => {
    // Its diagram is a client-only render (React Flow behind `React.lazy`), so a
    // server-rendered step would serve the loading sentence, not the panel. The
    // tour keeps the visualizer; the timeline walks the panels that are real in
    // the served HTML.
    expect(TIMELINE_STEPS.map((step) => step.panel)).not.toContain("visualizer");
  });
});
