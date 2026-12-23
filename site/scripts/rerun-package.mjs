// rerun-package.mjs - Write a publication's rerun package to a folder: what
// the page's "Download to rerun" zips, for a reader (or an agent) with this
// repository. node site/scripts/rerun-package.mjs publications/<id> <out>
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { piece } from "../src/lib/piece.mjs";
import { packageFiles } from "../src/lib/package.mjs";

const [dir, out] = process.argv.slice(2);
if (!dir || !out) {
  console.error("usage: node site/scripts/rerun-package.mjs publications/<id> <out dir>");
  process.exit(2);
}
const at = path.resolve(dir);
const manifest = JSON.parse(fs.readFileSync(path.join(at, "publication.json"), "utf8"));
const rows = fs.readFileSync(path.join(at, "rows.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const editionPath = path.join(at, "edition.json");
const edition = fs.existsSync(editionPath) ? JSON.parse(fs.readFileSync(editionPath, "utf8")) : {};
const file = (h) => fs.readFileSync(path.join(at, "files", h));
const p = piece({ manifest, rows, edition, file });
const pkg = packageFiles(p, `https://slop.ofthemachine.com/p/${path.basename(at)}/`);

fs.mkdirSync(path.join(out, "store"), { recursive: true });
for (const [name, text] of Object.entries(pkg.text)) fs.writeFileSync(path.join(out, name), text, { mode: name.endsWith(".sh") ? 0o755 : 0o644 });
for (const h of pkg.store) {
  const bytes = file(h);
  if (createHash("sha256").update(bytes).digest("hex") !== h) throw new Error(`files/${h} does not hash to its name`);
  fs.writeFileSync(path.join(out, "store", h), bytes);
}
console.log(`${out}: ${Object.keys(pkg.text).join(", ")} and ${pkg.store.length} files in store/`);
