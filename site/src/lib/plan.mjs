// plan.mjs - A plan run as a graph: its steps level by level, each with
// what it read and what read it, and a map to draw it phone first. Held
// to vectors another implementation made (test/run-vectors.json). Pure: no DOM, no React.

// A plan run's graph. A message reporting a run carries it (m.run: the plan
// as it ran, its inputs, and the replies that did steps another agent ran);
// each call names its step (c.step). The edges are the steps' references
// ("input.<name>", "<step>.<output>"), read from the plan as Go reads them
// (chat.Plan.Levels; both held to chat/testdata/run-vectors.json), so
// nothing is guessed from matching bytes.

const INPUT = "input";

// stepsOf are plan's steps. The server holds a plaintext run to its plan;
// a sealed one it cannot read, so the page takes nothing on trust.
const stepsOf = (plan) => (Array.isArray(plan && plan.steps) ? plan.steps.filter((s) => s && typeof s.id === "string") : []);

// planEdges are every reference in plan, by step then param name.
export function planEdges(plan) {
  const out = [];
  for (const s of stepsOf(plan)) {
    for (const param of Object.keys(s.params || {}).sort()) {
      const ref = String((s.params[param] || {}).ref || "");
      const dot = ref.indexOf(".");
      if (dot > 0) out.push({ step: s.id, param, from: ref.slice(0, dot), what: ref.slice(dot + 1) });
    }
  }
  return out.sort((a, b) => (a.step < b.step ? -1 : a.step > b.step ? 1 : 0));
}

// planLevels orders plan's steps for running, as chat.Plan.Levels does: a
// level's steps depend only on earlier levels. A cycle ends it early.
export function planLevels(plan) {
  const steps = stepsOf(plan);
  const deps = new Map(steps.map((s) => [s.id, []]));
  for (const e of planEdges(plan)) if (e.from !== INPUT) deps.get(e.step).push(e.from);
  const done = new Set();
  const levels = [];
  while (done.size < steps.length) {
    const level = steps.filter((s) => !done.has(s.id) && deps.get(s.id).every((d) => done.has(d)));
    if (level.length === 0) break;
    level.forEach((s) => done.add(s.id));
    levels.push(level.map((s) => s.id));
  }
  return levels;
}

// runGraph is what the proof draws for a run: its inputs, and its steps
// level by level, each with where its work is (a call of this message, by
// index, or another agent's reply, by id), how it ended, what it read
// (from: an input or an earlier step's output) and the steps that read it
// (feeds). Calls naming no step are left to be drawn on their own.
export function runGraph(run, calls = []) {
  const plan = (run && run.plan) || {};
  const edges = planEdges(plan);
  const byID = new Map(stepsOf(plan).map((s) => [s.id, s]));
  const callOf = new Map(calls.map((c, i) => [c.step, i]).filter(([step]) => step));
  const node = (id) => {
    const s = byID.get(id);
    const call = callOf.has(id) ? callOf.get(id) : -1;
    const reply = (run.replies || {})[id] || "";
    const status = call >= 0 ? (calls[call].exit === 0 ? "ok" : "failed") : reply ? "reply" : "not run";
    return {
      id, to: s.to, tool: s.tool, call, reply, status,
      from: edges.filter((e) => e.step === id).map(({ param, from, what }) => ({ param, from, what })),
      // the literal each param was written as (a file under files/ names
      // the file a call's input of that param is)
      literals: Object.fromEntries(Object.entries(s.params || {}).filter(([, v]) => v && v.lit).map(([k, v]) => [k, String(v.lit)])),
      feeds: [...new Set(edges.filter((e) => e.from === id).map((e) => e.step))].sort(),
    };
  };
  return {
    name: run.name || "",
    title: plan.title || run.name || "",
    reply: plan.reply || "",
    inputs: Object.keys(run.inputs || {}).sort().map((name) => ({ name, value: run.inputs[name] })),
    levels: planLevels(plan).map((level) => level.map(node)),
  };
}

// A run's map: its graph drawn small, levels top to bottom, so its shape is
// seen at once on a phone. A level wider than MAP.across wraps onto more
// rows, so a step is never too narrow to tap. Units are the map's own
// (MAP.width across); the page scales the drawing to its box.
// A node is at least 40 units tall, which a phone draws at 44px or more:
// a step is always big enough to tap.
export const MAP = { width: 320, across: 4, row: 56, node: 40, gap: 8 };

// runMap places g's steps (nodes, each a box centred at x, y) and draws an
// edge from each step to every step that read it, the source's bottom to
// the reader's top. Inputs are no node: every step may read them.
export function runMap(g, across = MAP.across) {
  const rows = (g.levels || []).flatMap((level) => {
    const out = [];
    for (let i = 0; i < level.length; i += across) out.push(level.slice(i, i + across));
    return out;
  });
  const nodes = rows.flatMap((row, r) => {
    const slot = MAP.width / row.length;
    const w = Math.min(96, slot - MAP.gap);
    return row.map((n, k) => ({ id: n.id, status: n.status, x: slot * (k + 0.5), y: MAP.row * (r + 0.5), w, h: MAP.node }));
  });
  const at = new Map(nodes.map((n) => [n.id, n]));
  const edges = (g.levels || []).flat().flatMap((n) =>
    [...new Set(n.from.map((f) => f.from))]
      .filter((from) => at.has(from))
      .map((from) => {
        const a = at.get(from), b = at.get(n.id);
        const y1 = a.y + a.h / 2, y2 = b.y - b.h / 2, mid = (y1 + y2) / 2;
        return { from, to: n.id, d: `M${a.x} ${y1}C${a.x} ${mid} ${b.x} ${mid} ${b.x} ${y2}` };
      }),
  );
  return { width: MAP.width, height: MAP.row * rows.length, nodes, edges };
}

// runFocus is the step a run's map opens on: the first that failed, where
// the run broke; else the one whose output is the reply (the plan's reply,
// "<step>.<output>"); else the last step.
export function runFocus(g) {
  const nodes = (g.levels || []).flat();
  const failed = nodes.find((n) => n.status === "failed");
  if (failed) return failed.id;
  const ids = nodes.map((n) => n.id);
  const named = String(g.reply || "").split(".")[0];
  return ids.includes(named) ? named : ids[ids.length - 1] || "";
}

// lineage is every step id upstream of id in g: the steps whose outputs,
// directly or through others, it read. A reader traces where something
// came from by it.
export function lineage(g, id) {
  const from = new Map((g.levels || []).flat().map((n) => [n.id, n.from.map((f) => f.from).filter((f) => f !== INPUT)]));
  const out = new Set();
  const walk = (x) => {
    for (const f of from.get(x) || []) {
      if (!out.has(f)) {
        out.add(f);
        walk(f);
      }
    }
  };
  walk(id);
  return out;
}
