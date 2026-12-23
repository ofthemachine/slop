import React from "react";
import Layout, { Head as SiteHead } from "../components/Layout";
import Prose from "../components/Prose";
import Proof, { RerunAll } from "../components/Proof";
import Story from "../components/Story";
import Label from "../components/Label";
import { approvedBy, jsonLD, list, script } from "../lib/disclosure.mjs";

const VERSE = new Set(["verse", "poem"]);

// A piece stands alone first; how it was made waits below for whoever asks.
export default function Piece({ piece }) {
  const needs = [...new Set(piece.steps.flatMap((s) => (s.code ? s.code.needs : [])))];
  return (
    <Layout>
      <article className="piece">
        <div className={`stage ${VERSE.has(piece.kind) ? "verse-stage" : ""}`}>
          <Label />
          <h1>{piece.title}</h1>
          {piece.image && <img className="lead" src={`/f/${piece.image.hash}`} alt={piece.image.alt || piece.image.name} />}
          <Prose text={piece.text} verse={VERSE.has(piece.kind)} />
          {piece.documents.map((d) => <p key={d.hash} className="document"><a href={`/f/${d.hash}`}>{d.name}</a></p>)}
          <p className="credit">
            {piece.made.models.length > 0 ? `Written by ${piece.made.models.join(" and ")}. ` : ""}{approvedBy(piece.approval)}{" "}
            <a href="#proof">See how it was made</a>
          </p>
        </div>
        <Story piece={piece}>
          <div className="again-box">
            <h3>Run it again</h3>
            <p>
              Download the steps as a folder and run <code>./rerun.sh</code>. It needs {list(needs)}. Ordinary programs
              must give exactly the same files. An AI model may not, unless it is the same model on the same setup.
            </p>
            <RerunAll piece={piece} dir={piece.dir} />
          </div>
        </Story>
        <Proof piece={piece} dir={piece.dir} />
      </article>
    </Layout>
  );
}

export const Head = ({ piece }) => (
  <>
    <SiteHead title={`${piece.title} · slop`} shared={`${piece.title} (AI-generated)`} description={`AI-generated ${piece.kind}. ${piece.excerpt}`} image={piece.image ? `/f/${piece.image.hash}` : null} />
    <script type="application/ld+json">{script(jsonLD(piece, piece.dir))}</script>
    <link rel="describedby" type="application/json" href={`/p/${piece.dir}/publication.json`} />
  </>
);
