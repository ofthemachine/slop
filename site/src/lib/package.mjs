// package.mjs - A publication as a folder anyone can rerun: the facts of
// how it was made (run.json, stable: it only grows) and views generated
// from them alone (rerun.sh, README.md), which may change as we learn to
// say things better. Pure: no DOM, no files; the page zips what it returns
// with the files it already holds (store/<sha256>), and a command line can
// write the same folder.
//
// A step is one of five kinds, decided from its receipt and script, never
// from who made it:
//   pure         reads no network and no secret: run again, it must give
//                the same bytes, so a difference is a finding
//   world        reads the network (a feed, a page): may differ
//   keyed        reads a secret: runs with the reader's own, by name
//   mind         a model's decision: not run, its decision used as given
//   unavailable  its script or runner is not published

export const RUN_VERSION = 1;

// kindOf is how a step can be made again (see above).
function kindOf(s) {
  if (s.judgment) return "mind";
  const r = s.run;
  if (!r) return "unavailable";
  if (r.secrets.length) return "keyed";
  if (r.network) return "world";
  return "pure";
}

// slug is a step's name as a folder and a node: letters, digits, dashes.
const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "step";

// facts is run.json for piece (the page's view of a publication, piece.mjs)
// published at page: every step in order, how it ran, what it read and
// what it gave, each file by its sha256.
export function facts(piece, page = "") {
  const made = new Map(); // output hash -> {step, name}: what an earlier step gave
  const steps = [];
  let n = 0;
  for (const s of piece.steps) {
    const kind = kindOf(s);
    const name = `${String(++n).padStart(2, "0")}-${slug(s.judgment ? "decision" : s.id || s.label)}`;
    const step = { step: name, kind, tool: s.tool, title: s.title, does: s.summary };
    if (kind === "mind") {
      step.decided = s.decided;
      for (const [k, v] of s.facts) if (k === "model" || k === "seed") step[k] = v;
    } else if (s.run) {
      const r = s.run;
      step.script = { file: r.file, sha256: r.script };
      step.image = r.image;
      step.network = r.network ? "required" : "none";
      step.params = Object.fromEntries(r.params);
      step.inputs = Object.fromEntries(r.files.map((f) => [f.param, { sha256: f.hash, name: f.name, ...(made.has(f.hash) ? { from: made.get(f.hash) } : {}), ...(f.withheld ? { withheld: true } : {}) }]));
      if (r.stdin) step.stdin = { sha256: r.stdin, ...(made.has(r.stdin) ? { from: made.get(r.stdin) } : {}) };
      if (r.secrets.length) step.secrets = r.secrets;
      step.gave = { exit: r.exit, stdout: r.stdout, outputs: r.made };
      for (const [out, h] of Object.entries(r.made)) if (!made.has(h)) made.set(h, { step: name, output: out });
    }
    steps.push(step);
  }
  // store holds what a rerun reads that no step of it makes again: each
  // script, and each input or stdin, published (a withheld one is listed
  // in run.json, never here); an earlier step's published output is kept
  // too, for a step whose maker cannot run (keyed without the key)
  const store = new Set();
  for (const st of steps) {
    if (st.script) store.add(st.script.sha256);
    for (const i of Object.values(st.inputs || {})) if (!i.withheld) store.add(i.sha256);
    if (st.stdin) store.add(st.stdin.sha256);
  }
  return {
    v: RUN_VERSION,
    piece: piece.id,
    title: piece.title,
    page,
    steps,
    store: [...store].sort(),
  };
}

// q quotes s for a POSIX shell.
const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

