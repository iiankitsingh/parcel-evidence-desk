// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { renderReview } from './render-review.mjs';

const saved = JSON.parse(readFileSync(new URL('../proof/review.json', import.meta.url), 'utf8'));
const root = new URL('../', import.meta.url);
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

test('rendered output preserves every case, flag and source record', () => {
  const before = JSON.stringify(saved);
  const html = renderReview(saved);
  assert.equal(JSON.stringify(saved), before);
  assert.equal(renderReview(saved), html);
  for (const c of saved.review) {
    assert.ok(html.includes(escape(c.case)));
    assert.ok(html.includes(escape(c.reviewDate)));
    assert.ok(html.includes(escape(c.status)));
    assert.ok(html.includes(escape(c.limitation)));
    for (const f of c.flags) {
      assert.ok(html.includes(escape(f.code)));
      assert.ok(html.includes(escape(f.explanation)));
      for (const k of f.sourceKeys) assert.ok(html.includes(escape(k)));
    }
  }
  for (const e of Object.values(saved.evidence)) {
    for (const field of ['key','receiptId','match','hitCount','bundle','verification','citation','objectId','source']) {
      if (e[field] !== undefined) assert.ok(html.includes(escape(e[field])));
    }
    if (e.record) assert.ok(html.includes(escape(JSON.stringify(e.record,null,2))));
  }
  assert.ok(html.includes(escape(saved.pin.sha256)));
  assert.ok(html.includes(escape(saved.pin.stateRoot)));
  assert.ok(html.includes(escape(saved.disclaimer)));
});

test('fictional limits and zero-hit versus checklist complete are distinct', () => {
  const html = renderReview(saved);
  assert.match(html,/Presentation of saved fictional JSON only/);
  assert.match(html,/does not verify receipts, recompute dispositions/);
  assert.match(html,/No record object is present in this saved entry/);
  assert.match(html,/does not establish absence outside the searched pack/);
  assert.match(html,/INTERNAL_CHECKLIST_COMPLETE_NOT_VERIFIED/);
  assert.match(html,/No flags in this saved internal training checklist/);
  assert.match(html,/NOT_FOUND_IN_PINNED_PACK/);
});

test('document anchors, headings, table scopes and no external assets', () => {
  const html = renderReview(saved);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  const refs = [...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(refs.every(ref=>ref.startsWith('#') && ids.includes(ref.slice(1))));
  assert.match(html,/<html lang="en">/);
  assert.match(html,/<caption>Internal training dispositions/);
  assert.match(html,/<th scope="col">Case/);
  assert.match(html,/<th scope="row">/);
  assert.doesNotMatch(html,/<script\b|<iframe\b|<link\b|<img\b|\ssrc=/i);
});

test('special punctuation stays literal text; saved content untouched', () => {
  const data = structuredClone(saved);
  data.review[0].flags[0].explanation = 'A & B said "<fictional>"';
  const html = renderReview(data);
  assert.match(html,/A &amp; B said &quot;&lt;fictional&gt;&quot;/);
  assert.equal(data.review[0].flags[0].explanation,'A & B said "<fictional>"');
});

test('incomplete saved shape is rejected without claiming verification', () => {
  const data = structuredClone(saved);
  delete data.evidence[data.review[0].recordKeys[0]];
  assert.throws(()=>renderReview(data),/Referenced evidence is not present/);
  const bad = structuredClone(saved);
  bad.review[0].flags[0].sourceKeys = ['unlisted'];
  assert.throws(()=>renderReview(bad),/outside its saved case list/);
});

test('CLI renders exact document and rejects malformed JSON with no partial output', () => {
  const cli = (...args) => spawnSync(process.execPath,['presentation/render-review.mjs',...args],{cwd:root,encoding:'utf8'});
  const valid = cli('proof/review.json');
  assert.equal(valid.status,0); assert.equal(valid.stderr,'');
  assert.equal(valid.stdout,renderReview(saved));
  const defaultInput = cli();
  assert.equal(defaultInput.status,0); assert.equal(defaultInput.stdout,valid.stdout);
  const dir = mkdtempSync(join(tmpdir(),'parcel-render-test-'));
  try {
    const filename = join(dir,'bad.json');
    writeFileSync(filename,'{');
    const bad=cli(filename);
    assert.equal(bad.status,1); assert.equal(bad.stdout,'');
    assert.match(bad.stderr,/Could not render saved review/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
