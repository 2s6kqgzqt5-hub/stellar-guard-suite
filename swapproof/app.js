(function(){
"use strict";
const engine=window.SwapProof, fixtures=window.SwapProofFixtures;
const $=id=>document.getElementById(id);
let current=fixtures[0],lastSuite=null,lastResult=null;
const make=(tag,text,klass)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(klass)el.className=klass;return el;};
function render(trace,scenario){
  const result=engine.judge(trace);const naive=engine.naive(trace);lastResult=result;
  $("scenarioWhy").textContent=scenario?scenario.why:"Custom normalized evidence; this is consistency checking, not verification of a real receipt.";
  $("expectation").textContent=scenario?"Expected disposition: "+scenario.expected+" · synthetic fixture":"Custom trace · no declared expected result";
  $("traceInput").textContent=JSON.stringify(trace,null,2);
  const verdict=$("verdict");verdict.className="verdict"+(result.reconciled?" good":(["BLOCKED","FAILED","EXPIRED","INPUT_ERROR","UNSIMULATED"].includes(result.phase)?" bad":""));
  $("verdictLabel").textContent=result.reconciled?"SIMULATED RECONCILIATION (not real funds)":result.phase==="READY_TO_SIGN"?"MANUAL REVIEW ONLY":"NOT RECONCILED";
  $("verdictTitle").textContent=result.title;
  $("verdictNext").textContent=result.next;
  $("naiveVerdict").textContent=naive?"“Completed”": "Not completed";$("naiveVerdict").className=naive&&!result.reconciled?"wrong":"";
  $("strictVerdict").textContent=result.reconciled?"Fixture consistent":"No settled output established";$("strictVerdict").className=result.reconciled?"ok":"";
  const timeline=$("timeline");timeline.replaceChildren();
  result.records.forEach(r=>{const li=make("li");li.append(make("strong",(r.at==null?"":("t+"+r.at+" s · "))+r.type+" → "+r.state),make("span",r.detail));timeline.append(li);});
  $("decisionJson").textContent=JSON.stringify(result,null,2);
}
function pick(id){const f=fixtures.find(x=>x.id===id);if(!f)return;current=f;$("scenarioSelect").value=id;render(f.trace,f);}
function runSuite(){
  lastSuite=engine.suite(fixtures);
  const pass=lastSuite.filter(x=>x.pass).length, strict=lastSuite.filter(x=>x.strictReconciled&&!x.expectedReconciled).length, naive=lastSuite.filter(x=>x.naiveReconciled&&!x.expectedReconciled).length;
  $("total").textContent=pass+"/"+lastSuite.length;$("totalLabel").textContent=pass===lastSuite.length?"All expected dispositions matched":"Unexpected dispositions found";
  $("strictFalse").textContent=String(strict);$("strictFalse").className=strict?"bad":"good";$("naiveFalse").textContent=String(naive);
  $("suiteIntro").textContent=pass+" of "+lastSuite.length+" synthetic expectations matched · "+strict+" strict false successes. The selected individual case above is unchanged.";
  const tbody=$("suiteBody");tbody.replaceChildren();
  lastSuite.forEach(x=>{const row=make("tr"),td=make("td"),button=make("button",x.title);button.type="button";button.addEventListener("click",()=>{pick(x.id);$("scenarioSelect").focus();});td.append(button);row.append(td,make("td",x.expected),make("td",x.actual));const status=make("td");status.append(make("span",x.pass?"PASS":"FAIL","tag "+(x.pass?"pass":"fail")));row.append(status,make("td",x.naiveReconciled&&!x.expectedReconciled?"Yes":"No"));tbody.append(row);});
  $("downloadReport").disabled=false;
}
fixtures.forEach(f=>{const o=make("option",f.title);o.value=f.id;$("scenarioSelect").append(o);});
$("scenarioSelect").addEventListener("change",e=>pick(e.target.value));
$("runAll").addEventListener("click",runSuite);
$("example").addEventListener("click",()=>pick("success-api"));
$("loadExample").addEventListener("click",()=>{$("customJson").value=JSON.stringify(current.trace,null,2);$("customError").textContent="";});
$("runCustom").addEventListener("click",()=>{try{const raw=$("customJson").value;if(raw.length>300000)throw new Error("Trace exceeds 300 KB local limit.");const t=JSON.parse(raw);$("customError").textContent="";render(t,null);}catch(e){render(null,null);$("verdictTitle").textContent="Invalid trace — not evaluated";$("verdictNext").textContent="Correct the JSON and evaluate again. Previous result cleared.";$("customError").textContent="Invalid trace: "+e.message;}});
$("downloadReport").addEventListener("click",()=>{if(!lastSuite)return;const report={schema:"swapproof.qa.v1",type:"SYNTHETIC_OFFLINE",generatedAt:new Date().toISOString(),cases:lastSuite.map(({id,title,expected,actual,pass,expectedReconciled,naiveReconciled,strictReconciled})=>({id,title,expected,actual,pass,expectedReconciled,naiveReconciled,strictReconciled})),limitations:"Fixture consistency only; no live swaps, chain verification, keys, XDR, funds or private identity."};const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="swapproof-qa.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),500);});
pick("quote-only");
})();