// rerunScript is rerun.sh: f's steps in order, each run with fragletc as
// its receipt says (its image pinned by digest), its file inputs from the
// step that made them when that step ran here, else as published, and
// what it gives compared with what it gave. One JSON line a step; exit 0
// when every pure step gives the same bytes.
export function rerunScript(f) {
  const lines = [
    "#!/bin/sh",
    `# rerun.sh: makes ${JSON.stringify(f.title)} again, step by step, and compares`,
    "# each step's results with what was published. Generated from run.json (the",
    "# facts): what this does is what run.json says. Needs Docker and fragletc",
    "# (go install github.com/ofthemachine/fraglet/cmd/fragletc@latest).",
    "#",
    "# Prints one JSON line a step: {\"step\", \"kind\", \"result\", \"detail\"}, the result",
    "# same | differs | failed | skipped | given. Exits 0 when every pure step is",
    "# the same, 1 when one is not, 2 when it cannot start.",
    "set -u",
    'cd "$(dirname "$0")" || exit 2',
    "command -v fragletc >/dev/null 2>&1 || { echo 'rerun.sh needs fragletc: go install github.com/ofthemachine/fraglet/cmd/fragletc@latest' >&2; exit 2; }",
    "docker info >/dev/null 2>&1 || { echo 'rerun.sh needs Docker, running' >&2; exit 2; }",
    'sum() { { sha256sum "$1" 2>/dev/null || shasum -a 256 "$1"; } | cut -c1-64; }',
    "say() { printf '{\"step\":\"%s\",\"kind\":\"%s\",\"result\":\"%s\",\"detail\":\"%s\"}\\n' \"$1\" \"$2\" \"$3\" \"$4\"; }",
    "# pick is a file input: the earlier step's own output when it ran here, else",
    "# the published copy, else nothing",
    'pick() { if [ -n "$1" ] && [ -f "$1" ]; then echo "$1"; elif [ -f "store/$2" ]; then echo "store/$2"; fi; }',
    "bad=0",
    "mkdir -p run",
    "",
  ];
  for (const st of f.steps) {
    lines.push(`# ${st.step} (${st.kind}): ${String(st.does || st.title || "").replace(/\n/g, " ")}`);
    if (st.kind === "mind") {
      lines.push(`say ${st.step} mind given ${q(`a model decided ${(st.decided || []).join(", ") || "it"}; later steps use what it decided`)}`, "");
      continue;
    }
    if (st.kind === "unavailable") {
      lines.push(`say ${st.step} unavailable skipped 'its script or runner is not published'`, "");
      continue;
    }
    const dir = `run/${st.step}`;
    const at = (src) => (src && src.from ? `${"run/" + src.from.step}/out/${src.from.output}` : "");
    const body = [];
    const need = [];
    body.push(`mkdir -p ${dir}/out && cp store/${st.script.sha256} ${dir}/${q(st.script.file)}`);
    const args = [`--image ${q(st.image)}`, `--output-dir ${dir}/out`, `--streams ${dir}`, `--receipt ${dir}/receipt.json`];
    for (const [k, v] of Object.entries(st.params)) args.push(`-p ${q(`${k}=${v}`)}`);
    let i = 0;
    for (const [param, input] of Object.entries(st.inputs)) {
      const v = `in${i++}`;
      body.push(`${v}=$(pick ${q(at(input))} ${input.sha256})`);
      need.push([v, param]);
      args.push(`-p "${param}=$${v}"`);
    }
    let stdin = "";
    if (st.stdin) {
      body.push(`stdin=$(pick ${q(at(st.stdin))} ${st.stdin.sha256})`);
      need.push(["stdin", "stdin"]);
      stdin = ' < "$stdin"';
    }
    const missing = need.map(([v, what]) => `[ -z "$${v}" ] && miss="${what} $miss"`);
    const checks = [`[ "$(sum ${dir}/stdout)" = ${st.gave.stdout} ] || r=differs`];
    for (const [out, h] of Object.entries(st.gave.outputs)) checks.push(`[ -f ${dir}/out/${q(out)} ] && [ "$(sum ${dir}/out/${q(out)})" = ${h} ] || r=differs`);
    const run = [
      ...body,
      'miss=""',
      ...missing,
      'if [ -n "$miss" ]; then',
      `  say ${st.step} ${st.kind} skipped "needs $miss(withheld, or its step did not run)"`,
      "else",
      `  fragletc ${args.join(" ")} ${dir}/${q(st.script.file)} >/dev/null 2>${dir}/fragletc.log${stdin}`,
      "  rc=$?",
      `  if [ "$rc" != ${st.gave.exit} ]; then`,
      `    r=failed; say ${st.step} ${st.kind} failed "exit $rc, not ${st.gave.exit}: see ${dir}/fragletc.log"`,
      "  else",
      "    r=same",
      ...checks.map((c) => "    " + c),
      `    say ${st.step} ${st.kind} "$r" ${q(st.kind === "pure" ? "" : st.kind === "world" ? "it reads the network: a difference may be the world's" : "it ran with your key")}`,
      "  fi",
      st.kind === "pure" ? '  [ "$r" = same ] || bad=1' : "  :",
      "fi",
    ];
    if (st.kind === "keyed") {
      const unset = st.secrets.map((k) => `[ -z "\${${k}:-}" ]`).join(" || ");
      lines.push(`if ${unset}; then`, `  say ${st.step} keyed skipped ${q(`set ${st.secrets.join(", ")} in your environment to run it`)}`, "else", ...run.map((l) => "  " + l), "fi", "");
    } else {
      lines.push(...run, "");
    }
  }
  lines.push("exit $bad", "");
  return lines.join("\n");
}

