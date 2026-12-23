// approval.mjs - Nothing is published until a person in approvers.json says yes.
// They say it one of two ways: a reply their own device signed, or a 👍 on
// GitHub that a program listed as a witness signed for having seen. An agent
// answering for a person is neither. Pure.

const SEEN = /^approve: (\S+) \((\d+)\) reacted 👍 on GitHub$/;

// approval is who approved a piece and how ({who, name, via}), or why nobody
// did ({why}). A GitHub account is known by its number: a login can be given up
// and taken by someone else.
export function approval(curation, { people = {}, witnesses = [] }) {
  if (!curation) return { why: "nobody has approved it" };
  const { principal, agent, said = "" } = curation;
  if (agent && agent !== principal) return { why: `${agent} approved it for ${principal}: a person has to` };
  if (witnesses.includes(principal)) {
    const seen = SEEN.exec(said);
    const who = seen && Object.keys(people).find((p) => people[p].github && String(people[p].github.id) === seen[2]);
    return who ? { who, name: people[who].name, via: principal } : { why: `${principal} saw no approver's 👍: "${said}"` };
  }
  if (!Object.hasOwn(people, principal)) return { why: `${principal} is not an approver (approvers.json)` };
  if (!/^approved?\b/i.test(said)) return { why: `${principal} answered "${said}", which is not an approval` };
  return { who: principal, name: people[principal].name, via: "" };
}
