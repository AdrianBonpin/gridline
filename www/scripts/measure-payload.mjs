#!/usr/bin/env node
/**
 * Measure the first-party JavaScript a page loads before any interaction.
 *
 * This is the reviewer's tool, not a test: `background-field-contract.test.ts`
 * and `visualizer-diagram.test.ts` assert the same budget. It exists so the
 * numbers in a ticket report can be reproduced with one command:
 *
 *   node scripts/measure-payload.mjs            # /
 *   node scripts/measure-payload.mjs changelog  # /changelog/
 *
 * Output is bytes of gzip per chunk, the total, and every chunk the page does
 * NOT load (so a lazily imported panel is visible as "not in the initial set").
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const DIST = join(fileURLToPath(new URL("../dist", import.meta.url)));
const page = process.argv[2] ?? "index";
const htmlFile = page === "index" ? join(DIST, "index.html") : join(DIST, page, "index.html");
const html = readFileSync(htmlFile, "utf8");

function shippedScripts(source) {
  const roots = new Set();
  for (const match of source.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    if (match[1].startsWith("/")) roots.add(match[1]);
  }
  for (const match of source.matchAll(/\b(?:component|renderer|opts)-url=["']([^"']+)["']/gi)) {
    if (match[1].startsWith("/")) roots.add(match[1]);
  }
  const seen = new Set();
  const queue = [...roots];
  while (queue.length > 0) {
    const url = queue.pop();
    if (seen.has(url) || !url.endsWith(".js")) continue;
    seen.add(url);
    const file = join(DIST, url.replace(/^\//, ""));
    if (!existsSync(file)) continue;
    for (const match of readFileSync(file, "utf8").matchAll(
      /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+\.js)["']/g,
    )) {
      queue.push(posix.resolve(posix.dirname(url), match[1]));
    }
  }
  return seen;
}

const initial = shippedScripts(html);
const all = existsSync(join(DIST, "_astro"))
  ? readdirSync(join(DIST, "_astro"))
      .filter((name) => name.endsWith(".js"))
      .map((name) => `/_astro/${name}`)
  : [];

const gz = (url) => gzipSync(readFileSync(join(DIST, url.replace(/^\//, "")))).length;

let total = 0;
console.log(`initial first-party JavaScript on /${page === "index" ? "" : page}:`);
for (const url of [...initial].sort()) {
  const bytes = gz(url);
  total += bytes;
  console.log(`  ${(bytes / 1024).toFixed(2).padStart(6)} KB  ${url}`);
}
console.log(`  ${(total / 1024).toFixed(2).padStart(6)} KB  TOTAL (budget 90 KB)`);

const deferred = all.filter((url) => !initial.has(url));
if (deferred.length > 0) {
  console.log("not loaded before an interaction:");
  for (const url of deferred.sort()) {
    console.log(`  ${(gz(url) / 1024).toFixed(2).padStart(6)} KB  ${url}`);
  }
}
