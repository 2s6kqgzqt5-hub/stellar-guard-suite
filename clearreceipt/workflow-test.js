"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const W=require("./workflow"),{runCases}=require("./adjudicate-cases");
const now="2026-12-26T10:00:00Z";
const demo=()=>JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures","local-demo-synthetic.json"),"utf8"));
const csv=()=>fs.readFileSync(path.join(__dirname,"fixtures","local-orders-synthetic.csv"),"utf8");
const jsonOrders=()=>JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures","local-orders-synthetic.json"),"utf8"));
function loadedDemo(){
  let s=W.createEmptyState({now});
  const r=W.applyImport(s,demo(),{now,format:"object"});
  assert.equal(r.ok,true);assert.equal(r.outcome,"settle");
  return r.state;
}
test("pure JS SHA-256 matches Node crypto and stable stringify is key-order independent",()=>{
  for(const s of ["","hello world","ClearReceipt\u00a0café","a".repeat(1000)])assert.equal(W.sha256Hex(s),crypto.createHash("sha256").update(s,"utf8").digest("hex"));
  assert.equal(W.stableStringify({b:1,a:[{z:2,y:3}]}),W.stableStringify({a:[{y:3,z:2}],b:1}));
});
test("JSON buyer/order import schema, synthetic marking and validation",()=>{
  const p=jsonOrders();assert.equal(p.schema,W.IMPORT_SCHEMA);assert.equal(p.dataClass,"SYNTHETIC_DEMO");assert.match(p.sourceLabel,/synthetic/i);
  let s=W.createEmptyState({now});
  const r=W.applyImport(s,p,{now,format:"object"});
  assert.equal(r.ok,true);assert.equal(r.outcome,"settle");assert.equal(r.state.orders.length,2);assert.equal(r.state.orders[0].buyer,"SYN-BUYER-001");
  const audit=W.auditFor(r.state);
  assert.deepEqual(audit.rows.map(x=>[x.id,x.status]),[["SYN-ORDER-001","PAID"],["SYN-ORDER-002","AWAIT_CREDIT"]]);
  assert.equal(r.state.realPaidCount,0);assert.equal(r.state.actualExternalCreditVerified,false);
  const before=JSON.stringify(s);
  const badCases=[
    ()=>({...p,schema:"wrong"}),
    ()=>({...p,extra:true}),
    ()=>{const x=JSON.parse(JSON.stringify(p));x.orders[0].amountMinor=0;return x;},
    ()=>{const x=JSON.parse(JSON.stringify(p));x.events[0].source="bank";return x;},
    ()=>{const x=JSON.parse(JSON.stringify(p));x.events[0].unknown=1;return x;},
  ];
  for(const make of badCases){const res=W.applyImport(s,make(),{now,format:"object"});assert.equal(res.ok,false);assert.equal(res.outcome,"refuse");assert.ok(res.errors.length);assert.equal(JSON.stringify(s),before);}
});
test("CSV order import ignores comments, supports quoted fields, buyer alias and refuses bad rows",()=>{
  let s=W.createEmptyState({now});
  const r=W.applyImport(s,csv(),{now,format:"csv",dataClass:"SYNTHETIC_DEMO"});
  assert.equal(r.ok,true);assert.equal(r.state.orders.length,2);assert.equal(r.state.orders[0].buyer,"SYN-CSV-BUYER-001");
  assert.deepEqual(W.auditFor(r.state).rows.map(x=>x.status),["AWAIT_ORIGIN","AWAIT_ORIGIN"]);
  const quoted='id,flow,amountMinor,currency,destination,reference,createdAt,buyer\nSYN-Q-1,SEP31,10,EUR,SYN-D-SYN-R,SYN-REF-Q,2026-12-26T06:00:00Z,"Buyer, Redacted"\n';
  const q=W.applyImport(W.createEmptyState({now}),quoted,{now,format:"csv",dataClass:"AUTHORIZED_REDACTED"});
  assert.equal(q.ok,true);assert.equal(q.state.orders[0].buyer,"Buyer, Redacted");assert.equal(q.state.dataClass,"AUTHORIZED_REDACTED");
  const bad="id,flow,amountMinor,currency,destination,reference,createdAt\nSYN-BAD,SEP31,-5,EUR,D,R,2026-12-26T06:00:00Z\n";
  const before=JSON.stringify(s);
  const br=W.applyImport(s,bad,{now,format:"csv"});
  assert.equal(br.ok,false);assert.equal(JSON.stringify(s),before);
});
test("persistence save/load survives reload, restores backup and recovers corrupt storage",()=>{
  let s=loadedDemo();const store=W.memoryStorage();
  assert.equal(W.saveState(store,s).ok,true);
  const loaded=W.loadPersistedState(store,{now});
  assert.equal(loaded.source,"main");assert.equal(loaded.recovered,false);
  assert.deepEqual(loaded.state.orders,s.orders);assert.deepEqual(loaded.state.events,s.events);
  assert.deepEqual(W.auditFor(loaded.state).rows.map(x=>[x.id,x.status]),W.auditFor(s).rows.map(x=>[x.id,x.status]));
  // A second committed save keeps the first committed state as backup.
  const p2=jsonOrders();const r2=W.applyImport(loaded.state,p2,{now:"2026-12-26T10:01:00Z",format:"object"});
  assert.equal(r2.ok,true);assert.equal(W.saveState(store,r2.state).ok,true);
  store.setItem(W.STORAGE_KEY,"{broken");
  const fromBackup=W.loadPersistedState(store,{now});
  assert.equal(fromBackup.source,"backup");assert.equal(fromBackup.state.recoveries.some(x=>x.kind==="backup_restore"),true);
  assert.equal(W.auditFor(fromBackup.state).paidCount,1);
  store.setItem(W.STORAGE_KEY,"{broken");store.setItem(W.BACKUP_KEY,"{also broken");
  const fresh=W.loadPersistedState(store,{now});
  assert.equal(fresh.source,"fresh");assert.equal(fresh.state.orders.length,0);assert.equal(fresh.state.recoveries.some(x=>x.kind==="corrupt_state"),true);
});
test("interrupted staged import recovers to consistent state and can be retried",()=>{
  const settled=loadedDemo();
  const second=JSON.parse(JSON.stringify(demo()));
  second.orders[0].id="LOCAL-DEMO-ORDER-002";second.orders[0].reference="SYN-FICTIONAL-EXT-002";second.orders[0].destination="SYN-FICTIONAL-RECEIVER-002";
  second.events.forEach(e=>{if(e.orderId)e.orderId="LOCAL-DEMO-ORDER-002";if(e.reference)e.reference="SYN-FICTIONAL-EXT-002";if(e.destination)e.destination="SYN-FICTIONAL-RECEIVER-002";if(e.providerId)e.providerId=e.providerId+"-2";});
  const staged=W.stageImport(settled,second,{now:"2026-12-26T10:02:00Z",format:"object"});
  assert.equal(staged.ok,true);assert.equal(staged.outcome,"staged");assert.ok(staged.state.pendingImport);
  const store=W.memoryStorage();assert.equal(W.saveState(store,staged.state).ok,true);
  assert.ok(store.getItem(W.BACKUP_KEY)===null||JSON.parse(store.getItem(W.BACKUP_KEY)).pendingImport===undefined);
  const loaded=W.loadPersistedState(store,{now:"2026-12-26T10:03:00Z"});
  assert.equal(loaded.recovered,true);assert.equal(loaded.state.pendingImport,null);
  assert.equal(loaded.state.recoveries.some(x=>x.kind==="interrupted_import"),true);
  assert.deepEqual(loaded.state.orders,settled.orders);assert.deepEqual(loaded.state.events,settled.events);assert.deepEqual(loaded.state.imports,settled.imports);
  assert.equal(W.auditFor(loaded.state).paidCount,1);
  const retry=W.applyImport(loaded.state,second,{now:"2026-12-26T10:04:00Z",format:"object"});
  assert.equal(retry.ok,true);assert.equal(retry.outcome,"settle");assert.equal(W.auditFor(retry.state).paidCount,2);
});
test("replaying the same packet is idempotent and leaves state unchanged",()=>{
  const s=loadedDemo();const before=JSON.stringify(s);
  const replay=W.applyImport(s,s.lastImport,{now:"2026-12-26T10:05:00Z",format:"object"});
  assert.equal(replay.ok,true);assert.equal(replay.outcome,"replay");assert.equal(replay.idempotent,true);
  assert.equal(JSON.stringify(replay.state),before);
  assert.equal(W.auditFor(replay.state).paidCount,1);
  const expBefore=W.buildEvidenceExport(s,{now:"2026-12-26T10:05:00Z"}),expAfter=W.buildEvidenceExport(replay.state,{now:"2026-12-26T10:05:00Z"});
  assert.equal(expBefore.hashes.exportSha256,expAfter.hashes.exportSha256);
});
test("late duplicate gives one retry, no second settlement, and conflicts refuse",()=>{
  const s=loadedDemo();const event=W.pickLateDuplicateEvent(s);assert.ok(event);
  const dup=W.applyDuplicate(s,event,{now:"2026-12-26T10:06:00Z",receivedAt:"2026-12-26T10:06:00Z"});
  assert.equal(dup.ok,true);assert.equal(dup.outcome,"duplicate");assert.equal(dup.duplicatesIgnored,1);
  assert.equal(dup.state.duplicates.length,1);assert.equal(W.auditFor(dup.state).paidCount,1);
  assert.deepEqual(W.auditFor(dup.state).rows.map(x=>[x.id,x.status]),[["LOCAL-DEMO-ORDER-001","PAID"]]);
  assert.equal(dup.state.realPaidCount,0);assert.equal(dup.state.actualExternalCreditVerified,false);
  const dup2=W.applyDuplicate(dup.state,event,{now:"2026-12-26T10:07:00Z",receivedAt:"2026-12-26T10:07:00Z"});
  assert.equal(dup2.outcome,"duplicate");assert.equal(dup2.state.duplicates.length,2);assert.equal(W.auditFor(dup2.state).paidCount,1);
  const conflict={...event,providerId:"booked-LOCAL-DEMO-ORDER-001",reference:"SYN-FICTIONAL-EXT-001",amountMinor:9999,currency:"EUR",destination:"SYN-FICTIONAL-RECEIVER-001"};
  // Use the existing booked credit key with a different amount to force a conflict.
  const booked=s.events.find(e=>e.kind==="CREDIT_BOOKED");
  const before=JSON.stringify(dup.state);
  const bad=W.applyImport(dup.state,{schema:W.IMPORT_SCHEMA,dataClass:"SYNTHETIC_DEMO",sourceLabel:"conflict",orders:[],events:[{...booked,amountMinor:booked.amountMinor-1,receivedAt:"2026-12-26T10:08:00Z"}]},{now:"2026-12-26T10:08:00Z",format:"object"});
  assert.equal(bad.ok,false);assert.equal(bad.outcome,"refuse");assert.equal(JSON.stringify(dup.state),before);
});
test("restart reloads and re-adjudicates saved state, then continues",()=>{
  const s=loadedDemo();const store=W.memoryStorage();assert.equal(W.saveState(store,s).ok,true);
  const loaded=W.loadPersistedState(store,{now:"2026-12-26T10:09:00Z"});
  assert.equal(loaded.source,"main");assert.equal(loaded.recovered,false);
  assert.deepEqual(W.auditFor(loaded.state).rows.map(x=>[x.id,x.status,x.proof]),W.auditFor(s).rows.map(x=>[x.id,x.status,x.proof]));
  const second={schema:W.IMPORT_SCHEMA,dataClass:"SYNTHETIC_DEMO",sourceLabel:"second order after restart",orders:[{id:"RESTART-002",flow:"SEP31",amountMinor:2000,currency:"EUR",destination:"SYN-RECV-R2",reference:"SYN-REF-R2",createdAt:"2026-12-26T06:00:00Z"}],events:[{kind:"CHAIN_CONFIRMED",source:"origin",providerId:"chain-restart-002",orderId:"RESTART-002",at:"2026-12-26T06:04:00Z",verified:true},{kind:"CREDIT_BOOKED",source:"bank",providerId:"booked-restart-002",orderId:"RESTART-002",reference:"SYN-REF-R2",amountMinor:2000,currency:"EUR",destination:"SYN-RECV-R2",at:"2026-12-26T06:08:00Z",verified:true}]};
  const r=W.applyImport(loaded.state,second,{now:"2026-12-26T10:10:00Z",format:"object"});
  assert.equal(r.ok,true);assert.equal(r.outcome,"settle");assert.equal(W.auditFor(r.state).paidCount,2);assert.equal(r.state.realPaidCount,0);
});
test("evidence export carries inputs, decisions, reasons, timestamps, hashes, closed list and zero real credits",()=>{
  const s=loadedDemo();const ev=W.pickLateDuplicateEvent(s);
  const withDup=W.applyDuplicate(s,ev,{now:"2026-12-26T10:11:00Z",receivedAt:"2026-12-26T10:11:00Z"}).state;
  const exp=W.buildEvidenceExport(withDup,{now:"2026-12-26T10:12:00Z"});
  assert.equal(exp.schema,W.EXPORT_SCHEMA);assert.equal(exp.rule,"one booked credit closes exactly one obligation");
  assert.equal(exp.localOnly,true);assert.equal(exp.readOnly,true);assert.equal(exp.localCandidate,true);
  assert.equal(exp.realPaidCount,0);assert.equal(exp.actualExternalCreditVerified,false);
  assert.deepEqual(exp.closedObligationIds,["LOCAL-DEMO-ORDER-001"]);
  assert.equal(exp.closedObligations.length,1);assert.equal(exp.closedObligations[0].id,"LOCAL-DEMO-ORDER-001");
  assert.deepEqual(exp.closedObligations[0].proof,["bank:synthetic-bank-booking-local-demo-001","origin:chain-local-demo-001"]);
  assert.equal(exp.inputs.orders.length,1);assert.equal(exp.inputs.orders[0].buyer,"SYNTHETIC-BUYER-001");
  assert.equal(exp.inputs.events.length,3);assert.equal(exp.inputs.imports.length,2);assert.equal(exp.inputs.duplicates.length,1);
  assert.equal(exp.inputs.lastImport.orders.length,0);assert.equal(exp.inputs.lastImport.events.length,1);assert.match(exp.inputs.lastImport.sourceLabel,/duplicate/i);
  assert.equal(exp.decisions.rows[0].status,"PAID");assert.equal(exp.decisions.rows[0].decision,"settle");
  assert.ok(exp.reasons[0].why&&exp.reasons[0].next);
  assert.equal(exp.timestamps.exportedAt,"2026-12-26T10:12:00Z");assert.equal(exp.timestamps.stateUpdatedAt,withDup.updatedAt);
  for(const k of ["inputsSha256","decisionsSha256","stateSha256","exportSha256"])assert.match(exp.hashes[k],/^[0-9a-f]{64}$/);
  const copy=JSON.parse(JSON.stringify(exp));const claimed=copy.hashes.exportSha256;delete copy.hashes.exportSha256;
  assert.equal(W.sha256Hex(W.stableStringify(copy)),claimed);
  assert.deepEqual(W.buildEvidenceExport(withDup,{now:"2026-12-26T10:12:00Z"}),exp);
  assert.notEqual(W.buildEvidenceExport(withDup,{now:"2026-12-26T10:13:00Z"}).hashes.exportSha256,exp.hashes.exportSha256);
});
test("documented local synthetic demo is clearly marked, closes one order and shows zero real credits",()=>{
  const fixture=demo();
  assert.equal(fixture.schema,W.IMPORT_SCHEMA);assert.equal(fixture.dataClass,"SYNTHETIC_DEMO");
  assert.match(fixture.sourceLabel,/synthetic/i);assert.match(fixture.note,/fictional synthetic/i);
  assert.equal(fixture.orders.length,1);assert.equal(fixture.events.filter(e=>e.kind==="CHAIN_CONFIRMED").length,1);
  assert.equal(fixture.events.filter(e=>e.kind==="CREDIT_BOOKED").length,1);
  const s=loadedDemo();assert.equal(W.auditFor(s).paidCount,1);assert.equal(s.realPaidCount,0);
  const exp=W.buildEvidenceExport(s,{now:"2026-12-26T10:14:00Z"});
  assert.equal(exp.realPaidCount,0);assert.equal(exp.actualExternalCreditVerified,false);assert.deepEqual(exp.closedObligationIds,["LOCAL-DEMO-ORDER-001"]);
  const dup=W.applyDuplicate(s,W.pickLateDuplicateEvent(s),{now:"2026-12-26T10:15:00Z",receivedAt:"2026-12-26T10:15:00Z"});
  assert.equal(dup.outcome,"duplicate");assert.equal(dup.state.duplicates.length,1);assert.equal(W.auditFor(dup.state).paidCount,1);assert.equal(dup.state.realPaidCount,0);
});
test("all 36 adjudicated cases match expected decisions with zero false settlements",()=>{
  const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures","adjudication-cases.json"),"utf8"));
  const allowed=["settle","refuse","hold","duplicate","replay","restart"];
  assert.ok(fixture.cases.length>=30);assert.equal(fixture.cases.length,36);
  const matrix=runCases(fixture);
  assert.equal(matrix.total,36);assert.equal(matrix.passed,36);assert.equal(matrix.failed,0);
  assert.equal(matrix.zeroFalseSettlements,true);assert.equal(matrix.falseSettlements,0);assert.equal(matrix.realPaidCountTotal,0);
  for(const kind of allowed)assert.ok(matrix.countsByExpectedDecision[kind]>=1&&matrix.countsByActualDecision[kind]>=1,"missing decision category "+kind);
  for(const c of matrix.cases){assert.equal(c.pass,true,c.id+": "+c.failures.join("; "));assert.ok(allowed.includes(c.expectedDecision));assert.equal(c.realPaidCount,0);assert.deepEqual(c.falseSettlements,[]);}
  assert.equal(matrix.countsByExpectedDecision.settle,6);assert.equal(matrix.countsByExpectedDecision.refuse,6);assert.equal(matrix.countsByExpectedDecision.hold,6);
  assert.equal(matrix.countsByExpectedDecision.duplicate,6);assert.equal(matrix.countsByExpectedDecision.replay,6);assert.equal(matrix.countsByExpectedDecision.restart,6);
  console.log("case matrix summary="+JSON.stringify({total:matrix.total,passed:matrix.passed,failed:matrix.failed,zeroFalseSettlements:matrix.zeroFalseSettlements,counts:matrix.countsByExpectedDecision}));
});
