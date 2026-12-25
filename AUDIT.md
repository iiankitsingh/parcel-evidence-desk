# Independent review audit and evidence-binding follow-up

The original submitted commit is `ca4ade80d7a88eca04abb7e8617d7e675ea9f5e4`. This additive revision changes no corpus, pack bytes, retained receipt files, or pin. Original tests and proof passed on Linux; a separate fresh public checkout also passed on macOS arm64 (Node 26.9.0, npm 11.19.1).

## What changed

- Exact expected case/query key set and text query terms are now enforced in the independent proof verifier. The original Knolo CLI already rejected a real receipt relabelled with another query.
- The original receipt-only verifier did not validate `review.json`. In a private negative test, swapping a valid MAPLE88 manifest row into CEDAR77 left all receipts valid and the original verifier succeeded. This does not indicate a failure of Knolo receipt verification.
- The follow-up validates each structured evidence row against its verified receipt, reads the matching record from an authorized returned byte range of the verified image via the already-resolved `@knolo/core@6.2.7` API, and recomputes the case disposition and flags. Core is declared directly at the same version already in the lockfile; no dependency version has changed. The structured review is checked; Markdown prose is still not certified.

`Expected case/key → replayed query plan → authorized returned object range in pinned image → exact extracted record → manifest row → recomputed structured review`

## Actual checks (macOS arm64, Dec 25, 2026)

| Check | Result |
| --- | --- |
| Original immutable checkout: `npm ci`, `npm test` | 3/3 tests passed |
| Original retained and independently reproduced proofs | 10/10 receipts verified and cited in each |
| Follow-up: `npm ci`, `npm test` | 4/4 tests passed, including relabelled receipt, cross-case manifest substitution, and altered structured review rejection |
| Follow-up: `npm run verify:proof` | 10/10 original retained bundles and their structured evidence binding passed |
| Follow-up: `npm run demo -- reproduced-mac` and `npm run verify:proof -- reproduced-mac` | 10/10 fresh bundles and binding passed; all three expected dispositions reproduced |
| Original and reproduced `proof/pin.json` | Byte-identical |
| Original corpus and retained proof git diff | No changes |

Image SHA-256: `42ca592a42e1d3fc9dff1ba2367687d492a4ff42dd6067c4e2aac2fd6f38e605`
State root: `sha256-007cee0decae9561630615846259051359854784c31eb1df9e40635957732208`

All checks concern the original fictional training material and document consistency exercise. They do not establish real-world truth, legal rights or authenticity. AI authorship and local test assistance remain disclosed; no independent human code review is claimed.
