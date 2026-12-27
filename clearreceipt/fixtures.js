/* Fictional data only: all references, accounts and amounts are examples. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.ClearReceiptFixtures=api;})(typeof globalThis==="object"?globalThis:this,function(){
 const d="2026-12-23T", time=m=>d+"09:"+String(m).padStart(2,"0")+":00Z";
 const order=(id,flow="REDEMPTION",amountMinor=125000,reference="REF-"+id,destination="DEMO-RECV-001")=>({id,flow,amountMinor,currency:"EUR",reference,destination,createdAt:time(0)});
 const ev=(kind,source,providerId,orderId,m,extra={})=>({kind,source,providerId,orderId,at:time(m),receivedAt:time(m),verified:true,...extra});
 const pending=o=>ev("ORDER_PENDING","origin","pending-"+o.id,o.id,1);
 const burn=o=>ev("SHARES_BURNED","origin","burn-"+o.id,o.id,4);
 const chain=o=>ev("CHAIN_CONFIRMED","origin","chain-"+o.id,o.id,4);
 const sent=o=>ev("FUNDS_SENT","provider","send-"+o.id,o.id,5);
 const pendingExternal=o=>ev("PENDING_EXTERNAL","provider","external-"+o.id,o.id,6);
 const complete=o=>ev("PROVIDER_COMPLETED","provider","complete-"+o.id,o.id,7);
 const booked=(o,id="credit-"+o.id,extra={})=>ev("CREDIT_BOOKED","bank",id,null,8,{amountMinor:o.amountMinor,currency:o.currency,destination:o.destination,reference:o.reference,...extra});
 const provisional=o=>booked(o,"provisional-"+o.id,{kind:"CREDIT_PROVISIONAL"});
 const cancel=o=>ev("CANCELED","origin","cancel-"+o.id,o.id,3);
 const refund=o=>ev("REFUND_REPORTED","provider","refund-"+o.id,o.id,9);
 const reversal=(id)=>ev("CREDIT_REVERSED","bank","reverse-"+id,null,10,{reversesId:id});
 const caseOf=(id,title,subtitle,why,orders,events,expected)=>({id,title,subtitle,why,orders,events,expected});
 const a=order("WD-1042"), b=order("WD-1043"), s=order("SEP-205","SEP31",84000);
 const cases=[
 caseOf("burn-only","Burned, not booked","Redemption · no receiving credit","The issuer reports execution. The destination ledger has no final credit.",[a],[pending(a),burn(a),sent(a)],["AWAIT_CREDIT"]),
 caseOf("late-credit","Late credit, exact match","Redemption · replay three delivery paths","Execution comes first; a booked bank credit later closes the exact obligation.",[a],[pending(a),burn(a),sent(a),booked(a)],["PAID"]),
 caseOf("out-of-order","Out-of-order delivery","Redemption · credit arrives before execution notice","Credit occurred at :08, but the burn observed at :04 is delivered later. Arrival order does not rewrite event time.",[a],[pending(a),booked(a),{...burn(a),receivedAt:time(10)},{...burn(a),receivedAt:time(11)}],["PAID"]),
 caseOf("identical","Two identical payouts","Redemption · amount-only bank credit","Two pending obligations share amount and destination. One unreferenced credit cannot identify which one settled.",[a,b],[pending(a),pending(b),burn(a),burn(b),booked(a,"unbound",{reference:null})],["NEEDS_MATCH","NEEDS_MATCH"]),
 caseOf("identified","Only one of two paid","Redemption · exact reference","The same two obligations now have a bank reference for WD-1043. WD-1042 must remain open.",[a,b],[pending(a),pending(b),burn(a),burn(b),booked(b)],["AWAIT_CREDIT","PAID"]),
 caseOf("provisional","Provisional is not final","Redemption · unbooked credit","Receiver sees a pending credit but no final booked cash record.",[a],[pending(a),burn(a),provisional(a)],["AWAIT_CREDIT"]),
 caseOf("relay","Chain success, external pending","SEP-31 · receiving rail","A Stellar transfer is confirmed, yet the receiving anchor reports the external payment is pending.",[s],[pending(s),chain(s),pendingExternal(s)],["AWAIT_CREDIT"]),
 caseOf("provider-complete","Provider says complete","SEP-31 · missing independent receipt","Provider completion can signal delivery. This support desk's conservative policy still requires an independent destination credit.",[s],[pending(s),chain(s),pendingExternal(s),complete(s)],["AWAIT_CREDIT"]),
 caseOf("relay-paid","Recipient booked","SEP-31 · matched credit","A confirmed chain payment, completed provider report and matching external bank credit are all present.",[s],[pending(s),chain(s),complete(s),booked(s)],["PAID"]),
 caseOf("wrong-amount","Reference matches, amount wrong","Redemption · amount discrepancy","A credit carries the right reference but does not match the immutable expected net amount.",[a],[pending(a),burn(a),booked(a,"short-credit",{amountMinor:120000})],["REVIEW"]),
 caseOf("duplicate-retry","Webhook retry is harmless","Redemption · same stable event ID","Delivery timestamps differ while facts and stable IDs are identical; no new payment is counted.",[a],[pending(a),burn(a),{...burn(a),receivedAt:time(6)},booked(a),{...booked(a),receivedAt:time(12)}],["PAID"]),
 caseOf("duplicate-conflict","Conflicting duplicate","Redemption · reused credit ID","Two records share the same bank receipt ID but disagree about the amount. Freeze the pack.",[a],[pending(a),burn(a),booked(a),booked(a,"credit-"+a.id,{amountMinor:124900,receivedAt:time(12)})],["REVIEW"]),
 caseOf("double-credit","Two distinct credits","Redemption · duplicate payout suspect","Two separate booked credits reference one obligation. Treat it as a possible duplicate payout requiring review.",[a],[pending(a),burn(a),booked(a),booked(a,"second-credit")],["REVIEW"]),
 caseOf("refund","Refund is not beneficiary payment","SEP-31 · return reported","The receiving provider reports a refund; no matching beneficiary credit is available.",[s],[pending(s),chain(s),refund(s)],["REFUND_REPORTED"]),
 caseOf("reversed","Booked credit reversed","Redemption · reopen exception","A matching booked credit was followed by an authenticated reversal referencing its stable bank receipt ID.",[a],[pending(a),burn(a),booked(a),reversal("credit-"+a.id)],["REVERSED"]),
 caseOf("unauthenticated","Unverified receipt ignored","Redemption · untrusted input","A lookalike bank credit matches every field, but the adapter has not authenticated it.",[a],[pending(a),burn(a),booked(a,"fake-credit",{verified:false})],["AWAIT_CREDIT"]),
 caseOf("canceled","Order canceled","Redemption · no execution","Cancellation is not a payment. The fixture has no burn or final credit.",[a],[pending(a),cancel(a)],["CANCELED"])
 ];
 return {cases,helpers:{order,ev,booked,burn,chain,pending,sent,complete,refund,cancel,reversal,provisional,time}};
});
