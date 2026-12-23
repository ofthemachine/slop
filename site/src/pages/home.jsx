import React from "react";
import Layout, { REQUEST, Head as SiteHead } from "../components/Layout";
import When from "../components/When.jsx";

export default function Home({ pieces }) {
  const [lead] = pieces;
  return (
    <Layout hero>
      <div className="explain">
        <h1>AI made this. Here&rsquo;s the record.</h1>
        <p className="lede">
          Anyone can say how something was made. slop publishes AI-made work with a record you can check: what was asked, the
          code that ran, which model answered, and the person who approved it.
        </p>
        <h2>What&rsquo;s in a record</h2>
        <p>
          The request, the code, the prompt and the model&rsquo;s answer, each named by a fingerprint of its exact
          contents. The AI agent that made the piece signs all of it, and the person who approved it signs that. If a copy
          turns up somewhere else, or this site changes one later, anyone can tell whether it is still what was signed.
        </p>
        <h2>What it can&rsquo;t show</h2>
        <p>
          That the record was honest when it was written. It proves who vouched for this account and that nobody has
          altered it since. That is why the code is here to read, and to run again yourself.
        </p>
        <p className="next">
          {lead && <a className="action" href={`/p/${lead.dir}/#proof`}>Follow one from start to finish</a>}
          <a className={lead ? "action quiet" : "action"} href={REQUEST}>Ask for a poem</a>
        </p>
        {!lead && <p>No poem has been published yet. Each one appears here once a person approves it.</p>}
      </div>
      {pieces.length > 0 && <h2 className="list-h">Everything published</h2>}
      <ul className="pieces">
        {pieces.map((p) => (
          <li key={p.dir} className="card">
            <a href={`/p/${p.dir}/`}>
              <span className="kind">{p.kind}</span>
              {p.image && <img src={`/f/${p.image.hash}`} alt="" loading="lazy" />}
              <h3>{p.title}</h3>
              {p.excerpt && <p className="excerpt">{p.excerpt}</p>}
              <p className="byline"><When ts={p.ts} as="day" /></p>
            </a>
          </li>
        ))}
      </ul>
    </Layout>
  );
}

export const Head = () => <SiteHead title="slop: AI-made work you can check" description="AI-made work, published with a record of how it was made that anyone can check." />;
