'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const M=require('./engine.js'),A=M.amount,D=M.display,LS=require('./local-store.js');
class LocalStorage{constructor(seed){this.map=new Map(Object.entries(seed||{}));}getItem(k){return this.map.has(k)?this.map.get(k):null;}setItem(k,v){this.map.set(k,String(v));}removeItem(k){this.map.delete(k);}}
class MockFileReader{readAsText(file){this.result=file.content;if(typeof this.onload==='function')this.onload();}}
function harness(storage){
 const html=fs.readFileSync(path.join(__dirname,'START-RUNWAYGUARD.html'),'utf8');
 storage=storage||new LocalStorage();
 class El{constructor(id){this.id=id;this.textContent='';this.value='';this.className='';this.style={};this.children=[];this.hidden=false;this.disabled=false;this.listeners={};this.files=[];}
  replaceChildren(...ch){this.children=ch;}append(...ch){this.children.push(...ch);}addEventListener(n,cb){this.listeners[n]=cb;}setAttribute(k,v){this[k]=String(v);}click(){}}
 const map=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new El(m[1])]));
 const downloads=[];
 const document={getElementById(id){if(!map.has(id))throw new Error('Missing element '+id);return map.get(id);},createElement(tag){return new El(tag);}};
 const context=vm.createContext({document,console,Intl,Blob,FileReader:MockFileReader,localStorage:storage,URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:local';},revokeObjectURL:()=>{}},setTimeout:()=>0});
 for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],context);
 const by=id=>map.get(id),click=id=>{if(!by(id).disabled)by(id).onclick();};
 return {by,click,html,storage,downloads,page:()=>context.RunwayGuardLocalPage};
}
function enterOwnBill(h){
 h.by('operatorName').value='Server hosting';h.by('operatorAmount').value='75';h.by('operatorDue').value='2027-02-01';h.by('operatorFloor').value='10';
 h.by('proposed').value='100';h.by('proposed').listeners.input();h.click('addOperatorBill');
}
function ledgerDom(h){
 return JSON.stringify({cash:h.by('cash').textContent,owed:h.by('owed').textContent,safe:h.by('safe').textContent,floor:h.by('floor').textContent,vault:h.by('vault').textContent,rev:h.by('rev').textContent,verdict:h.by('verdict').textContent,reason:h.by('reason').textContent,rows:h.by('commitmentRows').children.map(r=>r.children.map(x=>x.textContent).join('|'))});
}