// KIND says, for a reader, what each kind means for a rerun.
const KIND = {
  pure: "should be **same**: no network, no secret, so a difference is a finding",
  world: "reads the network: may differ as the world does",
  keyed: "needs your own key, by the name it gives",
  mind: "a model's decision: not run again, used as given",
  unavailable: "its script is not published: not run",
};

// flowchart is the run as a Mermaid flowchart: a node a step, an edge from
// each step to each step that read what it gave, shaded by kind.
export function flowchart(f) {
  const id = (name) => "s" + name.replace(/[^a-z0-9]/g, "");
  const out = ["flowchart TD"];
  for (const st of f.steps) out.push(`  ${id(st.step)}["${st.step}<br/>${st.kind}"]:::${st.kind}`);
  const seen = new Set();
  for (const st of f.steps) {
    for (const src of [...Object.values(st.inputs || {}), st.stdin].filter((x) => x && x.from)) {
      const e = `  ${id(src.from.step)} --> ${id(st.step)}`;
      if (!seen.has(e)) seen.add(e), out.push(e);
    }
  }
  out.push(
    "  classDef pure fill:#d8f3dc,stroke:#2d6a4f",
    "  classDef world fill:#e0ecff,stroke:#3a5ba0",
    "  classDef keyed fill:#fff3bf,stroke:#b08900",
    "  classDef mind fill:#f1e4ff,stroke:#7a4bb0",
    "  classDef unavailable fill:#eeeeee,stroke:#888888",
  );
  return out.join("\n");
}

// readme is README.md: what the folder is, the one command, what each
// result means, the steps and how they connect, and what each file is.
export function readme(f) {
  const counts = {};
  for (const st of f.steps) counts[st.kind] = (counts[st.kind] || 0) + 1;
  const tally = Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ");
  return [
    `# Rerun: ${f.title}`,
    "",
    `This folder makes [${f.title}](${f.page || "#"}) again, step by step, with the exact scripts and containers that made it, and checks each step against what was published.`,
    "",
    "**Run it:** `./rerun.sh` (needs [Docker](https://docs.docker.com/get-docker/) running and `fragletc`: `go install github.com/ofthemachine/fraglet/cmd/fragletc@latest`).",
    "",
    "It prints one line a step: **same** (made again, byte for byte), **differs**, **failed**, **skipped** (and why), or **given** (a model's decision, used as published). It exits 0 when every pure step is the same.",
    "",
    `## The steps (${tally})`,
    "",
    ...Object.keys(counts).map((k) => `- **${k}**: ${KIND[k]}`),
    "",
    "| step | kind | what it does |",
    "|---|---|---|",
    ...f.steps.map((st) => `| ${st.step} | ${st.kind}${st.secrets ? ` (\`${st.secrets.join("`, `")}\`)` : ""} | ${String(st.does || st.title || "").replace(/\|/g, "\\|").replace(/\n/g, " ")} |`),
    "",
    "## How they connect",
    "",
    "```mermaid",
    flowchart(f),
    "```",
    "",
    "## What is here",
    "",
    "- `run.json`: the facts, for people and programs alike: each step's script, container, params, inputs and what it gave, every file by its SHA-256. Everything else here is generated from it.",
    "- `rerun.sh`: runs the steps as `run.json` says, writing each step's results under `run/<step>/`.",
    "- `store/<sha256>`: every script and input the steps read, each named by its SHA-256 (check any with `shasum -a 256`).",
    "",
  ].join("\n");
}

// files are the package's own files, by path: run.json, rerun.sh and
// README.md (text), plus the hashes store/ must hold, which whoever writes
// the package fetches and checks.
export function packageFiles(piece, page = "") {
  const f = facts(piece, page);
  return {
    text: { "run.json": JSON.stringify(f, null, 2) + "\n", "rerun.sh": rerunScript(f), "README.md": readme(f) },
    store: f.store,
  };
}
