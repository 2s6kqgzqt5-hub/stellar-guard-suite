const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const h=fs.readFileSync(path.join(__dirname,"ClearReceipt.html"),"utf8");
const scripts=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
class Element{
 constructor(tag="div"){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attributes={};this.listeners={};this.className="";this._text="";this.disabled=false;this.hidden=false;}
 appendChild(n){this.children.push(n);return n;}
 replaceChildren(...nodes){this.children=[...nodes];this._text="";}
 set textContent(s){this._text=String(s);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join("");}
 setAttribute(k,v){this.attributes[k]=String(v);}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
 click(){if(!this.disabled)for(const f of this.listeners.click??[])f({target:this});}
 focus(){this.focused=true;}
}
const ids=new Map([...h.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const root={children:[...ids.values()]};const select=(cls)=>{const out=[];const walk=n=>{if(n.className?.split(/\s+/).includes(cls))out.push(n);for(const c of n.children??[])walk(c);};walk(root);return out;};
const document={getElementById:id=>ids.get(id),createElement:t=>new Element(t),querySelectorAll:q=>select(q.slice(1)),body:new Element("body")};
const ctx=vm.createContext({document,console,Intl,Blob,URL,setTimeout});ctx.window=ctx;
for(const script of scripts)new vm.Script(script).runInContext(ctx);
const el=id=>document.getElementById(id),button=i=>select("case-btn")[i],status=()=>select("order-card").map(n=>n.dataset.status);
test("actual embedded script renders initial exact safe refusal",()=>{
 assert.equal(el("caseTitle").textContent,"Burned, not booked");assert.equal(el("paidCount").textContent,"0");assert.deepEqual(status(),["AWAIT_CREDIT"]);assert.equal(el("baselineText").textContent,"1 marked paid");assert.equal(select("case-btn").length,17);
});
test("actual button handlers replay exact credit pending then matched",()=>{
 el("showLate").click();assert.equal(el("progress").textContent,"Evidence 3 / 4");assert.deepEqual(status(),["AWAIT_CREDIT"]);assert.ok(el("next").focused);assert.equal(el("next").textContent,"Add final booked credit");assert.equal(el("next").className,"btn primary");
 el("next").click();assert.deepEqual(status(),["PAID"]);assert.equal(el("paidCount").textContent,"1");assert.equal(el("next").disabled,true);
});
test("reset then replay returns to verified sample status",()=>{
 el("reset").click();assert.equal(el("progress").textContent,"Evidence 0 / 4");assert.deepEqual(status(),["AWAIT_ORIGIN"]);assert.equal(el("paidCount").textContent,"0");el("all").click();assert.deepEqual(status(),["PAID"]);
});
test("identical amount rows are genuinely held until reference",()=>{
 button(3).click();assert.deepEqual(status(),["NEEDS_MATCH","NEEDS_MATCH"]);button(4).click();assert.deepEqual(status(),["AWAIT_CREDIT","PAID"]);
});
test("duplicate conflict and reversal handled by actual render",()=>{
 button(11).click();assert.deepEqual(status(),["REVIEW"]);assert.equal(el("alerts").hidden,false);
 button(14).click();assert.deepEqual(status(),["REVERSED"]);assert.equal(el("paidCount").textContent,"0");
});
test("all-scenarios button checks fixture and shows result",()=>{
 el("testAll").click();assert.ok(el("checks").textContent.includes("17/17 scenarios passed"));assert.ok(el("checks").textContent.includes("0 false PAID"));
});