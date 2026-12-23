import React from "react";

const ISSUES = "https://github.com/ofthemachine/slop/issues/new";
// Where someone asks for a piece, and where they say one is wrong: the forms in
// .github/ISSUE_TEMPLATE, by file name.
export const REQUEST = `${ISSUES}?template=poem.yml`;
export const PROBLEM = `${ISSUES}?template=problem.yml`;
const SITE = "https://slop.ofthemachine.com";

// Layout is every page's frame. The index opens on a photo of a
// heart in ones and zeros (credited in the footer); other pages
// keep a plain masthead so the piece leads.
export default function Layout({ children, hero = false }) {
  return (
    <div className="page">
      <header className={hero ? "masthead hero" : "masthead"}>
        {hero && <div className="hero-art" role="img" aria-label="A heart picked out in red among ones and zeros" />}
        <a href="/" className="brand">slop</a>
        <span className="motto">Made by machines. Approved by a person. Every step on the record.</span>
        <nav className="nav">{!hero && <a href="/" className="home">All pieces</a>}<a href={REQUEST} className="home">Ask for a poem</a><a href="/about/" className="home">About</a></nav>
      </header>
      <main>{children}</main>
      <footer className="colophon">
        slop.ofthemachine.com · every piece carries the files that made it, and your browser checks them ·{" "}
        <a href="/.well-known/publication-roots.json">signing roots</a> · <a href="/about/">about</a> · <a href="/feed.xml">feed</a> · <a href="/index.json">index.json</a>
        <br />
        Heart photo by <a href="https://unsplash.com/@swimstaralex">Alexander Sinn</a> on{" "}
        <a href="https://unsplash.com/photos/a-heart-is-shown-on-a-computer-screen-KgLtFCgfC28">Unsplash</a>, faded.
      </footer>
    </div>
  );
}

// shared is the title a card elsewhere shows, where the label cannot follow.
export function Head({ title, shared: sharedTitle = title, description, image }) {
  const shared = image ? `${SITE}${image}` : `${SITE}/art/binary-heart.jpg`;
  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={sharedTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={shared} />
      <meta name="twitter:card" content="summary_large_image" />
      <link rel="alternate" type="application/atom+xml" title="slop" href="/feed.xml" />
      <link rel="alternate" type="application/json" title="slop, as data" href="/index.json" />
      <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <link rel="stylesheet" href="/style.css" />
      <meta name="theme-color" content="#fbfbf9" media="(prefers-color-scheme: light)" />
      <meta name="theme-color" content="#141518" media="(prefers-color-scheme: dark)" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,800&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&family=IBM+Plex+Mono:wght@400;500&display=swap" />
    </>
  );
}
