import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FAQ_GROUPS, faqItems, faqServedItems, groupedFaqItems } from "./faq";
import { buildFaqJsonLd } from "../lib/seo";
import { BUILT_INDEX, BUILD_HINT, REQUIRE_BUILT_SITE, builtPage } from "../lib/builtSite";

/**
 * The FAQ's contract, in two halves.
 *
 * **The data.** The list is a pure table, so the cheap invariants are checked
 * here: a shrinking set, a duplicated question, an empty answer, an item filed
 * under a group that does not exist, and the two claims that were flatly wrong
 * before this rewrite — MySQL described as "in development" two releases after
 * its viewer shipped, and Redis presented as if it could be browsed.
 *
 * **The served markup.** The questions and answers have to reach a reader with
 * scripts blocked, and the visitor has to be able to open and close each item
 * with the keyboard alone. That is judged on the built page (`www/dist`), the
 * same way `no-js-visibility.test.ts` judges the visibility rule: the artifact,
 * not the template. A checkout that has not built skips itself; a flow that must
 * judge the served output sets `GRIDLINE_REQUIRE_BUILT_SITE=1` and then a
 * missing build is a failure.
 *
 * The claim-by-claim traceability (which file states what) lives in the ticket's
 * report, not in this file: a test can prove the answers agree with each other
 * and with the shape of the product, but only a person can confirm the product
 * still does what the README says it does.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

/** The FAQ section of the served page, comments removed. */
function servedFaqSection(): string {
  const html = readFileSync(BUILT_INDEX, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const match = /<section\b[^>]*\bid="faq"[\s\S]*?<\/section>/.exec(html);
  expect(match, "the served page has no <section id=\"faq\">").not.toBeNull();
  return match?.[0] ?? "";
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/** Text as a reader with scripts blocked would see it. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] === "#") {
      const codePoint =
        body[1] === "x" || body[1] === "X"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : entity;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

/** Every answer's prose, joined, for the "is any claim contradicted" checks. */
const allText = () => faqItems.map((item) => `${item.question} ${item.answer}`).join("\n");

/**
 * One answer split into sentences, so a claim is judged where it is made: a
 * regex spanning `[^.]*` cannot drift into the neighbouring sentence, which is
 * what lets these checks distinguish "attribute this to that engine" from "the
 * answer happens to mention both".
 */
const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);

const answerTo = (pattern: RegExp) => {
  const item = faqItems.find((entry) => pattern.test(entry.question));
  expect(item, `no FAQ item answers ${pattern}`).toBeDefined();
  return `${item?.question ?? ""} ${item?.answer ?? ""}`;
};

describe("faqItems", () => {
  it("serves a full set of questions, not a shrinking one", () => {
    // The spec asks for roughly ten grouped items; a minimum is what makes a
    // later edit that deletes half the answers fail instead of quietly shipping.
    expect(faqItems.length).toBeGreaterThanOrEqual(10);
  });

  it("every item has a non-empty question and answer", () => {
    for (const item of faqItems) {
      expect(item.question.trim().length, "an FAQ item has no question").toBeGreaterThan(0);
      expect(item.answer.trim().length, "an FAQ item has no answer").toBeGreaterThan(0);
    }
  });

  it("questions are unique, ignoring case and surrounding space", () => {
    const questions = faqItems.map((item) => item.question.trim().toLowerCase());
    expect(new Set(questions).size).toBe(questions.length);
  });

  it("files every item under a declared group, and leaves no group empty", () => {
    const declaredGroups = FAQ_GROUPS.map((group) => group.id);

    for (const item of faqItems) {
      expect(declaredGroups, `"${item.question}" is filed under ${item.group}`).toContain(item.group);
    }
    for (const group of FAQ_GROUPS) {
      expect(
        faqItems.filter((item) => item.group === group.id).length,
        `the ${group.id} group has no questions, so its heading would render over nothing`,
      ).toBeGreaterThan(0);
    }
  });

  it("groups in the declared order without dropping or reordering an item", () => {
    const grouped = groupedFaqItems();
    expect(grouped.map((group) => group.id)).toEqual(
      FAQ_GROUPS.filter((group) => faqItems.some((item) => item.group === group.id)).map((group) => group.id),
    );

    const flattened = grouped.flatMap((group) => group.items);
    expect(flattened).toHaveLength(faqItems.length);
    expect(flattened.map((item) => item.question)).toEqual(faqItems.map((item) => item.question));
  });

  it("covers the questions the spec names: tunnels, managed providers, failed restores", () => {
    const questions = faqItems.map((item) => item.question.toLowerCase());
    expect(
      questions.some((question) => /ssh|tunnel/.test(question)),
      "no question covers SSH tunnels or TLS certificates",
    ).toBe(true);
    expect(
      questions.some((question) => /supabase|neon|planetscale/.test(question)),
      "no question covers the managed providers (Supabase, Neon, PlanetScale)",
    ).toBe(true);
    expect(
      questions.some((question) => /restore/.test(question) && /fail/.test(question)),
      "no question covers what happens when a restore fails",
    ).toBe(true);
  });

  it("says MySQL and MariaDB are fully supported", () => {
    const databases = answerTo(/which databases/i);
    expect(databases, "the database answer does not mention MySQL").toMatch(/\bMySQL\b/);
    expect(databases, "the database answer does not mention MariaDB").toMatch(/\bMariaDB\b/);
    expect(
      databases,
      "the database answer presents MySQL/MariaDB as less than fully supported",
    ).not.toMatch(
      /\b(?:MySQL|MariaDB)\b[^.]*\b(?:in (?:active )?development|coming soon|not (?:yet )?supported|partially supported)\b/i,
    );
  });

  /**
   * The app currently disagrees with itself about MySQL editing:
   * `desktop/src/lib/dbCapabilities.ts` marks `mysql` and `mariadb`
   * `editing: true`, while
   * `desktop/src/components/grid/gridEditability.ts#isCellEditable` opens an
   * editor only for `postgresql` and `sqlite` — and `VirtualDataGrid` asks it on
   * every path, so no MySQL cell becomes editable. The maintainer's ruling is
   * that this is an app bug (a desktop issue is open), **not** product
   * behaviour.
   *
   * So the FAQ may describe inline editing / the changes queue as a capability
   * of the table browser — true today for PostgreSQL and SQLite, and still true
   * once the gate is fixed — but it may not attribute editing to an engine.
   * Claiming it for MySQL (the original wording) overstates the app, and
   * claiming MySQL *cannot* edit would enshrine a bug as a promise. Both
   * failures read the same way to the app's own source: an engine names the
   * editing claim. Hence the sentence-level check below.
   */
  it("describes inline editing as a viewer capability, never per engine", () => {
    const databases = answerTo(/which databases/i);
    const editingSentences = sentencesOf(databases).filter((sentence) =>
      /\b(?:edit|edits|edited|editing|editable|changes queue)\b/i.test(sentence),
    );
    expect(
      editingSentences.length,
      "the database answer no longer describes inline editing or the changes queue at all",
    ).toBeGreaterThan(0);

    for (const item of faqItems) {
      for (const sentence of sentencesOf(`${item.question} ${item.answer}`)) {
        if (!/\b(?:edit|edits|edited|editing|editable)\b/i.test(sentence)) continue;
        expect(
          sentence,
          `an answer attributes grid editing to an engine: "${sentence}"`,
        ).not.toMatch(/\b(?:PostgreSQL|MySQL|MariaDB|SQLite|Redis)\b/);
      }
    }
  });

  it("states the four TLS modes the app accepts, not a broader set", () => {
    // `db::tls::validate_ssl_mode` accepts exactly these four and refuses an
    // unrecognised non-empty mode rather than falling back to plaintext.
    const tls = answerTo(/ssh tunnel/i);
    for (const mode of ["disable", "require", "verify-ca", "verify-full"]) {
      expect(tls, `the tunnel answer does not name the ${mode} TLS mode`).toContain(mode);
    }
    expect(
      tls,
      "the tunnel answer promises a broader TLS mode list than the four the app accepts",
    ).not.toMatch(/\b(?:all|every|any)\b[^.]{0,20}\blibpq\b|\bevery (?:TLS )?mode\b/i);
  });

  it("scopes the transactional restore guarantee to the engines that have it", () => {
    // AGENTS.md: PostgreSQL restores are one transaction (or refused without an
    // explicit risk acceptance), SQLite clean restore is one transaction, and
    // MySQL DDL auto-commits — there is no rollback to promise there.
    const restore = answerTo(/restore fails/i);
    expect(
      restore,
      "PostgreSQL restores are no longer described as transactional",
    ).toMatch(/PostgreSQL[^.]*\bsingle transaction\b/i);
    expect(
      restore,
      "SQLite restores are no longer described as one transaction",
    ).toMatch(/SQLite[^.]*\b(?:one|single) transaction\b/i);
    expect(
      restore,
      "MySQL's auto-committing DDL is not stated, so the answer implies a rollback MySQL cannot give",
    ).toMatch(/MySQL[^.]*\bauto-commit/i);
  });

  it("says Redis browsing is not available yet", () => {
    const databases = answerTo(/which databases/i);
    expect(databases, "the database answer does not mention Redis").toMatch(/\bRedis\b/);
    expect(
      databases,
      "the database answer does not say Redis browsing is unavailable, which is what the app does",
    ).toMatch(/\bRedis\b[^.]*\bnot\b[^.]*\bavailable\b/i);
  });

  it("contradicts no shipped claim: no database is described as unshipped, none as complete", () => {
    // AGENTS.md is the authority here: PostgreSQL, MySQL/MariaDB and SQLite have
    // full viewers; Redis has connection + test only. A sentence pairing a
    // shipped engine with "in development" (or Redis with a working browser) is
    // the exact defect this rewrite exists to remove.
    const text = allText();
    expect(text, "an answer still calls a shipped engine unfinished").not.toMatch(
      /\b(?:PostgreSQL|MySQL|MariaDB|SQLite)\b[^.]*\bin (?:active )?development\b/i,
    );
    expect(text, "an answer claims Redis browsing works").not.toMatch(
      /\bRedis\b[^.]*\b(?:key browser|browse|browsing|value editors?)\b[^.]*\b(?:is|are)\s+(?:fully\s+)?(?:supported|available|shipped)\b/i,
    );
  });
});

describe("the structured data is generated from the same list", () => {
  it("crawls exactly the questions and answers the page serves, in the same order", () => {
    const ld = buildFaqJsonLd(faqServedItems);
    const mainEntity = ld.mainEntity as { name: string; acceptedAnswer: { text: string } }[];

    expect(mainEntity.map((entry) => entry.name)).toEqual(faqItems.map((item) => item.question));
    expect(mainEntity.map((entry) => entry.acceptedAnswer.text)).toEqual(
      faqItems.map((item) => item.answer),
    );
  });

  it("serves the grouped order as the declared order, so grouping cannot reshuffle the crawl", () => {
    expect(faqServedItems.map((item) => item.question)).toEqual(faqItems.map((item) => item.question));
    expect(faqServedItems).toHaveLength(faqItems.length);
  });
});

describe.skipIf(!built && !required)("the served FAQ works without a script and from the keyboard", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("is one native <details>/<summary> disclosure per item, in the served order", () => {
    const section = servedFaqSection();
    const disclosures = section.match(/<details\b[^>]*class="faq-item"[^>]*>/g) ?? [];
    expect(disclosures, "the FAQ is not rendered as native disclosures").toHaveLength(faqItems.length);

    // `<summary>` is a native control: it is in the tab order and toggles with
    // Enter and Space without a script. The questions are the summaries, in the
    // order the structured data crawls.
    const summaries = [...section.matchAll(/<summary\b[^>]*class="faq-summary"[^>]*>\s*<span>([\s\S]*?)<\/span>/g)].map(
      (match) => decodeEntities(match[1]).trim(),
    );
    expect(summaries).toEqual(faqItems.map((item) => item.question));
  });

  it("serves every answer in the HTML itself, not on a toggle the script has to install", () => {
    const section = decodeEntities(servedFaqSection());
    for (const item of faqItems) {
      expect(section, `the answer to "${item.question}" is missing from the served HTML`).toContain(
        item.answer,
      );
    }
    expect(section, "no item is served open, so the section reads as a list of closed bars").toMatch(
      /<details\b[^>]*\bopen\b/,
    );
  });

  it("adds nothing that would take the keyboard out of the native control", () => {
    const section = servedFaqSection();

    expect(section, "the FAQ carries a script, so its behaviour is script-gated").not.toMatch(/<script\b/i);
    expect(section, "a summary is removed from the tab order").not.toMatch(/tabindex=["']?-1/);
    expect(section, "an answer is hidden from assistive tech").not.toMatch(/aria-hidden=/);
    expect(section, "the FAQ fakes its disclosure with ARIA instead of using <details>").not.toMatch(
      /aria-expanded=|role=["']button["']/,
    );
    expect(section, "an item is hidden with the HTML `hidden` attribute").not.toMatch(
      /<details\b[^>]*\shidden[\s>/]|<summary\b[^>]*\shidden[\s>/]|<p[^>]*\shidden[\s>/]/i,
    );
    expect(section, "an inline event handler drives an item").not.toMatch(/\son(?:click|keydown|keyup|keypress)=/i);
  });

  it("labels each group with a heading, in the declared order", () => {
    const section = servedFaqSection();
    const headings = [...section.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((match) =>
      decodeEntities(match[1]).trim(),
    );
    const servedGroups = groupedFaqItems().map((group) => group.label);
    expect(headings).toEqual(servedGroups);
  });
});
