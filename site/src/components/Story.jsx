import React from "react";
import Code from "./Code";

const KIND = { ai: "An AI model answered", lookup: "A program looked something up", program: "An ordinary program ran" };
const name = (who) => String(who || "").split("@")[0];
const words = (k) => k.replace(/[_-]+/g, " ");

function Made({ f }) {
  if (f.preview.kind === "image") return <figure className="made-file"><figcaption>{f.name}</figcaption><img src={`/f/${f.hash}`} alt={f.name} loading="lazy" /></figure>;
  if (f.preview.kind !== "text") return null;
  return (
    <figure className="made-file">
      <figcaption><a href={`/f/${f.hash}`}>{f.name}</a> <code title={f.hash}>{f.hash.slice(0, 8)}</code></figcaption>
      <pre>{f.preview.start}{f.preview.rest ? "\n…" : ""}</pre>
    </figure>
  );
}

// Story is how a piece came to be, start to finish, for someone who has never
// seen a record like this: what was asked, each program with its code beside
// what it made, who signed it, who said yes. Any kind of piece reads this way:
// it is told from the steps alone.
export default function Story({ piece, children }) {
  const seen = new Map();
  const q = piece.request;
  const asked = q
    ? [["Title", q.title], ...q.answers, ...piece.started.filter((s) => s.name === "change").map((s) => ["Then changed", s.value])].map(([name, value]) => ({ name, value }))
    : piece.started.filter((s) => s.value.trim());
  return (
    <section className="story" id="proof" aria-labelledby="story-h">
      <h2 id="story-h">How this came to be</h2>
      <p className="lede">
        Every step below left a record, and each record names the exact files it read and wrote by a fingerprint: a short
        code worked out from a file&rsquo;s contents. Change one letter of a file and its fingerprint no longer fits.
      </p>
      <ol>
        {asked.length > 0 && (
          <li>
            <h3>{q ? `${q.by} asked for it` : "It was asked for"}</h3>
            {q && q.url && <p className="asked-by"><a href={q.url}>The request on GitHub</a></p>}
            <dl className="asked">{asked.map((a) => <div key={a.name}><dt>{words(a.name)}</dt><dd>{a.value}</dd></div>)}</dl>
          </li>
        )}
        {piece.steps.map((s, i) => {
          const before = s.code && seen.get(s.code.script);
          if (s.code && !before) seen.set(s.code.script, s.title);
          // what a reader came for: the words and pictures, else the data
          const shown = s.outputs.filter((f) => !/\.json$/.test(f.name));
          const made = shown.length ? shown : s.outputs;
          return (
            <li key={i}>
              <h3>{s.title}</h3>
              <p className="kindline"><i className={`swatch ${s.role}`} aria-hidden="true" />{KIND[s.role]}{s.model && `: ${s.model}`}</p>
              <p>{s.summary}</p>
              <div className="beside">
                {s.code && (before ? <p className="again">The same program as <strong>{before}</strong>, run once more.</p> : <Code step={s} />)}
                <div className="made-files">{made.slice(0, 2).map((f) => <Made key={f.name + f.hash} f={f} />)}</div>
              </div>
            </li>
          );
        })}
        <li>
          <h3>{piece.by.agent} signed it</h3>
          <p>
            {piece.by.agent}, the AI agent that ran those steps, signed the finished words together with the record of every
            step. Only the holder of its key can make that signature, and it fits nothing else.
          </p>
        </li>
        {piece.approval && (
          <li>
            <h3>{piece.approval.name} approved it</h3>
            <blockquote>{piece.curatedBy.said}</blockquote>
            <p>
              {piece.approval.via
                ? `A 👍 on GitHub. ${name(piece.approval.via)} saw it there and signed this note of it, so here you are trusting ${name(piece.approval.via)} and GitHub.`
                : "A reply signed on their own device, to this piece and no other."}{" "}
              Nothing is published here without a person&rsquo;s approval.
            </p>
          </li>
        )}
      </ol>
      {children}
    </section>
  );
}
