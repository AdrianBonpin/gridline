/**
 * The FAQ, as one table.
 *
 * Two things are deliberately true of this module and asserted in
 * `faq.test.ts`:
 *
 * 1. **Grouping is data, not markup.** An item names its group; the section
 *    renders `groupedFaqItems()` and nothing else, so adding a question is one
 *    entry here and no edit to the section.
 * 2. **The page and the structured data read the same order.** `faqServedItems`
 *    is the grouped order flattened, and `pages/index.astro` builds the
 *    `FAQPage` JSON-LD from it while the section renders the groups. A visible
 *    question and a crawled question therefore cannot disagree.
 *
 * Every answer is a claim the repository already states (README, AGENTS.md,
 * SECURITY.md). When one of them changes, the answer that repeats it changes in
 * the same pull request — the tests catch a contradiction between the answers,
 * the product's own feature table is what keeps them true.
 */

/** The three groups the FAQ is read in: what it does, what it promises, what it is. */
export const FAQ_GROUPS = [
  { id: "product", label: "The product" },
  { id: "support", label: "Support and trust" },
  { id: "project", label: "The project" },
] as const;

export type FaqGroupId = (typeof FAQ_GROUPS)[number]["id"];

export interface FaqItem {
  /** Which group the item is read under. */
  group: FaqGroupId;
  question: string;
  answer: string;
}

export interface FaqGroup {
  id: FaqGroupId;
  label: string;
  items: FaqItem[];
}

export const faqItems: FaqItem[] = [
  // --- The product -------------------------------------------------------
  {
    group: "product",
    question: "Which databases does Gridline support today?",
    answer:
      "PostgreSQL, MySQL (including MariaDB), and SQLite are fully supported: connect, browse, query, and run backup, restore and DB-to-DB sync. The data grid stages inline row edits, inserted rows and bulk changes in a queue you commit in one step. Redis connections are supported for connecting and testing a server, but the key browser is not available yet.",
  },
  {
    group: "product",
    question: "Can I use Gridline with Supabase, Neon, or PlanetScale?",
    answer:
      "Yes. The new-connection screen has presets for Supabase, Neon and PlanetScale that pre-select the right TLS mode and link a short setup guide, and pasting a connection string fills in the host, port, credentials, database and its sslmode. Hosts under neon.tech, supabase.co and psdb.cloud require TLS by default, even on a connection saved without a mode.",
  },
  {
    group: "product",
    question: "Does Gridline work through an SSH tunnel, and does TLS still verify the server?",
    answer:
      "Yes. The tunnel is a real ssh2 connection with password or key authentication; the SSH secrets live in your OS keychain and the tunnel closes with the connection. TLS supports all four modes (disable, require, verify-ca, verify-full) plus client certificates. Through a tunnel PostgreSQL verifies the certificate against the real database hostname, and MySQL refuses verify-full over a tunnel rather than checking the loopback endpoint.",
  },
  {
    group: "product",
    question: "What happens if a restore fails?",
    answer:
      "Gridline stops at the first error and reports it instead of claiming success. PostgreSQL restores run as a single transaction when the dump allows it, so a failure rolls the target back; a dump that cannot be atomic is refused until you accept the partial-application risk explicitly. A SQLite restore also runs in one transaction. MySQL DDL auto-commits, so a failed MySQL restore stops at the failing statement, names its position, and may leave that database partly applied. A restore that is only waiting on a lock is stopped after 60 seconds of continuous waiting, while one that is making progress is never killed.",
  },
  // --- Support and trust -------------------------------------------------
  {
    group: "support",
    question: "Do you store my database credentials?",
    answer:
      "No. Database passwords and SSH secrets live in your operating system's keychain (macOS Keychain, Linux Secret Service, or Windows Credential Manager), never in Gridline's local SQLite database and never in a plaintext file. If you turn keychain storage off in Settings, the password is asked for each session and not saved.",
  },
  {
    group: "support",
    question: "Which platforms can I install Gridline on?",
    answer:
      "macOS 13 or newer (Apple Silicon and Intel), Windows 10 or newer, and Linux x86_64 with glibc 2.35 or newer. The .deb, .rpm and .AppImage are three packagings of one build made on Ubuntu 22.04, not a per-distribution certification, and the Fedora AppImage black-window report (issue #62) is still open.",
  },
  {
    group: "support",
    question: "Where do I report a bug or a security issue?",
    answer:
      "Bugs and feature requests go to the GitHub issue tracker, which has templates for both. Security problems go through GitHub's private vulnerability reporting rather than a public issue; SECURITY.md in the repository sets out the scope and the response targets.",
  },
  // --- The project -------------------------------------------------------
  {
    group: "project",
    question: "Is Gridline really free for commercial use?",
    answer:
      "Yes. Gridline is Apache 2.0. You can use it for personal, commercial, or internal work without paying or signing up.",
  },
  {
    group: "project",
    question: "Are there limits on connections, tabs, or saved queries?",
    answer:
      "None. There is no free tier to stay under: connections, open tabs, and saved queries are unlimited, and every feature ships in the same build.",
  },
  {
    group: "project",
    question: "How is Gridline different from TablePlus, Beekeeper Studio, or DB Pro?",
    answer:
      "Nothing is paywalled. The paid apps either cap something (DB Pro's free plan stops at 2 connections, 3 tabs and 5 saved queries; TablePlus's free plan stops at 2 tabs and 2 windows) or reserve backup, restore, file import and the ER diagram for a paid tier, as Beekeeper Studio does. Gridline has no such tier, syncs database to database without intermediate files, and shows deeper PostgreSQL objects: functions, triggers, sequences, enums, extensions, roles and grants.",
  },
  {
    group: "project",
    question: "How is the project funded, and can I contribute?",
    answer:
      "Gridline is free with no paywall to fall back on. If it saves you time you can buy me a tea on Ko-fi (ko-fi.com/adrianbonpin); it is optional and never gates a feature. Contributions are welcome: code, docs and issue reports, and there is nothing to self-host because Gridline is a desktop app that connects from your machine.",
  },
];

/**
 * The items in the order the page serves them: group by group, each group in
 * the order it is declared in `FAQ_GROUPS`, each item in the order it appears
 * above. A group with no items is omitted, so a heading never labels nothing.
 */
export function groupedFaqItems(items: readonly FaqItem[] = faqItems): FaqGroup[] {
  return FAQ_GROUPS.map(({ id, label }) => ({
    id,
    label,
    items: items.filter((item) => item.group === id),
  })).filter((group) => group.items.length > 0);
}

/**
 * The same list flattened: what `pages/index.astro` hands to `buildFaqJsonLd`.
 * It is derived from the grouped view the section renders, so the crawl order
 * and the served order are one order, not two that happen to agree today.
 */
export const faqServedItems: readonly FaqItem[] = groupedFaqItems().flatMap((group) => group.items);
