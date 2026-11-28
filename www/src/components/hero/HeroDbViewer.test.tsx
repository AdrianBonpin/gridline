// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HeroDbViewer from "./HeroDbViewer";
import { demoTables } from "./demoData";

// The suite does not run with Vitest globals, so Testing Library cannot register
// its own auto-cleanup — each test unmounts explicitly.
afterEach(cleanup);

const usersTable = demoTables.find((t) => t.name === "users");

describe("HeroDbViewer (the site's React island)", () => {
  it("renders inside a DOM environment, asserting on what a visitor can see", () => {
    render(<HeroDbViewer />);

    // The demo replica opens on the `users` table, so the grid is in the tree
    // with the demo database's own rows.
    expect(screen.getAllByText("users").length).toBeGreaterThan(0);
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(screen.getByText("Grace Hopper")).toBeTruthy();
  });

  it("exposes the navigation rail as labelled buttons", () => {
    render(<HeroDbViewer />);

    for (const label of ["Explorer", "Queries", "Schema Visualizer", "Objects", "Tools", "Home", "Settings"]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
  });

  it("renders one row per demo user, so the grid is not a hard-coded screenshot", () => {
    render(<HeroDbViewer />);

    expect(usersTable).toBeDefined();
    for (const row of usersTable?.rows ?? []) {
      expect(screen.getByText(String(row[2]))).toBeTruthy();
    }
  });
});
