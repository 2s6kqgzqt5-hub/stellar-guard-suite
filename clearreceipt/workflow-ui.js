/* ClearReceipt persistent local workflow UI. No network. */
(function(){
  "use strict";
  const W=window.ClearReceiptWorkflow;
  if(!W)return;
  const $=id=>document.getElementById(id);
  let storage,persistent=true;
  try{const candidate=window.localStorage;candidate.getItem(W.STORAGE_KEY);storage=candidate;}catch(e){storage=W.memoryStorage();persistent=false;}
  const now=()=>new Date().toISOString().replace(/\.\d{3}Z$/,"Z");
  let state=null,lastLoaded=null,lastExport=null;
  function setText(id,value){$(id).textContent=String(value);}
  function setErrors(errors){const a=errors||[];setText("workflowErrors",a.join(" · "));$("workflowErrors").hidden=!a.length;}
  function showMessage(text){setText("workflowMessage",text);}
  function saveCurrent(){
    const r=W.saveState(storage,state);
    if(!r.ok){setErrors(["Save failed: "+r.error+" Export evidence before closing."]);return false;}
    return true;
  }
  function persistNote(){
    setText("workflowPersistNote",persistent?"State saves in this browser (localStorage). Reload or restart to verify.":"Browser storage is unavailable. State is in memory only; use Export evidence JSON.");
  }
  function render(){
    const audit=W.auditFor(state);
    const closed=audit.rows.filter(r=>r.status==="PAID");
    const held=audit.rows.filter(r=>r.status!=="PAID");
    setText("workflowMode",(state.dataClass==="SYNTHETIC_DEMO"?"SYNTHETIC LOCAL WORKFLOW":"AUTHORIZED / REDACTED LOCAL WORKFLOW")+" · READ ONLY");
    setText("workflowClosed",closed.length);
    setText("workflowHold",held.length);
    setText("workflowDuplicates",(state.duplicates||[]).length);
    setText("workflowRealPaid","0");
    setText("workflowSummary","Obligations "+state.orders.length+" · Closed "+closed.length+" · Held or refused "+held.length+" · Duplicate retries ignored "+(state.duplicates||[]).length+" · Imports "+(state.imports||[]).length+" · State source "+(lastLoaded&&lastLoaded.source?lastLoaded.source:"main")+" · Updated "+state.updatedAt);
    setText("workflowRevision","Revision "+state.revision+" · last reconciled "+(state.lastReconciledAt||state.updatedAt));
    $("workflowReplay").disabled=!state.lastImport;
    $("workflowDuplicateDemo").disabled=!W.pickLateDuplicateEvent(state);
    $("workflowReset").disabled=!(state.orders.length||state.events.length||(state.imports||[]).length);
    const rows=$("workflowRows");rows.replaceChildren();
    if(!audit.rows.length){const p=document.createElement("p");p.className="footnote";p.textContent="No local orders yet. Import a local JSON or CSV file, or run the clearly marked synthetic local demo.";rows.appendChild(p);}
    for(const r of audit.rows){
      const card=document.createElement("article");card.className="order-card";
      const top=document.createElement("div");top.className="order-top";
      const left=document.createElement("div"),h=document.createElement("h3"),p=document.createElement("p");h.textContent=r.id;p.textContent=r.flow==="SEP31"?"Cross-border obligation":"Redemption obligation";left.appendChild(h);left.appendChild(p);
      const right=document.createElement("div"),amount=document.createElement("strong"),tag=document.createElement("span");amount.textContent=(r.amountMinor/100).toLocaleString("en",{style:"currency",currency:r.currency});tag.className="tag "+(r.status==="PAID"?"paid":r.status==="REVIEW"?"error":"neutral");tag.textContent=r.status+" · "+W.classifyStatus(r.status);right.appendChild(amount);right.appendChild(document.createElement("br"));right.appendChild(tag);
      top.appendChild(left);top.appendChild(right);
      const facts=document.createElement("div");facts.className="order-facts";
      for(const f of ["Reference "+r.reference,"Destination "+r.destination,"Currency "+r.currency]){const s=document.createElement("span");s.className="fact";s.textContent=f;facts.appendChild(s);}
      const why=document.createElement("p");why.className="why";why.textContent=r.why;
      const next=document.createElement("div");next.className="next";next.textContent="Next action: "+r.next;
      const proof=document.createElement("div");proof.className="proof";for(const pr of r.proof){const s=document.createElement("span");s.textContent=pr;proof.appendChild(s);}
      card.appendChild(top);card.appendChild(facts);card.appendChild(why);card.appendChild(next);card.appendChild(proof);rows.appendChild(card);
    }
    const cl=$("workflowClosedList");cl.replaceChildren();const clh=document.createElement("p");clh.className="footnote";clh.textContent="Closed obligations ("+closed.length+"): "+(closed.length?closed.map(r=>r.id+" ["+r.proof.join(" + ")+"]").join("; "):"none");cl.appendChild(clh);
    const imp=$("workflowImports");imp.replaceChildren();const ih=document.createElement("p");ih.className="footnote";ih.textContent="Import history ("+(state.imports||[]).length+"):";imp.appendChild(ih);
    for(const x of (state.imports||[]).slice(-8)){const line=document.createElement("p");line.className="footnote";line.textContent=(x.id||"import")+" · "+x.importedAt+" · "+(x.sourceLabel||"local")+" · "+x.outcome+" · orders+"+x.ordersAdded+" events+"+x.eventsAdded+" duplicates="+x.duplicatesIgnored+" · hash "+String(x.packetHash||"").slice(0,16)+"…";imp.appendChild(line);}
    const rec=$("workflowRecovery");rec.replaceChildren();const rh=document.createElement("p");rh.className="footnote";rh.textContent="Recovery log ("+(state.recoveries||[]).length+"): "+((state.recoveries||[]).length?(state.recoveries||[]).map(x=>x.kind+"@"+x.detectedAt).join("; "):"none");rec.appendChild(rh);
    $("workflowDataClass").value=state.dataClass||"SYNTHETIC_DEMO";
    persistNote();
  }
  function outcomeText(result){
    if(!result.ok)return "Refused: "+(result.errors||[]).join(" · ")+" No state changed.";
    const paid=result.audit?result.audit.paidCount:0;
    if(result.outcome==="replay")return "Replay ignored (idempotent). State unchanged; closed obligations "+paid+"; real verified credits 0.";
    if(result.outcome==="duplicate")return "Duplicate retry ignored. Closed obligations stay "+paid+"; duplicate retries "+(state.duplicates||[]).length+"; real verified credits 0.";
    if(result.outcome==="refuse")return "Import recorded but settlement refused; review required. Closed obligations "+paid+"; real verified credits 0.";
    if(result.outcome==="settle")return "Settled in local simulation: "+((result.audit&&result.audit.rows.filter(r=>r.status==="PAID").map(r=>r.id).join(", "))||"none")+". Closed "+paid+"; real verified credits 0.";
    return "Reconciled and held. Closed "+paid+"; real verified credits 0.";
  }
  function importText(text,fileName,format){
    setErrors([]);
    if(!text||!String(text).trim()){setErrors(["Enter local JSON or CSV text, or choose a local file."]);return false;}
    const opts={now:now(),format:format||undefined,fileName:fileName||null,dataClass:$("workflowDataClass").value};
    const stage=W.stageImport(state,text,opts);
    if(!stage.ok){setErrors(stage.errors||["Import refused."]);return false;}
    if(stage.outcome==="replay"){showMessage("Replay ignored (idempotent). State unchanged; closed obligations "+(stage.audit?stage.audit.paidCount:0)+"; real verified credits 0.");return true;}
    state=stage.state;lastLoaded={source:"main"};
    if(!saveCurrent())return false;
    const commit=W.commitImport(state,{now:now()});
    if(!commit.ok){const rec=W.recoverState(commit.state,{now:now()});state=rec.state;lastLoaded={source:"main"};saveCurrent();render();setErrors(commit.errors||["Import could not commit; previous state recovered."]);return false;}
    state=commit.state;lastLoaded={source:"main"};saveCurrent();render();showMessage(outcomeText(commit));
    return true;
  }
  $("workflowImportText").onclick=()=>{importText($("workflowPaste").value,null,null);};
  $("workflowFile").onchange=()=>{
    const input=$("workflowFile"),file=input.files&&input.files[0];
    if(!file)return;
    setErrors([]);showMessage("Reading local file: "+file.name);
    const reader=new FileReader();
    reader.onload=()=>{input.value="";importText(String(reader.result||""),file.name,null);};
    reader.onerror=()=>{input.value="";setErrors(["Could not read the local file."]);};
    reader.readAsText(file);
  };
  $("workflowLoadDemo").onclick=()=>{
    setErrors([]);setText("workflowExportInfo","Evidence export includes inputs, decisions, reasons, timestamps, hashes and the closed obligation list. Real verified credits: 0.");
    const demo=window.ClearReceiptDemoImport;
    if(!demo){setErrors(["Synthetic demo fixture is not embedded."]);return;}
    state=W.createEmptyState({now:now(),dataClass:"SYNTHETIC_DEMO"});
    const stage=W.stageImport(state,demo,{now:now(),format:"json",fileName:"local-demo-synthetic.json",dataClass:"SYNTHETIC_DEMO"});
    if(!stage.ok){setErrors(stage.errors||["Synthetic demo import refused."]);return;}
    state=stage.state;saveCurrent();
    const commit=W.commitImport(state,{now:now()});
    if(!commit.ok){setErrors(commit.errors||["Synthetic demo could not commit."]);return;}
    state=commit.state;lastLoaded={source:"main"};saveCurrent();render();
    showMessage("Synthetic local demo loaded: 1 fictional order, 1 origin record, 1 fictional booking. Closed 1; real verified credits 0. Click Add late duplicate to test one retry.");
  };
  $("workflowReplay").onclick=()=>{
    setErrors([]);
    if(!state.lastImport){setErrors(["No previous import to replay."]);return;}
    const res=W.applyImport(state,state.lastImport,{now:now(),format:"object"});
    if(!res.ok){setErrors(res.errors||["Replay refused."]);return;}
    if(res.outcome==="replay"){showMessage("Replay ignored (idempotent). State unchanged; closed obligations "+(res.audit?res.audit.paidCount:0)+"; real verified credits 0.");return;}
    state=res.state;lastLoaded={source:"main"};saveCurrent();render();showMessage(outcomeText(res));
  };
  $("workflowDuplicateDemo").onclick=()=>{
    setErrors([]);
    const ev=W.pickLateDuplicateEvent(state);
    if(!ev){setErrors(["No origin event is available to duplicate."]);return;}
    const lateAt=now();
    const res=W.applyDuplicate(state,ev,{now:lateAt,receivedAt:lateAt});
    if(!res.ok){setErrors(res.errors||["Duplicate replay refused."]);return;}
    state=res.state;lastLoaded={source:"main"};saveCurrent();render();showMessage(outcomeText(res));
  };
  $("workflowExport").onclick=()=>{
    setErrors([]);
    const record=W.buildEvidenceExport(state,{now:now()});
    lastExport=record;
    const blob=new Blob([JSON.stringify(record,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="clearreceipt-local-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    setText("workflowExportInfo","Evidence exported: "+record.closedObligationIds.length+" closed; realPaidCount "+record.realPaidCount+"; export hash "+record.hashes.exportSha256+".");
  };
  $("workflowReset").onclick=()=>{
    setErrors([]);
    W.clearState(storage);
    state=W.createEmptyState({now:now()});lastLoaded={source:"fresh"};saveCurrent();render();
    showMessage("Local state cleared. A fresh local state is saved.");
  };
  const loaded=W.loadPersistedState(storage,{now:now()});
  state=loaded.state;lastLoaded=loaded;
  if(loaded.recovered||loaded.source==="backup")saveCurrent();
  render();
  if(loaded.recovered)showMessage("Recovered to a consistent local state: incomplete staged import discarded; last committed state kept.");
  else if(loaded.source==="backup")showMessage("Recovered last valid local backup after unreadable main state.");
  else if(loaded.source==="main")showMessage("Restored saved local state ("+state.orders.length+" obligations, "+state.closedObligations.length+" closed).");
  else showMessage("No saved local state yet. Import a local JSON/CSV file or run the synthetic local demo.");
  if(loaded.errors.length)setErrors(loaded.errors);
  window.ClearReceiptWorkflowPage=Object.freeze({getState:()=>JSON.parse(JSON.stringify(state)),getLastExport:()=>lastExport?JSON.parse(JSON.stringify(lastExport)):null});
})();
