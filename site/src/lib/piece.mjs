// piece.mjs - What a page shows of a publication, derived from its data at
// build time. Pure: it is handed a publication (manifest, rows, edition, a
// way to read a file) and returns plain values. It decides by the data's
// shape, never by who made it: a "Title:" line, an image among the
// outputs, a model's decision among the steps.

import { createHash } from "node:crypto";
import { runGraph, runMap, runFocus } from "./plan.mjs";

const dec = (b) => Buffer.from(b).toString("utf8");
const json = (b) => JSON.parse(dec(b));
const bare = (who) => String(who || "").split("@")[0];
const IMAGE = /\.(png|jpe?g|gif|webp)$/i;

// describe is a script's own description (its "#: d=" header line), the
// sentence a step is named by; a script that has none is named by its tool.
function describe(read, hash) {
  try {
    const head = dec(read(hash)).split("\n").slice(0, 40);
    const line = head.find((l) => /^#:\s*(d|description)=/.test(l));
    if (!line) return "";
    const text = line.replace(/^#:\s*(d|description)=/, "").trim();
    const first = text.split(/(?<=[.!?])\s/)[0];
    return first.length > 220 ? first.slice(0, 218) + "…" : first;
  } catch {
    return "";
  }
}

// preview is what a file shows before it is opened: text's first lines,
// an image, a PDF, or only its size.
function preview(read, f) {
  if (f.withheld) return { kind: "withheld" };
  if (IMAGE.test(f.name)) return { kind: "image" };
  if (/\.pdf$/i.test(f.name)) return { kind: "pdf" };
  try {
    const bytes = read(f.hash);
    let text = dec(bytes);
    if (/[\u0000-\u0008]/.test(text.slice(0, 512))) return { kind: "binary", size: bytes.length };
    try { if (/^[\[{]/.test(text.trim())) text = JSON.stringify(JSON.parse(text), null, 2); } catch {}
    const lines = text.trim().split("\n");
    return { kind: "text", head: lines.slice(0, 3).join("\n").slice(0, 240), start: lines.slice(0, 24).join("\n").slice(0, 1200), rest: lines.length > 24 || text.length > 1200, more: lines.length > 3 || text.length > 240, size: bytes.length };
  } catch {
    return { kind: "binary" };
  }
}

const SHORT = 60;

// named is a step id as a reader says it: "prosecution_rebuttal" is
// "Prosecution rebuttal".
const named = (id) => {
  const s = String(id || "").replace(/[_-]+/g, " ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : "";
};

// clip is s cut to at most n characters at a word boundary, "…" marking
// the cut: a title never ends mid-word.
const clip = (s, n) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const at = cut.lastIndexOf(" ");
  return (at > n / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:.]+$/, "") + "…";
};

// plain is markdown as text: links as their words, emphasis unmarked.
const plain = (s) => String(s || "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*|__|\*/g, "");

// sources counts what a judgment's record says it read, by kind: the
// messages it heard, its own earlier lines, the memories it recalled, the
// awards it saw. Only their ids are in the record; the rows stay private.
function sources(record, published) {
  const c = (record && record.context) || {};
  const n = (k) => (Array.isArray(c[k]) ? c[k].length : 0);
  const out = [
    ["messages heard", n("thread") + n("before")],
    ["of its own earlier lines", n("self")],
    ["memories recalled", n("recall")],
    ["awards it saw given", n("held")],
  ].filter(([, v]) => v > 0);
  // the ones said in a public room, published with the piece by their
  // authors' consent, in the order it read them
  const ids = ["thread", "before", "self", "recall", "held"].flatMap((k) => (Array.isArray(c[k]) ? c[k] : []));
  const rows = ids.map((id) => published.get(id)).filter(Boolean);
  return { kinds: out, total: out.reduce((a, [, v]) => a + v, 0), rows };
}

// secretsOf are the credentials a script declares ("#: secret=NAME"): a
// reader running it supplies their own, by name.
function secretsOf(read, hash) {
  try {
    return dec(read(hash)).split("\n").slice(0, 40).map((l) => /^#:\s*secret=([A-Z][A-Z0-9_]*)/.exec(l)).filter(Boolean).map((m) => m[1]);
  } catch {
    return [];
  }
}

// rerun is how a reader runs a fraglet step again: its script under the
// name it ran as, in the container it ran in, with the params it was
// given (defaults folded, as its receipt says) and its file inputs by
// name, each a file published here.
function rerun(c, receipt, read, withheld, names) {
  if (c.runner !== "fragletc" || !receipt || withheld.has(c.procedure)) return null;
  const files = Object.entries(receipt.inputs || {})
    .filter(([param]) => param)
    .map(([param, h]) => {
      const hash = String(h).replace(/^sha256:/, "");
      return { param, hash, name: names.get(hash) || param, withheld: withheld.has(hash) };
    })
    .sort((a, b) => (a.param < b.param ? -1 : 1));
  const params = Object.entries(receipt.params || c.params || {}).sort(([x], [y]) => (x < y ? -1 : 1));
  return {
    file: receipt.procedure || c.tool.split("/").pop(),
    script: c.procedure,
    image: receipt.image || "",
    params: params.map(([k, v]) => [k, String(v)]),
    files,
    secrets: secretsOf(read, c.procedure),
    network: receipt.network === "required",
    outputs: (c.outputs || []).length > 0,
    // what it gave, to compare a rerun with: each output by its name, its
    // stdout and exit code; what it read on stdin, when anything
    made: Object.fromEntries(Object.entries(receipt.outputs || {}).map(([k, h]) => [k, String(h).replace(/^sha256:/, "")]).sort(([x], [y]) => (x < y ? -1 : 1))),
    stdout: String((receipt.stdout || {}).hash || "").replace(/^sha256:/, ""),
    exit: receipt.exit_code | 0,
    stdin: stdinOf(receipt),
  };
}

// EMPTY is the hash of no bytes: a step that read nothing on stdin.
const EMPTY = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

// stdinOf is the hash of what a run read on stdin ("" when nothing).
function stdinOf(receipt) {
  const h = String((receipt.inputs || {})[""] || "").replace(/^sha256:/, "");
  return h && h !== EMPTY ? h : "";
}

// steps are the piece's calls as a reader follows them: a plain sentence
// for each (its script's own description), its few short settings as
// facts and its long ones (prompts, tasks) as quotes, what it read and
// made as previews, each input traced to the step that made it, and the
// evidence (script, receipt, image, engine) kept apart for whoever asks.
// A model's judgment (runner mind) is a decision whose record is withheld.
function steps(calls, read, withheld, published) {
  let n = 0;
  const madeBy = new Map();
  // a file is saved by the name it was made or given under
  const names = new Map();
  for (const c of calls) for (const a of [...(c.outputs || []), ...(c.inputs || [])]) if (a.blob && a.name && !names.has(a.blob)) names.set(a.blob, a.name);
  return calls.map((c) => {
    const judgment = c.runner === "mind";
    if (!judgment) n++;
    let receipt = null;
    if (!withheld.has(c.receipt)) {
      try { receipt = json(read(c.receipt)); } catch {}
    }
    const secs = receipt && receipt.started && receipt.finished ? (Date.parse(receipt.finished) - Date.parse(receipt.started)) / 1000 : null;
    const params = Object.entries(c.params || {}).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => [k, String(v)]);
    const file = (a, role) => ({ role, name: a.name || a.type || role, hash: a.blob, withheld: withheld.has(a.blob) });
    const inputs = (c.inputs || []).filter((a) => a.blob).map((a) => ({ ...file(a, "in"), from: madeBy.get(a.blob) || 0 }));
    const outputs = (c.outputs || []).filter((a) => a.blob && a.name !== "judgment.json" && a.name !== "system.txt").map((a) => file(a, "out"));
    for (const f of [...inputs, ...outputs]) f.preview = preview(read, f);
    const record = judgment ? receipt : null;
    const step = {
      n: judgment ? 0 : n,
      // what a judgment read is private: counted from its published
      // record, or unknown when the record itself is withheld
      // when it ran, for the timeline (unknown when its receipt is withheld)
      from: secs != null ? Date.parse(receipt.started) : 0,
      to: secs != null ? Date.parse(receipt.finished) : 0,
      read: judgment ? (record ? sources(record, published) : null) : undefined,
      tool: c.tool,
      id: c.step || "",
      // a step is named as its plan names it; a lone call by its tool
      label: judgment ? "decision" : c.step || c.tool.split("/").pop(),
      // the step as the plan names it, the heading a reader follows
      title: judgment ? "Decision" : named(c.step) || c.tool,
      judgment,
      summary: judgment
        ? `A model decided ${params.map(([k]) => k).join(" and ") || "what to do"}.`
        : describe(read, c.procedure) || `Ran ${c.tool}.`,
      facts: [
        ...params.filter(([, v]) => v.length <= SHORT && !v.includes("\n")),
        ...(record ? [["model", record.answered_by || record.model], ["seed", String(record.seed)], ...(record.temperature != null ? [["temperature", String(record.temperature)]] : [])] : []),
        ...(secs != null ? [["ran", `${secs.toFixed(1)}s`]] : []),
      ].filter(([, v]) => v),
      quotes: params.filter(([, v]) => v.length > SHORT || v.includes("\n")),
      inputs,
      outputs,
      ok: (c.exit | 0) === 0,
      run: judgment ? null : rerun(c, receipt, read, withheld, names),
      // the keys a model decided (a judgment's params): what it chose
      decided: judgment ? params.map(([k]) => k) : [],
      evidence: {
        script: { hash: c.procedure, withheld: withheld.has(c.procedure) },
        receipt: { hash: c.receipt, withheld: withheld.has(c.receipt) },
        image: receipt && receipt.image ? receipt.image : "",
        engine: receipt && receipt.fragletc ? `fragletc ${receipt.fragletc}` : "",
        model: receipt && receipt.model ? receipt.model : "",
      },
    };
    step.role = roleOf(step);
    step.model = (step.facts.find(([k]) => k === "model") || [])[1] || "";
    step.code = codeOf(c, receipt, read, withheld);
    for (const o of outputs) if (!madeBy.has(o.hash)) madeBy.set(o.hash, step.n);
    return step;
  });
}

// publicSources are what the piece's judgments read in public rooms,
// published with it (publication.json sources), by row id: who said each,
// when, and what.
function publicSources(p) {
  const out = new Map();
  for (const id of p.manifest.sources || []) {
    const r = p.rows.find((x) => x.id === id);
    if (!r) continue;
    let text = "";
    try { text = String(json(p.file(r.payload)).text || ""); } catch {}
    out.set(id, { id, ts: r.ts, author: bare(r.author), agent: bare(r.agent), room: r.ref.replace(/^room\//, "").replace(/\/msgs$/, ""), text });
  }
  return out;
}

// firstSentence is s up to its first sentence's end: a stop after a word
// that is not a lone lowercase letter ("v." in "The People v. The plant"
// does not end it; "Room B." does), before a capital or a quote.
const firstSentence = (s) => s.split(/(?<=[.!?])(?<!(?:^|\s)[a-z][.!?])\s+(?=[A-Z"“'])/)[0];

// echoes reports whether text is what one of calls wrote to stdout, as its
// receipt hashes it (with or without its last newline).
function echoes(text, calls, read, withheld) {
  const hashes = new Set([text, text.trimEnd(), text.trimEnd() + "\n"].map((t) => createHash("sha256").update(t).digest("hex")));
  return calls.some((c) => {
    if (!c.receipt || withheld.has(c.receipt)) return false;
    try {
      return hashes.has(String((json(read(c.receipt)).stdout || {}).hash || "").replace(/^sha256:/, ""));
    } catch {
      return false;
    }
  });
}

// describeImage is a picture in words: the description of the step that
// made it, cut at its first clause ("A news anchor at work"),
// then what the piece is called.
function describeImage(steps, hash, title, kind) {
  const by = steps.find((s) => s.outputs.some((o) => o.hash === hash));
  const what = by ? String(by.summary || "").split(/[:,;(]/)[0].trim() : "";
  // a description that names a thing ("A news anchor at work")
  // says what the picture is; one that gives an order ("Draw a…") does not
  const said = /^(an?|the)\s/i.test(what) ? what : `An image made for this ${kind || "piece"}`;
  return `${said}: ${title}`;
}

// roleOf is what kind of thing did a step: a model (it names one), a program
// that read the network, or a program that did not. A decision whose record is
// withheld was still a model's.
function roleOf(s) {
  if (s.judgment || s.facts.some(([k]) => k === "model")) return "ai";
  return s.run && s.run.network ? "lookup" : "program";
}

// said is the words of a signed message ("" when they cannot be read).
function said(p, row) {
  try { return String(json(p.file(row.payload)).text || "").trim(); } catch { return ""; }
}

// codeOf is a step's program for a reader: its body, and what its header says
// a run of it needs (fraglet's own directives), in words.
function codeOf(c, receipt, read, withheld) {
  if (c.runner !== "fragletc" || !receipt || withheld.has(c.procedure)) return null;
  const lines = dec(read(c.procedure)).split("\n");
  let end = lines.findIndex((l) => l.trim() && !l.trim().startsWith("#"));
  if (end < 0) end = lines.length;
  const said = (key) => lines.slice(0, end).map((l) => new RegExp(`^#:\\s*${key}=([^:]+)`).exec(l.trim())).filter(Boolean).map((m) => m[1].trim());
  const needs = ["Docker", "fragletc", ...said("needs").map((n) => `a ${n.replace(/-/g, " ")}`), ...said("secret").map((n) => `your own ${n}`)];
  if (said("network").includes("required") && !said("needs").length) needs.push("the internet");
  return { file: receipt.procedure || c.tool, script: c.procedure, body: lines.slice(end).join("\n").trim(), needs };
}

// requestOf is what someone asked for, when a step read it: a GitHub issue, its
// form's answers by their headings. Consent boxes and blank answers are left out.
function requestOf(calls, read, withheld) {
  const f = calls.flatMap((c) => c.inputs || []).find((x) => x.name === "issue" && x.blob && !withheld.has(x.blob));
  try {
    const { title, body, user, html_url: url } = json(read(f.blob));
    const answers = String(body || "").replace(/\r\n/g, "\n").split(/^### /m).slice(1)
      .map((p) => [p.slice(0, p.indexOf("\n")).trim(), p.slice(p.indexOf("\n")).trim()])
      .filter(([k, v]) => k && v && v !== "_No response_" && !/^- \[/.test(v));
    return { title: title.replace(/^poem:\s*/i, ""), by: user.login, url: /^https:\/\/github\.com\//.test(url) ? url : "", answers };
  } catch {
    return null;
  }
}

// repeated is what a piece says of its model being asked twice: a step's
// repeat.json ({"same": true|false}), or null when none did.
function repeated(calls, read, withheld) {
  const o = calls.flatMap((c) => c.outputs || []).find((x) => x.name === "repeat.json" && !withheld.has(x.blob));
  try {
    const { same } = json(read(o.blob));
    return typeof same === "boolean" ? same : null;
  } catch {
    return null;
  }
}

// madeHow is how a piece was made, in words anyone reads: how many steps an
// AI model took (and which models, by name), how many were ordinary
// programs, how many looked something up online. Read from the steps'
// own facts: a step that names a model is a model's; one that reads the
// network, a lookup; the rest, programs.
function madeHow(steps) {
  const models = new Set();
  // a model's maker is known from the tool that called it (llm/cohere is
  // Cohere's; llm/local is wherever it ran, nobody's), and a decision that used the same model inherits it
  const maker = new Map();
  let ai = 0, online = 0, programs = 0;
  for (const s of steps) {
    const model = (s.facts.find(([k]) => k === "model") || [])[1];
    if (model) {
      ai++;
      models.add(model);
      const m = /^llm\/([a-z0-9-]+)/.exec(s.tool || "");
      if (m && m[1] !== "local") maker.set(model, m[1].charAt(0).toUpperCase() + m[1].slice(1));
    } else if (s.role === "lookup") online++;
    else if (s.role === "program") programs++;
  }
  return { ai, models: [...models].sort().map((m) => (maker.has(m) ? `${maker.get(m)} ${m}` : m)), online, programs };
}

// piece is the page's view of publication p.
export function piece(p) {
  const row = p.rows.find((r) => r.id === p.manifest.piece);
  const message = json(p.file(row.payload));
  const withheld = new Set((p.manifest.withheld || []).map((w) => w.hash));
  let calls = message.calls || [];
  let run = message.run || null;
  if (message.proof) {
    const proof = json(p.file(message.proof));
    calls = proof.calls || [];
    run = proof.run || null;
  }
  let text = String(message.text || "").trim();
  // A reply whose words are one of its steps' own output ("wrote
  // /output/meme.png") says nothing of its own: the piece is what the step
  // made. Known by hash, never by its words.
  if (text && echoes(message.text, calls, p.file, withheld)) text = "";
  let title = p.edition.title || "";
  const titled = /^Title:\s*(.+)\n/.exec(text);
  if (titled) {
    title = title || titled[1].trim();
    text = text.slice(titled[0].length).trim();
  }
  // Untitled, a piece is named by its first line when that line is short
  // enough to be a title (it is then not repeated below), else by its
  // first sentence. A leading emoji is decoration, not a word of it.
  if (!title) {
    const [first, ...rest] = text.split("\n");
    const line = first.replace(/^[^\p{L}\p{N}"“'(]+/u, "").replace(/\*/g, "").trim();
    if (line.length > 0 && line.length <= 120 && rest.length > 0) {
      title = line;
      text = rest.join("\n").trim();
    } else {
      title = clip(firstSentence(line), 120);
    }
  }
  // a run's plan: inline, or by hash (its own file, stored once)
  let planOf = (run && run.plan) || {};
  if (run && run.plan_blob && !(planOf.steps && planOf.steps.length)) {
    try { planOf = json(p.file(run.plan_blob)); } catch {}
  }
  const graph = run && planOf.steps && planOf.steps.length ? runGraph({ ...run, plan: planOf }, calls) : null;
  const outputs = calls.flatMap((c) => (c.outputs || []).filter((o) => o.blob && !withheld.has(o.blob)));
  const image = outputs.find((o) => IMAGE.test(o.name || ""));
  const curation = p.manifest.curation ? p.rows.find((r) => r.id === p.manifest.curation) : null;
  const stepsOf = steps(calls, p.file, withheld, publicSources(p));
  // the excerpt is the first paragraph that is prose, not a heading
  const lead = text.split(/\n\s*\n/).map((b) => b.trim()).find((b) => b && !/^\*\*[^*]+\*\*$/.test(b)) || text;
  // an excerpt that opens with the title, a whole sentence of it (a leading
  // emoji aside), goes on from after it: a card never says its title twice
  let plainText = plain(lead).replace(/\s+/g, " ").trim();
  const opening = plainText.replace(/^[^\p{L}\p{N}"“'(]+/u, "");
  const after = title && opening.startsWith(title) ? opening.slice(title.length) : null;
  if (after !== null && (/[.:!?]$/.test(title) || /^([.:!?]|\s*$)/.test(after))) plainText = after.replace(/^[.:!?]/, "").trim();
  return {
    id: row.id,
    title,
    // what kind of piece: the editor's word, else its plan's title ("A
    // broadcast" is a broadcast), else verse when it is titled as verse
    kind: p.edition.kind || (planOf.title ? planOf.title.replace(/^(a|an|the)\s+/i, "").toLowerCase() : "") || (titled ? "verse" : "piece"),
    text,
    excerpt: plainText.length > 180 ? plainText.slice(0, 178) + "…" : plainText,
    ts: row.ts,
    by: { agent: bare(row.agent), principal: row.author },
    curatedBy: curation ? { principal: curation.author, agent: curation.agent, ts: curation.ts, said: said(p, curation) } : null,
    request: requestOf(calls, p.file, withheld),
    repeated: repeated(calls, p.file, withheld),
    // a picture said in words, for whoever cannot see it: what drew it (the
    // drawing step's own description, to its first clause) and what it is of
    image: image ? { hash: image.blob, name: image.name, alt: describeImage(stepsOf, image.blob, title, p.edition.kind || "") } : null,
    documents: outputs.filter((o) => /\.pdf$/i.test(o.name || "")).map((o) => ({ hash: o.blob, name: o.name })),
    plan: run ? { name: run.name || "", title: (planOf.title) || "", hash: run.plan_blob || "" } : null,
    // a plan run drawn as its graph (held to the test vectors):
    // levels of steps, an edge from each step to those that read it
    graph: graph && graph.levels.length ? { map: runMap(graph), focus: runFocus(graph), levels: graph.levels.map((l) => l.map((n) => ({ id: n.id, from: n.from }))) } : null,
    // what the run started with: its inputs, each given by whoever asked
    // or decided by one of its judgments
    started: run && run.inputs ? Object.keys(run.inputs).sort().map((name) => ({ name, value: String(run.inputs[name]), decided: calls.some((c) => c.runner === "mind" && c.params && name in c.params) })) : [],
    steps: stepsOf,
    made: madeHow(stepsOf),
    withheld: p.manifest.withheld || [],
    files: p.manifest.files.length,
  };
}
