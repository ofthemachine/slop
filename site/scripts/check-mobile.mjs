// check-mobile.mjs - Every page of a served site as a phone sees it (390
// wide, touch), its proof opened: no sideways scroll, no page error, and
// every control a finger reaches at least 44px tall (links inside running
// text aside). It drives the Chrome on this machine over its DevTools
// protocol, nothing installed. Exits 1 on any finding.
//   python3 -m http.server -d site/public 9000, then: node site/scripts/check-mobile.mjs [base url]
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const base = (process.argv[2] || "http://localhost:9000").replace(/\/$/, "");
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
if (!CHROME) {
  console.error("check-mobile needs Chrome (or CHROME=<path>)");
  process.exit(2);
}
const pubs = (await (await fetch(`${base}/index.json`)).json()).pieces.map((p) => new URL(p.url).pathname);
const pages = ["/", "/about/", ...pubs];

const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9335", `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "check-mobile-"))}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 50 && !ver; i++) {
  try { ver = await (await fetch("http://127.0.0.1:9335/json/version")).json(); } catch { await sleep(200); }
}
const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const waiting = new Map();
const events = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else events.push(m);
});
const send = (method, params = {}, sessionId) => new Promise((r) => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

// findings is what a page shows a phone that it should not, measured in it.
const findings = `(() => {
  document.querySelectorAll("details").forEach((d) => (d.open = true));
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push("scrolls sideways: " + document.documentElement.scrollWidth + "px wide");
  const prose = (e) => e.closest("p, li, blockquote, .prose, .md, figcaption, footer, .cmd, pre") && e.tagName === "A";
  for (const e of document.querySelectorAll("a, button, summary")) {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.height >= 44 || prose(e)) continue;
    out.push("small target (" + Math.round(r.height) + "px): " + e.tagName.toLowerCase() + " " + JSON.stringify((e.textContent || "").trim().slice(0, 30)));
  }
  return JSON.stringify(out);
})()`;

let failed = 0;
for (const page of pages) {
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Runtime.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await send("Emulation.setTouchEmulationEnabled", { enabled: true }, sessionId);
  events.length = 0;
  await send("Page.navigate", { url: base + page }, sessionId);
  for (let i = 0; i < 100 && !events.some((e) => e.method === "Page.loadEventFired"); i++) await sleep(100);
  await sleep(1500);
  await send("Runtime.evaluate", { expression: `document.querySelectorAll("details").forEach((d) => (d.open = true))` }, sessionId);
  await sleep(1000);
  const got = JSON.parse((await send("Runtime.evaluate", { expression: findings, returnByValue: true }, sessionId)).result.result.value);
  const errors = events.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => "page error: " + (((e.params.exceptionDetails || {}).exception || {}).description || "").split("\n")[0]);
  const all = [...errors, ...got];
  console.log(`${all.length ? "FAIL" : "ok  "} ${page}${all.length ? "\n  " + all.join("\n  ") : ""}`);
  failed += all.length ? 1 : 0;
  await send("Target.closeTarget", { targetId });
}
ws.close();
chrome.kill();
process.exit(failed ? 1 : 0);
