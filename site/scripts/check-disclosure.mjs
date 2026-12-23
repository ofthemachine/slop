// check-disclosure.mjs - Does every published page say it is AI-made, to people
// and to programs? It reads a built site (site/public) as a stranger would,
// knowing nothing of how it was made. Exits 1 on any gap (DISCLOSURE.md).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { SOURCE_TYPE } from "../src/lib/disclosure.mjs";

const root = process.argv[2] || "site/public";
const read = (p) => readFileSync(path.join(root, p), "utf8");
const gaps = [];
const want = (ok, where, what) => ok || gaps.push(`${where}: ${what}`);

const dirs = (existsSync(path.join(root, "p")) ? readdirSync(path.join(root, "p")) : []).filter((d) => existsSync(path.join(root, "p", d, "index.html")));
const home = read("index.html");
const feed = read("feed.xml");
const index = JSON.parse(read("index.json"));
want(index.pieces.length === dirs.length, "index.json", `lists ${index.pieces.length} pieces, not ${dirs.length}`);
want(existsSync(path.join(root, "eu/ai-generated-black.svg")) && existsSync(path.join(root, "eu/ai-generated-white.svg")), "site", "the label's images are missing");

const said = home.slice(home.indexOf("<main")).search(/<h1[^>]*>AI made/);
want(said >= 0, "home", "its headline does not say AI made what it lists");

for (const d of dirs) {
  const html = read(`p/${d}/index.html`);
  const main = html.slice(html.indexOf("<main"));
  const label = main.indexOf('aria-label="AI generated"');
  want(label >= 0 && label < main.indexOf("<h1"), d, "no AI label above the title");
  const ld = /<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/s.exec(html);
  let data = {};
  try { data = JSON.parse(ld[1]); } catch { gaps.push(`${d}: its JSON-LD is missing or does not parse`); }
  want(data.digitalSourceType === SOURCE_TYPE, d, "its data does not say a model made it");
  want((data.subjectOf || {}).contentUrl?.every((u) => existsSync(path.join(root, new URL(u).pathname))), d, "its data points to a record that is not served");
  want(/<meta[^>]*property="og:title"[^>]*AI-generated/.test(html), d, "a shared link would not say AI-generated");
  const entry = feed.split("<entry>").find((e) => e.includes(`/p/${d}/`)) || "";
  want(entry.includes("(AI-generated)"), d, "its feed entry does not say AI-generated");
  const listed = index.pieces.find((p) => p.url.endsWith(`/p/${d}/`));
  want(listed && listed.aiGenerated === true, d, "not in index.json as AI-generated");
}
gaps.forEach((g) => console.error(g));
console.log(gaps.length ? `${gaps.length} gaps` : `${dirs.length} pieces: said on the home page, labelled on their own, marked in page data, feed and index.json`);
process.exit(gaps.length ? 1 : 0);
