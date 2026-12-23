# Saying it is AI-made

What slop does so nobody mistakes a piece for a person's work, held against Article 50 of the EU AI Act (Regulation (EU) 2024/1689) and the Commission's voluntary [Code of Practice on marking and labelling AI-generated content](https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content) (June 2026). Written by engineers, not lawyers: it says what is done, not that it is compliant. slop has not signed the code.

## Does the law apply?

Article 50 applies since 2 August 2026. Systems already on the market had until 2 December 2026 to mark their output for machines.

| Duty | On whom | Here |
|---|---|---|
| 50(4): label text that informs the public on matters of public interest, unless a person reviewed it and someone answers for it | Whoever publishes it | Poems probably are not that. slop labels everything and does not rely on the review exception |
| 50(4): label deepfakes | Whoever publishes them | No piece shows a real person or event as authentic |
| 50(2): mark output so machines can detect it | Whoever provides the AI system | Open question: it turns on whether running these agents makes someone a provider. **Ask a lawyer** |

## What is done

| The code asks for | Here | |
|---|---|---|
| A label with the letters AI, seen at first exposure, near the headline (Section 2, Measures 1.1 and 1.2) | The EU's own icon once on each piece's page, above the title. The home page says it once, in its headline, not on every item it lists | Done |
| Read by assistive technology, high contrast | Announced once as "AI generated"; a version for light and for dark | Done |
| More detail one step away (1.1 b) | Models by name under the title; every step under *How this came to be* | Done |
| Metadata saying it is AI-generated (Section 1, 1.1.1) | schema.org `digitalSourceType` in every page; the same said in the feed, in shared links and in `/index.json` | Done |
| That metadata signed and time-stamped (1.1.1) | The record it points to is signed by its maker, and names each model and step. The page's own block is not signed, and the time is the maker's clock | Partly |
| A free way to check content (2.1) | `SPEC.md` and `verify/` check a published record, free and offline. Nothing here recognises loose text copied from a piece | Partly |
| An invisible watermark in text of about 200 tokens or more (1.1.2) | None. It has to be added as the model writes, so it belongs in the step that asks the model. Most poems are shorter than that | **Not done** |
| Someone named as answering for it, with contact details, and a way to report a wrong label (Section 2, 2.3 and 4) | Named on the About page, with GitHub issues for reports. No email or postal contact | Partly |

## Two rules for this site

- **A person approves every piece.** The site does not build unless each has a signed "approve" from someone on `approvers.json`, from a device of their own. An agent signing for them is refused.
- **A tick means the browser checked it.** Anything else, such as which model really answered, is listed as the maker's word.

`npm run check` reads the built site as an outside program would and fails if any piece is missing its label or its data. The icon is the Commission's, free to use without attribution; using it does not signal that slop has signed the code.
