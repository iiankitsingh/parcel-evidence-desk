// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdir, mkdtemp, readFile, writeFile, copyFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES, extractRecord, reviewCase } from './review.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BIN = {
  box: path.join(ROOT,'node_modules/@knolo/box/bin/knolo-box.mjs'),
  cli: path.join(ROOT,'node_modules/@knolo/cli/bin/knolo.mjs'),
  mcp: path.join(ROOT,'node_modules/@knolo/mcp/bin/knolo-mcp.mjs'),
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async file => JSON.parse(await readFile(file,'utf8'));
const writeJson = (file, data) => writeFile(file, JSON.stringify(data,null,2)+'\n', { flag: 'wx' });
function localEnv(home) {
  // Avoid inheriting private agent configuration, credentials, or proxy settings.
  const keep = ['PATH','Path','SystemRoot','WINDIR','COMSPEC','TEMP','TMP','TMPDIR'];
  const env = Object.fromEntries(keep.filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  return { ...env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME:path.join(home,'config'), XDG_CACHE_HOME:path.join(home,'cache'), GROK_HOME:path.join(home,'.grok') };
}
function run(tool, args, home, expectFailure=false) {
  const r = spawnSync(process.execPath,[BIN[tool],...args],{cwd:ROOT,env:localEnv(home),encoding:'utf8',timeout:60_000,maxBuffer:8*1024*1024});
  if (r.error) throw r.error;
  if (expectFailure) assert.notEqual(r.status,0,`${tool} unexpectedly accepted invalid proof`);
  else assert.equal(r.status,0,`${tool} ${args[0]} failed: ${r.stderr}\n${r.stdout}`);
  return r;
}

function mcpSession(config, home) {
  const child=spawn(process.execPath,[BIN.mcp,'--config',config],{cwd:ROOT,env:localEnv(home),stdio:['pipe','pipe','pipe']});
  let next=0, stderr='', closed=false;
  const pending=new Map();
  const lines=createInterface({input:child.stdout});
  const failAll = error => {
    for (const x of pending.values()) { clearTimeout(x.timer); x.reject(error); }
    pending.clear();
  };
  child.stderr.on('data', chunk=>{stderr+=String(chunk);});
  child.stdin.on('error', failAll);
  child.on('error',failAll);
  const exited=new Promise(resolve=>child.once('close', (code)=>{closed=true;failAll(new Error(`MCP exited ${code}: ${stderr}`));resolve(code);}));
  lines.on('line',line=>{
    try {
      const message=JSON.parse(line);
      const item=pending.get(message.id);
      if (!item) return;
      clearTimeout(item.timer);
      pending.delete(message.id);
      if (message.error || message.result?.isError) item.reject(Error(JSON.stringify(message)));
      else item.resolve(message.result);
    } catch(error) { failAll(error); }
  });
  const send=(message)=>child.stdin.write(JSON.stringify(message)+'\n');
  const request=(method,params)=>{
    if (closed) throw Error('MCP server closed');
    const id=++next;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(Error(`MCP timed out: ${method}`));},30_000);
      pending.set(id,{resolve,reject,timer});
      send({jsonrpc:'2.0',id,method,params});
    });
  };
  return {
    request,
    async initialize(){
      const x=await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fictional-property-review',version:'1.0.0'}});
      assert.equal(x.protocolVersion,'2025-11-25');assert.equal(x.serverInfo.name,'knolo');
      send({jsonrpc:'2.0',method:'notifications/initialized'});
      const list=await request('tools/list',{});
      for(const name of ['knolo_search','knolo_get','knolo_verify','knolo_status']) assert.ok(list.tools.some(t=>t.name===name),name);
    },
    async call(name,args){ const x=await request('tools/call',{name,arguments:args});return x.structuredContent; },
    async close(){if (!closed) child.stdin.end(); const timer=setTimeout(()=>child.kill('SIGKILL'),2000); try{await exited;}finally{clearTimeout(timer);lines.close();}}
  };
}

async function getEvidence(session,key,stateRoot) {
  const found=await session.call('knolo_search',{query:key,imageIds:['skills']});
  assert.equal(found.receipts.length,1);
  const auditReceipt=found.receipts[0];
  assert.equal(auditReceipt.stateRoot,stateRoot);
  assert.match(auditReceipt.receiptId,/^qr_[a-f0-9]+$/);
  const matched=[];
  for (const hit of found.hits) {
    assert.equal(hit.stateRoot,stateRoot);
    const item=await session.call('knolo_get',{imageId:hit.imageId,objectId:hit.objectId,stateRoot:hit.stateRoot});
    assert.equal(item.objectId,hit.objectId);
    assert.equal(item.stateRoot,stateRoot);
    const record=extractRecord(item.content,key);
    if(record) {
      assert.ok(hit.excerpt.includes('EVIDENCE_V1 '+JSON.stringify(record)),'Record must appear in receipt query excerpt, not solely in get response');
      matched.push({ record, objectId:hit.objectId, source: item.content.split('\n')[0] });
    }
  }
  assert.ok(matched.length<=1,`Ambiguous exact record key ${key}`);
  return { key, receiptId:auditReceipt.receiptId, match:auditReceipt.match, hitCount:found.hits.length, ...(matched[0]??{}) };
}

