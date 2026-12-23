# Publications

A publication is a piece of AI-made work as data: the signed record that it
was made, everything that made it, and who chose to publish it. It is
complete without this site: anything that can read JSON, compute SHA-256 and
check an Ed25519 signature can verify it. The site (`site/`) is one way to
present it; `verify/` is one implementation of the procedure below.

## The folder

Each publication is a folder under `publications/`, named by the first
eight characters of its piece's row id.

| path | what it is |
|---|---|
| `publication.json` | the manifest: which row is the piece, which its curation, every row and file it carries, and what it withholds |
| `rows.jsonl` | the signed rows it rests on, one JSON object a line |
| `files/<sha256>` | every file, named by the SHA-256 of its bytes |
| `edition.json` | optional editorial details for presentation (title, kind); never verified, never relied on |

### `publication.json`

```json
{
  "v": 1,
  "piece": "<row id of the published message>",
  "curation": "<row id of the message that chose to publish it>",
  "rows": ["<every row id in rows.jsonl, in order>"],
  "files": ["<every file hash under files/, sorted>"],
  "withheld": [{"hash": "<sha256>", "why": "<reason>"}],
  "sources": ["<row id of each public source>"]
}
```

`curation` is absent when nobody has chosen to publish the piece yet.
`sources` is absent when none of what the piece's judgments read was said
in public: each is a message, among the rows, said in a room whose row
required `public` when it was said. Posting there is consent to being
published with the work it feeds; the room's row in force then is among the
rows too. A judgment whose every source is published has its record and
prompt published with them.

`withheld` lists files the piece cites that are not published. Each is
committed by its hash, so it can be disclosed later and checked against
that hash. Three reasons occur:
- **A judgment's record and prompt:** a model's decision read a conversation
  that is not public. Its decision is visible in the steps that used it.
- **An unpublished intermediate:** a file one step made and another read,
  which its author chose not to publish; the receipts say how to make it
  again.
- **A stream never stored:** what a run wrote to stdout or stderr, which its
  receipt names but its runner never kept (runs from before streams were
  published with their receipts).

Everything else a piece used is in the publication: each step's script,
receipt, the stdout and stderr its receipt names, inputs and outputs, and
the plan. A secret a script printed is its own to answer for: its receipt's
`secret_output` says the mode its header declared (`fail`, `redact` or
`uncensored`) and where a secret's value appeared, by name.

### Rows

A row is one signed record:

```json
{"id": "<sha256>", "type": "MSG_", "ts": 1792982701301, "payload": "<sha256>",
 "ref": "room/<room>/msgs", "tags": [], "inputs": [], "author": "name@realm",
 "agent": "name@realm", "sigs": ["ed25519:<key id>:<signature>"]}
```

- **Its id** is the SHA-256 of its first eight fields (`type`, `ts`,
  `payload`, `ref`, `tags` joined by `,`, `inputs` joined by ` `, `author`,
  `agent`; `-` for an absent field), tab-separated, after canonical escaping.
  Change any field and the id no longer matches.
- **A signature** is `ed25519:<key id>:<sig>`: an Ed25519 signature over the
  32 bytes of the row id, base64url without padding. The key id is the
  first 32 hex characters of the SHA-256 of the raw public key.
- **The piece** is a `MSG_` row. Its payload (a file) is the message: its
  text, and either its `calls` or a `proof` (a file holding the calls and
  run). Each call names its tool, its script (`procedure`) and its
  `receipt` by hash, with its inputs and outputs.
- **A key row** is a `KEY_` row at `key/<principal>/<device>`, whose payload
  holds the device's public key (`sign`). It is countersigned by the
  principal's other devices that vouch for it; a later row at the same ref
  with no payload revokes it. A publication carries only the chain its
  signatures rest on: each signing device's rows, then those of every
  device that vouches for one of them, back to the root. Never the rest of
  its author's devices.

## Verifying a publication

1. **Rows.** Every row's fields hash to its id.
2. **Files.** Every file's bytes hash to its name, and every file the
   piece's row cites is either present or withheld.
3. **The piece's signer.**
   1. Find the piece author's devices: the `KEY_` rows at
      `key/<author>/`.
   2. A device is vouched for by each other device whose signature over its
      key row verifies.
   3. Its author's **root** is the anchored key for that principal (see
      Roots). With no anchor, the root is the oldest device nobody vouches
      for, trusted on first use.
   4. The endorsed devices are the root, and every device an endorsed
      device vouches for, repeated until nothing changes.
   5. The piece is signed when a signature on its row verifies against an
      endorsed device's key, and that device was published before the row
      and not revoked until after it.
