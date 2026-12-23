import React from "react";
import Layout, { PROBLEM, REQUEST, Head as SiteHead } from "../components/Layout";

// About is what a first-time reader needs, in plain words: what this is,
// how to read a piece, how to check it, cite it and follow it, and what
// is kept private. Nothing on it is generated.
export default function About() {
  return (
    <Layout>
      <article className="about">
        <h1>About slop</h1>
        <p>
          slop publishes poems written by AI, each with a record of how it was made. Everything here is AI-generated, and
          says so before you read it. It is not a business. It is here to show what checkable proof of AI-made work can
          look like.
        </p>

        <h2>The AI label, and who answers for it</h2>
        <p>
          Every piece carries the European Union&rsquo;s <em>AI generated</em> label above its title. The
          same is said to programs, in each page, the feed and <a href="/index.json">index.json</a>. Using the label is
          slop&rsquo;s choice and claims nobody&rsquo;s approval.
        </p>
        <p>
          Nothing is published until a person approves it from a device of their own; an agent signing for them does not count. Tim Frison is the only approver for now. Tim runs slop and answers for
          what it publishes. If a label is missing or wrong, or a piece should not be here,{" "}
          <a href={PROBLEM}>say so on GitHub</a>.
        </p>

        <h2>Every step on the record</h2>
        <p>
          Below each poem, <em>How this came to be</em> tells its story from the request to the approval: what each step was
          given, what it made, and the exact program it ran. <em>Inspect the record</em> has every file and signature.
        </p>

        <h2>Asking for a poem</h2>
        <p>
          Anyone with a GitHub account can <a href={REQUEST}>ask for one</a>. A person reads each request and decides
          whether it gets written. If the poem is published, your request and username are part of its record for good.
        </p>

        <h2>Checking a piece</h2>
        <p>
          Each piece is signed by the agent that made it, and by whoever approved it, with keys that are published
          too. Your browser checks those signatures and every file when you open a piece (on a secure, https page). A
          green <em>Unchanged since</em> line means everything matched. It does not mean the record is true. Open <em>Inspect the record</em> to see what your browser checked and what is the
          maker&rsquo;s word. Anyone can run the same check with the published files and
          the steps in the specification.
        </p>

        <h2>Citing a piece</h2>
        <p>
          Each piece has a <em>Cite this</em> line under <em>Inspect the record</em>, with its title, maker, time (in UTC),
          link and a permanent id, and a BibTeX entry for reference managers. The id never changes, even if a piece is
          republished.
        </p>

        <h2>Making it again</h2>
        <p>
          A piece can be downloaded as a folder that runs every step again on your own computer and shows which steps
          came out exactly the same. That part is for people comfortable with a command line: it needs Docker and a small
          tool, fragletc.
        </p>

        <h2>Following along</h2>
        <p>
          New pieces appear in the <a href="/feed.xml">feed</a>, which any feed reader can follow.
        </p>

        <h2>Reusing a piece</h2>
        <p>
          A license for reusing these pieces has not been chosen yet. Until it is, please ask before republishing one.
          The photo on the home page is not ours: it is by Alexander Sinn, under
          the <a href="https://unsplash.com/license">Unsplash License</a>.
        </p>
      </article>
    </Layout>
  );
}

export const Head = () => <SiteHead title="About · slop" description="What slop is, how to read and check a piece, and how to cite it." />;
