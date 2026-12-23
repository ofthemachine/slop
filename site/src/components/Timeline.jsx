import React from "react";

const NAMES = { ai: "AI model", lookup: "Online lookup", program: "Ordinary program" };

// secs is a length of time as a reader says it.
export const secs = (ms) => (ms < 950 ? "<1s" : ms < 60000 ? `${Math.round(ms / 1000)}s` : `${Math.floor(ms / 60000)}m ${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}s`);

// Kinds names the colours, for the timeline and the map alike: only the kinds
// this piece used.
export function Kinds({ steps }) {
  const used = Object.keys(NAMES).filter((k) => steps.some((s) => s.role === k));
  if (used.length < 2) return null;
  return <ul className="kinds">{used.map((k) => <li key={k}><i className={`swatch ${k}`} aria-hidden="true" />{NAMES[k]}</li>)}</ul>;
}

// Timeline is when each step ran and for how long: a row a step, its bar on one
// shared clock. Each row says its name, kind and time in words, so it is its
// own table; pressing one opens that step.
export default function Timeline({ steps, focus, onPick }) {
  const timed = steps.map((s, i) => ({ s, i })).filter(({ s }) => s.from);
  if (!timed.length) return null;
  const start = Math.min(...timed.map(({ s }) => s.from));
  const whole = Math.max(...timed.map(({ s }) => s.to)) - start || 1;
  const ai = timed.filter(({ s }) => s.role === "ai").reduce((t, { s }) => t + s.to - s.from, 0);
  return (
    <figure className="timeline">
      <figcaption>{secs(whole)} from first step to last{ai > 0 && <>, {secs(ai)} of it an AI model writing</>}.</figcaption>
      <ol>
        {timed.map(({ s, i }) => (
          <li key={i}>
            <button onClick={() => onPick(i)} aria-current={i === focus} title={`${s.title}: ${NAMES[s.role]}, ${secs(s.to - s.from)}`}>
              <span className="t-name">{s.title}</span>
              <span className="t-track" aria-hidden="true"><i className={`t-bar ${s.role}`} style={{ left: `${(100 * (s.from - start)) / whole}%`, width: `${(100 * (s.to - s.from)) / whole}%` }} /></span>
              <span className="t-kind">{NAMES[s.role]}, </span>
              <span className="t-time">{secs(s.to - s.from)}</span>
            </button>
          </li>
        ))}
      </ol>
    </figure>
  );
}