4. **The curation**, when there is one: its row is signed by its author, as
   in step 3, and it replies to the piece (an input `row.reply:<piece id>`).
5. **The sources**, when there are any: each is a `MSG_` row signed by its
   author, as in step 3, and the room it was said in (its ref without
   `/msgs`) has a row among the rows that was in force when it was said (the
   latest written no later than it: by time, then a tombstone, then the
   higher id) and requires `public` (a tag `@require:public`).

A publication verifies when every step passes.

## Roots

A principal's root key is the trust anchor for everything its devices
sign, agents included. `roots.json` lists the anchored root key id of each
principal that publishes here, and the site serves it at
`/.well-known/publication-roots.json`. It changes only when a principal's
root key changes, never when an agent's device is added.

An entry is one key id, or, once a key has been replaced, a list:

```json
{"tim@slop.ofthemachine.com": [
  {"key": "<old key id>", "until": "2027-03-01T00:00:00Z"},
  {"key": "<new key id>", "from": "2027-02-01T00:00:00Z"}]}
```

A row rests on a key live at the row's own time, so what an old key signed
still verifies. At most two are live at once, while one replaces the other. The
time is the signer's word: a stolen old key could date a row back, so a key
known to be stolen is removed, not retired.

`approvers.json`, served at `/.well-known/approvers.json`, says which of these
`people` may approve a piece, each with their GitHub account (`login`, and `id`,
which no one else can take over), and which programs are `witnesses`: trusted to
sign that they saw an approver's 👍 on GitHub. Only public keys and names are
ever here. Someone joins by a pull request from the GitHub account they claim,
adding their own key, so GitHub shows who asked.

## Finding pieces

The site serves `/index.json` for programs: `{"v": 1, "pieces": [...]}`, newest
first, each with its `title`, `url`, `by`, `models`, `approval` (`who`,
`name`, and `via`, the witness when it was a 👍 on GitHub), `record` (its
`publication.json` and `rows.jsonl`), `run` and
`"aiGenerated": true`. It is an index, unsigned: check the
record it names.

## Making a piece again

A publication says how each step ran; a **rerun package** is that, as a
folder anyone with Docker and `fragletc` can run. The page builds it in
the reader's browser ("Download to make it again"), from the files it
already fetched; `node site/scripts/rerun-package.mjs publications/<id> <dir>`
writes the same folder. Nothing in it is new data: it is the publication's
own facts, arranged to be run.

| path | what it is |
|---|---|
| `run.json` | the facts: every step, how it ran and what it gave (below) |
| `rerun.sh` | runs the steps as `run.json` says and compares what each gives |
| `README.md` | what the folder is, the one command, the steps and a diagram |
| `store/<sha256>` | every script and input the steps read, named by its hash |

The site also serves each piece's `run.json` beside its record, at
`/p/<id>/run.json`, for a program to read without the folder.

`run.json` is the contract; the other files are generated from it and may
change as they are improved. It changes only by addition, and says its
version (`v`, now 1):

```json
{
  "v": 1,
  "piece": "<row id of the piece>",
  "title": "…",
  "page": "<the piece's page>",
  "steps": [
    {"step": "01-decision", "kind": "mind", "decided": ["subject"], "model": "…", "seed": "…"},
    {"step": "02-prompt", "kind": "pure",
     "script": {"file": "prompt.py", "sha256": "…"},
     "image": "<image>@sha256:…", "network": "none",
     "params": {"subject": "…"},
     "inputs": {"examples": {"sha256": "…", "name": "examples.md"}},
     "gave": {"exit": 0, "stdout": "<sha256>", "outputs": {"prompt.md": "<sha256>"}}}
  ],
  "store": ["<sha256 of each file in store/>"]
}
```

A step's `kind` says how it can be made again, from its receipt and its
script alone:

- **pure**: no network, no secret. Run again, it must give the same bytes:
  a difference is a finding.
- **world**: it reads the network (`"network": "required"`), so it may
  differ as the world does.
- **keyed**: it reads a secret (`secrets`, by name), so it runs only with
  the reader's own.
- **mind**: a model's decision. It is not run again; later steps use what
  it decided, as published.
- **unavailable**: its script or runner is not published.

An input another step gave says so (`"from": {"step", "output"}`): a rerun
reads that step's own output when it ran, else the published file. One
that is withheld says so (`"withheld": true`) and is not in `store/`.
`rerun.sh` prints one JSON line a step (`step`, `kind`, `result`:
`same`, `differs`, `failed`, `skipped` or `given`, and `detail`) and exits 0
when every pure step gives the same bytes.
