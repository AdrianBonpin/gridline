#!/usr/bin/env bun
/**
 * Report what the built site's JavaScript actually costs, under both engines.
 *
 * This is the reviewer's tool behind the numbers in the ticket and in ADR 0007:
 * the tests assert the budgets, this prints the table they are quoted from. Run
 * `bun scripts/measure-payload.ts` after `bun run build:www` from `www/`.
 *
 * It walks the same graph as `src/lib/panel-payload.test.ts` and
 * `hero/panels/visualizer/lazy-chunk.test.ts` (through `lib/servedScripts.ts`) and
 * gzips through `scripts/gzip-sizes.mjs`, for the reason those tests do: the
 * suite runs under Node, Bun's zlib returns ~1% more on the same bytes, and a
 * budget measured under one engine is not a measurement.
 *
 * Groups:
 *   initial       what `/` fetches before any interaction
 *   deferrable    every chunk no initial script reaches (the panels and parts)
 *   visualizer    the visualizer panel's own graph (its shell + diagram + styles)
 *   diagram       the diagram chunk alone
 *   tour          initial + every deferrable chunk, i.e. a visitor who walks it all
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { chunkGraph, emittedChunks, readChunk, shippedScripts } from "../src/lib/servedScripts.ts";

const WWW_ROOT = new URL("..", import.meta.url).pathname;
const DIST = join(WWW_ROOT, "dist");
const INDEX = join(DIST, "index.html");

if (!existsSync(INDEX)) {
  console.error(`no built site at ${INDEX} — run \`bun run build:www\` first`);
  process.exit(1);
}

const html = readFileSync(INDEX, "utf8");
const initial = shippedScripts(DIST, html);
const emitted = emittedChunks(DIST);

const chunksCarrying = (marker: string) => emitted.filter((url) => readChunk(DIST, url).includes(marker));

const diagramEntry = chunksCarrying("gridline-demo-schema");
const panelEntry = chunksCarrying("Schema visualizer panel");

if (diagramEntry.length !== 1 || panelEntry.length !== 1) {
  console.error(
    `expected one diagram chunk and one visualizer shell chunk, found ${diagramEntry.length} and ${panelEntry.length}`,
  );
  process.exit(1);
}

const deferrable = emitted.filter((url) => !initial.has(url)).sort();
const panelGraph = [...chunkGraph(DIST, panelEntry[0], true)].filter((url) => !initial.has(url)).sort();
const diagramGraph = [...chunkGraph(DIST, diagramEntry[0], true)].filter((url) => !initial.has(url)).sort();
const stylesheets = existsSync(join(DIST, "_astro"))
  ? readdirSync(join(DIST, "_astro"))
      .filter((name) => name.endsWith(".css"))
      .map((name) => `/_astro/${name}`)
  : [];
const diagramCss = stylesheets.filter((url) =>
  readFileSync(join(DIST, url.replace(/^\//, "")), "utf8").includes(".react-flow__node"),
);

const groups: Array<{ name: string; urls: string[] }> = [
  { name: "initial", urls: [...initial].sort() },
  { name: "deferrable", urls: deferrable },
  { name: "visualizer", urls: panelGraph },
  { name: "diagram", urls: diagramGraph },
  { name: "tour", urls: [...new Set([...initial, ...deferrable])].sort() },
  { name: "diagram css", urls: diagramCss },
];

/**
 * Gzip the given URLs under one engine, out of process.
 *
 * Both engines by name, not `process.execPath`: this script is run by `bun` (it is
 * TypeScript), so the running process is always Bun and "node vs bun" would be
 * "bun vs bun" — which is exactly the mistake this tool exists to catch.
 */
function measure(engine: "node" | "bun", urls: readonly string[]): Map<string, number> {
  const files = urls.map((url) => `dist/${url.replace(/^\//, "")}`);
  const command = engine;
  const output = execFileSync(command, ["scripts/gzip-sizes.mjs"], {
    cwd: WWW_ROOT,
    input: JSON.stringify(files),
    encoding: "utf8",
  });
  const parsed = JSON.parse(output) as { engine: string; bytes: Record<string, number> };
  return new Map(urls.map((url) => [url, parsed.bytes[`dist/${url.replace(/^\//, "")}`]]));
}

for (const { name, urls } of groups) {
  if (urls.length === 0) continue;
  const node = measure("node", urls);
  const bun = measure("bun", urls);
  const sum = (table: Map<string, number>) => [...table.values()].reduce((total, bytes) => total + bytes, 0);
  console.log(
    `${name.padEnd(12)} node ${String(sum(node)).padStart(7)} B   bun ${String(sum(bun)).padStart(7)} B   ` +
      `(${urls.length} file${urls.length === 1 ? "" : "s"})`,
  );
  for (const url of urls) console.log(`    ${String(node.get(url)).padStart(7)} / ${String(bun.get(url)).padStart(7)}  ${url}`);
}
