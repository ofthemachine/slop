// build.mjs - publications/ as a site, in site/public:
//   /, /about/, /p/<id>/                    the pages
//   /p/<id>/publication.json, rows.jsonl    the record, as it is
//   /p/<id>/run.json                        how to make it again (SPEC.md)
//   /f/<sha256>                             every file, by its hash
//   /index.json, /feed.xml                  every piece, for programs
//   /.well-known/                           the keys and who may approve
// It stops if any piece's record does not check out, or if nobody on
// approvers.json approved it: a site that builds holds only proven pieces.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { verifyPublication } from "../verify/publication.js";
import { approval } from "./src/lib/approval.mjs";
import { jsonLD } from "./src/lib/disclosure.mjs";
import { facts } from "./src/lib/package.mjs";
import { piece } from "./src/lib/piece.mjs";

const SITE = "https://slop.ofthemachine.com";
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.dirname(here);
const out = path.join(here, "public");
const data = path.resolve(process.argv[2] || path.join(repo, "publications"));
const trust = path.resolve(process.argv[3] || repo); // the folder of roots.json and approvers.json
const json = (...p) => JSON.parse(readFileSync(path.join(...p), "utf8"));
const put = (name, text) => {
  mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
  writeFileSync(path.join(out, name), text);
};

const roots = json(trust, "roots.json");
const approvers = json(trust, "approvers.json");

async function read(dir) {
  const at = path.join(data, dir);
  const manifest = json(at, "publication.json");
  const rows = readFileSync(path.join(at, "rows.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const edition = existsSync(path.join(at, "edition.json")) ? json(at, "edition.json") : {};
  const file = (h) => readFileSync(path.join(at, "files", h));
  const refuse = (why) => { throw new Error(`publications/${dir} cannot be published: ${why}`); };

  if (!manifest.piece.startsWith(dir) || dir.length !== 8) refuse("its folder is not named by its piece");
  const checked = await verifyPublication({ manifest, rows, roots, read: async (h) => new Uint8Array(file(h)) });
  if (!checked.ok) refuse(`its record does not check out: ${JSON.stringify({ rows: checked.rows, files: checked.files, piece: checked.piece?.signer, curation: checked.curation?.signer })}`);
  for (const part of [checked.piece, checked.curation]) {
    if (part && !part.signer.anchored) refuse(`${part.signer.principal} has no key in roots.json`);
  }
  const p = { ...piece({ manifest, rows, edition, file }), dir };
  p.approval = approval(p.curatedBy, approvers);
  if (p.approval.why) refuse(p.approval.why);
  return { p, at, manifest };
}

const dirs = readdirSync(data).filter((d) => !d.startsWith("."));
const all = (await Promise.all(dirs.map(read))).sort((a, b) => b.p.ts - a.p.ts);
const pieces = all.map(({ p }) => p);

rmSync(out, { recursive: true, force: true });
cpSync(path.join(here, "static"), out, { recursive: true });
const shared = { bundle: true, jsx: "automatic", logLevel: "warning", define: { "process.env.NODE_ENV": '"production"' } };
const pages = path.join(repo, "node_modules", ".slop-pages.mjs");
await Promise.all([
  build({ ...shared, entryPoints: [path.join(here, "src/pages/all.jsx")], platform: "node", format: "esm", packages: "external", outfile: pages }),
  build({ ...shared, entryPoints: { piece: path.join(here, "src/browser.jsx"), style: path.join(here, "src/styles.css") }, format: "esm", target: "es2022", minify: true, external: ["/art/*"], outdir: out }),
]);
const { home, about, piecePage } = await import(pathToFileURL(pages));

put("index.html", home(pieces));
put("about/index.html", about());
for (const { p, at, manifest } of all) {
  put(`p/${p.dir}/index.html`, piecePage(p));
  put(`p/${p.dir}/run.json`, JSON.stringify(facts(p, `${SITE}/p/${p.dir}/`), null, 2) + "\n");
  for (const name of ["publication.json", "rows.jsonl"]) cpSync(path.join(at, name), path.join(out, "p", p.dir, name));
  for (const h of manifest.files) cpSync(path.join(at, "files", h), path.join(out, "f", h));
}

put("index.json", JSON.stringify({
  v: 1,
  pieces: pieces.map((p) => ({ title: p.title, url: `${SITE}/p/${p.dir}/`, by: p.by.agent, aiGenerated: true, models: p.made.models, approval: p.approval, record: jsonLD(p, p.dir).subjectOf.contentUrl, run: `${SITE}/p/${p.dir}/run.json` })),
}, null, 1) + "\n");

const x = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const entry = (p) => `  <entry>
    <id>${SITE}/p/${p.dir}/</id>
    <title>${x(p.title)} (AI-generated)</title>
    <link href="${SITE}/p/${p.dir}/"/>
    <updated>${new Date(p.ts).toISOString()}</updated>
    <author><name>${x(p.by.agent)}</name></author>
    <category term="${x(p.kind)}"/>
    <category term="ai-generated" scheme="http://cv.iptc.org/newscodes/digitalsourcetype/" label="AI-generated"/>
    <summary>${x(p.excerpt || p.title)}</summary>
  </entry>\n`;
put("feed.xml", `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>slop</title>
  <subtitle>Made by machines. Approved by a person. Every step on the record.</subtitle>
  <id>${SITE}/</id>
  <link href="${SITE}/"/>
  <link rel="self" href="${SITE}/feed.xml"/>
  <updated>${new Date(pieces.length ? pieces[0].ts : 0).toISOString()}</updated>
${pieces.map(entry).join("")}</feed>
`);
put(".well-known/publication-roots.json", readFileSync(path.join(trust, "roots.json")));
put(".well-known/approvers.json", readFileSync(path.join(trust, "approvers.json")));
console.log(`${pieces.length} pieces, each checked and approved, in site/public`);
