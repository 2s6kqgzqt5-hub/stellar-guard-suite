const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const h=fs.readFileSync(path.join(__dirname,"ClearReceipt.html"),"utf8");
const scripts=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
class Element{
 constructor(){this.children=[];this.dataset={};this.attributes={};this.listeners={};this.className="";this._text="";this.disabled=false;this.hidden=false;this.value="";}
 appendChild(n){this.children.push(n);return n;}replaceChildren(...nodes){this.children=[...nodes];this._text="";}
 set textContent(s){this._text=String(s);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent).join("");}
 setAttribute(k,v){this.attributes[k]=String(v);}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f);}click(){if(!this.disabled)for(const f of this.listeners.click??[])f({target:this});}focus(){this.focused=true;}
}
function boot(){
 const ids=new Map([...h.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const document={getElementById:id=>ids.get(id),createElement:()=>new Element(),body:new Element()};
 let downloads=[]; const links=[]; const ctx=vm.createContext({document,console,Intl,Blob,URL:{createObjectURL:blob=>{downloads.push(blob);return "blob:review"},revokeObjectURL:()=>{}},setTimeout:()=>0});ctx.window=ctx;
 for(const script of scripts)new vm.Script(script).runInContext(ctx);
 return {el:id=>ids.get(id),ctx,downloads};
}
test("actual embedded HTML starts with real testnet origin but no external credit",()=>{
 const {el}=boot();assert.equal(el("integrationMode").textContent,"BUILT-IN PUBLIC TESTNET SNAPSHOT");
 assert.equal(el("integrationOrigin").textContent,"TESTNET CONFIRMED");assert.equal(el("integrationDecision").textContent,"AWAIT BOOKED CREDIT");
 assert.equal(el("integrationRealPaid").textContent,"0");assert.match(el("integrationProof").textContent,/27695959169351681/);
 assert.equal(el("integrationErrors").hidden,true);
});
test("fictional credit and late duplicate are distinctly displayed in exact UI",()=>{
 const {el}=boot();el("integrationBooked").click();assert.equal(el("integrationDecision").textContent,"DEMO-ONLY PAID");
 assert.match(el("integrationNotice").textContent,/SIMULATION ONLY/);assert.equal(el("integrationRealPaid").textContent,"0");
 el("integrationRetry").click();assert.equal(el("integrationDuplicates").textContent,"1");assert.equal(el("integrationDecision").textContent,"DEMO-ONLY PAID");
 el("integrationLoad").click();assert.equal(el("integrationDecision").textContent,"AWAIT BOOKED CREDIT");assert.equal(el("integrationDuplicates").textContent,"0");
});
test("pasting exact public snapshot stays untrusted and, importantly, cannot trigger fictional closure controls",()=>{
 const {el}=boot();el("integrationExample").click();assert.ok(el("integrationInput").focused);
 assert.match(el("integrationInput").value,/clearreceipt.horizon_origin_review.v1/);el("integrationReview").click();
 assert.equal(el("integrationMode").textContent,"UNTRUSTED IMPORT · STRUCTURE ONLY");assert.equal(el("integrationDecision").textContent,"AWAIT AUTHENTICATED ORIGIN");
 assert.equal(el("integrationBooked").disabled,true);assert.equal(el("integrationRetry").disabled,true);assert.equal(el("integrationRealPaid").textContent,"0");
});
test("pasted inconsistent amount and malformed JSON fail closed in actual HTML",()=>{
 const {el}=boot();el("integrationExample").click();const p=JSON.parse(el("integrationInput").value);p.captures[0].operation.amount="121.0000000";
 el("integrationInput").value=JSON.stringify(p);el("integrationReview").click();assert.equal(el("integrationDecision").textContent,"REVIEW REQUIRED");assert.equal(el("integrationErrors").hidden,false);
 el("integrationInput").value="<script>bad";el("integrationReview").click();assert.equal(el("integrationDecision").textContent,"REVIEW REQUIRED");assert.equal(el("integrationRealPaid").textContent,"0");
});
test("actual integration export distinguishes fictional settlement from actual credit",async()=>{
 const {el,downloads}=boot();el("integrationBooked").click();el("integrationExport").click();assert.equal(downloads.length,1);
 const x=JSON.parse(await downloads[0].text());assert.equal(x.fictionalCredit,true);assert.equal(x.actualExternalCreditVerified,false);
 assert.equal(x.realPaidCount,0);assert.equal(x.decision,"DEMO_ONLY_PAID");assert.equal(x.simulationDecision,"PAID");
 assert.equal(x.sourceAuthenticated,false);assert.equal(x.publicObservationAdmitted,true);
});
test("local demo UI exports one-to-one decision record with one retry and zero real credits",async()=>{
 const {el,downloads}=boot();
 el("integrationBooked").click();el("integrationRetry").click();
 assert.equal(el("integrationDecision").textContent,"DEMO-ONLY PAID");assert.equal(el("integrationDuplicates").textContent,"1");
 assert.equal(el("integrationRealPaid").textContent,"0");assert.match(el("integrationNotice").textContent,/One booked credit closes exactly one obligation/);
 el("integrationExport").click();assert.equal(downloads.length,1);
 const x=JSON.parse(await downloads[0].text());
 assert.equal(x.rule,"one booked credit closes exactly one obligation");assert.equal(x.oneBookedCreditClosesOneObligation,true);
 assert.equal(x.closedObligations.length,1);assert.equal(x.closedObligations[0].id,"DEMO-SEP31-001");assert.equal(x.closedObligations[0].status,"PAID");
 assert.equal(x.duplicateCount,1);assert.equal(x.realPaidCount,0);assert.equal(x.actualExternalCreditVerified,false);
 assert.equal(x.fictionalCredit,true);assert.equal(x.decision,"DEMO_ONLY_PAID");
});

