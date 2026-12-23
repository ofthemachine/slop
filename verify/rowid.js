// rowid.js - A row's id exactly as the ledger computes it (SPEC.md, "Rows"):
// canonical tags and inputs, then
// the sha256 of the first eight fields joined by tabs. A signer needs it to
// sign a row before sending it. Pure: WebCrypto only, so tests run in Node
// against vectors another implementation made..

import { sha256Hex } from "./bytes.js";

const ABSENT = "-";
const HEX = "0123456789ABCDEF";
const enc = new TextEncoder();

// literal bytes appear in values as they are; every other byte is %XX.
const isLiteral = (c) =>
  (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39) || "-._~:/@+=".includes(String.fromCharCode(c));

const isHash = (s) => /^[0-9a-f]{64}$/.test(s);

// escapeValue is a tag or input value in canonical escaped form.
export function escapeValue(v) {
  let out = "";
  for (const c of enc.encode(v)) out += isLiteral(c) ? String.fromCharCode(c) : "%" + HEX[c >> 4] + HEX[c & 15];
  return out;
}

// canonicalValue reports whether v is already canonically escaped.
function canonicalValue(v) {
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i);
    if (c < 0x80 && isLiteral(c)) continue;
    if (c !== 0x25 || i + 2 >= v.length || !/^[0-9A-F]{2}$/.test(v.slice(i + 1, i + 3))) return false;
    if (isLiteral(parseInt(v.slice(i + 1, i + 3), 16))) return false;
    i += 2;
  }
  return true;
}

const keep = (v) => (canonicalValue(v) ? v : escapeValue(v));

function canonicalTag(t) {
  const s = t.startsWith("@") ? t.slice(1) : t;
  const i = s.indexOf(":");
  if (i < 0) return "@" + s.toLowerCase();
  return "@" + s.slice(0, i).toLowerCase() + ":" + keep(s.slice(i + 1));
}

function canonicalInput(s) {
  if (isHash(s)) return s;
  const i = s.indexOf(":");
  if (i < 0) return s;
  return s.slice(0, i).toLowerCase() + ":" + keep(s.slice(i + 1));
}

function normalizeTags(tags) {
  const out = [...new Set(tags.map((t) => t.trim()).filter((t) => t && t !== ABSENT).map((t) => (t.startsWith("@") ? t : "@" + t)))];
  return out.sort(); // canonical tags are ASCII: code-unit order is byte order
}

// canonical is row in the form the ledger stores (ref in NFC).
export function canonical(row) {
  const r = { ...row, ref: String(row.ref).normalize("NFC") };
  if (r.tags && r.tags.length) r.tags = normalizeTags(r.tags.map(canonicalTag));
  if (r.inputs && r.inputs.length) r.inputs = r.inputs.map(canonicalInput);
  return r;
}

// prefix is the eight hashed fields of a canonical row, joined by tabs.
export function prefix(r) {
  const or = (s) => (s ? s : ABSENT);
  return [r.type, String(r.ts), or(r.payload), r.ref, or((r.tags || []).join(",")), or((r.inputs || []).join(" ")), or(r.author), or(r.agent)].join("\t");
}

// rowID is the ID of a canonical row.
export async function rowID(r) {
  return sha256Hex(enc.encode(prefix(r)));
}
