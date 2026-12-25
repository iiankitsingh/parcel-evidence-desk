// SPDX-License-Identifier: Apache-2.0
// Independently verify the published proof using only its local image and receipts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openKnowledgeImageV5 } from '@knolo/core';
import { CASES, extractRecord, reviewCase } from './review.mjs';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const dir=path.resolve(process.argv[2]??path.join(ROOT,'proof'));
const readJson=async filename=>JSON.parse(await readFile(path.join(dir,filename),'utf8'));
const pin=await readJson('pin.json');
const imageBytes=await readFile(path.join(dir,'skills.v5'));
assert.equal(createHash('sha256').update(imageBytes).digest('hex'), pin.sha256);
const reader=openKnowledgeImageV5(imageBytes);
assert.equal(reader.stateRoot,pin.stateRoot);
const manifest=await readJson('review.json');
assert.deepEqual(manifest.pin,{sha256:pin.sha256,stateRoot:pin.stateRoot});
const expectedKeys=CASES.flatMap(spec=>Object.entries(spec).filter(([k])=>k!=='id').map(([,key])=>key)).sort();
assert.deepEqual(Object.keys(manifest.evidence).sort(),expectedKeys,'Review evidence keys must exactly match the training cases');
const lookedUp={};
const home=await mkdtemp(path.join(tmpdir(),'property-replay-'));
try {
  const keys=['PATH','Path','SystemRoot','WINDIR','COMSPEC','TEMP','TMP','TMPDIR'];
  const env={...Object.fromEntries(keys.filter(k=>process.env[k]).map(k=>[k,process.env[k]])),HOME:home,USERPROFILE:home,GROK_HOME:path.join(home,'.grok')};
  const cli=path.join(ROOT,'node_modules/@knolo/cli/bin/knolo.mjs');
  function run(args){
    const r=spawnSync(process.execPath,[cli,...args],{cwd:ROOT,env,encoding:'utf8',timeout:30_000});
    if(r.error)throw r.error;
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  }
  const image=path.join(dir,'skills.v5');
  const verified=run(['verify',image]);
  assert.equal(verified.verified,true);
  assert.equal(verified.stateRoot,pin.stateRoot);
  const files=(await readdir(dir)).filter(f=>f.endsWith('.receipt.json')).sort();
  assert.deepEqual(files,expectedKeys.map(key=>key+'.receipt.json'),'Receipt filenames must exactly match the training cases');
  for(const file of files){
    const key=file.slice(0,-'.receipt.json'.length);
    const receipt=await readJson(file);
    assert.equal(receipt.receipt.query,key);
    assert.deepEqual(receipt.receipt.queryResult.plan.textQuery?.terms,[{text:key,phrase:false}],key+': expected exact query plan');
    assert.equal(receipt.redacted.caller,true);
    assert.equal(Object.hasOwn(receipt.receipt,'caller'),false);
    const verify=run(['receipt','verify',path.join(dir,file),'--pack',image]);
    const cite=run(['receipt','cite',path.join(dir,file),'--pack',image]);
    assert.equal(verify.ok,true);
    assert.equal(verify.stateRoot,pin.stateRoot);
    assert.deepEqual(verify,await readJson(key+'.verify.json'));
    assert.deepEqual(cite,await readJson(key+'.cite.json'));
    assert.equal(cite.bundleSha256,'sha256-'+createHash('sha256').update(await readFile(path.join(dir,file))).digest('hex'));
    // Only use record bytes from the ranges returned by the now-verified query.
    const query=receipt.receipt;
    const matches=[];
    for(const span of query.returned){
      const obj=reader.getObject(span.objectId);
      assert.equal(obj?.kind,'chunk',key+': expected authorized chunk');
      const snippet=new TextDecoder('utf-8',{fatal:true}).decode(obj.bytes.subarray(span.start,span.end));
      const record=extractRecord(snippet,key);
      if(record) matches.push({record,objectId:span.objectId,source:snippet.split('\n')[0]});
    }
    assert.ok(matches.length<=1,key+': ambiguous evidence record');
    assert.equal(matches.length,query.match==='none'?0:1,key+': expected exact record in authorized returned range');
    const expectedEvidence={key,receiptId:query.receiptId,match:query.match,hitCount:query.hitCount,...(matches[0]??{}),bundle:file,verification:key+'.verify.json',citation:key+'.cite.json'};
    assert.deepEqual(manifest.evidence[key],expectedEvidence,key+': review evidence does not match verified receipt and pinned object');
    lookedUp[key]=matches[0]?.record;
    console.log(key+': verified and cited ('+receipt.receipt.match+')');
  }
  assert.deepEqual(manifest.review,CASES.map(spec=>reviewCase(spec,lookedUp)),'The saved structured review must match the verified evidence');
  console.log('All '+files.length+' retained query bundles and the structured review evidence binding passed; integrity is not real-world truth.');
} finally { await rm(home,{recursive:true,force:true}); }
