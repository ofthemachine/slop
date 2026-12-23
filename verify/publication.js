// publication.js - Is this publication what it says it is? One procedure
// (SPEC.md, "Verifying a publication"), pure and framework-free: the site,
// a command line and anyone's script call the same function. It reads
// nothing itself: the caller hands it the manifest, the rows and a way to
// read a file by its hash, and gets back a report of every check.

import { canonical, rowID } from "./rowid.js";
import { keyID } from "./sign.js";
import { sha256Hex, unb64url, hexBytes } from "./bytes.js";

const dec = new TextDecoder();

// refElement is one segment of a ref, escaped as Go's url.PathEscape
// escapes it: "tim@ofthemachine.com" stays as
// it is.
const refElement = (s) => encodeURIComponent(s).replace(/%(24|26|2B|3D|3A|40)/g, (m) => decodeURIComponent(m));
const isHash = (s) => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);

// rowFields are the fields a row's id hashes, from its wire form.
const rowFields = (r) => ({ type: r.type, ts: r.ts, payload: r.payload || "", ref: r.ref, tags: r.tags || [], inputs: r.inputs || [], author: r.author, agent: r.agent });

// checkRow reports whether wire row r's fields hash to its id.
export async function checkRow(r) {
  return (await rowID(canonical(rowFields(r)))) === r.id;
}

// checkFile reports whether bytes are the file named hash.
export async function checkFile(hash, bytes) {
  return (await sha256Hex(bytes)) === hash;
}

// devicesOf are principal's device keys, from their KEY_ rows in rows:
// each with its key id, the row that published it, when, whether it was
// revoked (a later tombstone at its ref) and the key ids whose signatures
// on its row verify (who vouches for it). Payloads are read with read.
async function devicesOf(principal, rows, read) {
  const prefix = "key/" + refElement(principal) + "/";
  const at = rows.filter((r) => r.type === "KEY_" && r.ref.startsWith(prefix));
  const devices = [];
  for (const r of at.filter((r) => r.payload)) {
    try {
      const k = JSON.parse(dec.decode(await read(r.payload)));
      const pub = unb64url(k.sign);
      const gone = at.filter((t) => !t.payload && t.ref === r.ref && t.ts > r.ts).map((t) => t.ts);
      devices.push({ name: decodeURIComponent(r.ref.slice(prefix.length)), kid: await keyID(pub), pub, row: r, ts: r.ts, revokedAt: gone.length ? Math.min(...gone) : 0 });
    } catch {} // a key that will not read vouches for nothing
  }
  devices.sort((a, b) => a.ts - b.ts || (a.kid < b.kid ? -1 : 1));
  const keys = new Map();
  for (const d of devices) keys.set(d.kid, await crypto.subtle.importKey("raw", d.pub, { name: "Ed25519" }, false, ["verify"]));
  for (const d of devices) {
    d.key = keys.get(d.kid);
    d.vouchedBy = new Set();
    for (const s of d.row.sigs || []) {
      const [alg, kid, b64] = s.split(":");
      const key = alg === "ed25519" && kid !== d.kid && keys.get(kid);
      if (key && (await crypto.subtle.verify("Ed25519", key, unb64url(b64), hexBytes(d.row.id)))) d.vouchedBy.add(kid);
    }
  }
  return devices;
}

// endorsed is the devices a principal's root vouches for, directly or
// through devices it endorsed. root is the
// anchored key id, or, when none is given, the oldest device nobody vouches
// for (trusted on first use).
function endorsed(devices, given) {
  const anchored = given !== undefined;
  let root = "";
  if (anchored) root = given.find((k) => devices.some((d) => d.kid === k)) || given[0] || "";
  else {
    const first = devices.find((d) => !devices.some((o) => o.kid !== d.kid && d.vouchedBy.has(o.kid)));
    root = first ? first.kid : "";
  }
  const ok = new Set(devices.map((d) => d.kid).filter((k) => (anchored ? given.includes(k) : k === root)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const d of devices) {
      if (!ok.has(d.kid) && [...d.vouchedBy].some((k) => ok.has(k))) {
        ok.add(d.kid);
        changed = true;
      }
    }
  }
  return { root, anchored, ok };
}

// rootsAt are the keys a principal's roots entry anchors at time ts: one key id,
// or a list of {key, from, until} (SPEC.md, "Roots"), undefined for no entry.
function rootsAt(entry, ts) {
  if (!entry) return undefined;
  if (typeof entry === "string") return [entry];
  return entry.filter((k) => (!k.from || Date.parse(k.from) <= ts) && (!k.until || ts < Date.parse(k.until))).map((k) => k.key);
}

// signer says who signed row r: the device of its author whose signature
// verifies, whether the author's root endorses that device, and whether
// the device was live when the row was written.
async function signer(r, rows, read, roots) {
  const devices = await devicesOf(r.author, rows, read);
  const trust = endorsed(devices, rootsAt(Object.hasOwn(roots, r.author) ? roots[r.author] : undefined, r.ts));
  for (const s of r.sigs || []) {
    const [alg, kid, b64] = s.split(":");
    const d = alg === "ed25519" && devices.find((x) => x.kid === kid);
    if (!d || !(await crypto.subtle.verify("Ed25519", d.key, unb64url(b64), hexBytes(r.id)))) continue;
    return {
      ok: trust.ok.has(d.kid) && d.ts <= r.ts && (!d.revokedAt || d.revokedAt > r.ts),
      principal: r.author, agent: r.agent, device: d.name, kid: d.kid,
      endorsed: trust.ok.has(d.kid), root: trust.root, anchored: trust.anchored,
      liveThen: d.ts <= r.ts && (!d.revokedAt || d.revokedAt > r.ts),
    };
  }
  return { ok: false, principal: r.author, why: (r.sigs || []).length ? "no signature verifies against its author's published keys" : "unsigned" };
}