export async function runDemo(outputDir) {
  // New output directory only: never overwrite a reviewer’s proof.
  await mkdir(outputDir);
  let session;
  const scratch=await mkdtemp(path.join(tmpdir(),'property-evidence-'));
  try {
    const publisher=path.join(scratch,'publisher');
    const receiver=path.join(scratch,'receiver');
    const auditor=path.join(scratch,'auditor');
    const managed=path.join(publisher,'managed');
    const auditDir=path.join(receiver,'audit');
    await Promise.all([mkdir(managed,{recursive:true}),mkdir(auditDir,{recursive:true}),mkdir(auditor)]);
    const config=path.join(publisher,'box.config.json');
    run('box',['init','--config',config,'--skills',path.join(ROOT,'corpus'),'--managed-skills',managed,'--agent','publisher'],publisher);
    run('box',['build','--config',config],publisher);
    const box=path.join(publisher,'.knolo/box');
    const pins=await json(path.join(box,'pins.json'));
    assert.deepEqual(Object.keys(pins.scopes),['skills']);
    const policy=await json(path.join(box,'policy.json'));
    assert.equal(policy.default,'deny');
    assert.ok(policy.rules.every(rule=>rule.principal==='box:reader'));
    const exported=path.join(scratch,'exported');
    const result=JSON.parse(run('box',['export','--config',config,'--out',exported,'--license','Apache-2.0'],publisher).stdout);
    assert.equal(result.ok,true);
    assert.deepEqual(result.findings,[]);
    assert.deepEqual(result.images.map(i=>i.scope),['skills']);
    const {sha256,stateRoot}=pins.scopes.skills;
    assert.equal(result.images[0].sha256,sha256);
    assert.equal(result.images[0].stateRoot,stateRoot);
    const image=path.join(outputDir,'skills.v5');
    const policyPath=path.join(outputDir,'policy.json');
    await copyFile(path.join(exported,'skills.v5'),image);
    await copyFile(path.join(box,'policy.json'),policyPath);
    assert.equal(sha(await readFile(image)),sha256);
    await writeJson(path.join(outputDir,'pin.json'),{sha256,stateRoot,license:'Apache-2.0',source:'original fictional training corpus'});
    const imageVerified=run('cli',['verify',image],auditor);
    const verified=JSON.parse(imageVerified.stdout);
    assert.equal(verified.verified,true);
    assert.equal(verified.stateRoot,stateRoot);
    await writeFile(path.join(outputDir,'image.verify.json'),imageVerified.stdout,{flag:'wx'});

    const receiverConfig=path.join(receiver,'knolo-mcp.json');
    run('cli',['mount','add','sha256:'+sha256,'--path',image,'--policy',policyPath,'--config',receiverConfig,'--id','skills','--agent','reviewer','--audit-dir',auditDir],receiver);
    const mounted=await json(receiverConfig);
    assert.equal(mounted.mounts.length,1);assert.equal(mounted.mounts[0].principal,'box:reader');
    session=mcpSession(receiverConfig,receiver);
    await session.initialize();
    const checked=await session.call('knolo_verify',{imageId:'skills'});
    assert.equal(checked.results[0].valid,true);assert.equal(checked.results[0].stateRoot,stateRoot);
    const keys=[...new Set(CASES.flatMap(spec=>Object.entries(spec).filter(([k])=>k!=='id').map(([,key])=>key)))];
    const evidence={};
    for (const key of keys) evidence[key]=await getEvidence(session,key,stateRoot);
    await session.close();session=undefined;
    // Export portable, caller-redacted query proofs. Search terms remain public fictional keys.
    for(const item of Object.values(evidence)){
      const key=item.key, bundle=path.join(outputDir,key+'.receipt.json');
      run('cli',['receipt','export',item.receiptId,'--config',receiverConfig,'--out',bundle,'--redact'],receiver);
      // The auditor has a new isolated home and uses just the copied image + portable bundle.
      const verify=run('cli',['receipt','verify',bundle,'--pack',image],auditor);
      const citation=run('cli',['receipt','cite',bundle,'--pack',image],auditor);
      const cite=JSON.parse(citation.stdout);
      assert.equal(cite.version,'knolo-verified-answer-v1');
      assert.equal(cite.bundleSha256,'sha256-'+sha(await readFile(bundle)));
      assert.equal(cite.pack.byteSha256,sha256);assert.equal(cite.pack.stateRoot,stateRoot);
      item.bundle=key+'.receipt.json'; item.verification=key+'.verify.json';item.citation=key+'.cite.json';
      await writeFile(path.join(outputDir,item.verification),verify.stdout,{flag:'wx'});
      await writeFile(path.join(outputDir,item.citation),citation.stdout,{flag:'wx'});
    }
    const lookedUp=Object.fromEntries(Object.entries(evidence).map(([k,v])=>[k,v.record]));

    // Verify deliberately invalid proof and image; no fake success citation is emitted.
    const good=path.join(outputDir,keys[0]+'.receipt.json');
    const corrupted=await json(good);
    corrupted.pack.byteSha256='0'.repeat(64);
    const tamperedBundle=path.join(scratch,'tampered.receipt.json');
    const deniedOutput=path.join(scratch,'should-not-exist.json');
    await writeJson(tamperedBundle,corrupted);
    const rejected=run('cli',['receipt','cite',tamperedBundle,'--pack',image,'--out',deniedOutput],auditor,true);
    assert.equal(rejected.stdout.trim(),'');
    assert.ok(!(await readdir(scratch)).includes('should-not-exist.json'));
    const tamperedImage=path.join(scratch,'tampered.v5');
    const bytes=await readFile(image);bytes[bytes.length-1]^=1;await writeFile(tamperedImage,bytes);
    const rejectedImage=run('cli',['receipt','verify',good,'--pack',tamperedImage],auditor,true);
    await writeJson(path.join(outputDir,'negative-controls.json'),{
      wrongBundlePin:{exitCode:rejected.status,citationProduced:false,error:rejected.stderr.trim().replaceAll(scratch,'<temporary-lab>')},
      changedImageByte:{exitCode:rejectedImage.status,error:rejectedImage.stderr.trim().replaceAll(scratch,'<temporary-lab>')},
    });
    const review=CASES.map(spec=>reviewCase(spec,lookedUp));
    await writeJson(path.join(outputDir,'review.json'),{
      disclaimer:'Fictional training material; receipt verification demonstrates provenance/integrity, not the truth, completeness or legal validity of any statement.',
      pin:{sha256,stateRoot},review,evidence,
    });
    const table=review.map(c=>`| ${c.case} | ${c.status} | ${c.flags.map(f=>f.code).join('; ')||'None in this training policy'} |`).join('\n');
    const report=[
      '# Synthetic property evidence review — verified receipt demo',
      '',
      'All cases, records, dates and parcels are fictional. This is a document consistency exercise, not real due diligence or a legal decision. A Knolo receipt covers query integrity and the pinned image, not the truth of the review or its conclusions.',
      '',
      `Pin SHA-256: \`${sha256}\`  `,
      `State root: \`${stateRoot}\``,
      '',
      '| Case | Internal disposition only | Flag codes |',
      '|:---|:---|:---|',table,'',
      ...review.flatMap(c=>[
        `## ${c.case}`,
        ...c.flags.map(f=>`- **${f.code}:** ${f.explanation} Evidence: ${f.sourceKeys.map(k=>`[${k}](${k}.receipt.json)`).join(', ')}.`),
        '- Queried records: '+c.recordKeys.map(k=>`[${k} bundle](${k}.receipt.json) ([verify](${k}.verify.json), [cite](${k}.cite.json))`).join('; ')+'.',
        '',c.limitation,'',
      ]),
      '**Negative controls:** both modified-bundle and modified-image checks returned nonzero. The former wrote no citation.',
      '', 'See [review.json](review.json) for detailed retrieved fictional records, [pin.json](pin.json) for the pin and [negative-controls.json](negative-controls.json) for results.',
    ].join('\n');
    await writeFile(path.join(outputDir,'REVIEW.md'),report+'\n',{flag:'wx'});
    return {pin:{sha256,stateRoot},review,evidence};
  } finally {
    if(session) await session.close();
    await rm(scratch,{recursive:true,force:true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const target=process.argv[2]?path.resolve(process.argv[2]):path.join(ROOT,'run-'+Date.now());
  const done=await runDemo(target);
  console.log(JSON.stringify({pin:done.pin,cases:done.review.map(x=>({case:x.case,status:x.status,flags:x.flags.map(f=>f.code)})),receipts:Object.keys(done.evidence).length},null,2));
  console.log('Proof directory:',target);
}
