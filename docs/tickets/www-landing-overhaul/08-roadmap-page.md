# 08: Roadmap page

**What to build:** A roadmap page for the audience it is for: what is being built next, with the
shipped history below for whoever wants it. The page renders the repository's own roadmap file, so
editing that file is the only change needed — no copy of it exists anywhere in the site. It opens with
in-development, next-up, in-the-queue and planned work in that order, then the shipped releases newest
first, and it names the repository file as its source.

**Type:** feature

**Blocked by:** 01, 05

**Seams:** The roadmap parser as a pure function over the file's text, and the built-HTML contract over
the rendered page. Catches a dropped versionless shipped section, document order mistaken for release
order, an internal link pointing at a heading that does not exist, and a heading level skipped.
Misses whether the page reads well.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/169
**Tracker state:** in_progress
**Status:** in_progress

- [ ] The page renders the repository's roadmap file directly; no copy of that file exists in the site
      and no network fetch happens at build time.
- [ ] Future sections come first in the approved order, then shipped releases newest first, and the
      versionless shipped section is present.
- [ ] Every in-page link resolves to a heading that exists, and the four dead in-document links in the
      source file are repaired.
- [ ] The page states that it mirrors the repository file and links to it.
- [ ] Editing the roadmap file and rebuilding changes the page with no other change; verified by
      editing a line and observing the rendered page.
- [ ] The release-version consistency check over the roadmap file still passes.
- [ ] The roadmap is reachable from the site's navigation and footer.
- [ ] The roadmap file's own website entry records this work, and its shipped-release headings are
      unchanged.
