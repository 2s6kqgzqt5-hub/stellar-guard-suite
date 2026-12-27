/* ClearReceipt | deterministic read-only settlement evidence reducer */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ClearReceipt = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  const POLICY = "clearreceipt/1.0";
  const trustedRoles = Object.freeze({
    ORDER_PENDING:"origin", SHARES_BURNED:"origin", CHAIN_CONFIRMED:"origin",
    FUNDS_SENT:"provider", PENDING_EXTERNAL:"provider", PROVIDER_COMPLETED:"provider",
    CANCELED:"origin", REFUND_REPORTED:"provider", CREDIT_BOOKED:"bank",
    CREDIT_PROVISIONAL:"bank", CREDIT_REVERSED:"bank"
  });
  const isString = x => typeof x==="string" && x.length>0 && x.length<=120;
  const validTime = s => typeof s==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString()===s.replace("Z",".000Z");
  const amountOk = n => Number.isSafeInteger(n) && n>0;
  const only = (obj, keys) => keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
  const sortedUnique = a=>Array.from(new Set(a)).sort();
  const result = (o,status,why,next,proof=[])=>({id:o.id,status,why,next,proof:sortedUnique(proof),amountMinor:o.amountMinor,currency:o.currency,destination:o.destination,reference:o.reference,flow:o.flow});
  function evidenceKey(e) { return e.source + ":" + e.providerId; }
  function semantic(e) {
    // Transport receipt time is deliberately excluded. Retry timestamp changes are not new facts.
    return JSON.stringify([e.kind,e.source,e.providerId,e.orderId??null,e.reference??null,e.amountMinor??null,e.currency??null,e.destination??null,e.at??null,e.reversesId??null,e.verified]);
  }
  function validOrder(o) {
    return o && only(o,["id","flow","amountMinor","currency","destination","reference","createdAt"]) &&
      isString(o.id) && ["REDEMPTION","SEP31"].includes(o.flow) && amountOk(o.amountMinor) &&
      /^[A-Z]{3}$/.test(o.currency) && isString(o.destination) && isString(o.reference) && validTime(o.createdAt);
  }
  function validEvent(e) {
    if (!e || !only(e,["kind","source","providerId","at","verified"]) || !Object.prototype.hasOwnProperty.call(trustedRoles,e.kind) ||
      e.source!==trustedRoles[e.kind] || !isString(e.providerId) || !validTime(e.at) || typeof e.verified!=="boolean") return false;
    if (e.receivedAt!==undefined && !validTime(e.receivedAt)) return false;
    if (e.kind==="CREDIT_BOOKED" || e.kind==="CREDIT_PROVISIONAL") {
      if (!amountOk(e.amountMinor) || !/^[A-Z]{3}$/.test(e.currency) || !isString(e.destination)) return false;
      if (e.reference!==null && e.reference!==undefined && !isString(e.reference)) return false;
      if (e.orderId!==null && e.orderId!==undefined && !isString(e.orderId)) return false;
      return true;
    }
    if (e.kind==="CREDIT_REVERSED") return isString(e.reversesId);
    return isString(e.orderId);
  }
  function reconcile(orders, events) {
    if (!Array.isArray(orders)||!Array.isArray(events)) throw new Error("Expected arrays for orders and events.");
    const errors=[], warnings=[], duplicateKeys=[], ignoredKeys=[], orphans=[];
    const validOrders=orders.filter((o,i)=>validOrder(o) ? true : (errors.push("Invalid obligation at index "+i),false));
    const byId=new Map(), byRef=new Map();
    for(const o of validOrders){
      if(byId.has(o.id))errors.push("Nonunique obligation ID "+o.id); byId.set(o.id,o);
      if(byRef.has(o.reference))errors.push("Nonunique obligation reference "+o.reference);byRef.set(o.reference,o);
    }
    const eventsByKey=new Map();
    for (const [index,e] of events.entries()){
      if(!validEvent(e)){errors.push("Invalid evidence at index "+index);continue;}
      if(!e.verified){ignoredKeys.push(evidenceKey(e));continue;}
      const key=evidenceKey(e);
      if(eventsByKey.has(key)){
        if(semantic(eventsByKey.get(key))!==semantic(e))errors.push("Conflicting records reuse stable ID "+key);
        else duplicateKeys.push(key);
        continue;
      }
      eventsByKey.set(key,e);
    }
    const admitted=[...eventsByKey.values()];
    const byOrder = new Map(validOrders.map(o=>[o.id,[]]));
    const credits = new Map(validOrders.map(o=>[o.id,[]]));
    const ambiguities = new Map(validOrders.map(o=>[o.id,[]]));
    const mismatch = new Map(validOrders.map(o=>[o.id,[]]));
    const provisional = new Map(validOrders.map(o=>[o.id,[]]));
    const bankBooked = new Map();
    const matches = (o,e)=>o.amountMinor===e.amountMinor && o.currency===e.currency && o.destination===e.destination;
    for(const e of admitted){
      if(e.kind==="CREDIT_REVERSED") continue;
      if(e.kind==="CREDIT_BOOKED"||e.kind==="CREDIT_PROVISIONAL"){
        if(e.kind==="CREDIT_BOOKED")bankBooked.set(e.providerId,e);
        const exactRef=e.reference ? byRef.get(e.reference):null;
        const exactId=e.orderId ? byId.get(e.orderId):null;
        if(exactRef && exactId && exactRef.id!==exactId.id){
          errors.push("Receipt "+e.providerId+" has conflicting order ID and reference");continue;
        }
        if(e.orderId && !exactId){
          errors.push("Receipt "+e.providerId+" points to unknown order ID");continue;
        }
        if(e.reference && !exactRef && exactId){
          mismatch.get(exactId.id).push(evidenceKey(e)+" references an unknown obligation");continue;
        }
        if(exactRef){
          const dest=exactRef;
          if(!matches(dest,e) || Date.parse(e.at)<Date.parse(dest.createdAt)){
            mismatch.get(dest.id).push(evidenceKey(e)+" amount, currency, destination or date mismatched");
          }else if(e.kind==="CREDIT_BOOKED")credits.get(dest.id).push(e);
          else provisional.get(dest.id).push(e);
        }else {
          // Never use amount/date/account similarity to choose an obligation, even if only one matches.
          const candidates=validOrders.filter(o=>matches(o,e)&&Date.parse(e.at)>=Date.parse(o.createdAt));
          if(exactId && !e.reference && !candidates.some(o=>o.id===exactId.id)) {
            mismatch.get(exactId.id).push(evidenceKey(e)+" order-only evidence does not match the obligation");
          }
          if(candidates.length)for(const o of candidates)ambiguities.get(o.id).push(evidenceKey(e));
          else orphans.push(evidenceKey(e));
        }
        continue;
      }
      const o=byId.get(e.orderId);
      if(!o){orphans.push(evidenceKey(e));continue;}
      if(Date.parse(e.at)<Date.parse(o.createdAt)){mismatch.get(o.id).push(evidenceKey(e)+" predates obligation");continue;}
      byOrder.get(o.id).push(e);
    }
    const reversals=new Map();
    for(const e of admitted.filter(e=>e.kind==="CREDIT_REVERSED")){
      const orig=bankBooked.get(e.reversesId);
      if(!orig){errors.push("Unmatched reversal "+evidenceKey(e));continue;}
      if(Date.parse(e.at)<Date.parse(orig.at)){errors.push("Reversal "+evidenceKey(e)+" predates credit");continue;}
      if(!reversals.has(orig.providerId))reversals.set(orig.providerId,[]);
      reversals.get(orig.providerId).push(e);
    }
    const rows=[];
    for(const o of validOrders){
      const own=byOrder.get(o.id), goodCredits=credits.get(o.id);
      const originKind=o.flow==="REDEMPTION"?"SHARES_BURNED":"CHAIN_CONFIRMED";
      const wrongKind=o.flow==="REDEMPTION"?"CHAIN_CONFIRMED":"SHARES_BURNED";
      const origin=own.filter(e=>e.kind===originKind);
      const refunded=own.filter(e=>e.kind==="REFUND_REPORTED");
      const canceled=own.filter(e=>e.kind==="CANCELED");
      const sent=own.filter(e=>["FUNDS_SENT","PENDING_EXTERNAL","PROVIDER_COMPLETED"].includes(e.kind));
      const candidates=goodCredits.concat(provisional.get(o.id));
      const ownProof=own.map(evidenceKey), creditProof=candidates.map(evidenceKey);
      const proof=ownProof.concat(creditProof, ambiguities.get(o.id));
      const next=(s,w,n,p=proof)=>rows.push(result(o,s,w,n,p));
      if(errors.length){next("REVIEW","Import has an integrity conflict; no obligations may be closed.", "Repair the conflicting or malformed evidence batch.");continue;}
      if(mismatch.get(o.id).length){next("REVIEW",mismatch.get(o.id).join("; "),"Reconcile against the exact final amount, currency, destination and event time.");continue;}
      if(own.some(e=>e.kind===wrongKind)){next("REVIEW","Origin evidence belongs to a different flow.","Check the obligation's rail and exact origin.");continue;}
      if(refunded.length && canceled.length){next("REVIEW","Cancellation and refund reports disagree.","Resolve with the provider before closure.");continue;}
      if(canceled.length && (origin.length || sent.length || candidates.length)){next("REVIEW","Cancellation conflicts with execution or payment evidence.","Check origin and receiver ledger.");continue;}
      if(canceled.length){next("CANCELED","Order canceled; no completed payment has been proven.","Close the order workflow without a PAID outcome.");continue;}
      if(refunded.length && (goodCredits.length || ambiguities.get(o.id).length)){next("REVIEW","Refund is reported alongside possible destination credits.","Confirm recipient and return receipts separately.");continue;}
      if(refunded.length){next("REFUND_REPORTED","Provider reports a refund, not a beneficiary credit.","Confirm the separate return receipt if refund accounting requires it.");continue;}
      if(goodCredits.length>1){next("REVIEW","More than one distinct booked credit claims this obligation.","Check for duplicate payout; do not initiate payment.");continue;}
      if(ambiguities.get(o.id).length){next("NEEDS_MATCH","Unreferenced credit matches amount, currency and destination only.","Obtain an authoritative order-to-credit reference.");continue;}
      if(goodCredits.length===1){
        const e=goodCredits[0], rev=reversals.get(e.providerId)??[];
        if(rev.length){next("REVERSED","The attributed booked credit has a verified reversal.","Reopen exception; verify current recipient balance.",proof.concat(rev.map(evidenceKey)));continue;}
        if(origin.length===0){next("CREDIT_BEFORE_ORIGIN","Booked credit matches, but independent origin execution evidence has not arrived.","Wait for origin proof; do not resend.");continue;}
        if(origin.every(a=>Date.parse(a.at)>Date.parse(e.at))){next("REVIEW","Booked credit predates all qualifying execution facts.","Resolve event-time inconsistency; do not close.");continue;}
        next("PAID","Origin execution plus one verified, exact, booked credit; no unresolved conflicts.","Record receipt in the support ledger. Do not initiate another payment.",origin.map(evidenceKey).concat([evidenceKey(e)]));continue;
      }
      if(origin.length){next("AWAIT_CREDIT","Origin executed; no matching final booked credit is available.","Request an authoritative receiver-side credit record. Do not resend.");continue;}
      if(sent.length){next("AWAIT_ORIGIN","Provider progress exists, but no independent origin execution or booked credit.","Reconcile origin proof and receiver-side evidence.");continue;}
      next("AWAIT_ORIGIN","The recorded obligation has no qualifying execution and final credit pair.","Wait for execution and final booked receipt.");
    }
    if(ignoredKeys.length)warnings.push("Ignored "+ignoredKeys.length+" unauthenticated synthetic record(s).");
    if(orphans.length)warnings.push("Unbound evidence retained, never automatically applied.");
    return {policy:POLICY,rows,errors:sortedUnique(errors),warnings,duplicateKeys:sortedUnique(duplicateKeys),duplicateCount:duplicateKeys.length,
      ignoredKeys:sortedUnique(ignoredKeys),orphans:sortedUnique(orphans),admittedCount:admitted.length,receivedCount:events.length,
      paidCount:rows.filter(r=>r.status==="PAID").length};
  }
  return Object.freeze({POLICY,reconcile});
});