test('local-store SHA-256 matches Node crypto and ledger encoding round-trips',()=>{
 for(const s of ['','abc','RunwayGuard café € 100'])assert.equal(LS.sha256Hex(s),crypto.createHash('sha256').update(s,'utf8').digest('hex'));
 const s=M.reserveFloor(M.addBill(M.initial(),'own','Server hosting',A(75),'2027-02-01').state,A(10)).state;
 const enc=LS.encodeState(s),dec=LS.decodeState(enc,M);
 assert.equal(dec.ok,true);assert.equal(enc.reserve,'10');assert.equal(enc.revision,2);assert.equal(D(dec.state.reserve),'10');assert.equal(M.stateKey(dec.state),M.stateKey(s));
});
test('persistence: bill, reserve floor, revision and last decision survive reload and browser restart',()=>{
 const storage=new LocalStorage();const h=harness(storage);enterOwnBill(h);
 assert.equal(h.by('cash').textContent,'1000');assert.equal(h.by('owed').textContent,'975');assert.equal(h.by('floor').textContent,'10');assert.equal(h.by('safe').textContent,'15');assert.equal(h.by('rev').textContent,'2');
 assert.equal(h.by('verdict').textContent,'BLOCKED');assert.match(h.by('reason').textContent,/Shortfall: 85/);assert.equal(h.by('apply').disabled,true);
 assert.equal(h.by('localMessage').textContent.includes('Saved locally')||h.by('localStatus').textContent.includes('Saved locally'),true);
 const beforeDom=ledgerDom(h),beforeLedger=JSON.stringify(h.page().getLedger()),beforeDecision=JSON.stringify(h.page().getLastDecision());
 assert.ok(storage.getItem(LS.STATE_KEY));assert.ok(storage.getItem(LS.BACKUP_KEY));
 const h2=harness(storage);
 assert.equal(ledgerDom(h2),beforeDom);assert.equal(JSON.stringify(h2.page().getLedger()),beforeLedger);assert.equal(JSON.stringify(h2.page().getLastDecision()),beforeDecision);
 assert.match(h2.by('localMessage').textContent,/Restored local ledger/);assert.match(h2.by('localStatus').textContent,/Restored saved local ledger/);
 assert.equal(h2.by('apply').disabled,true);assert.equal(h2.by('commitmentRows').children.length,3);assert.match(h2.by('commitmentRows').children[2].children.map(x=>x.textContent).join('|'),/Server hosting\|2027-02-01\|75 test XLM/);
});
test('safe decision survives reload and applies only to matching restored ledger',()=>{
 const storage=new LocalStorage();const h=harness(storage);h.click('safeTest');
 assert.equal(h.by('verdict').textContent,'SAFE TO ALLOCATE');assert.equal(h.by('apply').disabled,false);
 const h2=harness(storage);assert.equal(h2.by('verdict').textContent,'SAFE TO ALLOCATE');assert.equal(h2.by('apply').disabled,false);
 h2.click('apply');assert.equal(h2.by('verdict').textContent,'ALLOCATED IN SANDBOX');assert.equal(h2.by('cash').textContent,'900');assert.equal(h2.by('vault').textContent,'100');
 const h3=harness(storage);assert.equal(h3.by('cash').textContent,'900');assert.equal(h3.by('vault').textContent,'100');assert.equal(h3.by('verdict').textContent,'ALLOCATED IN SANDBOX');assert.equal(h3.by('apply').disabled,true);
});
test('corrupt main saved state restores last valid backup and repairs main on reload',()=>{
 const storage=new LocalStorage();const h=harness(storage);enterOwnBill(h);h.by('proposed').value='50';h.by('proposed').listeners.input();
 storage.setItem(LS.STATE_KEY,'{broken');
 const h2=harness(storage);assert.match(h2.by('localMessage').textContent,/Recovered last valid local backup/);assert.equal(h2.by('owed').textContent,'975');assert.equal(h2.by('floor').textContent,'10');assert.equal(h2.by('rev').textContent,'2');assert.equal(h2.by('verdict').textContent,'BLOCKED');
 assert.equal(h2.page().getRecovery().map(r=>r.kind)[0],'backup_restore');assert.equal(JSON.parse(storage.getItem(LS.STATE_KEY)).schema,LS.STATE_SCHEMA);
 const h3=harness(storage);assert.match(h3.by('localMessage').textContent,/Restored local ledger/);assert.equal(h3.by('owed').textContent,'975');assert.equal(JSON.parse(storage.getItem(LS.STATE_KEY)).recoveries.some(r=>r.kind==='backup_restore'),true);
});
test('evidence export contains ledger, inputs, calculation, verdict, reason, timestamp, revision and hashes',async()=>{
 const h=harness();enterOwnBill(h);h.click('exportLocal');assert.equal(h.downloads.length,1);
 const pack=JSON.parse(await h.downloads[0].text());
 assert.equal(pack.schema,LS.EVIDENCE_SCHEMA);assert.equal(pack.localOnly,true);assert.equal(pack.readOnly,true);assert.ok(pack.exportedAt);
 assert.equal(pack.ledger.cash,'1000');assert.equal(pack.ledger.reserve,'10');assert.equal(pack.ledger.revision,2);assert.equal(pack.ledger.commitments.length,3);assert.equal(pack.ledger.commitments[2].label,'Server hosting');assert.equal(pack.ledger.commitments[2].left,'75');
 const d=pack.decision;assert.equal(d.schema,LS.DECISION_SCHEMA);assert.equal(d.verdict,'BLOCKED');assert.match(d.reason,/Shortfall: 85/);assert.match(d.detail,/No allocation occurs/);assert.equal(d.revision,2);assert.ok(d.timestamp);assert.ok(d.stateKey);
 assert.equal(d.inputs.cash,'1000');assert.equal(d.inputs.obligations,'975');assert.equal(d.inputs.reserveFloor,'10');assert.equal(d.inputs.revision,2);assert.equal(d.inputs.bills.length,3);
 assert.equal(d.calculation.formula.includes('deployable surplus = liquid cash - unpaid bills - reserve floor'),true);assert.equal(d.calculation.cash,'1000');assert.equal(d.calculation.obligations,'975');assert.equal(d.calculation.reserveFloor,'10');assert.equal(d.calculation.deployableSurplus,'15');assert.equal(d.calculation.proposed,'100');assert.equal(d.calculation.afterCash,'900');assert.equal(d.calculation.shortfall,'85');assert.equal(d.calculation.billShortfall,'75');assert.equal(d.calculation.reserveFloorGap,'10');
 for(const k of ['ledgerSha256','decisionSha256','exportSha256'])assert.match(pack.hashes[k],/^[0-9a-f]{64}$/);
 assert.equal(pack.hashes.ledgerSha256,crypto.createHash('sha256').update(LS.stableStringify(pack.ledger)).digest('hex'));
 assert.equal(pack.hashes.decisionSha256,crypto.createHash('sha256').update(LS.stableStringify(pack.decision)).digest('hex'));
 const copy=JSON.parse(JSON.stringify(pack)),claimed=copy.hashes.exportSha256;delete copy.hashes.exportSha256;assert.equal(LS.sha256Hex(LS.stableStringify(copy)),claimed);
 assert.match(h.by('localMessage').textContent,/Exported ledger \+ decision evidence pack/);assert.match(h.by('localMessage').textContent,new RegExp(claimed));
 assert.equal(JSON.stringify(h.page().getLastDecision()),JSON.stringify(d));
});
test('exported evidence pack re-imports into a fresh ledger and bad import leaves saved state unchanged',()=>{
 const src=harness();enterOwnBill(src);const text=src.page().exportText(),pack=JSON.parse(text);
 const storage=new LocalStorage();const target=harness(storage);const beforeRaw=storage.getItem(LS.STATE_KEY),beforeDom=ledgerDom(target);
 assert.equal(target.page().importText('{not json'),false);assert.equal(storage.getItem(LS.STATE_KEY),beforeRaw);assert.equal(ledgerDom(target),beforeDom);assert.match(target.by('localMessage').textContent,/Import refused/);
 const tampered=JSON.parse(text);tampered.ledger.cash='2000';assert.equal(target.page().importText(JSON.stringify(tampered)),false);assert.equal(storage.getItem(LS.STATE_KEY),beforeRaw);assert.equal(ledgerDom(target),beforeDom);assert.match(target.by('localMessage').textContent,/Import refused.*(hash mismatch|stateKey)/);
 const badDecision=JSON.parse(text);badDecision.decision.verdict='SAFE TO ALLOCATE';assert.equal(target.page().importText(JSON.stringify(badDecision)),false);assert.equal(storage.getItem(LS.STATE_KEY),beforeRaw);assert.equal(ledgerDom(target),beforeDom);
 const badSchema=JSON.parse(text);badSchema.schema='wrong.schema';assert.equal(target.page().importText(JSON.stringify(badSchema)),false);assert.equal(storage.getItem(LS.STATE_KEY),beforeRaw);
 assert.equal(target.page().importText(text),true);assert.equal(JSON.stringify(target.page().getLedger()),JSON.stringify(pack.ledger));assert.equal(target.by('cash').textContent,'1000');assert.equal(target.by('owed').textContent,'975');assert.equal(target.by('floor').textContent,'10');assert.equal(target.by('rev').textContent,'2');assert.equal(target.by('verdict').textContent,'BLOCKED');assert.match(target.by('reason').textContent,/Shortfall: 85/);assert.match(target.by('localMessage').textContent,/Imported validated ledger/);
 const importedRaw=JSON.stringify(target.page().getLedger()),importedDec=JSON.stringify(target.page().getLastDecision());assert.equal(target.page().importText(text),true);assert.equal(JSON.stringify(target.page().getLedger()),importedRaw);assert.equal(JSON.stringify(target.page().getLastDecision()),importedDec);
 const reloaded=harness(storage);assert.equal(reloaded.by('cash').textContent,'1000');assert.equal(reloaded.by('owed').textContent,'975');assert.equal(reloaded.by('floor').textContent,'10');assert.equal(reloaded.by('rev').textContent,'2');assert.equal(reloaded.by('verdict').textContent,'BLOCKED');assert.match(reloaded.by('reason').textContent,/Shortfall: 85/);
 const fileTarget=harness(new LocalStorage());const input=fileTarget.by('importLocalFile');input.files=[{name:'runwayguard-local-evidence.json',content:text}];input.onchange();assert.equal(fileTarget.by('owed').textContent,'975');assert.equal(fileTarget.by('rev').textContent,'2');assert.match(fileTarget.by('localMessage').textContent,/runwayguard-local-evidence.json/);
});
test('interrupted staged import recovers last committed ledger and clears pending marker',()=>{
 const storage=new LocalStorage();const h=harness(storage);enterOwnBill(h);const before=JSON.stringify(h.page().getLedger());
 const p=LS.stagePending(storage,'a'.repeat(64),'b'.repeat(64),new Date().toISOString());assert.equal(p.ok,true);assert.ok(storage.getItem(LS.PENDING_KEY));
 const h2=harness(storage);assert.equal(JSON.stringify(h2.page().getLedger()),before);assert.equal(h2.by('owed').textContent,'975');assert.equal(h2.by('floor').textContent,'10');assert.equal(h2.by('rev').textContent,'2');assert.equal(storage.getItem(LS.PENDING_KEY),null);assert.match(h2.by('localMessage').textContent,/Recovered interrupted import/);assert.equal(JSON.stringify(h2.page().getRecovery().map(r=>r.kind)),JSON.stringify(['interrupted_import']));assert.equal(JSON.parse(storage.getItem(LS.STATE_KEY)).recoveries[0].kind,'interrupted_import');
 const h3=harness(storage);assert.match(h3.by('localMessage').textContent,/Restored local ledger/);assert.equal(h3.by('rev').textContent,'2');assert.equal(JSON.parse(storage.getItem(LS.STATE_KEY)).recoveries[0].kind,'interrupted_import');
 const storage2=new LocalStorage();const hb=harness(storage2);enterOwnBill(hb);const env=JSON.parse(storage2.getItem(LS.STATE_KEY));const lsha=LS.sha256Hex(LS.stableStringify(env.state));LS.stagePending(storage2,'c'.repeat(64),lsha,new Date().toISOString());
 const h4=harness(storage2);assert.equal(h4.by('owed').textContent,'975');assert.equal(storage2.getItem(LS.PENDING_KEY),null);assert.equal(JSON.stringify(h4.page().getRecovery().map(r=>r.kind)),JSON.stringify(['import_completed']));assert.match(h4.by('localMessage').textContent,/Recovered completed import/);
});
test('transactional import keeps old ledger when commit storage write fails',()=>{
 const exportH=harness();enterOwnBill(exportH);const parsed=LS.parseImport(exportH.page().exportText(),M);assert.equal(parsed.ok,true);
 const storage=new LocalStorage();const base=harness(storage);base.click('safeTest');const oldRaw=storage.getItem(LS.STATE_KEY);
 const failing={getItem:k=>storage.getItem(k),removeItem:k=>storage.removeItem(k),setItem:(k,v)=>{if(k===LS.STATE_KEY)throw Error('disk full');storage.setItem(k,v);}};
 const env=LS.buildStateEnvelope(parsed.state,parsed.decision,[],[],new Date().toISOString());
 const res=LS.commitImport(failing,env,parsed,new Date().toISOString(),M);assert.equal(res.ok,false);assert.equal(storage.getItem(LS.STATE_KEY),oldRaw);assert.equal(storage.getItem(LS.PENDING_KEY),null);
 const loaded=LS.loadLocal(storage,M,new Date().toISOString());assert.equal(loaded.source,'main');assert.equal(D(loaded.state.cash),'1000');assert.equal(loaded.state.revision,0);
});
test('refused allocation click leaves ledger, last decision and local storage unchanged',()=>{
 const storage=new LocalStorage();const h=harness(storage);enterOwnBill(h);
 assert.equal(h.by('apply').disabled,true);assert.equal(h.by('verdict').textContent,'BLOCKED');
 const raw=storage.getItem(LS.STATE_KEY),backup=storage.getItem(LS.BACKUP_KEY),dom=ledgerDom(h),dec=JSON.stringify(h.page().getLastDecision()),ledger=JSON.stringify(h.page().getLedger());
 h.click('apply');
 assert.equal(storage.getItem(LS.STATE_KEY),raw);assert.equal(storage.getItem(LS.BACKUP_KEY),backup);assert.equal(ledgerDom(h),dom);assert.equal(JSON.stringify(h.page().getLastDecision()),dec);assert.equal(JSON.stringify(h.page().getLedger()),ledger);assert.equal(h.by('verdict').textContent,'BLOCKED');assert.equal(h.by('cash').textContent,'1000');assert.equal(h.by('vault').textContent,'0');
});
test('manual bill and CSV input still refuse bad rows with no saved state change',()=>{
 const storage=new LocalStorage();const h=harness(storage);const raw=storage.getItem(LS.STATE_KEY),dom=ledgerDom(h);
 h.by('operatorName').value='Bad date bill';h.by('operatorAmount').value='10';h.by('operatorDue').value='2027-02-30';h.by('operatorFloor').value='0';h.click('addOperatorBill');
 assert.match(h.by('operatorResult').textContent,/No sandbox state changed/);assert.equal(storage.getItem(LS.STATE_KEY),raw);assert.equal(ledgerDom(h),dom);
 h.by('operatorCsv').value='Valid bill,10,2027-02-01\nBad date,5,2027-02-30';h.click('importOperatorCsv');
 assert.match(h.by('operatorResult').textContent,/No sandbox state changed/);assert.equal(storage.getItem(LS.STATE_KEY),raw);assert.equal(ledgerDom(h),dom);
});
