#!/usr/bin/env node
// cli.mjs - verify publications from a terminal: the same procedure the
// site runs (publication.js), over folders on disk.
//
//   node verify/cli.mjs [--roots roots.json] publications/<id> ...
//   node verify/cli.mjs --print-roots publications/*    # each signer's root, for roots.json
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { verifyPublication } from "./publication.js";

const args = process.argv.slice(2);
let roots = {};
let printRoots = false;
const dirs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--roots") roots = JSON.parse(readFileSync(args[++i], "utf8"));
  else if (args[i] === "--print-roots") printRoots = true;
  else dirs.push(args[i]);
}
if (dirs.length === 0) {
  console.error("usage: cli.mjs [--roots roots.json] [--print-roots] <publication dir>...");
  process.exit(2);
}
const found = {};
let failed = 0;
for (const dir of dirs) {
  const report = await verifyPublication({
    manifest: JSON.parse(readFileSync(join(dir, "publication.json"), "utf8")),
    rows: readFileSync(join(dir, "rows.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)),
    read: async (h) => new Uint8Array(readFileSync(join(dir, "files", h))),
    roots,
  });
  for (const part of [report.piece, report.curation]) {
    if (part && part.signer && part.signer.root) found[part.signer.principal] = part.signer.root;
  }
  const s = report.piece && report.piece.signer;
  const who = s ? `${s.agent} for ${s.principal}, device ${s.device}, root ${s.root}${s.anchored ? " (anchored)" : " (first use)"}` : "";
  const sources = report.sources.length ? `, ${report.sources.length} public source(s)` : "";
  console.log(`${report.ok ? "ok  " : "FAIL"} ${dir}  ${who}${sources}`);
  if (!report.ok) {
    failed++;
    const bad = report.sources.filter((x) => !x.ok).map(({ id, why, consent, signer }) => ({ id, why, consent, signer }));
    console.log(JSON.stringify({ rows: report.rows, files: report.files, piece: report.piece && { ok: report.piece.ok, signer: report.piece.signer, why: report.piece.why }, curation: report.curation, sources: bad }, null, 2));
  }
}
if (printRoots) console.log(JSON.stringify(found, null, 2));
process.exit(failed ? 1 : 0);
