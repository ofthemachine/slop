// Run: node --test verify/test/*.test.mjs
// The publications in publications/ verify, and a publication altered in
// any part (a file's bytes, a row's fields, a signature) does not.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { verifyPublication } from "../publication.js";

const live = new URL("../../publications/", import.meta.url);
const root = new URL("../../site/test/fixtures/", import.meta.url);

function load(dir, from = root) {
  const at = new URL(dir + "/", from);
  return {
    manifest: JSON.parse(readFileSync(new URL("publication.json", at))),
    rows: readFileSync(new URL("rows.jsonl", at), "utf8").trim().split("\n").map((l) => JSON.parse(l)),
    read: async (h) => new Uint8Array(readFileSync(new URL("files/" + h, at))),
  };
}

const dirs = readdirSync(root).filter((d) => !d.startsWith("."));

test("every publication verifies", async () => {
  const all = [...dirs.map((d) => [d, root]), ...readdirSync(live).filter((d) => !d.startsWith(".")).map((d) => [d, live])];
  assert.ok(dirs.length > 0, "no fixture");
  for (const [d, from] of all) {
    const r = await verifyPublication(load(d, from));
    assert.equal(r.ok, true, `${d}: ${JSON.stringify({ rows: r.rows, files: r.files, piece: r.piece && { ok: r.piece.ok, signer: r.piece.signer } })}`);
    assert.equal(r.piece.signer.endorsed, true, `${d}: its signing device is endorsed by its author's root`);
  }
});

test("a changed file, row or signature fails", async () => {
  const p = load(dirs[0]);
  const file = p.manifest.files[0];
  const flipped = { ...p, read: async (h) => { const b = await p.read(h); if (h === file) b[0] ^= 1; return b; } };
  assert.equal((await verifyPublication(flipped)).files.ok, false, "a flipped byte");
  const edited = { ...p, rows: p.rows.map((r, i) => (i === 0 ? { ...r, ts: r.ts + 1 } : r)) };
  const e = await verifyPublication(edited);
  assert.equal(e.rows.ok, false, "a row whose fields no longer hash to its id");
  assert.equal(e.ok, false);
  const forged = { ...p, rows: p.rows.map((r, i) => (i === 0 ? { ...r, sigs: [r.sigs[0].replace(/[^:](?=[^:]*$)/, (c) => (c === "A" ? "B" : "A"))] } : r)) };
  assert.equal((await verifyPublication(forged)).piece.ok, false, "a signature that no longer verifies");
});

test("an anchored root that is not the signer's root fails", async () => {
  const p = load(dirs[0]);
  const r = await verifyPublication({ ...p, roots: { [p.rows[0].author]: "0".repeat(32) } });
  assert.equal(r.piece.ok, false);
  assert.equal(r.piece.signer.anchored, true);
});

test("a replaced key answers for what it signed while it was live, and no later", async () => {
  const p = load(dirs[0]);
  const piece = p.rows.find((r) => r.id === p.manifest.piece);
  const key = (await verifyPublication(p)).piece.signer.root;
  const at = (ms) => new Date(piece.ts + ms).toISOString();
  const ok = async (entry) => (await verifyPublication({ ...p, roots: { [piece.author]: entry } })).piece.ok;
  const next = { key: "0".repeat(32), from: at(-1000) };
  assert.equal(await ok([{ key, until: at(1000) }, next]), true, "both live");
  assert.equal(await ok([{ key, until: at(-500) }, next]), false, "already retired");
  assert.equal(await ok([{ key, from: at(1000) }]), false, "not yet live");
  assert.equal(await ok([]), false, "every key removed is not no opinion");
});
