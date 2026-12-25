// SPDX-License-Identifier: Apache-2.0
// A deliberately narrow review policy for fictional training records.
export const CASES = [
  { id: 'CEDAR77', register: 'cedar77register', plan: 'cedar77plan', access: 'cedar77note', memo: 'cedar77memo' },
  { id: 'MAPLE88', register: 'maple88register', plan: 'maple88plan', access: 'maple88note' },
  { id: 'BIRCH99', register: 'birch99register', plan: 'birch99plan', access: 'birch99note' },
];
export const REVIEW_DATE = '2026-12-15';
const roles = {
  register: ['registry-snapshot', 'simulated-record-office'],
  plan: ['site-plan', 'simulated-surveyor'],
  access: ['access-note', 'simulated-consultant'],
  memo: ['marketing-summary', 'simulated-applicant'],
};

export function extractRecord(content, key) {
  const matches = [...content.matchAll(/^EVIDENCE_V1 (\{.*\})$/gm)];
  if (matches.length !== 1) return undefined;
  const record = JSON.parse(matches[0][1]);
  if (record.recordKey !== key) return undefined;
  return record;
}

function dateMillis(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const parsed = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0,10) === value ? parsed : NaN;
}

export function reviewCase(spec, lookedUp, reviewDate = REVIEW_DATE) {
  const reference = dateMillis(reviewDate);
  if (!Number.isFinite(reference)) throw Error('Invalid training review date');
  const flags = [];
  const usable = {};
  const flag = (code, sourceKeys, explanation) => flags.push({ code, sourceKeys, explanation });
  for (const role of ['register', 'plan', 'access', 'memo']) {
    const key = spec[role];
    if (!key) continue;
    const record = lookedUp[key];
    if (!record) {
      flag('NOT_FOUND_IN_PINNED_PACK', [key], 'No record was retrieved by the exact requested key in this pack; absence outside this pack is not established.');
      continue;
    }
    const [kind, sourceRole] = roles[role];
    if (record.case !== spec.id || record.recordKey !== key || record.kind !== kind || record.sourceRole !== sourceRole ||
        typeof record.parcel !== 'string' || !record.parcel ||
        !Number.isSafeInteger(record.edition) || record.edition <= 0 ||
        (['register','plan','memo'].includes(role) && (!Number.isSafeInteger(record.areaM2) || record.areaM2 <= 0))) {
      flag('WRONG_RECORD_CONTEXT', [key], 'The record does not meet the fictional review schema or expected case/source role.');
      continue;
    }
    usable[role] = record;
    const asOf = dateMillis(record.asOf);
    const age = (reference - asOf) / 86400000;
    // This 90-day limit is a deliberately invented internal training rule, not law.
    if (!Number.isFinite(age) || age < 0 || age > 90) {
      flag('STALE_OR_INVALID_DATE', [key], 'Record is outside the fictional 90-day review window or has an invalid/future date.');
    }
  }
  const { register, plan, access, memo } = usable;
  if (register && plan) {
    if (register.parcel !== plan.parcel) {
      flag('PARCEL_MISMATCH', [register.recordKey, plan.recordKey], 'Plan and registry snapshot identify different fictional parcels.');
    }
    if (register.areaM2 !== plan.areaM2) {
      flag('AREA_MISMATCH', [register.recordKey, plan.recordKey], 'Plan and registry snapshot have different labelled areas; this is a cross-check, not a cadastral survey.');
    }
  }
  if (access && (access.accessStatus !== 'documented-in-fixture' || (register && access.parcel !== register.parcel))) {
    flag('ACCESS_NOT_DOCUMENTED', [access.recordKey, ...(register ? [register.recordKey] : [])], 'Training access note does not support the matching parcel as documented.');
  }
  if (memo?.claimedReady && (flags.length || (register && memo.areaM2 !== register.areaM2))) {
    flag('APPLICANT_ASSERTION_NOT_CORROBORATED', [memo.recordKey, ...(register ? [register.recordKey] : [])], 'A newer applicant summary does not resolve missing or conflicting records.');
  }
  return {
    case: spec.id,
    reviewDate,
    status: flags.length ? 'STOP_AND_REQUEST_EVIDENCE' : 'INTERNAL_CHECKLIST_COMPLETE_NOT_VERIFIED',
    flags,
    recordKeys: Object.values(spec).filter(v => v !== spec.id),
    limitation: 'Internal training check only. No claim about authenticity, title, ownership, permission, access rights, boundaries, value, or investment suitability.',
  };
}
