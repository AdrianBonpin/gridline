# 06: Build Offer download section

**What to build:** A download section that gives one visitor one obvious file. A Windows visitor gets
the installer directly; a macOS visitor gets Apple Silicon emphasised with the Intel build one control
away; a Linux visitor gets the Debian package emphasised with the RPM and the AppImage beside it. A
visitor on a phone, or on anything the browser cannot identify, gets every offer with equal weight
rather than a guess. With scripts disabled the same section still shows every offer and every link.

**Type:** feature

**Blocked by:** 05

**Seams:** The build-offer resolver as a pure function over platform and visitor choice; and the
built-HTML contract for the no-script and unknown-platform paths. Together they catch wrong emphasis,
a guessed architecture or package, a malformed asset name, and a script-only section. Misses whether
the published asset actually exists at the release.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/167
**Tracker state:** in_progress
**Status:** in_progress

- [ ] A Windows visitor is offered one emphasised installer that downloads directly.
- [ ] A macOS visitor sees Apple Silicon emphasised, an x64 alternative reachable in one control, and
      both architectures named as the two that exist.
- [ ] A Linux visitor sees the Debian package emphasised while the RPM and the AppImage stay equally reachable.
- [ ] A phone or an unrecognised user agent sees every offer with equal weight and a working route to
      the releases page.
- [ ] With scripts disabled every offer is present with equal weight and every link points at a
      versioned asset of the current release.
- [ ] No architecture, package format or platform is claimed from information the browser does not
      have; the resolver's behaviour is covered by table-driven tests including the Intel switch.
- [ ] No hard-coded release version is introduced outside the two statements the release check already
      reads.
- [ ] The supporting copy states the verified reality: a single Linux build repackaged three ways, no
      per-distribution certification, no ARM build, and the open black-window issue named as open
      rather than as fixed.
