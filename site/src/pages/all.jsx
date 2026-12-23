// Every page as finished HTML, for build.mjs. Only a piece's own page runs
// anything in the browser, where its record is checked: the rest are plain files.
import React from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { script } from "../lib/disclosure.mjs";
import About, { Head as AboutHead } from "./about.jsx";
import Home, { Head as HomeHead } from "./home.jsx";
import Piece, { Head as PieceHead } from "./piece.jsx";

const html = (head, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8">${renderToStaticMarkup(head)}</head><body>${body}</body></html>\n`;

export const home = (pieces) => html(<HomeHead />, renderToStaticMarkup(<Home pieces={pieces} />));
export const about = () => html(<AboutHead />, renderToStaticMarkup(<About />));
export const piecePage = (piece) =>
  html(<PieceHead piece={piece} />, `<div id="page">${renderToString(<Piece piece={piece} />)}</div><script id="piece" type="application/json">${script(piece)}</script><script type="module" src="/piece.js"></script>`);
