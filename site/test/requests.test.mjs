import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const at = (p) => new URL(`../../${p}`, import.meta.url);
const read = (p) => readFileSync(at(p), "utf8");

test("the site's links open forms that exist", () => {
  const named = [...read("site/src/components/Layout.jsx").matchAll(/template=([a-z-]+\.yml)/g)].map((m) => m[1]);
  assert.deepEqual(named, ["poem.yml", "problem.yml"]);
  for (const f of named) assert.ok(existsSync(at(`.github/ISSUE_TEMPLATE/${f}`)), f);
});

test("the poem form asks what the poet's program reads, by the same labels", () => {
  const form = read(".github/ISSUE_TEMPLATE/poem.yml");
  const labels = [...form.matchAll(/^      label: (.+)$/gm)].map((m) => m[1].toLowerCase());
  assert.deepEqual(labels, ["machine", "subject", "form", "tone", "must include", "notes", "this will be public"]);
});

test("each request form asks consent to a permanent record", () => {
  for (const f of readdirSync(at(".github/ISSUE_TEMPLATE/"))) {
    const form = read(`.github/ISSUE_TEMPLATE/${f}`);
    if (/labels: \[".+:request"\]/.test(form)) assert.match(form, /username may be published .+\n\s+required: true/, f);
  }
});
