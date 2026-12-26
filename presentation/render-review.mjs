// SPDX-License-Identifier: Apache-2.0
// Presentation only. Does not verify, recompute, or interpret the saved evidence.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const text = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const requireObject = (value, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(label + ' must be an object');
  return value;
};
const requireString = (value, label) => {
  if (typeof value !== 'string' || !value) throw Error(label + ' must be a nonempty string');
  return value;
};
const requireList = (value, label) => {
  if (!Array.isArray(value)) throw Error(label + ' must be an array');
  return value;
};
const term = (label, value) => '<dt>' + text(label) + '</dt><dd><code>' + text(value) + '</code></dd>';

function validateShape(saved) {
  requireObject(saved, 'Review');
  requireString(saved.disclaimer, 'Review disclaimer');
  requireObject(saved.pin, 'Pin');
  requireString(saved.pin.sha256, 'Pin SHA-256');
  requireString(saved.pin.stateRoot, 'Pin state root');
  requireList(saved.review, 'Review cases');
  requireObject(saved.evidence, 'Evidence');
  const ids = new Set();
  for (const c of saved.review) {
    requireObject(c, 'Case');
    requireString(c.case, 'Case identifier');
    if (ids.has(c.case)) throw Error('Duplicate case identifier');
    ids.add(c.case);
    for (const field of ['reviewDate', 'status', 'limitation']) requireString(c[field], 'Case ' + field);
    requireList(c.recordKeys, 'Case record keys');
    if (new Set(c.recordKeys).size !== c.recordKeys.length) throw Error('Duplicate record reference');
    for (const key of c.recordKeys) {
      requireString(key, 'Record key');
      if (!Object.hasOwn(saved.evidence, key)) throw Error('Referenced evidence is not present in saved JSON');
    }
    for (const flag of requireList(c.flags, 'Case flags')) {
      requireObject(flag, 'Flag');
      requireString(flag.code, 'Flag code');
      requireString(flag.explanation, 'Flag explanation');
      requireList(flag.sourceKeys, 'Flag source keys');
      for (const key of flag.sourceKeys) {
        if (!c.recordKeys.includes(key)) throw Error('Flag references a key outside its saved case list');
      }
    }
  }
  for (const [key, e] of Object.entries(saved.evidence)) {
    requireObject(e, 'Evidence entry');
    for (const field of ['key', 'receiptId', 'match', 'bundle', 'verification', 'citation']) {
      requireString(e[field], 'Evidence ' + field);
    }
    if (key !== e.key) throw Error('Evidence key does not match its saved entry');
    if (!Number.isSafeInteger(e.hitCount) || e.hitCount < 0) throw Error('Invalid saved hit count');
    if (e.record !== undefined && e.record !== null) requireObject(e.record, 'Saved record');
  }
}

