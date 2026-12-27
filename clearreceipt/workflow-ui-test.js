"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const W=require("./workflow");
const html=fs.readFileSync(path.join(__dirname,"ClearReceipt.html"),"utf8");
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const demo=()=>JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures","local-demo-synthetic.json"),"utf8"));
const csv=()=>fs.readFileSync(path.join(__dirname,"fixtures","local-orders-synthetic.csv"),"utf8");
const ordersJson=()=>JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures","local-orders-synthetic.json"),"utf8"));
const NOW="2026-12-26T10:00:00Z";
class Element{
  constructor(){this.children=[];this.dataset={};this.attributes={};this.listeners={};this.className="";this._text="";this.disabled=false;this.hidden=false;this.value="";this.files=[];}
  appendChild(n){this.children.push(n);return n;}
  replaceChildren(...nodes){this.children=[...nodes];this._text="";}
  set textContent(s){this._text=String(s);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join("");}
  setAttribute(k,v){this.attributes[k]=String(v);}
  addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
  click(){if(this.disabled)return;if(typeof this.onclick==="function")this.onclick({target:this});for(const f of this.listeners.click??[])f({target:this});}
  focus(){this.focused=true;}
}
class Storage{
  constructor(seed){this.map=new Map(Object.entries(seed||{}));}
  getItem(k){return this.map.has(k)?this.map.get(k):null;}
  setItem(k,v){this.map.set(k,String(v));}
  removeItem(k){this.map.delete(k);}
}
class MockFileReader{
  readAsText(file){this.result=file.content;if(typeof this.onload==="function")this.onload();}
}
function boot(storage){
  storage=storage||new Storage();
  const ids=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  const document={getElementById:id=>ids.get(id),createElement:()=>new Element(),body:new Element()};
  const downloads=[];
  const ctx=vm.createContext({document,console,Intl,Blob,FileReader:MockFileReader,localStorage:storage,URL:{createObjectURL:blob=>{downloads.push(blob);return "blob:review";},revokeObjectURL:()=>{}},setTimeout:()=>0});
  ctx.window=ctx;
  for(const script of scripts)new vm.Script(script).runInContext(ctx);
  return {el:id=>ids.get(id),ctx,downloads,storage,page:()=>ctx.ClearReceiptWorkflowPage};
}
test("workflow UI boots read-only, runs marked synthetic demo and saves local state",()=>{
  const b=boot();const el=b.el;
  assert.equal(el("workflowMode").textContent,"SYNTHETIC LOCAL WORKFLOW · READ ONLY");
  assert.equal(el("workflowRealPaid").textContent,"0");assert.equal(el("workflowClosed").textContent,"0");
  assert.match(el("workflowPersistNote").textContent,/localStorage/);assert.match(el("workflowMessage").textContent,/No saved local state yet/);
  el("workflowLoadDemo").click();
  assert.equal(el("workflowClosed").textContent,"1");assert.equal(el("workflowHold").textContent,"0");assert.equal(el("workflowRealPaid").textContent,"0");assert.equal(el("workflowDuplicates").textContent,"0");
  assert.match(el("workflowMessage").textContent,/Synthetic local demo loaded/);
  const s=b.page().getState();assert.equal(s.orders.length,1);assert.equal(s.orders[0].buyer,"SYNTHETIC-BUYER-001");assert.equal(s.realPaidCount,0);assert.equal(s.closedObligations.length,1);
  assert.ok(b.storage.getItem(W.STORAGE_KEY));assert.equal(JSON.parse(b.storage.getItem(W.STORAGE_KEY)).orders.length,1);
  assert.match(el("workflowRows").textContent,/PAID/);assert.match(el("workflowClosedList").textContent,/LOCAL-DEMO-ORDER-001/);
});
test("workflow UI restores saved state after simulated reload without changing decisions",()=>{
  const storage=new Storage();const b1=boot(storage);b1.el("workflowLoadDemo").click();
  const before=b1.page().getState();
  const b2=boot(storage);const el=b2.el;
  assert.equal(el("workflowMode").textContent,"SYNTHETIC LOCAL WORKFLOW · READ ONLY");
  assert.equal(el("workflowClosed").textContent,"1");assert.equal(el("workflowRealPaid").textContent,"0");
  assert.match(el("workflowMessage").textContent,/Restored saved local state \(1 obligations, 1 closed\)/);
  assert.equal(JSON.stringify(b2.page().getState().orders),JSON.stringify(before.orders));assert.equal(JSON.stringify(b2.page().getState().closedObligations),JSON.stringify(before.closedObligations));
});
test("workflow UI late duplicate adds one retry, replay is idempotent and both persist after reload",()=>{
  const storage=new Storage();const b1=boot(storage);const el=b1.el;
  el("workflowLoadDemo").click();el("workflowDuplicateDemo").click();
  assert.equal(el("workflowDuplicates").textContent,"1");assert.equal(el("workflowClosed").textContent,"1");assert.equal(el("workflowRealPaid").textContent,"0");
  assert.match(el("workflowMessage").textContent,/Duplicate retry ignored/);
  const withDup=b1.page().getState();assert.equal(withDup.duplicates.length,1);assert.equal(W.auditFor(withDup).paidCount,1);
  const beforeReplay=JSON.stringify(b1.page().getState());
  el("workflowReplay").click();
  assert.match(el("workflowMessage").textContent,/Replay ignored \(idempotent\)/);
  assert.equal(el("workflowClosed").textContent,"1");assert.equal(el("workflowDuplicates").textContent,"1");
  assert.equal(JSON.stringify(b1.page().getState()),beforeReplay);
  const b2=boot(storage);assert.equal(b2.el("workflowDuplicates").textContent,"1");assert.equal(b2.el("workflowClosed").textContent,"1");assert.match(b2.el("workflowMessage").textContent,/Restored saved local state/);
  assert.equal(W.auditFor(b2.page().getState()).paidCount,1);assert.equal(b2.page().getState().duplicates.length,1);
});
test("workflow UI imports a local CSV file, then pasted JSON, and persists both across reload",()=>{
  const storage=new Storage();const b1=boot(storage);const el=b1.el;
  el("workflowDataClass").value="SYNTHETIC_DEMO";
  el("workflowFile").files=[{name:"fixtures/local-orders-synthetic.csv",content:csv()}];
  el("workflowFile").onchange();
  assert.equal(el("workflowErrors").hidden,true);assert.match(el("workflowMessage").textContent,/Reconciled and held/);
  assert.equal(el("workflowClosed").textContent,"0");assert.equal(el("workflowHold").textContent,"2");assert.equal(el("workflowRealPaid").textContent,"0");
  let s=b1.page().getState();assert.equal(s.orders.length,2);assert.equal(s.orders[0].buyer,"SYN-CSV-BUYER-001");assert.equal(s.imports[0].fileName,"fixtures/local-orders-synthetic.csv");
  assert.deepEqual(W.auditFor(s).rows.map(x=>x.status),["AWAIT_ORIGIN","AWAIT_ORIGIN"]);
  el("workflowPaste").value=JSON.stringify(ordersJson());el("workflowImportText").click();
  assert.equal(el("workflowClosed").textContent,"1");assert.equal(el("workflowHold").textContent,"3");assert.equal(el("workflowRealPaid").textContent,"0");
  assert.match(el("workflowMessage").textContent,/Settled in local simulation: SYN-ORDER-001/);
  s=b1.page().getState();assert.equal(s.orders.length,4);assert.equal(s.imports.length,2);assert.equal(W.auditFor(s).paidCount,1);
  const b2=boot(storage);assert.equal(b2.el("workflowClosed").textContent,"1");assert.equal(b2.el("workflowHold").textContent,"3");
  assert.match(b2.el("workflowMessage").textContent,/Restored saved local state \(4 obligations, 1 closed\)/);
});
test("workflow UI marks authorized/redacted CSV data class and refuses bad paste without state change",()=>{
  const b=boot();const el=b.el;
  el("workflowDataClass").value="AUTHORIZED_REDACTED";
  el("workflowFile").files=[{name:"authorized.csv",content:csv()}];el("workflowFile").onchange();
  assert.equal(el("workflowMode").textContent,"AUTHORIZED / REDACTED LOCAL WORKFLOW · READ ONLY");
  assert.equal(b.page().getState().dataClass,"AUTHORIZED_REDACTED");
  const before=JSON.stringify(b.page().getState());
  el("workflowPaste").value='{"schema":"clearreceipt.wrong_schema.v1"}';el("workflowImportText").click();
  assert.equal(el("workflowErrors").hidden,false);assert.match(el("workflowErrors").textContent,/schema/i);
  assert.equal(JSON.stringify(b.page().getState()),before);assert.equal(el("workflowRealPaid").textContent,"0");
});
test("workflow UI exports one evidence JSON with inputs, decisions, reasons, timestamps, hashes and closed list",async()=>{
  const b=boot();const el=b.el;
  el("workflowLoadDemo").click();el("workflowDuplicateDemo").click();el("workflowExport").click();
  assert.equal(b.downloads.length,1);
  const x=JSON.parse(await b.downloads[0].text());
  assert.equal(x.schema,W.EXPORT_SCHEMA);assert.equal(x.rule,"one booked credit closes exactly one obligation");
  assert.equal(x.realPaidCount,0);assert.equal(x.actualExternalCreditVerified,false);
  assert.deepEqual(x.closedObligationIds,["LOCAL-DEMO-ORDER-001"]);
  assert.equal(x.closedObligations.length,1);assert.deepEqual(x.closedObligations[0].proof,["bank:synthetic-bank-booking-local-demo-001","origin:chain-local-demo-001"]);
  assert.equal(x.inputs.orders.length,1);assert.equal(x.inputs.events.length,3);assert.equal(x.inputs.imports.length,2);assert.equal(x.inputs.duplicates.length,1);
  assert.equal(x.decisions.rows[0].status,"PAID");assert.ok(x.decisions.rows[0].why);assert.ok(x.reasons.length>=1);assert.ok(x.timestamps.exportedAt);
  for(const k of ["inputsSha256","decisionsSha256","stateSha256","exportSha256"])assert.match(x.hashes[k],/^[0-9a-f]{64}$/);
  assert.match(el("workflowExportInfo").textContent,/realPaidCount 0/);assert.match(el("workflowExportInfo").textContent,new RegExp(x.hashes.exportSha256));
  assert.equal(JSON.stringify(b.page().getLastExport().hashes),JSON.stringify(x.hashes));
});
test("workflow UI clear resets local state and saves a fresh state",()=>{
  const storage=new Storage();const b1=boot(storage);const el=b1.el;
  el("workflowLoadDemo").click();el("workflowDuplicateDemo").click();el("workflowReset").click();
  assert.equal(el("workflowClosed").textContent,"0");assert.equal(el("workflowDuplicates").textContent,"0");assert.equal(el("workflowRealPaid").textContent,"0");
  assert.match(el("workflowMessage").textContent,/Local state cleared/);
  assert.equal(b1.page().getState().orders.length,0);
  const b2=boot(storage);assert.equal(b2.el("workflowClosed").textContent,"0");assert.equal(b2.el("workflowSummary").textContent.includes("Obligations 0"),true);
});
test("workflow UI recovers an interrupted staged import on reload and keeps last committed state",()=>{
  const storage=new Storage();let s=W.createEmptyState({now:NOW});s=W.applyImport(s,demo(),{now:NOW,format:"object"}).state;
  const second=JSON.parse(JSON.stringify(demo()));second.orders[0].id="LOCAL-DEMO-ORDER-002";second.orders[0].reference="SYN-FICTIONAL-EXT-002";second.orders[0].destination="SYN-FICTIONAL-RECEIVER-002";
  second.events.forEach(e=>{if(e.orderId)e.orderId="LOCAL-DEMO-ORDER-002";if(e.reference)e.reference="SYN-FICTIONAL-EXT-002";if(e.destination)e.destination="SYN-FICTIONAL-RECEIVER-002";if(e.providerId)e.providerId=e.providerId+"-2";});
  const staged=W.stageImport(s,second,{now:"2026-12-26T10:02:00Z",format:"object"});assert.equal(staged.ok,true);assert.ok(staged.state.pendingImport);
  assert.equal(W.saveState(storage,staged.state).ok,true);
  const b1=boot(storage);const el=b1.el;
  assert.match(el("workflowMessage").textContent,/Recovered to a consistent local state/);
  assert.equal(el("workflowClosed").textContent,"1");assert.equal(el("workflowRealPaid").textContent,"0");
  let restored=b1.page().getState();assert.equal(restored.pendingImport,null);assert.equal(restored.orders.length,1);assert.equal(restored.recoveries.some(x=>x.kind==="interrupted_import"),true);
  assert.match(el("workflowRecovery").textContent,/interrupted_import/);
  const b2=boot(storage);assert.equal(b2.el("workflowClosed").textContent,"1");assert.equal(b2.page().getState().pendingImport,null);assert.match(b2.el("workflowMessage").textContent,/Restored saved local state/);
});
test("workflow UI restores valid backup after corrupt main state and keeps backup safe on reload",()=>{
  const storage=new Storage();let s=W.createEmptyState({now:NOW});s=W.applyImport(s,demo(),{now:NOW,format:"object"}).state;
  assert.equal(W.saveState(storage,s).ok,true);
  storage.setItem(W.BACKUP_KEY,storage.getItem(W.STORAGE_KEY));storage.setItem(W.STORAGE_KEY,"{corrupt");
  const b1=boot(storage);const el=b1.el;
  assert.match(el("workflowMessage").textContent,/Recovered last valid local backup/);
  assert.equal(el("workflowClosed").textContent,"1");assert.equal(el("workflowRealPaid").textContent,"0");assert.match(el("workflowSummary").textContent,/State source backup/);
  assert.equal(b1.page().getState().recoveries.some(x=>x.kind==="backup_restore"),true);
  assert.equal(JSON.parse(storage.getItem(W.BACKUP_KEY)).orders.length,1);
  const b2=boot(storage);assert.match(b2.el("workflowMessage").textContent,/Restored saved local state/);assert.equal(b2.el("workflowClosed").textContent,"1");
  storage.setItem(W.STORAGE_KEY,"{corrupt again");const b3=boot(storage);assert.match(b3.el("workflowMessage").textContent,/Recovered last valid local backup/);assert.equal(b3.el("workflowClosed").textContent,"1");
});
