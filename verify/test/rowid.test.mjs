// Run: node --test verify/test
// The rows and IDs Go pins in ledger/rowid_vectors_test.go and the signature
// it pins in ledger/sign/sign_test.go: the page must match both exactly.
import test from "node:test";
import assert from "node:assert/strict";
import { canonical, rowID, escapeValue } from "../rowid.js";
import { signRowID, keyID, b64url } from "../sign.js";

const h = "239f59ed55e737c77147cf55ad0c1b030b6d7ee748a7426952f9b852d5a935e5"; // sha256("payload")

test("row IDs match the Go vectors", async () => {
  const cases = [
    [{ type: "MSG_", ts: 1791422106928, payload: h, ref: "room/lounge@local/msgs", author: "tim@local", agent: "tim@local" },
      "1a9a00cab7ac4d43a8f1a64f293b5bae56b47c76c0c116add8587e04d0ebb4a1"],
    [{ type: "MSG_", ts: 1, payload: h, ref: "room/café@home/msgs", // decomposed é: NFC makes it Go's
      tags: ["@Topic:New York", "zeta", "@topic:New York", "@a:café"],
      inputs: ["row.reply:" + h, "Tool:hue set", h, "to:@lights"], author: "ann@home", agent: "lights@home" },
      "3ce8bb8b98e188383ff90a800f2d27b402f298bb31320cba6bca106160161b26"],
    [{ type: "KEY_", ts: 5, ref: "key/tim@local/web-1a2b" }, "fa2115e43f03b5ee3be21d0aaefe740521c9b9a1296fe871dc9b24be6d9e07d6"],
  ];
  for (const [row, want] of cases) assert.equal(await rowID(canonical(row)), want, JSON.stringify(row));
});

test("escapeValue: literal bytes kept, the rest %XX over UTF-8", () => {
  assert.equal(escapeValue("New York"), "New%20York");
  assert.equal(escapeValue("café"), "caf%C3%A9");
  assert.equal(escapeValue("a-b._~:/@+=Z9"), "a-b._~:/@+=Z9");
});

test("signature matches the Go vector (seed import, Ed25519 is deterministic)", async () => {
  const seed = new TextEncoder().encode("operon-sign-test-vector-seed-32b");
  const pub = new Uint8Array("fb21005f37b72b837fd9e17fc32c39db65c78a8c848e73a9d0130fb439a13fe7".match(/../g).map((x) => parseInt(x, 16)));
  const key = await crypto.subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", d: b64url(seed), x: b64url(pub) }, "Ed25519", false, ["sign"]);
  const row = "adc376f3b632de3ca02e1b6597d37c8143147c2f4287c8d0df9ecf0ee3bda9fc"; // sha256("a row")
  assert.equal(await keyID(pub), "bf515534d4704f717843bf007ba59750");
  assert.equal(await signRowID(key, pub, row),
    "ed25519:bf515534d4704f717843bf007ba59750:mwjDLmFJySu90G4EwQZY6MUfPM-25yv9zr0cSdwoyTAG5ha7TsMUVPWFrB9FjKLXSM2BIbfiovsbnRyK7lG8BQ");
  await assert.rejects(signRowID(key, pub, "nope"));
});
