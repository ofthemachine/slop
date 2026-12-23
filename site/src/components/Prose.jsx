import React from "react";

// Prose renders a piece's text as written: a blank line between
// paragraphs, a line break kept (verse depends on it), a line in **bold**
// alone as a heading, **bold** and *emphasis* inline, and a markdown link
// to an https address as a link (a piece's sources). Nothing else in a
// piece's text becomes HTML.
function inline(s, key) {
  const out = [];
  const re = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)|\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const k = `${key}-${m.index}`;
    if (m[1]) out.push(<a key={k} href={m[2]} rel="nofollow noopener noreferrer">{m[1]}</a>);
    else if (m[3]) out.push(<strong key={k}>{m[3]}</strong>);
    else out.push(<em key={k}>{m[4]}</em>);
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export default function Prose({ text, verse = false }) {
  // verse is set as large as its longest line allows: a line broken by the page is a line the poet did not write
  const longest = verse ? Math.max(...text.split("\n").map((l) => l.trim().length), 1) : 0;
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className={verse ? "prose verse" : "prose"} style={verse ? { "--line": longest } : undefined}>
      {blocks.map((b, i) => {
        const lines = b.split("\n").map((l) => l.replace(/\s+$/, ""));
        const heading = /^\*\*[^*]+\*\*$/.test(lines[0]) ? lines.shift().slice(2, -2) : null;
        return (
          <React.Fragment key={i}>
            {heading && <h3>{heading}</h3>}
            {lines.length > 0 && (
              <p>
                {lines.map((l, j) => (
                  <React.Fragment key={j}>
                    {j > 0 && <br />}
                    {inline(l, `${i}-${j}`)}
                  </React.Fragment>
                ))}
              </p>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
