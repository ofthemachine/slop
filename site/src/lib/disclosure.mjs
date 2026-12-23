// disclosure.mjs - What a page says about being made by AI, to people and to
// programs (DISCLOSURE.md says which rule each part answers). Pure. It says
// only what the publication's own data says: who chose a piece is read from
// the signed row, never assumed to be a person.

const SITE = "https://slop.ofthemachine.com";
const bare = (who) => String(who || "").split("@")[0];

// The IPTC's word for media a generative model made, as schema.org spells it.
export const SOURCE_TYPE = "https://schema.org/TrainedAlgorithmicMediaDigitalSource";
export const IPTC_SOURCE_TYPE = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

// approvedBy says who approved a piece (approval.mjs) and how that is known.
export const approvedBy = ({ name, via }) => (via ? `Approved by ${name} with a 👍 on GitHub.` : `Approved by ${name}.`);

// jsonLD is a piece as schema.org data, in the page's head and in index.json.
export function jsonLD(piece, dir) {
  const url = `${SITE}/p/${dir}/`;
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "@id": url,
    url,
    name: piece.title,
    genre: piece.kind,
    dateCreated: new Date(piece.ts).toISOString(),
    identifier: `urn:sha256:${piece.id}`,
    digitalSourceType: SOURCE_TYPE,
    creditText: "AI-generated",
    creator: { "@type": "SoftwareApplication", name: piece.by.agent, applicationCategory: "AI agent" },
    ...(piece.made.models.length ? { instrument: piece.made.models.map((name) => ({ "@type": "SoftwareApplication", name, applicationCategory: "AI model" })) } : {}),
    // the signed record: what this block says, and proof that it was signed
    subjectOf: { "@type": "Dataset", name: "Signed record of how it was made", contentUrl: [`${url}publication.json`, `${url}rows.jsonl`] },
  };
}

// script is data as the text of a <script>: "<" escaped, so a piece's title can
// never close the element it sits in.
export const script = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

// list says words as a sentence does: "a, b and c".
export const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
