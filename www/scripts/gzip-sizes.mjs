#!/usr/bin/env bun
/**
 * Gzip sizes for a list of built files, printed as JSON.
 *
 * It exists because the budget is stated in gzip bytes and **the engines
 * disagree**: on the same chunks, Bun's `node:zlib` returns ~1% more than Node's
 * (91,406 B vs 92,304 B on the page's initial script graph at v0.9-era prod), so a
 * check that runs under one engine can pass while the other engine is already
 * over. The site's suite runs under Node (Vitest forks Node even when invoked
 * with `bun run test:www`), so `src/lib/panel-payload.test.ts` calls this script
 * under Node *and* under Bun and holds both to the same budget.
 *
 * Input, on stdin: a JSON array of paths relative to the working directory.
 * Output, on stdout: `{ engine, bytes: { [path]: number } }`.
 *
 * Default compression settings on purpose: the budget is quoted from
 * `zlib.gzipSync(content).length` with no options, so the measurement must be the
 * same call the tests make.
 */
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

let input = "";
for await (const chunk of process.stdin) input += chunk;

const files = JSON.parse(input || "[]");
const bytes = {};
for (const file of files) bytes[file] = gzipSync(readFileSync(file)).length;

const engine = process.versions.bun ? `bun ${process.versions.bun}` : `node ${process.version}`;
process.stdout.write(JSON.stringify({ engine, bytes }));
