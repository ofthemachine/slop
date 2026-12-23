// A plan's graph, held to vectors made by another implementation.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planLevels, planEdges, runGraph, lineage } from "../src/lib/plan.mjs";

const vectors = JSON.parse(readFileSync(new URL("./run-vectors.json", import.meta.url)));

test("levels and edges match Go's", () => {
  for (const v of vectors) {
    assert.deepEqual(planLevels(v.plan), v.levels, v.name);
    assert.deepEqual(planEdges(v.plan).map(({ step, param, from, what }) => ({ step, param, from, what })), v.edges, v.name);
  }
});

test("lineage is every step upstream", () => {
  const plan = { steps: [
    { id: "a", params: { x: { ref: "input.x" } } },
    { id: "b", params: { x: { ref: "a.out" } } },
    { id: "c", params: { x: { ref: "a.out" } } },
    { id: "d", params: { y: { ref: "b.out" }, z: { ref: "c.out" } } },
  ] };
  const g = runGraph({ plan }, []);
  assert.deepEqual([...lineage(g, "d")].sort(), ["a", "b", "c"]);
  assert.deepEqual([...lineage(g, "b")], ["a"]);
  assert.equal(lineage(g, "a").size, 0);
});
