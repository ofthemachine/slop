// A piece's page, live: it was built with this same piece.
import React from "react";
import { hydrateRoot } from "react-dom/client";
import Piece from "./pages/piece.jsx";

hydrateRoot(document.getElementById("page"), <Piece piece={JSON.parse(document.getElementById("piece").textContent)} />);
