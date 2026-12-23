import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { approvedBy, jsonLD, script, SOURCE_TYPE } from "../src/lib/disclosure.mjs";
import { approval } from "../src/lib/approval.mjs";
import { piece } from "../src/lib/piece.mjs";

const pubs = new URL("./fixtures/", import.meta.url);
const read = (d) => {
  const at = (n) => new URL(`${d}/${n}`, pubs);
  const manifest = JSON.parse(readFileSync(at("publication.json")));
  const edition = existsSync(at("edition.json")) ? JSON.parse(readFileSync(at("edition.json"))) : {};
  return piece({ manifest, rows: readFileSync(at("rows.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)), edition, file: (h) => readFileSync(at(`files/${h}`)) });
};

test("a 👍 is never passed off as a signature", () => {
  assert.equal(approvedBy({ name: "Tim", via: "" }), "Approved by Tim.");
  assert.equal(approvedBy({ name: "Tim", via: "witness@x.com" }), "Approved by Tim with a 👍 on GitHub.");
});

test("every publication's data says a model made it", () => {
  for (const d of readdirSync(pubs).filter((d) => !d.startsWith("."))) {
    const p = read(d);
    const data = jsonLD(p, d);
    assert.equal(data.digitalSourceType, SOURCE_TYPE);
    assert.ok(data.instrument.length > 0, `${d} names its model`);
    assert.ok(p.steps.every((s) => ["ai", "lookup", "program"].includes(s.role)));
    assert.equal(p.steps.filter((s) => s.role === "ai").length, p.made.ai, "the timeline and the line under the title agree");
    assert.ok(p.steps.every((s) => s.to >= s.from && s.from > 0));
  }
});

test("a title cannot close the script it is written in", () => {
  assert.ok(!script({ name: "</script><b>" }).includes("</script"));
  assert.equal(JSON.parse(script({ name: "</script>" })).name, "</script>");
});

test("only a person on the list, saying yes themselves, publishes a piece", () => {
  const list = { people: { "tim@x.com": { name: "Tim", github: { login: "tim", id: 7 } } }, witnesses: ["witness@x.com"] };
  const by = (o) => approval({ principal: "tim@x.com", agent: "tim@x.com", said: "approve", ...o }, list);
  const seen = (said, o) => by({ principal: "witness@x.com", agent: "witness@x.com", said, ...o });
  assert.deepEqual(by({}), { who: "tim@x.com", name: "Tim", via: "" });
  assert.match(by({ agent: "claude@x.com" }).why, /a person has to/);
  assert.match(by({ principal: "eve@x.com", agent: "eve@x.com" }).why, /not an approver/);
  assert.match(by({ principal: "toString", agent: "toString" }).why, /not an approver/);
  for (const said of ["reject", "again, sadder", "disapprove", "", undefined]) assert.match(by({ said }).why, /not an approval/);
  assert.match(approval(null, list).why, /nobody/);

  assert.deepEqual(seen("approve: tim (7) reacted 👍 on GitHub"), { who: "tim@x.com", name: "Tim", via: "witness@x.com" });
  assert.match(seen("approve: tim (8) reacted 👍 on GitHub").why, /no approver/, "the login, taken by another account");
  assert.match(seen("approve").why, /no approver/, "a witness cannot approve");
  assert.match(seen("approve: tim (7) reacted 👍 on GitHub", { principal: "other@x.com", agent: "other@x.com" }).why, /not an approver/);
});

test("a step's code is shown with what it needs", () => {
  const p = read("8e4519e1");
  const write = p.steps.find((s) => s.id === "write");
  assert.ok(write.code.body.startsWith("import json") && !write.code.body.includes("#: "));
  assert.deepEqual(write.code.needs.slice(0, 2), ["Docker", "fragletc"]);
});

test("a request is shown as it was asked, without its blanks", () => {
  const { request } = read("8e4519e1");
  assert.equal(request.by, "another-stranger");
  assert.equal(request.url, "", "only a real GitHub address is linked");
  assert.deepEqual(request.answers.map(([k]) => k), ["Machine", "Subject", "Form"]);
});
