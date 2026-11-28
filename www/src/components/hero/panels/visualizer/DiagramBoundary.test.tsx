// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DiagramBoundary } from "./DiagramBoundary";

/**
 * The panel's failure path, which is the one nobody looks at until it happens.
 *
 * The diagram's library is fetched on first display, so it can fail. Without this
 * boundary a thrown chunk error would unmount the whole Guided Tour island — the
 * hero — rather than the one panel, which is what the page's "nothing depends on
 * JavaScript to be visible" rule is protecting. The retry has to mount a fresh
 * component: React caches a rejected `lazy`, so re-rendering the same one would
 * fail instantly and look like a dead button.
 */
afterEach(cleanup);

function Broken({ fail }: { fail: boolean }) {
  if (fail) throw new Error("the diagram's chunk did not arrive");
  return <p>the diagram</p>;
}

describe("a diagram that cannot be loaded", () => {
  it("reports the failure instead of taking the island down with it", () => {
    // React logs the caught error; the assertion is about what the visitor sees.
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <DiagramBoundary onRetry={() => {}}>
        <Broken fail />
      </DiagramBoundary>,
    );

    expect(screen.getByRole("status").textContent).toContain("could not be loaded");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();

    consoleError.mockRestore();
  });

  it("asks the panel for a fresh chunk when the visitor tries again", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const onRetry = vi.fn();

    render(
      <DiagramBoundary onRetry={onRetry}>
        <Broken fail />
      </DiagramBoundary>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry, "a retry that does not fetch anything is a dead control").toHaveBeenCalledTimes(1);

    consoleError.mockRestore();
  });

  it("renders the diagram when the chunk arrives, without a message in between", () => {
    render(
      <DiagramBoundary onRetry={() => {}}>
        <Broken fail={false} />
      </DiagramBoundary>,
    );

    expect(screen.getByText("the diagram")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
