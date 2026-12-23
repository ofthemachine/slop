import React from "react";

// Label is the European Commission's icon for fully AI-generated content, as
// published (free for anyone to use; using it claims no approval). It stands
// once on each piece's own page, above the title, since most readers arrive
// there by a link; the home page says it once, in its headline. One is drawn on
// light, one on dark; a reader's software hears it once.
export default function Label() {
  return (
    <span className="eu-label" role="img" aria-label="AI generated">
      <img className="on-light" src="/eu/ai-generated-black.svg" alt="" width="188" height="60" />
      <img className="on-dark" src="/eu/ai-generated-white.svg" alt="" width="188" height="60" />
    </span>
  );
}