// The only generated links are internal document anchors, never arbitrary paths.
// File references from the saved JSON are rendered as plain text, not loaded.
export function renderReview(saved) {
  validateShape(saved);
  const caseIds = new Map(saved.review.map((c, i) => [c.case, 'case-' + (i + 1)]));
  const evidenceIds = new Map(Object.keys(saved.evidence).map((key, i) => [key, 'record-' + (i + 1)]));
  const evidenceLink = key => '<a href="#' + evidenceIds.get(key) + '">' + text(key) + '</a>';
  const summaryRows = saved.review.map(c =>
    '<tr><th scope="row"><a href="#' + caseIds.get(c.case) + '">' + text(c.case) +
    '</a></th><td>' + text(c.reviewDate) + '</td><td>' + text(c.status) +
    '</td><td>' + c.flags.length + '</td><td>' + c.recordKeys.length + '</td></tr>').join('\n');
  const caseSections = saved.review.map(c => {
    const flags = c.flags.length
      ? '<ul>' + c.flags.map(flag => '<li><strong><code>' + text(flag.code) + '</code></strong>: ' +
        text(flag.explanation) + '<br>Saved source keys: ' + flag.sourceKeys.map(evidenceLink).join(', ') + '</li>').join('') + '</ul>'
      : '<p>No flags in this saved internal training checklist. This is not external verification.</p>';
    return '<section aria-labelledby="' + caseIds.get(c.case) + '"><h2 id="' + caseIds.get(c.case) + '">' +
      text(c.case) + '</h2><dl>' + term('Saved review date', c.reviewDate) +
      term('Internal disposition (as recorded)', c.status) + '</dl><h3>Saved flag explanations</h3>' + flags +
      '<h3>Queried record keys</h3><ul>' + c.recordKeys.map(key => '<li>' + evidenceLink(key) + '</li>').join('') +
      '</ul><p class="notice">' + text(c.limitation) + '</p></section>';
  }).join('\n');
  const evidenceSections = Object.entries(saved.evidence).map(([key, e]) => {
    const fields = [
      ['Saved key', e.key], ['Saved receipt ID', e.receiptId],
      ['Match (as recorded)', e.match], ['Hit count (as recorded)', e.hitCount],
      ...(e.objectId === undefined ? [] : [['Saved object ID', e.objectId]]),
      ...(e.source === undefined ? [] : [['Saved source label', e.source]]),
      ['Receipt filename', e.bundle], ['Verification filename', e.verification], ['Citation filename', e.citation],
    ];
    const record = e.record === undefined || e.record === null
      ? '<p>No record object is present in this saved entry. This does not establish absence outside the searched pack.</p>'
      : '<pre>' + text(JSON.stringify(e.record, null, 2)) + '</pre>';
    return '<section class="evidence" aria-labelledby="' + evidenceIds.get(key) + '"><h3 id="' + evidenceIds.get(key) +
      '">' + text(key) + '</h3><dl>' + fields.map(([k,v]) => term(k,v)).join('') + '</dl>' +
      '<h4>Record object (as recorded)</h4>' + record + '</section>';
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Parcel Evidence Desk — fictional training review</title>
<style>
:root { color-scheme: light; font-family: system-ui, sans-serif; color: #182330; background: #fff; }
body { max-width: 75rem; margin: auto; padding: 1.25rem; line-height: 1.55; }
a { color: #005b91; text-decoration: underline; overflow-wrap: anywhere; } a:focus-visible { outline: 3px solid #005b91; outline-offset: 3px; }
.notice { padding: .9rem 1rem; background: #fff3d8; color: #3d2b10; border-left: .35rem solid #8a5200; }
section { margin: 1.5rem 0; } .evidence { border: 1px solid #cad1da; padding: 1rem; }
dl { display: grid; grid-template-columns: minmax(10rem, 1fr) minmax(0, 2fr); gap: .35rem 1rem; }
dt { font-weight: 650; } dd { margin: 0; overflow-wrap: anywhere; }
code, pre { overflow-wrap: anywhere; } pre { white-space: pre-wrap; background: #f3f5f7; color: #182330; padding: 1rem; }
.table-wrap { overflow-x: auto; } table { border-collapse: collapse; width: 100%; } caption { text-align: left; font-weight: 650; margin-bottom: .5rem; }
th, td { text-align: left; vertical-align: top; border-bottom: 1px solid #c5cdd6; padding: .65rem; overflow-wrap: anywhere; }
thead { background: #edf1f5; } ul li { margin-bottom: .5rem; }
@media (max-width: 36rem) { dl { display: block; } dd { margin-bottom: .65rem; } body { padding: .8rem; } }
@media print { body { padding: 0; max-width: none; } h2, h3, h4 { break-after: avoid; } pre, tr { break-inside: avoid; } a { color: #182330; } }
</style></head>
<body><a href="#main">Skip to review</a><header><h1>Parcel Evidence Desk — fictional training review</h1>
<p class="notice"><strong>Presentation of saved fictional JSON only.</strong> ${text(saved.disclaimer)} This HTML does not verify receipts, recompute dispositions, establish title, or provide legal or investment advice.</p>
<p>The displayed values and filenames are copied from saved JSON. No receipts, record files, or network resources are loaded by this renderer.</p></header>
<main id="main"><section aria-labelledby="summary"><h2 id="summary">Saved review summary</h2>
<dl>${term('Saved pin SHA-256', saved.pin.sha256)}${term('Saved state root', saved.pin.stateRoot)}</dl>
<div class="table-wrap"><table><caption>Internal training dispositions (as recorded)</caption>
<thead><tr><th scope="col">Case</th><th scope="col">Review date</th><th scope="col">Disposition</th><th scope="col">Flags</th><th scope="col">Queried keys</th></tr></thead>
<tbody>${summaryRows}</tbody></table></div></section>
${caseSections}
<section aria-labelledby="evidence"><h2 id="evidence">Saved receipt metadata and fictional records</h2>
<p>These are unverified display values, not a fresh receipt audit. Filenames are shown as text for handoff to an authorized reviewer.</p>
${evidenceSections}</section>
</main><footer><p>Fictional training demonstration. Use the original verifier independently for integrity checks; a receipt does not establish the truth or legal validity of a record.</p></footer>
</body></html>
`;
}

async function main(args) {
  if (args.length > 1 || args[0] === '--help') {
    process.stderr.write('Usage: node presentation/render-review.mjs [path/to/review.json] > REVIEW.html\n');
    return args.length > 1 ? 1 : 0;
  }
  const source = args[0] || 'proof/review.json';
  try {
    const saved = JSON.parse(await readFile(source, 'utf8'));
    process.stdout.write(renderReview(saved));
    return 0;
  } catch (error) {
    process.stderr.write('Could not render saved review: ' + error.message + '\n');
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