// verifyPublication checks a publication (SPEC.md) and reports each step:
//   rows      every row's fields hash to its id
//   piece     the published message: its row, its signer, its payload
//   curation  the message that chose to publish it, when there is one: its
//             signer, and that it replies to the piece
//   files     every file listed is present and matches its hash; every
//             file the piece cites is published or withheld
//   sources   what the piece's judgments read in public rooms: each source
//             signed by its author, in a room whose row in force when it was
//             said required public (consent, never backdated)
// manifest is publication.json, rows the parsed lines of rows.jsonl,
// read(hash) a promise of a file's bytes, roots {principal: key id} the
// anchored root keys (SPEC.md, "Roots"). ok is every check passing. With
// checkFiles false only the files the signatures need are read (the
// payloads and keys): a quick check for a page to show at once, the files
// checked when someone opens them.
export async function verifyPublication({ manifest, rows, read, roots = {}, checkFiles = true }) {
  const report = { rows: { ok: true, bad: [] }, files: { ok: true, bad: [], missing: [] }, piece: null, curation: null, sources: [] };
  for (const r of rows) {
    if (!(await checkRow(r))) report.rows.bad.push(r.id);
  }
  report.rows.ok = report.rows.bad.length === 0;
  const byID = new Map(rows.map((r) => [r.id, r]));
  const listed = new Set(manifest.files || []);
  const cache = new Map();
  const readChecked = async (h) => {
    if (!cache.has(h)) {
      cache.set(h, (async () => {
        if (!listed.has(h)) throw new Error(`file ${h.slice(0, 12)} is not in this publication`);
        const bytes = await read(h);
        if (!(await checkFile(h, bytes))) throw new Error(`file ${h.slice(0, 12)} does not match its hash`);
        return bytes;
      })());
    }
    return cache.get(h);
  };
  for (const h of checkFiles ? listed : []) {
    try { await readChecked(h); } catch (err) { report.files.bad.push({ hash: h, why: String(err.message || err) }); }
  }
  report.files.checked = checkFiles;
  const piece = byID.get(manifest.piece);
  if (!piece) {
    report.piece = { ok: false, why: "the piece's row is not in rows.jsonl" };
  } else {
    const by = await signer(piece, rows, readChecked, roots);
    let message = null;
    try { message = JSON.parse(dec.decode(await readChecked(piece.payload))); } catch {}
    report.piece = { ok: by.ok && !!message && report.rows.ok, id: piece.id, ts: piece.ts, signer: by, message };
    if (message) {
      const withheld = new Set((manifest.withheld || []).map((w) => w.hash));
      for (const h of citedBy(message, piece)) {
        if (!listed.has(h) && !withheld.has(h)) report.files.missing.push(h);
      }
    }
  }
  if (manifest.curation) {
    const cur = byID.get(manifest.curation);
    if (!cur) {
      report.curation = { ok: false, why: "the curation's row is not in rows.jsonl" };
    } else {
      const by = await signer(cur, rows, readChecked, roots);
      const replies = (cur.inputs || []).includes("row.reply:" + manifest.piece);
      report.curation = { ok: by.ok && replies, id: cur.id, ts: cur.ts, signer: by, replies };
    }
  }
  for (const id of manifest.sources || []) {
    report.sources.push(await checkSource(byID.get(id), id, rows, readChecked, roots));
  }
  report.files.ok = report.files.bad.length === 0 && report.files.missing.length === 0;
  report.ok = report.rows.ok && report.files.ok && !!report.piece && report.piece.ok && (!report.curation || report.curation.ok) && report.sources.every((x) => x.ok);
  return report;
}

// checkSource checks one source: a message its author signed, said in a
// room whose row in force at its time required public. That room row is
// the latest of the room's rows in the publication written no later than
// the message (by time, then a tombstone, then the higher id: the ledger's
// order).
async function checkSource(r, id, rows, read, roots) {
  if (!r) return { ok: false, id, why: "the source's row is not in rows.jsonl" };
  const by = await signer(r, rows, read, roots);
  const room = r.ref.replace(/\/msgs$/, "");
  const then = rows
    .filter((x) => x.type === "ROOM" && x.ref === room && x.ts <= r.ts)
    .sort((a, b) => b.ts - a.ts || !b.payload - !a.payload || (a.id < b.id ? 1 : -1))[0];
  const consent = !!then && !!then.payload && (then.tags || []).includes("@require:public");
  let message = null;
  try { message = JSON.parse(dec.decode(await read(r.payload))); } catch {}
  return { ok: r.type === "MSG_" && by.ok && consent, id, ts: r.ts, signer: by, consent, room: room.slice("room/".length), message };
}

// citedBy are the file hashes the piece's row cites by input (its edges).
// What its proof cites is checked as each file is read, by its hash.
function citedBy(message, row) {
  const out = new Set();
  for (const i of row.inputs || []) {
    const v = i.slice(i.indexOf(":") + 1);
    if (!i.startsWith("row.") && isHash(v)) out.add(v);
  }
  if (isHash(message.proof)) out.add(message.proof);
  return out;
}
