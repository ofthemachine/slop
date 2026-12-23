// bytes.js - the byte encodings signatures and row ids use. Pure.
// padding (keys, signatures, envelope fields) and hex (row IDs). Pure.

export const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const hexBytes = (hex) => new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)));

// concat joins byte arrays.
export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

// hex is bytes as lowercase hex.
export const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

// sha256Hex is the SHA-256 of bytes, as hex: a row's ID, a blob's hash.
export const sha256Hex = async (bytes) => hex(await crypto.subtle.digest("SHA-256", bytes));
