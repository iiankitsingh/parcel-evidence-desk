// SPDX-License-Identifier: Apache-2.0
// Independently verify the published proof using only its local image and receipts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const dir=path.resolve(process.argv[2]??path.join(ROOT,'proof'));
const readJson=async filename=>JSON.parse(await readFile(path.join(dir,filename),'utf8'));
const pin=await readJson('pin.json');
assert.equal(createHash('sha256').update(await readFile(path.join(dir,'skills.v5'))).digest('hex'), pin.sha256);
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
  assert.equal(files.length,10);
  for(const file of files){
    const key=file.slice(0,-'.receipt.json'.length);
    const receipt=await readJson(file);
    assert.equal(receipt.receipt.query,key);
    assert.equal(receipt.redacted.caller,true);
    assert.equal(Object.hasOwn(receipt.receipt,'caller'),false);
    const verify=run(['receipt','verify',path.join(dir,file),'--pack',image]);
    const cite=run(['receipt','cite',path.join(dir,file),'--pack',image]);
    assert.equal(verify.ok,true);
    assert.equal(verify.stateRoot,pin.stateRoot);
    assert.deepEqual(verify,await readJson(key+'.verify.json'));
    assert.deepEqual(cite,await readJson(key+'.cite.json'));
    assert.equal(cite.bundleSha256,'sha256-'+createHash('sha256').update(await readFile(path.join(dir,file))).digest('hex'));
    console.log(key+': verified and cited ('+receipt.receipt.match+')');
  }
  console.log('All '+files.length+' retained query bundles passed; this certifies integrity, not the truth of any review.');
} finally { await rm(home,{recursive:true,force:true}); }
