"use strict";
const fs=require("node:fs"),path=require("node:path"),W=require("./workflow");
const NOW="2026-12-26T10:00:00Z";
function runCase(c){
  let state=W.createEmptyState({now:NOW,dataClass:"SYNTHETIC_DEMO"});
  const failures=[];
  let refused=false,sawDuplicate=false,sawReplay=false,sawRestart=false,recoveredInterrupted=false,backupRestored=false,replayIdempotent=null,restartConsistent=null;
  if(!W.auditFor(state).rows.length&&c.expected.statuses&&Object.keys(c.expected.statuses).length===0&&c.expectedDecision==="refuse"){
    // Cases with an invalid first packet still execute through applyImport below.
  }
  let res=W.applyImport(state,c.packet,{now:NOW,format:"object"});
  if(!res.ok)refused=true;else{state=res.state;if(res.outcome==="duplicate"||res.duplicatesIgnored>0)sawDuplicate=true;}
  for(const op of c.followUp||[]){
    if(op.op==="import"){
      const r=W.applyImport(state,op.packet,{now:NOW,format:"object"});
      if(!r.ok)refused=true;else{state=r.state;if(r.outcome==="duplicate"||r.duplicatesIgnored>0)sawDuplicate=true;if(r.outcome==="replay")sawReplay=true;}
    }else if(op.op==="replay"){
      const before=JSON.stringify(state);
      const r=W.applyImport(state,state.lastImport,{now:NOW,format:"object"});
      if(!r.ok){refused=true;failures.push("replay refused");}
      else{
        replayIdempotent=r.outcome==="replay"&&r.idempotent===true&&JSON.stringify(r.state)===before;
        if(!replayIdempotent)failures.push("replay was not idempotent");
        state=r.state;sawReplay=true;
      }
    }else if(op.op==="restart"){
      const beforeAudit=W.auditFor(state);
      const store=W.memoryStorage();
      if(!W.saveState(store,state).ok)failures.push("save failed");
      const loaded=W.loadPersistedState(store,{now:NOW});
      if(loaded.recovered)failures.push("unexpected recovery on clean restart");
      if(loaded.source!=="main")failures.push("restart source was not main: "+loaded.source);
      const afterAudit=W.auditFor(loaded.state);
      restartConsistent=JSON.stringify(beforeAudit.rows.map(r=>[r.id,r.status,r.proof]))===JSON.stringify(afterAudit.rows.map(r=>[r.id,r.status,r.proof]))&&JSON.stringify(state.orders)===JSON.stringify(loaded.state.orders)&&JSON.stringify(state.events)===JSON.stringify(loaded.state.events);
      if(!restartConsistent)failures.push("restart state mismatch");
      state=loaded.state;sawRestart=true;
    }else if(op.op==="stageInterrupted"){
      const staged=W.stageImport(state,op.packet,{now:NOW,format:"object"});
      if(!staged.ok){refused=true;failures.push("stage refused");continue;}
      if(staged.outcome!=="staged"){failures.push("stage outcome was not staged: "+staged.outcome);continue;}
      const beforeOrders=JSON.stringify(state.orders),beforeEvents=JSON.stringify(state.events),beforeImports=JSON.stringify(state.imports);
      const store=W.memoryStorage();
      if(!W.saveState(store,staged.state).ok)failures.push("stage save failed");
      const loaded=W.loadPersistedState(store,{now:NOW});
      const pendingCleared=!loaded.state.pendingImport;
      const ordersSame=JSON.stringify(loaded.state.orders)===beforeOrders,eventsSame=JSON.stringify(loaded.state.events)===beforeEvents,importsSame=JSON.stringify(loaded.state.imports)===beforeImports;
      const rec=loaded.state.recoveries.some(x=>x.kind==="interrupted_import");
      recoveredInterrupted=loaded.recovered&&pendingCleared&&ordersSame&&eventsSame&&importsSame&&rec;
      if(!recoveredInterrupted)failures.push("interrupted import recovery mismatch");
      restartConsistent=ordersSame&&eventsSame;
      state=loaded.state;sawRestart=true;
    }else if(op.op==="restartCorrupt"){
      const beforeAudit=W.auditFor(state);
      const store=W.memoryStorage();
      if(!W.saveState(store,state).ok)failures.push("save failed");
      store.setItem(W.BACKUP_KEY,store.getItem(W.STORAGE_KEY));
      store.setItem(W.STORAGE_KEY,"{corrupt");
      const loaded=W.loadPersistedState(store,{now:NOW});
      const afterAudit=W.auditFor(loaded.state);
      const same=JSON.stringify(beforeAudit.rows.map(r=>[r.id,r.status]))===JSON.stringify(afterAudit.rows.map(r=>[r.id,r.status]));
      const rec=loaded.state.recoveries.some(x=>x.kind==="backup_restore");
      backupRestored=loaded.source==="backup"&&same&&rec;
      if(!backupRestored)failures.push("backup restore mismatch");
      restartConsistent=same;
      state=loaded.state;sawRestart=true;
    }else failures.push("unknown operation "+op.op);
  }
  const audit=W.auditFor(state);
  const statuses={};for(const row of audit.rows)statuses[row.id]=row.status;
  const closed=audit.rows.filter(r=>r.status==="PAID").map(r=>r.id).sort();
  let actual;
  if(refused||audit.errors.length>0||audit.rows.some(r=>r.status==="REVIEW"))actual="refuse";
  else if(sawReplay)actual="replay";
  else if(sawRestart)actual="restart";
  else if(sawDuplicate)actual="duplicate";
  else if(audit.paidCount>0)actual="settle";
  else actual="hold";
  const expected=c.expected||{};
  const expClosed=[...(expected.closedObligationIds||[])].sort();
  const expStatuses=expected.statuses||{};
  if(actual!==c.expectedDecision)failures.push("expected decision "+c.expectedDecision+", got "+actual);
  if(JSON.stringify(closed)!==JSON.stringify(expClosed))failures.push("closed obligations "+JSON.stringify(closed)+" did not match "+JSON.stringify(expClosed));
  for(const [id,st] of Object.entries(statuses)){if(!(id in expStatuses))failures.push("undeclared order status "+id+"="+st);else if(expStatuses[id]!==st)failures.push("status mismatch "+id+": "+st+" vs "+expStatuses[id]);}
  for(const id of Object.keys(expStatuses))if(!(id in statuses))failures.push("expected order missing from final state: "+id);
  const falseSettlements=closed.filter(id=>!expClosed.includes(id));
  if(falseSettlements.length)failures.push("false settlements: "+falseSettlements.join(","));
  if(state.realPaidCount!==0||state.actualExternalCreditVerified!==false)failures.push("real verified credit invariant broken");
  if(expected.realPaidCount!==undefined&&expected.realPaidCount!==state.realPaidCount)failures.push("realPaidCount mismatch");
  if(expected.duplicateRetries!==undefined&&state.duplicates.length!==expected.duplicateRetries)failures.push("duplicate retries "+state.duplicates.length+" vs expected "+expected.duplicateRetries);
  if(expected.recoveredInterrupted!==undefined&&recoveredInterrupted!==expected.recoveredInterrupted)failures.push("recoveredInterrupted mismatch");
  if(expected.backupRestored!==undefined&&backupRestored!==expected.backupRestored)failures.push("backupRestored mismatch");
  const exp=W.buildEvidenceExport(state,{now:NOW});
  if(exp.realPaidCount!==0)failures.push("export realPaidCount was not 0");
  if(JSON.stringify([...exp.closedObligationIds].sort())!==JSON.stringify(closed))failures.push("export closed obligations mismatch");
  if(!/^[0-9a-f]{64}$/.test(exp.hashes.exportSha256))failures.push("export hash invalid");
  return {id:c.id,title:c.title,expectedDecision:c.expectedDecision,actualDecision:actual,pass:failures.length===0,statuses,closedObligationIds:closed,paidCount:audit.paidCount,duplicateRetries:state.duplicates.length,realPaidCount:state.realPaidCount,falseSettlements,replayIdempotent,restartConsistent,recoveredInterrupted,backupRestored,exportSha256:exp.hashes.exportSha256,failures};
}
function runCases(fixture){
  const list=Array.isArray(fixture)?fixture:(fixture.cases||[]);
  const results=list.map(runCase);
  const byExpected={},byActual={};
  for(const r of results){byExpected[r.expectedDecision]=(byExpected[r.expectedDecision]||0)+1;byActual[r.actualDecision]=(byActual[r.actualDecision]||0)+1;}
  const falseSettlements=results.reduce((n,r)=>n+r.falseSettlements.length,0);
  return {schema:"clearreceipt.case_matrix.v1",ranAt:new Date().toISOString(),sourceFixture:"fixtures/adjudication-cases.json",total:results.length,passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length,zeroFalseSettlements:falseSettlements===0,falseSettlements,countsByExpectedDecision:byExpected,countsByActualDecision:byActual,realPaidCountTotal:results.reduce((n,r)=>n+r.realPaidCount,0),cases:results};
}
if(require.main===module){
  const args=process.argv.slice(2),outIndex=args.indexOf("--out");
  const out=outIndex>=0?path.resolve(args[outIndex+1]):path.join(__dirname,"CASE-MATRIX.json");
  const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures","adjudication-cases.json"),"utf8"));
  const matrix=runCases(fixture);
  fs.writeFileSync(out,JSON.stringify(matrix,null,2)+"\n","utf8");
  console.log(JSON.stringify({out,total:matrix.total,passed:matrix.passed,failed:matrix.failed,zeroFalseSettlements:matrix.zeroFalseSettlements,countsByExpectedDecision:matrix.countsByExpectedDecision}));
  process.exitCode=matrix.failed===0&&matrix.zeroFalseSettlements?0:1;
}
module.exports={runCase,runCases};
