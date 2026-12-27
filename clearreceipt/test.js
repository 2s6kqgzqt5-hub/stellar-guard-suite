const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {reconcile}=require("./engine"), {cases,helpers}=require("./fixtures");
const {order,ev,booked,burn,chain,pending,sent,refund,cancel,reversal,provisional,time}=helpers;
const a=order("WD-T1"),b=order("WD-T2"),s=order("SEP-T1","SEP31",25000);
const run=(o,e)=>reconcile(o,e), statuses=(o,e)=>run(o,e).rows.map(r=>r.status);
for(const c of cases)test("fixture: "+c.id,()=>{
 assert.deepEqual(statuses(c.orders,c.events),c.expected);
 assert.equal(run(c.orders,c.events).rows.filter((r,i)=>r.status==="PAID"&&c.expected[i]!=="PAID").length,0);
});
test("burn only and provider sent only never paid",()=>{assert.deepEqual(statuses([a],[burn(a),sent(a)]),["AWAIT_CREDIT"]);assert.deepEqual(statuses([a],[sent(a)]),["AWAIT_ORIGIN"]);});
test("credit alone held until execution arrives",()=>{assert.deepEqual(statuses([a],[booked(a)]),["CREDIT_BEFORE_ORIGIN"]);assert.deepEqual(statuses([a],[booked(a),burn(a)]),["PAID"]);});
test("late same ID does not regress PAID",()=>{assert.deepEqual(statuses([a],[burn(a),booked(a),{...burn(a),receivedAt:time(13)},pending(a)]),["PAID"]);});
test("retry duplicate stable IDs are counted but no additional proof",()=>{
 const d=run([a],[burn(a),booked(a),{...burn(a),receivedAt:time(13)}, {...booked(a),receivedAt:time(14)}]);
 assert.equal(d.duplicateCount,2);assert.equal(d.paidCount,1);assert.deepEqual(d.rows[0].proof,["bank:credit-WD-T1","origin:burn-WD-T1"]);
});
test("wrong amount: short and over both hold",()=>{for(const value of [a.amountMinor-1,a.amountMinor+1])assert.deepEqual(statuses([a],[burn(a),booked(a,"wrong",{amountMinor:value})]),["REVIEW"]);});
test("wrong currency or destination holds",()=>{for(const extra of [{currency:"USD"},{destination:"DEMO-ELSEWHERE"}])assert.deepEqual(statuses([a],[burn(a),booked(a,"wrong",extra)]),["REVIEW"]);});
test("single unreferenced match is not enough",()=>assert.deepEqual(statuses([a],[burn(a),booked(a,"unref",{reference:null})]),["NEEDS_MATCH"]));
test("one identical reference can only close one obligation",()=>assert.deepEqual(statuses([a,b],[burn(a),burn(b),booked(b)]),["AWAIT_CREDIT","PAID"]));
test("unknown reference and unknown order ID cannot be closed",()=>{
 assert.deepEqual(statuses([a],[burn(a),booked(a,"wrongref",{reference:"UNKNOWN"})]),["NEEDS_MATCH"]);
 assert.deepEqual(statuses([a],[burn(a),booked(a,"wrongid",{orderId:"UNKNOWN"})]),["REVIEW"]);
});
test("known ID but missing reference is not independent relationship proof",()=>assert.deepEqual(statuses([a],[burn(a),booked(a,"id-only",{orderId:a.id,reference:null})]),["NEEDS_MATCH"]));
test("identity conflicts freeze",()=>assert.deepEqual(statuses([a,b],[burn(a),burn(b),booked(a,"bad",{orderId:b.id})]),["REVIEW","REVIEW"]));
test("duplicate obligation reference freezes both",()=>assert.deepEqual(statuses([a,{...b,reference:a.reference}],[burn(a),booked(a)]),["REVIEW","REVIEW"]));
test("reused stable ID with conflicting fields refuses PAID",()=>assert.deepEqual(statuses([a],[burn(a),booked(a),booked(a,"credit-"+a.id,{amountMinor:1})]),["REVIEW"]));
test("distinct same-value credits risk double payout",()=>assert.deepEqual(statuses([a],[burn(a),booked(a),booked(a,"another")]),["REVIEW"]));
test("provider role cannot impersonate bank source",()=>assert.deepEqual(statuses([a],[burn(a),booked(a,"bad-role",{source:"provider"})]),["REVIEW"]));
test("unverified origin or bank never creates a PAID label",()=>{
 assert.deepEqual(statuses([a],[{...burn(a),verified:false},booked(a)]),["CREDIT_BEFORE_ORIGIN"]);
 assert.deepEqual(statuses([a],[burn(a),booked(a,"unverified",{verified:false})]),["AWAIT_CREDIT"]);
});
test("provisional cannot satisfy receipt gate",()=>assert.deepEqual(statuses([a],[burn(a),provisional(a)]),["AWAIT_CREDIT"]));
test("bad timestamp and incorrect origin class fail closed",()=>{
 assert.deepEqual(statuses([a],[burn(a),booked(a,"bad-time",{at:"invalid"})]),["REVIEW"]);
 assert.deepEqual(statuses([a],[chain(a),booked(a)]),["REVIEW"]);
});
test("credit cannot precede origin event occurrence",()=>{
 assert.deepEqual(statuses([a],[burn(a),booked(a,"old",{at:time(2)})]),["REVIEW"]);
});
test("cancel conflict with credit or origin fails closed",()=>{
 assert.deepEqual(statuses([a],[cancel(a),burn(a)]),["REVIEW"]);assert.deepEqual(statuses([a],[cancel(a),booked(a)]),["REVIEW"]);
});
test("refund + destination credit cannot label paid",()=>assert.deepEqual(statuses([s],[chain(s),booked(s),refund(s)]),["REVIEW"]));
test("verified reversal reopens; unmatched reversal blocks",()=>{
 assert.deepEqual(statuses([a],[burn(a),booked(a),reversal("credit-WD-T1")]),["REVERSED"]);
 assert.deepEqual(statuses([a],[burn(a),booked(a),reversal("unknown")]),["REVIEW"]);
});
test("malformed amount: float, overflow, string all rejected",()=>{
 for(const amountMinor of [0,1.1, Number.MAX_SAFE_INTEGER+1,"125000"])assert.deepEqual(statuses([a],[burn(a),booked(a,"bad",{amountMinor})]),["REVIEW"]);
});
test("order-independent final result over all 24 permutations of four distinct facts",()=>{
 const e=[pending(a),burn(a),sent(a),booked(a)];
 const perm=x=>x.length===0?[[]]:x.flatMap((v,i)=>perm(x.filter((_,j)=>i!==j)).map(rest=>[v,...rest]));
 const permutations=perm(e);assert.equal(permutations.length,24);
 const final=run([a],e).rows[0];
 for(const p of permutations)assert.deepEqual(run([a],p).rows[0],final);
});
test("all ambiguous-case permutations remain unpaid",()=>{
 const e=[burn(a),burn(b),booked(a,"no-ref",{reference:null})];const perm=x=>x.length===0?[[]]:x.flatMap((v,i)=>perm(x.filter((_,j)=>i!==j)).map(rest=>[v,...rest]));
 for(const p of perm(e))assert.deepEqual(statuses([a,b],p),["NEEDS_MATCH","NEEDS_MATCH"]);
});
test("all partial replay prefixes with missing one proof remain unpaid",()=>{
 const events=[pending(a),burn(a),sent(a),booked(a)];
 for(const e of [[events[0],events[1],events[2]],[events[0],events[2],events[3]],[events[0],events[1]]])assert.equal(run([a],e).paidCount,0);
});
test("all negative expected outcomes produce no false PAID; compare illustrative naive",()=>{
 let actualFalse=0,baselineFalse=0,positive=0,negative=0;
 for(const c of cases){
  const d=run(c.orders,c.events);
  for(let i=0;i<c.orders.length;i++){
   const expected=c.expected[i]==="PAID", naive=c.events.some(e=>e.verified&&e.orderId===c.orders[i].id&&["SHARES_BURNED","CHAIN_CONFIRMED","PROVIDER_COMPLETED"].includes(e.kind));
   if(expected)positive++;else negative++;
   if(d.rows[i].status==="PAID"&&!expected)actualFalse++;
   if(naive&&!expected)baselineFalse++;
  }
 }
 assert.equal(actualFalse,0);assert.equal(positive,5);assert.equal(negative,14);assert.equal(baselineFalse,13);
 console.log("fixture comparison: positive="+positive+" negative="+negative+" guarded false PAID="+actualFalse+" illustrative naive false PAID="+baselineFalse);
});
test("self-contained HTML has exact shared tested engine and fixture sources, no dependencies",()=>{
 const h=fs.readFileSync(path.join(__dirname,"ClearReceipt.html"),"utf8");
 const engine=fs.readFileSync(path.join(__dirname,"engine.js"),"utf8"),fixture=fs.readFileSync(path.join(__dirname,"fixtures.js"),"utf8");
 assert.ok(h.includes(engine));assert.ok(h.includes(fixture));assert.ok(!/<script[^>]+src=/i.test(h));assert.ok(!/<link[^>]+href=/i.test(h));
 assert.ok(h.includes("connect-src 'none'"));assert.ok(h.includes("No evidence was evaluated"));assert.ok(h.includes('<b id="paidCount">—</b>'));assert.ok(h.includes(".grid>section{grid-row:1}"));assert.ok(h.includes("min-height:44px"));assert.ok(h.includes("Replay complete"));assert.ok(!h.includes("/*__ENGINE__*/"));
});