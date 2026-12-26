import React, { useEffect, useState } from "react";
import { verifyPublication, checkFile } from "../../../verify/publication.js";
import { packageFiles } from "../lib/package.mjs";
import { zip } from "../lib/zip.mjs";
import { lineage } from "../lib/plan.mjs";
import Prose from "./Prose";
import When from "./When.jsx";
import Timeline, { Kinds } from "./Timeline";

// Proof is a piece's record in three layers. Closed: can I trust this? One
// line, checked on load (rows, signatures, keys to the anchored root).
// Opened: how was it made? Who signed it, what the run started with, its
// steps (a map when the plan branches), and one step in focus: what it is,
// what it read, what it made. Deeper, behind its own toggle: the evidence
// (the signatures' rows and keys, the step's script, receipt, container
// and every file by hash, each viewable and copyable) and how to check it
// yourself. Every file is checked against its hash as it loads.

const REPO = "https://github.com/ofthemachine/slop";

const fetchBytes = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
};

async function load(dir) {
  const [manifest, rowsText, roots] = await Promise.all([
    fetch(`/p/${dir}/publication.json`).then((r) => r.json()),
    fetch(`/p/${dir}/rows.jsonl`).then((r) => r.text()),
    fetch(`/.well-known/publication-roots.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  const rows = rowsText.trim().split("\n").map((l) => JSON.parse(l));
  return { manifest, rows, roots, read: (h) => fetchBytes(`/f/${h}`) };
}

const short = (h) => (h ? h.slice(0, 10) : "");
const name = (who) => String(who || "").split("@")[0];
const initials = (who) => name(who).slice(0, 2).toUpperCase();
const MARKDOWN = /\.(md|markdown)$/i;
const IMAGE = /\.(png|jpe?g|gif|webp)$/i;

// Signed is who signed: a person, or an agent and the person it runs for.
function Signed({ s, role }) {
  if (!s) return null;
  const ok = s.kid && s.endorsed && s.liveThen;
  const agent = s.agent && s.agent !== s.principal ? name(s.agent) : "";
  return (
    <div className={`who ${ok ? "good" : "bad"}`}>
      <span className="avatar" aria-hidden="true">{initials(agent || s.principal)}</span>
      <div>
        <div className="who-line">
          <strong>{role}</strong> {agent ? <>by {agent}, an agent run by {name(s.principal)}</> : <>by {name(s.principal)}</>}
          <span className="tick">{ok ? " ✓" : " ✗"}</span>
        </div>
        <div className="who-sub">
          {s.kid
            ? <>{ok ? "signed by a device its owner vouches for" : "its signature does not check"}{s.anchored ? "" : " (its owner's key, trusted on first use)"}</>
            : s.why}
        </div>
      </div>
    </div>
  );
}

// useFile reads a file once asked, checked against its hash.
function useFile(hash) {
  const [file, setFile] = useState(null);
  const read = async () => {
    if (file) return;
    try {
      const bytes = await fetchBytes(`/f/${hash}`);
      // a browser hashes only on a secure page (https, localhost): elsewhere
      // the file is shown, said to be unchecked, never refused
      const ok = globalThis.crypto && crypto.subtle ? await checkFile(hash, bytes) : null;
      let text = new TextDecoder().decode(bytes);
      try { if (/^[\[{]/.test(text.trim())) text = JSON.stringify(JSON.parse(text), null, 2); } catch {}
      setFile({ ok, text });
    } catch (err) {
      setFile({ error: String(err.message || err) });
    }
  };
  return [file, read];
}

// Contents shows a file whole, as what it is: an image drawn, markdown
// rendered, anything else as written and never wrapped mid-word.
function Contents({ f, file }) {
  if (file.error) return <p className="bad">{file.error}</p>;
  if (IMAGE.test(f.name)) return <img className="contents" src={`/f/${f.hash}`} alt={f.name} />;
  if (MARKDOWN.test(f.name)) return <div className="contents md"><Prose text={file.text} /></div>;
  return <pre className="contents code">{file.text}</pre>;
}

const Check = ({ file }) => {
  if (!file || file.error) return null;
  if (file.ok === null) return <span className="check">not checked: needs https</span>;
  return <span className={`check ${file.ok ? "good" : "bad"}`}>{file.ok ? "✓ checked" : "✗ does not match its hash"}</span>;
};

// Copy puts a full hash on the clipboard, or selects it where the browser
// will not.
function Copy({ text }) {
  const [done, setDone] = useState(false);
  const copy = async (ev) => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(ev.currentTarget.previousSibling);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };
  return <button className="copy" onClick={copy} aria-label={`Copy ${text}`}>{done ? "copied" : "copy"}</button>;
}

const Hash = ({ h }) => <span className="hash"><code title={h}>{short(h)}</code><Copy text={h} /></span>;

// Look is something a step made: a preview, the whole of it on asking.
function Look({ f }) {
  const [open, setOpen] = useState(false);
  const [file, read] = useFile(f.hash);
  if (f.withheld) return <div className="look withheld"><span className="look-name">{f.name}</span> kept private</div>;
  const p = f.preview || {};
  return (
    <div className="look">
      <div className="look-head"><span className="look-name">{f.name}</span><Check file={file} /></div>
      {p.kind === "image" && <img src={`/f/${f.hash}`} alt={f.name} loading="lazy" />}
      {p.kind === "pdf" && <a className="doc" href={`/f/${f.hash}`}>Open the PDF</a>}
      {p.kind === "text" && !open && <pre className="peek">{p.head}{p.more ? "\n…" : ""}</pre>}
      {open && file && <Contents f={f} file={file} />}
      {p.kind === "text" && (
        <button className="more" onClick={() => { read(); setOpen(!open); }}>{open ? "Show less" : "Read it all"}</button>
      )}
    </div>
  );
}

// Source is something a step read: one line saying what and where it came
// from, the whole of it on asking.
function Source({ f, by, onFocus }) {
  const [open, setOpen] = useState(false);
  const [file, read] = useFile(f.hash);
  if (f.withheld) return <li className="source withheld"><span className="look-name">{f.name}</span> kept private</li>;
  return (
    <li className="source">
      <div className="source-line">
        <button className="source-name" onClick={() => { read(); setOpen(!open); }} aria-expanded={open}>{f.name}</button>
        {by ? <button className="from" onClick={() => onFocus(by)}>from {by.title.toLowerCase()}</button> : <span className="from-quiet">given</span>}
        <Check file={file} />
      </div>
      {open && file && <Contents f={f} file={file} />}
    </li>
  );
}

// FileRow is one file in the evidence: its role, its hash to copy, and its
// contents in place on asking (never the raw bytes as a download).
function FileRow({ label, f }) {
  const [open, setOpen] = useState(false);
  const [file, read] = useFile(f.hash);
  if (!f.hash) return null;
  return (
    <li className="ev-row">
      <div className="ev-line">
        <span className="ev-k">{label}</span>
        {f.withheld ? <span className="ev-private">kept private · <Hash h={f.hash} /></span> : (
          <>
            <Hash h={f.hash} />
            <button className="view" onClick={() => { read(); setOpen(!open); }} aria-expanded={open}>{open ? "hide" : "view"}</button>
            <Check file={file} />
          </>
        )}
      </div>
      {open && file && <Contents f={f} file={file} />}
    </li>
  );
}

// Keys is the evidence for a signature: the row, its device, its key and
// the root that vouches for it.
function Keys({ part, role }) {
  if (!part || !part.signer) return null;
  const s = part.signer;
  return (
    <div className="ev-group">
      <h6>{role}</h6>
      <ul className="ev-list">
        <li className="ev-row"><div className="ev-line"><span className="ev-k">row</span><Hash h={part.id} /></div></li>
        <li className="ev-row"><div className="ev-line"><span className="ev-k">signed</span><span><When ts={part.ts} />{s.agent && s.agent !== s.principal ? ` by ${s.agent} for ${s.principal}` : ` by ${s.principal}`}</span></div></li>
        {s.kid && <li className="ev-row"><div className="ev-line"><span className="ev-k">device</span><span>{s.device}</span><Hash h={s.kid} /></div></li>}
        {s.root && <li className="ev-row"><div className="ev-line"><span className="ev-k">root key</span><Hash h={s.root} /><span className="ev-note">{s.anchored ? "as the site publishes it" : "trusted on first use"}</span></div></li>}
      </ul>
    </div>
  );
}

function Evidence({ s, quick }) {
  const e = s.evidence;
  return (
    <section className="evidence">
      <Keys part={quick && quick.piece} role="The piece's signature" />
      <Keys part={quick && quick.curation} role="The curation's signature" />
      <div className="ev-group">
        <h6>{s.title}: how it ran</h6>
        <ul className="ev-list">
          <FileRow label="script" f={{ hash: e.script.hash, withheld: e.script.withheld, name: "script" }} />
          <FileRow label="receipt" f={{ hash: e.receipt.hash, withheld: e.receipt.withheld, name: "receipt.json" }} />
          {e.image && (
            <li className="ev-row"><div className="ev-line"><span className="ev-k">container</span><span className="ev-image">{e.image.split("@")[0]}</span>{e.image.includes("@sha256:") && <Hash h={e.image.split("@sha256:")[1]} />}</div></li>
          )}
          {e.engine && <li className="ev-row"><div className="ev-line"><span className="ev-k">engine</span><span>{e.engine}</span></div></li>}
          {e.model && <li className="ev-row"><div className="ev-line"><span className="ev-k">model</span><span>{e.model}</span></div></li>}
          {s.inputs.map((f) => <FileRow key={"in" + f.hash + f.name} label={`read ${f.name}`} f={f} />)}
          {s.outputs.map((f) => <FileRow key={"out" + f.hash + f.name} label={`made ${f.name}`} f={f} />)}
        </ul>
      </div>
    </section>
  );
}

// sh quotes a word for a POSIX shell: as is when it is plain, else in
// single quotes (a quote inside closed, escaped and reopened).
const sh = (w) => (/^[A-Za-z0-9_./:=@%+-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`);

// command is the fragletc line that runs a step again: the container it
// ran in, its params, each file input by the name it is saved as.
function command(r) {
  const lines = [];
  if (r.image) lines.push(["--image", r.image]);
  for (const [k, v] of r.params) lines.push(["--param", `${k}=${v}`]);
  for (const f of r.files) lines.push(["--param", `${f.param}=${f.name}`]);
  if (r.outputs) lines.push(["--output-dir", "out"]);
  lines.push([r.file]);
  return ["fragletc", ...lines.map((l) => "  " + l.map(sh).join(" "))].join(" \\\n");
}

// Rerun is a step made runnable by anyone: the script and its inputs to
// save, the one command, and what the reader must bring (fragletc and
// Docker, their own keys, a network). Nothing else: the script here is
// the one that ran, by its hash, wherever anyone keeps a copy.
function Rerun({ s }) {
  const r = s.run;
  const [copied, setCopied] = useState(false);
  if (!r) return null;
  const cmd = command(r);
  const copy = () => navigator.clipboard && navigator.clipboard.writeText(cmd).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  const missing = r.files.filter((f) => f.withheld);
  return (
    <details className="rerun">
      <summary>Run this step yourself (for developers)</summary>
      <ol>
        <li>
          {r.files.some((f) => !f.withheld) ? "Save these into one folder: " : "Save "}{[{ name: r.file, hash: r.script }, ...r.files.filter((f) => !f.withheld)].map((f, i, all) => (
            <React.Fragment key={f.hash + f.name}>{i > 0 && (i === all.length - 1 ? " and " : ", ")}<a href={`/f/${f.hash}`} download={f.name}><code>{f.name}</code></a></React.Fragment>
          ))}.
          {missing.length > 0 && <> {missing.map((f) => f.name).join(", ")} {missing.length > 1 ? "are" : "is"} kept private: bring your own.</>}
        </li>
        <li>
          With <a href="https://github.com/ofthemachine/fraglet">fragletc</a> and Docker{r.secrets.length > 0 && <>, and your own <code>{r.secrets.join(", ")}</code> in your environment</>}{r.network && <>, online</>}, run:
          <div className="cmd"><pre>{cmd}</pre><button className="view" onClick={copy}>{copied ? "copied" : "copy"}</button></div>
        </li>
      </ol>
      <p className="rerun-note">
        This is the exact script that ran: its fingerprint is the one the receipt recorded.
        {s.facts.some(([k]) => k === "ran") && " A source that changes (a feed, a model) may give a different answer; the receipt says what it gave then."}
      </p>
    </details>
  );
}

// RerunAll is the whole piece as a folder to make again: run.json (the
// facts), rerun.sh and a README made from them, and store/, every script
// and input it reads, fetched by hash from this site and checked before
// it goes in. The zip is made here, in the reader's browser: nothing is
// archived on the server, and a file already fetched comes from the cache.
export function RerunAll({ piece, dir }) {
  const [state, setState] = useState("");
  // every file is checked against its hash before it goes in, which a
  // browser allows only on https (or localhost); asked once the page is
  // live, so its first drawing is the same as the built one
  const [insecure, setInsecure] = useState(false);
  useEffect(() => setInsecure(!(window.crypto && window.crypto.subtle)), []);
  const steps = piece.steps.filter((st) => st.run).length;
  if (!steps) return null;
  if (insecure) {
    return <div className="rerun-all"><span className="rerun-note">To make it again, open this page over https: your browser checks every file before it goes in the folder, and only does that on a secure page.</span></div>;
  }
  const build = async () => {
    setState("Gathering…");
    try {
      const pkg = packageFiles(piece, `${location.origin}/p/${dir}/`);
      const store = await Promise.all(pkg.store.map(async (h) => {
        const bytes = await fetchBytes(`/f/${h}`);
        if (!(await checkFile(h, bytes))) throw new Error(`a file does not match its hash (${short(h)})`);
        return { name: `store/${h}`, data: bytes };
      }));
      const text = Object.entries(pkg.text).map(([name, data]) => ({ name, data }));
      const url = URL.createObjectURL(new Blob([zip([...text, ...store], `rerun-${dir}`)], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `rerun-${dir}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setState("");
    } catch (e) {
      setState(`It could not be made: ${e.message || e}`);
    }
  };
  return (
    <div className="rerun-all">
      <button className="action" onClick={build} disabled={state === "Gathering…"}>Download to make it again</button>
      <span className="rerun-note">
        {state || `For developers: a folder that runs its ${steps} step${steps === 1 ? "" : "s"} again on your computer (with Docker and fragletc) and shows which came out exactly the same.`}
      </span>
    </div>
  );
}

// Cite is how to name this piece elsewhere: its title, who made it (the
// agent, for its person), when (UTC, the same for every reader), where it
// lives, and its id, which no later edit can change.
function Cite({ piece, dir }) {
  const [copied, setCopied] = useState("");
  const at = new Date(piece.ts);
  const when = at.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  // an agent's maker said as a name and a place, never as an address
  const [person, place] = String(piece.by.principal).split("@");
  // a row written by an agent says so: an agent of a person, or an agent
  // that is its own account
  const agent = piece.by.agent;
  const maker = !agent ? `${person} at ${place}` : agent !== person ? `${agent}, an AI agent of ${person} at ${place}` : `${agent}, an AI agent at ${place}`;
  const title = piece.title.replace(/[.!?]+$/, "");
  const url = `https://slop.ofthemachine.com/p/${dir}/`;
  const text = `${title} (AI-generated). By ${maker}. ${when}. ${url} (piece ${piece.id.slice(0, 16)}).`;
  const bib = `@misc{slop-${dir},
  title = {${title}},
  author = {${maker}},
  year = {${at.getUTCFullYear()}},
  month = {${["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"][at.getUTCMonth()]}},
  howpublished = {\\url{${url}}},
  note = {slop, piece ${piece.id.slice(0, 16)}; AI-generated}
}`;
  const copy = (what, s) => navigator.clipboard && navigator.clipboard.writeText(s).then(() => { setCopied(what); setTimeout(() => setCopied(""), 1500); }, () => {});
  return (
    <div className="cite">
      <h5>Cite this</h5>
      <p>{text}</p>
      <div className="cite-actions">
        <button className="action quiet" onClick={() => copy("text", text)}>{copied === "text" ? "Copied" : "Copy"}</button>
        <button className="action quiet" onClick={() => copy("bib", bib)}>{copied === "bib" ? "Copied" : "Copy BibTeX"}</button>
      </div>
    </div>
  );
}

// Private says what a decision read that is not shown: how much, when its
// record says, and why a reader can still trust it was not swapped.
function Private({ read }) {
  if (!read) {
    return <p className="private">To decide, a model read part of a private conversation. That conversation isn't published, and neither is the record of what it read. A fingerprint of the record is, so it can be shown later and proven unchanged.</p>;
  }
  const shown = read.rows || [];
  const hidden = read.total - shown.length;
  return (
    <>
      {shown.length > 0 && (
        <div className="read-public">
          <h5>It read</h5>
          <p className="read-note">Said in a public room, where posting is consent to being published with the work it feeds. Each message is signed by whoever said it.</p>
          <ol className="read-list">
            {shown.map((m) => (
              <li key={m.id}>
                <span className="read-who">{m.agent && m.agent !== m.author ? m.agent : m.author}</span>
                <When ts={m.ts} className="read-when" />
                <span className="read-text">{m.text.length > 400 ? m.text.slice(0, 398) + "…" : m.text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {hidden > 0 && (
        <p className="private">
          {shown.length ? `It also read ${hidden} more` : `To decide, a model read ${read.kinds.map(([k, v]) => `${v} ${k}`).join(", ")}`} from a private conversation. Those aren't published. Each is fixed by its fingerprint in the published record, so any of them can be shown later and proven unchanged.
        </p>
      )}
    </>
  );
}

// Script is the code a step ran, by its fingerprint, opened on asking:
// its header (the lines fraglet reads: what it is, its params, its
// container) set apart from the body it runs. Shown as text, never run.
function Script({ s }) {
  const r = s.run;
  const [open, setOpen] = useState(false);
  const [file, read] = useFile(r ? r.script : "");
  if (!r) return null;
  const lines = file && file.text ? file.text.split("\n") : [];
  const head = lines.findIndex((l, i) => i > 0 && l.trim() !== "" && !l.startsWith("#"));
  return (
    <details className="script" onToggle={(e) => { setOpen(e.currentTarget.open); if (e.currentTarget.open) read(); }}>
      <summary>The script: <code>{r.file}</code></summary>
      {open && file && (file.error ? <p className="bad">{file.error}</p> : (
        <>
          <div className="script-head"><Check file={file} /> <a href={`/f/${r.script}`} download={r.file}>Save {r.file}</a></div>
          <pre className="code"><code>
            {lines.map((l, i) => <span key={i} className={i < (head < 0 ? lines.length : head) && l.startsWith("#") ? "hl" : ""}>{l}{"\n"}</span>)}
          </code></pre>
        </>
      ))}
    </details>
  );
}

function Focus({ s, steps, onFocus }) {
  const by = (f) => (f.from ? steps.find((x) => x.n === f.from) : null);
  return (
    <section className={`focus ${s.judgment ? "decision" : ""}`} aria-live="polite">
      <h4>{s.title}</h4>
      <p className="what">{s.judgment ? s.summary : <><code>{s.tool}</code> · {s.summary}</>}</p>
      {s.facts.length > 0 && (
        <ul className="facts">{s.facts.map(([k, v]) => <li key={k}><span>{words(k)}</span> {v}</li>)}</ul>
      )}
      {s.quotes.map(([k, v]) => (
        <details key={k} className="quote">
          <summary><span>{k}</span> “{v.slice(0, 90)}{v.length > 90 ? "…" : ""}”</summary>
          <blockquote>{v}</blockquote>
        </details>
      ))}
      {s.judgment && <Private read={s.read} />}
      {s.inputs.length > 0 && (
        <div className="io"><h5>It read</h5><ul className="sources">{s.inputs.map((f) => <Source key={f.hash + f.name} f={f} by={by(f)} onFocus={(x) => onFocus(x.n)} />)}</ul></div>
      )}
      {s.outputs.length > 0 && <div className="io"><h5>It made</h5>{s.outputs.map((f) => <Look key={f.hash + f.name} f={f} />)}</div>}
      <Script s={s} />
      <Rerun s={s} />
    </section>
  );
}

// Started is what the run began with: each input, given by whoever asked
// or decided by a model (which opens that decision).
function Started({ started, onDecision }) {
  const shown = started.filter((i) => i.value.trim());
  if (!shown.length) return null;
  const group = (items) => (
    <ul>
      {items.map((i) => (
        <li key={i.name}>
          <span className="k">{words(i.name)}</span>
          {i.value.length > 120
            ? <details className="v"><summary>{i.value.slice(0, 110)}…</summary>{i.value}</details>
            : <span className="v">{account(i.value)}</span>}
        </li>
      ))}
    </ul>
  );
  const decided = shown.filter((i) => i.decided);
  const given = shown.filter((i) => !i.decided);
  return (
    <div className="started">
      <h5>Started with</h5>
      {decided.length > 0 && <><button className="by-model" onClick={onDecision}>Decided by a model</button>{group(decided)}</>}
      {given.length > 0 && <>{decided.length > 0 && <p className="by-person">Given</p>}{group(given)}</>}
    </div>
  );
}

// account is a value that names someone's account (name@place) said as a
// name and a place, so it never reads as an email address to write to.
const account = (v) => (/^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]+$/i.test(v) ? `${v.split("@")[0]} (${v.split("@")[1]})` : v);

// words is a field's name as a reader says it: "must_include" is "must include".
const words = (k) => String(k).replace(/_/g, " ");

// PlanMap draws a plan run as its graph: each step a button where the map
// places it, an edge from each step to the steps that read it. The focused
// step's lineage (everything upstream of it) is lit, so a reader sees where
// a result came from.
function PlanMap({ graph, map, focusID, onPick, className, roleOf }) {
  const up = focusID ? lineage(graph, focusID) : new Set();
  const pct = (v, of) => `${((100 * v) / of).toFixed(3)}%`;
  return (
    <div className={`plan-map ${className}`} style={{ aspectRatio: `${map.width} / ${map.height}` }}>
      <svg viewBox={`0 0 ${map.width} ${map.height}`} preserveAspectRatio="none" aria-hidden="true">
        {map.edges.map((e) => (
          <path key={e.from + ">" + e.to} d={e.d} className={(e.to === focusID || up.has(e.to)) && up.has(e.from) ? "lit" : ""} />
        ))}
      </svg>
      {map.nodes.map((n) => (
        <button
          key={n.id}
          className={`node ${n.id === focusID ? "on" : ""} ${up.has(n.id) ? "up" : ""} ${n.status === "failed" ? "failed" : ""}`}
          style={{ left: pct(n.x - n.w / 2, map.width), top: pct(n.y - n.h / 2, map.height), width: pct(n.w, map.width), height: pct(n.h, map.height) }}
          onClick={() => onPick(n.id)}
          aria-current={n.id === focusID}
          title={n.id.replace(/_/g, " ")}
        >
          <i className={`swatch ${roleOf(n.id)}`} aria-hidden="true" />{n.id.replace(/_/g, " ")}
        </button>
      ))}
    </div>
  );
}

const clip = (s) => (s.length > 90 ? `${s.slice(0, 88)}…` : s);

// Claims sorts what this page has checked from what it only repeats: a tick
// against the second kind would be a lie, however good the record.
function Claims({ piece, quick, full }) {
  if (!quick || quick.error || quick.unchecked) return null;
  const who = (s) => (s.agent && s.agent !== s.principal ? `${name(s.agent)} (for ${name(s.principal)})` : name(s.principal));
  const files = full && !full.error ? full.files.ok : null;
  const checked = [
    [quick.piece && quick.piece.ok, `The words above are the ones ${piece.by.agent} signed`],
    quick.curation && [quick.curation.ok, `${who(quick.curation.signer)} signed this reply to it: “${clip(piece.curatedBy.said)}”`],
    [files, `Every script, input and answer is the one the record names`],
    piece.repeated !== null && [piece.repeated, piece.repeated ? "Asked twice, moments apart, the record holds the same words both times" : "Asked twice, the model gave different words"],
  ].filter(Boolean);
  const told = [
    piece.made.ai > 0 && `That ${piece.made.models.join(" and ") || "a model"} gave these answers. The record holds what was asked and answered, as ${piece.by.agent} wrote it down.`,
    "When it was made. The times are the maker's own clock.",
    !(quick.piece && quick.piece.signer && quick.piece.signer.anchored) && "Who holds the key. This site does not vouch for it.",
  ].filter(Boolean);
  return (
    <div className="claims">
      <div><h5>Checked by your browser</h5><ul>{checked.map(([ok, t]) => <li key={t} className={ok === null ? "wait" : ok ? "yes" : "no"}><span aria-hidden="true">{ok === null ? "…" : ok ? "✓" : "✗"}</span><div>{t}</div></li>)}</ul></div>
      <div><h5>Taken on the maker&rsquo;s word</h5><ul>{told.map((t) => <li key={t}><span aria-hidden="true">–</span><div>{t}</div></li>)}</ul></div>
    </div>
  );
}

// drawn reports whether a piece's steps read best as a graph: a plan that
// branches somewhere, or runs more than a handful of steps.
const drawn = (piece) => !!piece.graph && (piece.graph.levels.some((l) => l.length > 1) || piece.graph.levels.length > 5);

export default function Proof({ piece, dir }) {
  const [quick, setQuick] = useState(null);
  const [full, setFull] = useState(null);
  const startAt = piece.graph ? piece.steps.findIndex((st) => st.id === piece.graph.focus) : -1;
  const [focus, setFocus] = useState(startAt >= 0 ? startAt : piece.steps.length ? piece.steps.length - 1 : 0);
  const [deep, setDeep] = useState(false);
  const [view, setView] = useState("map");
  useEffect(() => {
    let live = true;
    if (!(globalThis.crypto && crypto.subtle)) {
      setQuick({ unchecked: true });
      return undefined;
    }
    load(dir).then((p) => verifyPublication({ ...p, checkFiles: false })).then((r) => live && setQuick(r), (e) => live && setQuick({ error: String(e) }));
    return () => { live = false; };
  }, [dir]);
  const opened = (ev) => {
    if (!ev.currentTarget.open || full || (quick && quick.unchecked)) return;
    load(dir).then((p) => verifyPublication(p)).then(setFull, (e) => setFull({ error: String(e) }));
  };
  const line = !quick ? "Checking its signatures…"
    : quick.unchecked ? "This page is not on https, so your browser will not check its signatures here."
    : quick.error ? `Its record could not be read: ${quick.error}`
    : quick.ok ? `Unchanged since ${piece.approval.name} approved it`
    : "Its signatures do not verify";
  const s = piece.steps[focus];
  const decision = piece.steps.findIndex((st) => st.judgment);
  const pick = (id) => setFocus(piece.steps.findIndex((st) => st.id === id));
  const loose = piece.steps.map((st, i) => [st, i]).filter(([st]) => !st.id && !(st.judgment && piece.started.some((x) => x.decided)));
  return (
    <details className="proof" onToggle={opened}>
      <summary className={quick && !quick.error && !quick.unchecked ? (quick.ok ? "good" : "bad") : ""}>
        {quick && !quick.unchecked && !quick.error && <span className="seal" aria-hidden="true">{quick.ok ? "✓" : "✗"}</span>}
        <span>{line}</span>
        <span className="how">Inspect the record</span>
      </summary>
      <div className="proof-body">
        <div className="whos">
          {quick && quick.piece && <Signed s={quick.piece.signer} role="Written" />}
          {quick && quick.curation && <Signed s={quick.curation.signer} role="Approved" />}
        </div>
        <Claims piece={piece} quick={quick} full={full} />
        {quick && !quick.curation && !quick.unchecked && <p className="uncurated">Not yet chosen for publication by a person.</p>}
        {piece.steps.some((st) => st.judgment) && (
          <p className="scope">
            Parts of this were decided from a private conversation{(() => {
              const known = piece.steps.filter((st) => st.judgment && st.read);
              const total = known.reduce((a, st) => a + st.read.total, 0);
              return known.length === piece.steps.filter((st) => st.judgment).length && total ? ` (${total} messages and memories)` : "";
            })()}. Those sources are fixed by fingerprint, not shown. Everything else that made it is here to read and check.
          </p>
        )}
        <Started started={piece.started} onDecision={() => decision >= 0 && setFocus(decision)} />
        {drawn(piece) && loose.length > 0 && (
          <ol className="flow" aria-label="Decisions">
            {loose.map(([st, i]) => (
              <li key={i}><button className={`chip ${i === focus ? "on" : ""} decision`} onClick={() => setFocus(i)}>{st.label}</button></li>
            ))}
          </ol>
        )}
        {piece.steps.some((st) => st.from) && (
          <div className="views">
            <div role="group" aria-label="Show the steps as">
              {[["map", "What fed what"], ["time", "When it ran"]].map(([v, words]) => <button key={v} className={`chip ${view === v ? "on" : ""}`} aria-pressed={view === v} onClick={() => setView(v)}>{words}</button>)}
            </div>
            <Kinds steps={piece.steps} />
          </div>
        )}
        {view === "time" && <Timeline steps={piece.steps} focus={focus} onPick={setFocus} />}
        {view === "map" && drawn(piece) && (
          <PlanMap roleOf={(id) => (piece.steps.find((st) => st.id === id) || {}).role || ""} graph={piece.graph} map={piece.graph.map} focusID={s && s.id} onPick={pick} className="" />
        )}
        {view === "map" && !drawn(piece) && (
          <ol className="flow" aria-label="Steps">
            {piece.steps.map((st, i) => (
              <li key={i}>
                <button className={`chip ${i === focus ? "on" : ""} ${st.judgment ? "decision" : ""} ${st.ok ? "" : "failed"}`} onClick={() => setFocus(i)} aria-current={i === focus}>
                  {st.label}
                </button>
              </li>
            ))}
          </ol>
        )}
        {s && <Focus s={s} steps={piece.steps} onFocus={(n) => setFocus(piece.steps.findIndex((x) => x.n === n))} />}
        <div className="checked">
          {full && !full.error && (full.ok ? `All ${piece.files} files match their hashes, checked by your browser just now.` : "Some files do not match their hashes.")}
          {full && full.error && full.error}
        </div>
        <Cite piece={piece} dir={dir} />
        <button className="deep" onClick={() => setDeep(!deep)} aria-pressed={deep}>{deep ? "Hide the evidence" : "Show the evidence"}</button>
        {deep && s && <Evidence s={s} quick={quick} />}
        {deep && (
          <div className="check-yourself">
            <h5>Check it yourself</h5>
            <p>
              The whole record is published: <a href={`/p/${dir}/publication.json`}>publication.json</a>, <a href={`/p/${dir}/rows.jsonl`}>rows.jsonl</a>,
              every file by its sha256, and the <a href="/.well-known/publication-roots.json">root keys</a> the signatures rest on.
              How to check it is in <a href={`${REPO}/blob/main/SPEC.md`}>SPEC.md</a>. To run the same check this page ran:
            </p>
            <pre className="cmd">{`git clone ${REPO}\ncd slop && npm run verify`}</pre>
            {piece.withheld.length > 0 && (
              <>
                <p>Kept private, each fixed by its fingerprint:</p>
                <ul className="withheld-list">
                  {piece.withheld.map((w) => <li key={w.hash}><Hash h={w.hash} /> {w.why}</li>)}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
