# 0006: Build the site from the repository root

**Status:** Accepted
**Date:** 2026-11-28

## Context

The deploy built the website with its context set to `www/`, which is why a standalone `www/bun.lock` exists as a deploy input alongside the workspace `bun.lock`, and why the repository carries a rule that both must be updated together — a rule learned the hard way when a lockfile written by one Bun version and read by another took the site's deploy down while CI stayed green. That context also means a deploy build cannot see any file above `www/`. The roadmap page must read `ROADMAP.md` from the repository root, so under that context either the page carries a copy of a file whose whole value is being the single source of truth, or the build context moves.

## Decision

The site builds from the repository root, configured explicitly so the workspace is installed, the website is built and its static output is served. `ROADMAP.md` is read directly. The deploy documentation, the dependency-advisory table's description of the deployed graph and the lockfile check's rationale are corrected to describe the new context in the same change.

## Consequences

CI and the deploy now resolve the same dependency graph, which inverts the drift class that caused the earlier outage: the lockfile a pull request validates is the lockfile production installs. The deploy also installs and builds from a workspace root, so the image is larger and framework inference is weaker, which is why the build is declared rather than detected, and why the change lands and is verified in production on its own before anything depends on it. The standalone `www/bun.lock` remains as an input for anyone building the site in isolation; the rule about keeping both lockfiles in sync stays, but its justification changes from "the deploy needs it" to "an isolated build needs it".
