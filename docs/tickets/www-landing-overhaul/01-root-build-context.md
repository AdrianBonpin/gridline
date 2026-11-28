# 01: Root build context

**What to build:** A deployment of the website that is built from the repository root and serves the
site's static output, so that a page can read a file that lives above the site directory. The
change is declared rather than inferred, it is verified against the deployed site rather than a
local preview, and the repository's documentation describes the new reality instead of the old one.

**Type:** infra

**Blocked by:** None (can start immediately)

**Seams:** The deployed site itself — a request to the production origin for each existing page, plus
one unmatched path. Catches a build that succeeds locally and serves nothing, an old artifact left
serving, and a broken static-file mount. Misses everything about page content, which later tickets
verify.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/162
**Tracker state:** in_progress
**Status:** in_progress

- [ ] A push to the default branch produces a deployment whose logs show dependency installation and
      the site build running from the repository root, and whose result is the site's static output.
- [ ] Production serves the home page, the changelog and a not-found path correctly when requested
      from the deployed origin, not from a local preview.
- [ ] The deployment is repeatable: a second push with no site change redeploys successfully.
- [ ] The deploy documentation names the build context, the build command and how the static output
      is served, and no longer states that the site's standalone lockfile is what the deploy installs.
- [ ] The dependency-advisory documentation's description of the deployed graph matches the new
      context, and the wording of the lockfile check's rationale matches it too.
- [ ] CI stays green: both lockfiles still describe their manifests, the advisory audit passes, and
      the release-pipeline hygiene check is unchanged.
