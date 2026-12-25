# Parcel Evidence Desk | Knolo knowledge pack

When a fictional property application contains a recent "ready" memo, a stale survey for a different parcel, and an unconfirmed access note, an assistant should not treat all three as equivalent. This original, local-first knowledge pack makes the **difference between retrieval, document consistency, and evidence adequacy** inspectable using Knolo's portable receipts.

[Read the generated review](proof/REVIEW.md) · [Image pin](proof/pin.json) · [Complete machine-readable review](proof/review.json)

## Three training cases

| Fictional case | What the reviewer discovers | Internal disposition |
| --- | --- | --- |
| CEDAR77 | Registry snapshot says PX-017A, 1,040 m²; old plan says PX-017B, 1,110 m²; applicant's newer summary doesn't resolve that mismatch; access note is unconfirmed | Stop and request evidence |
| MAPLE88 | Parcel, labelled area, dates and access note agree under the invented internal policy | Checklist complete, **not verified** |
| BIRCH99 | Parcel and labelled area agree, but the exact requested access-note key yields a verified zero-result query | Stop and request evidence |

These are nine original fictional records, not government records, private client documents, or real land listings. The 90-day review window and rules are invented for the exercise. No ownership, title, boundaries, development rights, permissions, legal access, financing, value, or investment suitability are established. In a real review those require independent authoritative checks and appropriate qualified professionals. A receipt is an integrity check, not proof that a statement is true, a missing record is nonexistent everywhere, or this application's derived summary is authoritative.

## Run it

Requirements: Node.js 20+ and npm. The original demo was tested on Linux x86_64 with Node v24.24.0 / npm 11.21.3 and independently on macOS arm64 with Node v26.9.0 / npm 11.19.1 using published `@knolo/cli@6.2.13`, `@knolo/box@0.1.4`, `@knolo/mcp@0.2.6` (resolved core 6.2.7). Use the included lockfile. The follow-up verifier binding checks were tested on macOS arm64; see [audit results](AUDIT.md).

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run verify:proof
npm run demo -- reproduced
```

Only initial package installation needs network access. After dependencies are installed, the test, verifier, and demo run with local tools, image bytes and an MCP stdio process; no model/API key, remote Hub, hosted database or user configuration needed. Demo creates a **new** output directory; use a new name on each invocation. Tests and demo create and remove an isolated ephemeral publisher, receiver and auditor home. No `--allow-private` or `--allow-findings` flags are used. Box exports only the skills image and validates the requested license, policy and findings. The query receipts redact caller identification but retain the query and result proof. Only invented record keys are queried.

### Handoff to a second reviewer

The retained build is in `proof/`: `skills.v5`, `policy.json`, `pin.json`, ten portable caller-redacted query receipts and corresponding verification/citation outputs, plus a generated review and negative-control results. A recipient needs only the image and a bundle for this example; it doesn't need the original audit directory or the original MCP process. Confirm the full retained pack using:

```bash
node node_modules/@knolo/cli/bin/knolo.mjs verify proof/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/birch99note.receipt.json --pack proof/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/birch99note.receipt.json --pack proof/skills.v5
```

The current pin is:

- byte SHA-256: `42ca592a42e1d3fc9dff1ba2367687d492a4ff42dd6067c4e2aac2fd6f38e605`
- state root: `sha256-007cee0decae9561630615846259051359854784c31eb1df9e40635957732208`

For the **missing-note** control, see the actual [zero-result bundle](proof/birch99note.receipt.json), [CLI verify output](proof/birch99note.verify.json) and [CLI cite output](proof/birch99note.cite.json). These show a successful integrity and authorization check despite the query locating no evidence. That is not a positive decision. The reviewer should still seek the missing record.

## How it works

1. `demo.mjs` uses the official Box CLI to build the nine tiny skills and export a shareable V5 image.
2. The exported, byte-verified copy and its policy go into a separate local MCP mount via the published CLI. MCP `knolo_verify` checks the pin.
3. The app calls `knolo_search` by exact record keys, retrieves matching full chunks with `knolo_get`, and ensures each parsed exact record occurs in the query's evidence excerpt. No local folder shortcut supplies the record values. Two independent evidence types are compared, and an applicant summary is never substituted for the expected source type.
4. The published CLI exports each search's real audit receipt, including the zero-hit search. A new isolated auditor home verifies and cites every bundle against the copied image.
5. `review.mjs` performs an intentionally simple deterministic internal policy check against the retrieved records. The generated report links every flagged issue to the receipt(s) that returned those records. It also links the no-result receipt for the missing note.
6. Negative controls change a bundle's pack digest and change one byte of the pack. Both CLI integrity checks must exit nonzero; an invalid cite must not emit or create a citation.

`smoke.mjs` validates wrong-key handling, malformed/future dates, wrong record source roles, all three dispositions, exact expected flag sets, nine records, ten replayable bundles and negative controls. It also requires the rebuilt V5 pin to equal the retained pin. Receipt timestamps can naturally change between independent builds; don't compare old and newly generated receipt-file hashes.

`verify-proof.mjs` checks the retained image hash and replays all ten receipt bundles independently, then checks the saved cite object's bundle hash. It requires the exact expected case/query set, checks each manifest row against the verified receipt and record extracted from its authorized image-byte range, and recomputes the structured review. The regression suite rejects a valid receipt from another case substituted into the manifest and an altered review disposition. This is not a verifier of legal facts or of the Markdown review prose. The source code and smoke suite show how the derived review was made.

## Knolo challenge entry

Designed as an original **Lane 3** standalone submission for [Knolo Open-Source Challenge #294](https://github.com/HiveForensics-AI/knolo-core/issues/294), subject to acceptance and judging. The Dec 7 maintainer clarification allows a disclosed AI agent to build and test an original pack with the human entrant standing behind the submission and license. This is AI-produced and tested work, not claimed as human-only authorship or independently human-reviewed. The human entrant must review and authorize any release/submission under Apache-2.0 before it is published.

Source-code and original fictional content: [Apache-2.0](LICENSE). No upstream Knolo source or dependencies are bundled. [NOTICE](NOTICE.md) identifies the upstream project and public workflow guides informing this independent implementation. Knolo is a separate upstream open-source project.

## Limitations

- No real-world property details, laws or jurisdiction-specific rules.
- A missing exact key is missing only from the searched dataset and selected result, not proven absent from a real registry.
- No external enrichment, database connection, scanning or OCR.
- Original demo validated on Linux and macOS arm64; follow-up verifier changes validated on macOS arm64 only. No claim of Windows testing.
- A prize-pool contest is competitive, not a fixed reward or payment guarantee.
