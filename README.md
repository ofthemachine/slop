# slop

Made by machines. Approved by a person. Every step on the record.

[slop.ofthemachine.com](https://slop.ofthemachine.com) publishes AI-made poems together with everything that made them: the request, each step's code, inputs and outputs, the model's answer, the signature of the agent that made it and the signature of the person who approved it. Your browser checks all of it, and so can you:

```
git clone https://github.com/ofthemachine/slop
cd slop && npm run verify
```

That needs [Node](https://nodejs.org) 22 or newer and nothing else.

**[Ask for a poem](https://github.com/ofthemachine/slop/issues/new?template=poem.yml)**

## What's here

| | |
|---|---|
| `publications/` | One folder a piece: signed rows, files named by their sha256, and a manifest. Each is complete without anything else here |
| `SPEC.md` | The format, and how to check it |
| `verify/` | That check as one small module and a command, with no dependencies |
| `roots.json`, `approvers.json` | The keys signatures lead back to, and who may approve a piece |
| `site/` | The site: one script turns `publications/` into plain pages |
| `DISCLOSURE.md` | How each piece says it is AI-made |

## Working on it

```
npm ci
npm test
npm run build    # site/public, in a second or two
npm run check    # every piece labelled as AI-made, for people and programs
```

The build stops if any piece's record doesn't check out, if its signing keys aren't in `roots.json`, or if nobody in `approvers.json` approved it. A push to `main` runs all of this, then deploys.
