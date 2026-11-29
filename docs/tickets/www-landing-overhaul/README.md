# WWW landing page overhaul

**Spec:** docs/superpowers/specs/2026-11-28-www-landing-overhaul.md
**Baseline:** b67d181a46b04f3d483cb4b49355987e8f5f1413
**Branch:** feat/www-landing-overhaul
**Spec issue:** https://github.com/AdrianBonpin/gridline/issues/161

The site stops describing Gridline with stale screenshots and starts demonstrating it: a guided
tour of live replicas, one honestly-detected download, an accurate FAQ, a roadmap page rendered
from the repository's roadmap file, and a page that is fully visible without JavaScript on a
declared design scale.

## Graph

| Ticket | Blocked by | Delivers |
| --- | --- | --- |
| 01 Root build context | None | The site builds from the repository root and serves its static output in production; the documentation describing the deploy is corrected |
| 02 Site test harness and CI gate | None | Site tests, including component tests for the interactive island, run in the required checks job |
| 03 Content visible without JavaScript | 02 | The page renders in full with scripts blocked, and the animation runtime that hid it is gone |
| 04 Declared Scale | 02 | A design authority document plus a test that fails on any value outside it |
| 05 Page shell and voice | 04 | Nav, footer, section order, anchors and metadata agree on one voice, with sections separated into their own modules |
| 06 Build Offer download section | 05 | One emphasised build per platform with every alternative still reachable |
| 07 FAQ rewrite | 05 | Accurate, grouped answers whose structured data cannot disagree with the visible text |
| 08 Roadmap page | 01, 05 | A roadmap page rendered from the repository's own roadmap file, future first |
| 09 Tour spine | 05 | A walkable Guided Tour of the application with one module per panel and a usable narrow layout |
| 10 Query editor honesty | 09 | A query produces its own result, or an explicit refusal, never a canned lie |
| 11 Editable cells and Changes Queue | 09 | A grid edit stages visibly and can be reverted or committed |
| 12 Schema visualizer panel | 09 | The application's own diagram rendering, loaded only when displayed |
| 13 Objects and Tools panels | 09 | The object-type switch works and Tools is no longer a stub |
| 14 Feature showcase and timeline | 03, 09, 11 | The anchor feature emphasised with detail for the rest, in a pinned sequence that degrades without motion; stale images deleted |
| 15 Background Field | 03, 05 | A decorative particle field within budget that never affects readability |
| 16 Browser flows and budget evidence | 03, 05, 06, 07, 08, 09, 14, 15 | The opted-in browser flows and the measured performance numbers |

Initial frontier: **01, 02**.
**Spec state:** done
