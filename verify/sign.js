// sign.js - Signatures over row IDs, as ledger/sign makes them:
// "ed25519:<keyid>:<sig>", the Ed25519 signature over the 32 bytes of the
// row ID, base64url without padding; keyid is the first 32 hex characters
// of the sha256 of the public key. Pure: WebCrypto only.

import { b64url, hexBytes, hex } from "./bytes.js";

export { b64url };

// keyID names a public key (its raw 32 bytes) in signatures.
export async function keyID(pubRaw) {
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", pubRaw));
  return hex(sum.slice(0, 16));
}

// signRowID signs the row whose ID is id with privateKey (a WebCrypto
// Ed25519 key, which may be non-extractable) whose public key is pubRaw.
export async function signRowID(privateKey, pubRaw, id) {
  if (!/^[0-9a-f]{64}$/.test(id)) throw new Error(`${id} is not a row ID`);
  const sig = await crypto.subtle.sign("Ed25519", privateKey, hexBytes(id));
  return `ed25519:${await keyID(pubRaw)}:${b64url(sig)}`;
}
