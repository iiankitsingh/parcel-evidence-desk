# Synthetic property evidence review — verified receipt demo

All cases, records, dates and parcels are fictional. This is a document consistency exercise, not real due diligence or a legal decision. A Knolo receipt covers query integrity and the pinned image, not the truth of the review or its conclusions.

Pin SHA-256: `42ca592a42e1d3fc9dff1ba2367687d492a4ff42dd6067c4e2aac2fd6f38e605`  
State root: `sha256-007cee0decae9561630615846259051359854784c31eb1df9e40635957732208`

| Case | Internal disposition only | Flag codes |
|:---|:---|:---|
| CEDAR77 | STOP_AND_REQUEST_EVIDENCE | STALE_OR_INVALID_DATE; PARCEL_MISMATCH; AREA_MISMATCH; ACCESS_NOT_DOCUMENTED; APPLICANT_ASSERTION_NOT_CORROBORATED |
| MAPLE88 | INTERNAL_CHECKLIST_COMPLETE_NOT_VERIFIED | None in this training policy |
| BIRCH99 | STOP_AND_REQUEST_EVIDENCE | NOT_FOUND_IN_PINNED_PACK |

## CEDAR77
- **STALE_OR_INVALID_DATE:** Record is outside the fictional 90-day review window or has an invalid/future date. Evidence: [cedar77plan](cedar77plan.receipt.json).
- **PARCEL_MISMATCH:** Plan and registry snapshot identify different fictional parcels. Evidence: [cedar77register](cedar77register.receipt.json), [cedar77plan](cedar77plan.receipt.json).
- **AREA_MISMATCH:** Plan and registry snapshot have different labelled areas; this is a cross-check, not a cadastral survey. Evidence: [cedar77register](cedar77register.receipt.json), [cedar77plan](cedar77plan.receipt.json).
- **ACCESS_NOT_DOCUMENTED:** Training access note does not support the matching parcel as documented. Evidence: [cedar77note](cedar77note.receipt.json), [cedar77register](cedar77register.receipt.json).
- **APPLICANT_ASSERTION_NOT_CORROBORATED:** A newer applicant summary does not resolve missing or conflicting records. Evidence: [cedar77memo](cedar77memo.receipt.json), [cedar77register](cedar77register.receipt.json).
- Queried records: [cedar77register bundle](cedar77register.receipt.json) ([verify](cedar77register.verify.json), [cite](cedar77register.cite.json)); [cedar77plan bundle](cedar77plan.receipt.json) ([verify](cedar77plan.verify.json), [cite](cedar77plan.cite.json)); [cedar77note bundle](cedar77note.receipt.json) ([verify](cedar77note.verify.json), [cite](cedar77note.cite.json)); [cedar77memo bundle](cedar77memo.receipt.json) ([verify](cedar77memo.verify.json), [cite](cedar77memo.cite.json)).

Internal training check only. No claim about authenticity, title, ownership, permission, access rights, boundaries, value, or investment suitability.

## MAPLE88
- Queried records: [maple88register bundle](maple88register.receipt.json) ([verify](maple88register.verify.json), [cite](maple88register.cite.json)); [maple88plan bundle](maple88plan.receipt.json) ([verify](maple88plan.verify.json), [cite](maple88plan.cite.json)); [maple88note bundle](maple88note.receipt.json) ([verify](maple88note.verify.json), [cite](maple88note.cite.json)).

Internal training check only. No claim about authenticity, title, ownership, permission, access rights, boundaries, value, or investment suitability.

## BIRCH99
- **NOT_FOUND_IN_PINNED_PACK:** No record was retrieved by the exact requested key in this pack; absence outside this pack is not established. Evidence: [birch99note](birch99note.receipt.json).
- Queried records: [birch99register bundle](birch99register.receipt.json) ([verify](birch99register.verify.json), [cite](birch99register.cite.json)); [birch99plan bundle](birch99plan.receipt.json) ([verify](birch99plan.verify.json), [cite](birch99plan.cite.json)); [birch99note bundle](birch99note.receipt.json) ([verify](birch99note.verify.json), [cite](birch99note.cite.json)).

Internal training check only. No claim about authenticity, title, ownership, permission, access rights, boundaries, value, or investment suitability.

**Negative controls:** both modified-bundle and modified-image checks returned nonzero. The former wrote no citation.

See [review.json](review.json) for detailed retrieved fictional records, [pin.json](pin.json) for the pin and [negative-controls.json](negative-controls.json) for results.
