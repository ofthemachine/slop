// A publication's rerun package: run.json's facts (pinned for one piece:
// they are the contract, and only grow), the views made from them alone,
// and the zip the page builds.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { piece } from "../src/lib/piece.mjs";
import { facts, rerunScript, readme, packageFiles, RUN_VERSION } from "../src/lib/package.mjs";
import { zip } from "../src/lib/zip.mjs";

const DATA = new URL("./fixtures/", import.meta.url).pathname;
const read = (dir) => {
  const at = DATA + dir + "/";
  const manifest = JSON.parse(readFileSync(at + "publication.json", "utf8"));
  const rows = readFileSync(at + "rows.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const edition = existsSync(at + "edition.json") ? JSON.parse(readFileSync(at + "edition.json", "utf8")) : {};
  return { manifest, rows, edition, file: (h) => readFileSync(at + "files/" + h) };
};
const pubs = readdirSync(DATA).filter((d) => existsSync(DATA + d + "/publication.json"));

test("every publication's package holds only what it publishes, and says every step", () => {
  for (const dir of pubs) {
    const p = read(dir);
    const f = facts(piece(p), "page");
    assert.equal(f.v, RUN_VERSION, dir);
    const withheld = new Set((p.manifest.withheld || []).map((w) => w.hash));
    for (const h of f.store) {
      assert.ok(p.manifest.files.includes(h) && !withheld.has(h), `${dir}: store/${h} is a published file`);
    }
    assert.equal(f.steps.length, piece(p).steps.length, `${dir}: a step for every call`);
    for (const st of f.steps) {
      assert.ok(["pure", "world", "keyed", "mind", "unavailable"].includes(st.kind), `${dir}: ${st.step} ${st.kind}`);
      if (st.script) assert.ok(/^[^@]+@sha256:[0-9a-f]{64}$/.test(st.image), `${dir}: ${st.step} runs in an image pinned by digest`);
      for (const i of Object.values(st.inputs || {})) {
        if (i.from) assert.ok(f.steps.findIndex((x) => x.step === i.from.step) < f.steps.indexOf(st), `${dir}: ${st.step} reads an earlier step`);
      }
    }
  }
});

// The facts are the contract: a change here is a new version of run.json,
// or an addition. -update rewrites the pin (only for a deliberate change).
test("a piece's facts are as pinned", () => {
  const f = facts(piece(read("8e4519e1")), "https://slop.ofthemachine.com/p/8e4519e1/");
  const pin = new URL("./run-8e4519e1.json", import.meta.url);
  if (process.argv.includes("-update")) writeFileSync(pin, JSON.stringify(f, null, 2) + "\n");
  assert.deepEqual(f, JSON.parse(readFileSync(pin, "utf8")));
  assert.ok(["pure", "world"].every((k) => f.steps.some((s) => s.kind === k)), "it has pure and world steps");
});

test("rerun.sh is a shell script made from the facts alone, and the README says how to run it", () => {
  for (const dir of pubs) {
    const f = facts(piece(read(dir)), "page");
    const sh = rerunScript(f);
    execFileSync("sh", ["-n"], { input: sh });
    for (const st of f.steps.filter((s) => s.script)) {
      assert.ok(sh.includes(`--image '${st.image}'`), `${dir}: ${st.step} pins its image`);
      assert.ok(sh.includes(`= ${st.gave.stdout} ]`), `${dir}: ${st.step} compares its stdout`);
    }
    const md = readme(f);
    assert.match(md, /`\.\/rerun\.sh`/);
    assert.match(md, /```mermaid\nflowchart TD/);
  }
});

test("the zip holds each file as it is, rerun.sh executable", () => {
  const pkg = packageFiles(piece(read("8e4519e1")), "page");
  const p = read("8e4519e1");
  const entries = [...Object.entries(pkg.text).map(([name, data]) => ({ name, data })), ...pkg.store.map((h) => ({ name: `store/${h}`, data: p.file(h) }))];
  const z = zip(entries, "rerun-8e4519e1");
  // read it back from its central directory
  const dv = new DataView(z.buffer, z.byteOffset, z.byteLength);
  const end = z.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50);
  let at = dv.getUint32(end + 16, true);
  const got = new Map();
  for (let i = 0; i < dv.getUint16(end + 10, true); i++) {
    const nlen = dv.getUint16(at + 28, true);
    const name = new TextDecoder().decode(z.subarray(at + 46, at + 46 + nlen));
    const size = dv.getUint32(at + 24, true);
    const local = dv.getUint32(at + 42, true);
    const data = z.subarray(local + 30 + dv.getUint16(local + 26, true), local + 30 + dv.getUint16(local + 26, true) + size);
    got.set(name, { data, mode: dv.getUint32(at + 38, true) >>> 16 });
    at += 46 + nlen;
  }
  assert.equal(got.size, entries.length);
  for (const h of pkg.store) {
    assert.equal(createHash("sha256").update(got.get(`rerun-8e4519e1/store/${h}`).data).digest("hex"), h);
  }
  assert.equal(got.get("rerun-8e4519e1/rerun.sh").mode & 0o777, 0o755);
});
