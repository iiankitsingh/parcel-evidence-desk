// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { runDemo } from './demo.mjs';
import { CASES, extractRecord, reviewCase } from './review.mjs';

test('exact key and single marker are required',()=>{
  assert.equal(extractRecord('EVIDENCE_V1 {"recordKey":"other"}','target'),undefined);
  assert.equal(extractRecord('EVIDENCE_V1 {"recordKey":"target"}\nEVIDENCE_V1 {"recordKey":"target"}','target'),undefined);
  assert.deepEqual(extractRecord('EVIDENCE_V1 {"recordKey":"target"}','target'),{recordKey:'target'});
});
test('invalid date, future date and wrong source role never pass',()=>{
  const spec=CASES[1];
  const records={
    [spec.register]:{recordKey:spec.register,case:spec.id,kind:'registry-snapshot',sourceRole:'simulated-applicant',parcel:'X',edition:1,asOf:'2026-12-01',areaM2:1},
    [spec.plan]:{recordKey:spec.plan,case:spec.id,kind:'site-plan',sourceRole:'simulated-surveyor',parcel:'X',edition:1,asOf:'2026-12-32',areaM2:1},
    [spec.access]:{recordKey:spec.access,case:spec.id,kind:'access-note',sourceRole:'simulated-consultant',parcel:'X',edition:1,asOf:'2026-12-16',accessStatus:'documented-in-fixture'},
  };
  const result=reviewCase(spec,records);
  assert.equal(result.status,'STOP_AND_REQUEST_EVIDENCE');
  assert.deepEqual(result.flags.map(f=>f.code),['WRONG_RECORD_CONTEXT','STALE_OR_INVALID_DATE','STALE_OR_INVALID_DATE']);
});
test('full box → separate read-only MCP → export → verify → cite on all cases',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'property-review-test-'));
  try{
    const dir=path.join(root,'proof');
    const result=await runDemo(dir);
    assert.deepEqual(result.pin,JSON.parse(await readFile(new URL('./proof/pin.json',import.meta.url),'utf8'),(k,v)=>['license','source'].includes(k)?undefined:v));
    const statuses=result.review.map(c=>c.status);
    assert.deepEqual(statuses,['STOP_AND_REQUEST_EVIDENCE','INTERNAL_CHECKLIST_COMPLETE_NOT_VERIFIED','STOP_AND_REQUEST_EVIDENCE']);
    assert.deepEqual(result.review[0].flags.map(f=>f.code),[
      'STALE_OR_INVALID_DATE','PARCEL_MISMATCH','AREA_MISMATCH','ACCESS_NOT_DOCUMENTED','APPLICANT_ASSERTION_NOT_CORROBORATED'
    ]);
    assert.deepEqual(result.review[1].flags,[]);
    assert.deepEqual(result.review[2].flags.map(f=>f.code),['NOT_FOUND_IN_PINNED_PACK']);
    assert.equal(result.evidence.birch99note.hitCount,0);
    assert.equal(result.evidence.birch99note.match,'none');
    assert.equal(result.evidence.birch99note.record,undefined);
    assert.equal(Object.values(result.evidence).filter(x=>x.record).length,9);
    assert.equal(Object.keys(result.evidence).length,10);
    const negatives=JSON.parse(await readFile(path.join(dir,'negative-controls.json'),'utf8'));
    assert.notEqual(negatives.wrongBundlePin.exitCode,0);
    assert.equal(negatives.wrongBundlePin.citationProduced,false);
    assert.notEqual(negatives.changedImageByte.exitCode,0);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('retained proof rejects cross-case manifest evidence and altered structured review',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'property-binding-test-'));
  const verifier=fileURLToPath(new URL('./verify-proof.mjs',import.meta.url));
  const source=fileURLToPath(new URL('./proof/',import.meta.url));
  const run=dir=>spawnSync(process.execPath,[verifier,dir],{encoding:'utf8',timeout:60_000});
  try{
    const good=run(source);assert.equal(good.status,0,good.stderr);
    const copy=path.join(root,'proof');await cp(source,copy,{recursive:true});
    const manifestPath=path.join(copy,'review.json');
    const original=JSON.parse(await readFile(manifestPath,'utf8'));
    const receiptPath=path.join(copy,'cedar77register.receipt.json');
    const originalReceipt=await readFile(receiptPath);
    const wrongReceipt=JSON.parse(await readFile(path.join(copy,'maple88register.receipt.json'),'utf8'));
    wrongReceipt.receipt.query='cedar77register';
    await writeFile(receiptPath,JSON.stringify(wrongReceipt));
    const relabelled=run(copy);assert.notEqual(relabelled.status,0);assert.match(relabelled.stderr,/cedar77register: expected exact query plan/);
    await writeFile(receiptPath,originalReceipt);
    const wrongCase=structuredClone(original);
    wrongCase.evidence.cedar77register=wrongCase.evidence.maple88register;
    await writeFile(manifestPath,JSON.stringify(wrongCase));
    const wrong=run(copy);assert.notEqual(wrong.status,0);assert.match(wrong.stderr,/cedar77register: review evidence does not match verified receipt/);
    const wrongReview=structuredClone(original);
    wrongReview.review[0].status='INTERNAL_CHECKLIST_COMPLETE_NOT_VERIFIED';
    await writeFile(manifestPath,JSON.stringify(wrongReview));
    const changed=run(copy);assert.notEqual(changed.status,0);assert.match(changed.stderr,/saved structured review must match the verified evidence/);
  }finally{await rm(root,{recursive:true,force:true});}
});
