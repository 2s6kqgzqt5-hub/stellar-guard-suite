"use strict";
const {test}=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");const vm=require("node:vm");
const html=fs.readFileSync("SwapProof-Lab.html","utf8");
function mount(){
  let downloaded=null, blob=null, focused=null;
  class Element{
    constructor(tag,id){this.tagName=tag;this.id=id;this.children=[];this.listeners={};this.value="";this.textContent="";this.className="";this.disabled=false;}
    append(...xs){this.children.push(...xs);} replaceChildren(...xs){this.children=[...xs];}
    addEventListener(name,handler){(this.listeners[name]??=[]).push(handler);}
    dispatch(name){for(const handler of this.listeners[name]??[])handler({target:this});}
    click(){if(this.tagName==="a"&&this.download)downloaded={href:this.href,name:this.download};this.dispatch("click");}
    focus(){focused=this.id;}
  }
  const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element("node",m[1])]));
  const document={getElementById:id=>elements.get(id),createElement:tag=>new Element(tag)};
  for(const id of ["downloadReport"])elements.get(id).disabled=true;
  const ctx=vm.createContext({document,console,Blob,crypto:require("node:crypto").webcrypto,TextEncoder,URL:{createObjectURL:b=>{blob=b;return "blob:fixture";},revokeObjectURL(){}},setTimeout:fn=>{fn();}});
  vm.runInContext("globalThis.window=globalThis;",ctx);
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert.equal(scripts.length,6);
  for(const [i,src]of scripts.entries())vm.runInContext(src,ctx,{filename:"inline-"+i+".js"});
  return {$:id=>elements.get(id),ctx,getDownload:()=>downloaded,getBlob:()=>blob,getFocus:()=>focused};
}
test("standalone entrypoint renders quote-only verdict without requiring setup",()=>{
 const {$}=mount();assert.equal($("verdictTitle").textContent,"Quote only");assert.equal($("strictVerdict").textContent,"No settled output established");assert.equal($("naiveVerdict").textContent,"“Completed”");assert.equal($("timeline").children.length,1);assert.ok($("scenarioSelect").children.length>=41);
});
test("one click runs entire acceptance matrix and exposes exact counts",()=>{
 const {$,ctx}=mount();$("runAll").click();assert.equal($("total").textContent,ctx.SwapProofFixtures.length+"/"+ctx.SwapProofFixtures.length);assert.equal($("strictFalse").textContent,"0");assert.equal($("suiteBody").children.length,ctx.SwapProofFixtures.length);assert.equal($("downloadReport").disabled,false);
});
test("inspect 428 case by dropdown and correct remediation",()=>{
 const {$}=mount();$("scenarioSelect").value="trustline";$("scenarioSelect").dispatch("change");assert.equal($("verdictTitle").textContent,"Trustline prerequisite");assert.match($("verdictNext").textContent,/explicit wallet approval/);assert.equal($("strictVerdict").textContent,"No settled output established");
});
test("safe success example remains labelled simulated and local",()=>{
 const {$}=mount();$("example").click();assert.equal($("verdictLabel").textContent,"SIMULATED RECONCILIATION (not real funds)");assert.equal($("strictVerdict").textContent,"Fixture consistent");assert.equal($("timeline").children.length,4);
});
test("copy fixture, mutate and evaluate; invalid input handled",()=>{
 const {$}=mount();$("example").click();$("loadExample").click();const t=JSON.parse($("customJson").value);t.events.pop();$("customJson").value=JSON.stringify(t);$("runCustom").click();assert.equal($("verdictTitle").textContent,"Signed, not submitted");$("customJson").value="{broken";$("runCustom").click();assert.match($("customError").textContent,/Invalid trace:/);assert.equal($("verdictTitle").textContent,"Invalid trace — not evaluated");assert.equal($("strictVerdict").textContent,"No settled output established");
});
test("suite matrix row selects case from same code path",()=>{
 const {$,getFocus}=mount();$("runAll").click();const row=$("suiteBody").children[3];row.children[0].children[0].click();assert.equal($("verdictTitle").textContent,"Trustline prerequisite");assert.equal(getFocus(),"scenarioSelect");
});
test("report download has actual fixture outcomes and no raw secret data",async()=>{
 const {$,getDownload,getBlob}=mount();$("runAll").click();$("downloadReport").click();assert.equal(getDownload().name,"swapproof-qa.json");const report=JSON.parse(await getBlob().text());assert.equal(report.type,"SYNTHETIC_OFFLINE");assert.ok(report.cases.every(c=>c.pass));assert.ok(report.cases.every(c=>!("trace" in c)));
});


test("real captured public evidence uses the exact standalone entrypoint and cannot imply execution",async()=>{
 const {$,ctx}=mount();await ctx.PublicPathInitial;
 assert.match($("publicAmounts").textContent,/10\.0000000 XLM .*1\.1527220 USDC/);
 assert.match($("publicMode").textContent,/no network refresh/);
 $("publicReplay").click();await ctx.PublicPathLast;
 assert.match($("publicMode").textContent,/HISTORICAL REPLAY.*not a live quote/);
 assert.equal($("publicState").textContent,"OBSERVED PATH ONLY");
 const d=JSON.parse($("publicDecision").textContent);
 for(const k of ["transaction_built","signed","submitted","confirmed","reconciled","execution_fee_verified","soroswap_quote_verified","live_integration"])assert.equal(d[k],false,k);
 assert.equal(d.observation.exact_quote_ledger,null);
 assert.equal(d.observation.fee_observations.actual_fee,null);
 $("publicCheck").click();await ctx.PublicPathLast;assert.match($("publicMode").textContent,/LOCAL CLOCK CHECK/);
});
