import React, { useState } from "react";

import { list } from "../lib/disclosure.mjs";

const FIRST = 16;

// Code is a step's program as it ran: its body, long ones folded, with what its
// header says it needs said in words. The whole file, header and all, is one
// link away under the name of its fingerprint.
export default function Code({ step }) {
  const { file, body, script, needs } = step.code;
  const [all, setAll] = useState(false);
  const lines = body.split("\n");
  const long = lines.length > FIRST + 6;
  return (
    <figure className="listing">
      <figcaption><strong>{file}</strong> <a href={`/f/${script}`} download={file}>the exact file</a></figcaption>
      <pre tabIndex="0"><code>{(long && !all ? lines.slice(0, FIRST) : lines).join("\n")}</code></pre>
      {long && <button className="more" onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Show less" : `Show all ${lines.length} lines`}</button>}
      <p className="needs">Needs {list(needs)}.</p>
    </figure>
  );
}
