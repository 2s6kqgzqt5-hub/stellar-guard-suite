/* SwapProof Lab v0.1 — offline normalized trace classifier, no network or wallet. */
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory();
  else root.SwapProof=factory();
})(typeof globalThis!=="undefined"?globalThis:this, function(){
"use strict";
const states={
  NEED_QUOTE:["No quote","Request a fresh quote from your integration."],
  QUOTED:["Quote only","A price estimate is not a transaction or payment."],
  REQUOTE:["Quote invalidated","Refresh the quote and build again; show the changed terms."],
  TRUSTLINE:["Trustline prerequisite","Do not label this a swap. Obtain explicit wallet approval for the prerequisite, confirm it, then requote/build."],
  PREREQUISITE:["Prerequisite outstanding","Confirm required prerequisite(s) in order. Build the swap again before signing."],
  UNSIMULATED:["Not safe to sign","The inline-prerequisite swap was not simulated. After prerequisites, simulate and assemble the swap per official docs; do not sign this build."],
  READY_TO_SIGN:["Build ready for review","The recorded build passed this policy. Wallet review and user authorization are still required."],
  SIGNED:["Signed, not submitted","A signature does not establish payment or settlement."],
  PENDING:["Confirmation pending","Look up the recorded transaction hash; do not submit a duplicate."],
  RETRY_BACKOFF:["Temporary route or rate failure","Wait and retry only the read/build stage with bounded backoff; honor Retry-After when present."],
  OUTCOME_UNKNOWN:["Submission outcome unknown","Reconcile the known hash through the network before considering any further attempt."],
  CONFIRMED_UNRECONCILED:["Network success; output unverified","Network success is recorded but the expected swap output is not proven by this trace."],
  RECONCILED:["Fixture output reconciled","Recorded confirmed swap output matches the intended asset, recipient and minimum. This is trace consistency, not a cryptographic audit."],
  FAILED:["Failed","Do not resend this signed XDR. Review the error, then quote/build again when safe."],
  INPUT_ERROR:["Input or integration error","Fix the input or account state; do not retry unchanged."],
  EXPIRED:["Build expired","Discard this build. Quote and build again."],
  BLOCKED:["Trace rejected","Missing, contradictory or out-of-order evidence; inspect the event and restart the test with correct observations."]
};
const MAX_QUOTE_AGE_SECONDS=60; // Local conservative integration acceptance policy, not API TTL.
const platforms=new Set(["aggregator","router","sdex"]), networks=new Set(["mainnet","testnet"]);
const hashOK=x=>typeof x==="string" && /^[0-9a-f]{64}$/.test(x);
const idOK=x=>typeof x==="string" && /^[a-zA-Z0-9_.:-]{1,100}$/.test(x);
const intOK=x=>typeof x==="string" && /^(0|[1-9][0-9]{0,78})$/.test(x);
const pos=x=>intOK(x) && BigInt(x)>0n;
const bool=x=>typeof x==="boolean";
const sec=x=>Number.isSafeInteger(x)&&x>=0&&x<1e12;
const eventTypes=new Set(["quote","build","prerequisite_confirmed","signed","rpc_pending","send_result","rpc_result","error","clock"]);
function judge(trace){
  let phase="NEED_QUOTE", quote=null, build=null, signed=null, signedAt=null, signedHash=null, txHash=null, last=-1, pendingPrereq=false;
  let terminal=null, records=[], settledFingerprint=null;
  let reasons=[], observedAt=null;
  const snapshot=()=>({phase,title:states[phase][0],next:states[phase][1],reconciled:phase==="RECONCILED",txHash,observedAt,records,reasons});
  const finish=(p,why)=>{phase=p;reasons.push(why);};
  const block=why=>{finish("BLOCKED",why);terminal="BLOCKED";};
  const clear=()=>{quote=null;build=null;signed=null;signedAt=null;signedHash=null;pendingPrereq=false;};
  const reject=(why,i)=>{block(why);records.push({index:i,type:"validation",state:phase,detail:why});return snapshot();};
  if(!trace||typeof trace!=="object"||Array.isArray(trace)||trace.schema!=="swapproof.trace.v1"||!trace.intent||!Array.isArray(trace.events)||trace.events.length===0||trace.events.length>100) return reject("Expected schema swapproof.trace.v1, one intent and 1–100 normalized events.",-1);
  const intent=trace.intent;
  if(!networks.has(intent.network)||!idOK(intent.intentId)||!idOK(intent.recipient)||!idOK(intent.assetIn)||!idOK(intent.assetOut)||intent.assetIn===intent.assetOut||!pos(intent.amountIn)||!pos(intent.minOut)) return reject("Intent requires explicit network, identifiers, distinct assets, positive decimal-string amount and minimum output.",-1);
  const isNetwork=e=>e.network===intent.network&&e.intentId===intent.intentId;
  const sameAssets=e=>e.assetIn===intent.assetIn&&e.assetOut===intent.assetOut;
  const current=(e)=>build && signed && e.buildId===build.id && signed===build.id && isNetwork(e);
  const exactHash=e=>hashOK(e.txHash)&&e.txHash===signedHash;
  const submissionBound=e=>sec(e.submittedAt)&&e.submittedAt>=signedAt&&e.submittedAt<build.expiry&&e.submittedAt<=e.at;
  function confirmation(e){
    if(!current(e)||!submissionBound(e)||!exactHash(e)||!Number.isSafeInteger(e.ledger)||e.ledger<=0) {block("Confirmation missing exact signed-build, network, valid hash or positive ledger binding.");return;}
    if(txHash && txHash!==e.txHash){block("Receipt hash differs from observed submission hash.");return;}
    txHash=e.txHash;
    const result=e.result;
    if(!result || result.type!=="swap"||!pos(result.amountOut)||!pos(result.amountIn)||result.assetIn!==intent.assetIn||result.asset!==intent.assetOut||result.recipient!==intent.recipient||result.amountIn!==intent.amountIn||BigInt(result.amountOut)<BigInt(intent.minOut)||BigInt(result.amountOut)<BigInt(quote.minOut)){
      finish("CONFIRMED_UNRECONCILED","A successful network receipt alone does not prove the intended recipient, asset, input and minimum output.");terminal="CONFIRMED_UNRECONCILED";return;
    }
    settledFingerprint=JSON.stringify([e.txHash,e.ledger,result.type,result.amountIn,result.amountOut,result.assetIn,result.asset,result.recipient]);
    finish("RECONCILED","Matching recorded network success, signed build, hash, ledger and normalized intended swap output.");
    terminal="RECONCILED";
  }
  for(let i=0;i<trace.events.length;i++){
    const e=trace.events[i]; const before=phase; const priorReasons=reasons.length;
    if(!e||typeof e!=="object"||Array.isArray(e)||!eventTypes.has(e.type)||!sec(e.at)||e.at<last){return reject("Unknown event type, invalid timestamp or non-monotonic event "+i+".",i);}
    observedAt=e.at;last=e.at;
    if(terminal){
      if(terminal==="RECONCILED"&&(e.type==="send_result"||e.type==="rpc_result")&&e.success!==false&&((e.type==="send_result"&&e.success===true)||(e.type==="rpc_result"&&e.status==="SUCCESS"))&&current(e)&&exactHash(e)&&submissionBound(e)&&e.result&&JSON.stringify([e.txHash,e.ledger,e.result.type,e.result.amountIn,e.result.amountOut,e.result.assetIn,e.result.asset,e.result.recipient])===settledFingerprint){
        reasons.push("Identical confirmed receipt repeated; no second reconciliation.");
      }else if(e.type==="clock"){reasons.push("Clock advanced; terminal evidence unchanged.");}
      else return reject("Unexpected event after terminal disposition; use a new intent or reconcile conflicts.",i);
      records.push({index:i,type:e.type,at:e.at,state:phase,detail:reasons.at(-1)});continue;
    }
    if(e.type==="clock"){
      if((phase==="READY_TO_SIGN"||phase==="SIGNED")&&build&&e.at>=build.expiry){finish("EXPIRED","Recorded build time bound has elapsed.");clear();}
      else reasons.push("Clock advanced; disposition unchanged.");
    }else if(e.type==="quote"){
      if(txHash||phase==="OUTCOME_UNKNOWN"||pendingPrereq){block("Cannot requote while submission outcome or prerequisite is unresolved.");}
      else if(!isNetwork(e)||!sameAssets(e)||!idOK(e.quoteId)||!platforms.has(e.platform)||!pos(e.amountIn)||e.amountIn!==intent.amountIn||!pos(e.minOut)||BigInt(e.minOut)<BigInt(intent.minOut)||!idOK(e.feeRevision)){block("Quote does not satisfy explicit intent/network/amount, minimum, platform and observed fee revision.");}
      else {clear();quote={id:e.quoteId,platform:e.platform,feeRevision:e.feeRevision,minOut:e.minOut,at:e.at};finish("QUOTED","Quote observed; no transaction yet.");}
    }else if(e.type==="build"){
      if(!quote||pendingPrereq||txHash||["OUTCOME_UNKNOWN","PENDING"].includes(phase)){block("Build requires a valid quote and resolved prerequisites, with no outstanding submission.");}
      else if(e.at-quote.at>MAX_QUOTE_AGE_SECONDS){clear();finish("REQUOTE","Quote exceeded the local 60-second freshness policy; refresh it before building.");}
      else if(!isNetwork(e)||!sameAssets(e)||e.recipient!==intent.recipient||e.amountIn!==intent.amountIn||e.minOut!==quote.minOut||e.quoteId!==quote.id||!idOK(e.buildId)||e.platform!==quote.platform||e.feeRevision!==quote.feeRevision||!sec(e.validUntil)||e.validUntil<=e.at||e.validUntil-e.at>(e.platform==="sdex"?3600:180)){block("Build binding, fee revision or time bound is invalid.");}
      else if(!Number.isSafeInteger(e.prerequisites)||e.prerequisites<0||e.prerequisites>20){block("Prerequisite count must be explicit.");}
      else if(e.prerequisites>0){pendingPrereq=true;build=null;signed=null;finish("PREREQUISITE","Required prerequisites have not yet been confirmed.");}
      else if(e.platform!=="sdex"&&e.simulated!==true){build=null;signed=null;finish("UNSIMULATED","Soroban build has no positive recorded simulation evidence.");}
      else {build={id:e.buildId,expiry:e.validUntil};signed=null;finish("READY_TO_SIGN","Recorded build matches the quote, network and time bound; no execution performed.");}
    }else if(e.type==="prerequisite_confirmed"){
      if(!pendingPrereq||!isNetwork(e)||e.assetOut!==intent.assetOut||e.recipient!==intent.recipient||!hashOK(e.txHash)||e.status!=="SUCCESS"||e.allPrerequisites!==true){block("Prerequisite receipt does not confirm all required steps on the proper network.");}
      else {clear();finish("REQUOTE","Prerequisite confirmed; fresh quote and build required before any swap.");}
    }else if(e.type==="signed"){
      if(!build||phase!=="READY_TO_SIGN"||!isNetwork(e)||e.buildId!==build.id||!hashOK(e.txHash)){block("No matching ready build or derived signed-envelope hash exists for this signature.");}
      else if(e.at>=build.expiry){clear();finish("EXPIRED","Signature recorded outside build time bound.");}
      else {signed=build.id;signedAt=e.at;signedHash=e.txHash;finish("SIGNED","Signature recorded; payment is not confirmed.");}
    }else if(e.type==="rpc_pending"){
      if(!build||!signed||phase!=="SIGNED"||!current(e)||!exactHash(e)){block("RPC pending receipt lacks matching recorded signed build, network or hash.");}
      else if(!submissionBound(e)){txHash=e.txHash;finish("OUTCOME_UNKNOWN","Recorded enqueue exists but submission time is missing or violates the build bound; reconcile original hash.");}
      else {txHash=e.txHash;finish("PENDING","RPC enqueued the transaction; confirmation is still pending.");}
    }else if(e.type==="send_result"){
      if(!build||!signed||!current(e)||!["SIGNED","OUTCOME_UNKNOWN","PENDING"].includes(phase)||!bool(e.success)||!exactHash(e)){block("API response lacks explicit success flag, matching build/network or valid hash.");}
      else if(txHash&&txHash!==e.txHash){block("API receipt hash mismatch.");}
      else if(e.success===false){txHash=e.txHash;finish("FAILED","API response explicitly reports failure; no output reconciliation.");terminal="FAILED";}
      else confirmation(e);
    }else if(e.type==="rpc_result"){
      if(!current(e)||!exactHash(e)||!txHash||e.txHash!==txHash||!["PENDING","OUTCOME_UNKNOWN"].includes(phase)||!["SUCCESS","FAILED","NOT_FOUND"].includes(e.status)){block("RPC result lacks the recorded submission hash and signed-intent binding.");}
      else if(e.status==="NOT_FOUND")finish("OUTCOME_UNKNOWN","RPC has not found the transaction; uncertainty is not failure.");
      else if(e.status==="FAILED"){finish("FAILED","RPC reports failure for the matching transaction.");terminal="FAILED";}
      else confirmation(e);
    }else if(e.type==="error"){
      if(!isNetwork(e)||!["quote","build","send","rpc"].includes(e.stage)||!Number.isInteger(e.http)||e.http<400||e.http>599){block("Error requires recognized stage and HTTP code.");}
      else if(e.stage==="send"||e.stage==="rpc"){
        if(!build||!signed||!current(e)||!["SIGNED","PENDING","OUTCOME_UNKNOWN"].includes(phase)){block("Submission error has no matching signed build or outstanding send.");}
        else if(e.txHash!==undefined&&(!exactHash(e)||(txHash&&txHash!==e.txHash))){block("Submission error has invalid or conflicting transaction hash.");}
        else {
          txHash=signedHash;
          if(e.stage==="send"&&e.http===400&&e.code==="TRANSACTION_FAILED"&&e.definitive===true){finish("FAILED","Documented definitive rejection; same XDR must not be resent.");terminal="FAILED";}
          else finish("OUTCOME_UNKNOWN","An error after a send may hide an accepted transaction; reconcile the original hash before another attempt.");
        }
      }else if(txHash||phase==="OUTCOME_UNKNOWN"){block("Cannot process preflight error while prior send is unresolved.");}
      else if(e.http===409){clear();finish("REQUOTE","409 means the quote or partner fee became stale; new quote required.");}
      else if(e.http===428){clear();pendingPrereq=true;finish("TRUSTLINE","428 CREATE_TRUSTLINE means a prerequisite, not a completed swap.");}
      else if(e.http===429||e.http===503){clear();finish("RETRY_BACKOFF","Read/build rate or routing error; bounded retry only, no output inferred.");}
      else {clear();finish("INPUT_ERROR","Fix non-retryable input/auth/simulation error before rebuilding.");}
    }
    if(reasons.length===priorReasons)reasons.push("State unchanged.");
    records.push({index:i,type:e.type,at:e.at,state:phase,detail:reasons.at(-1)});
    if(phase==="BLOCKED")break;
  }
  return snapshot();
}
function naive(trace){
  return !!(trace&&Array.isArray(trace.events)&&trace.events.some(e=>e.type==="quote"||e.type==="rpc_pending"||(e.type==="send_result"&&e.success===true)));
}
function suite(fixtures){
  return fixtures.map(f=>{const got=judge(f.trace);return{id:f.id,title:f.title,expected:f.expected,actual:got.phase,pass:got.phase===f.expected,expectedReconciled:f.expected==="RECONCILED",naiveReconciled:naive(f.trace),strictReconciled:got.reconciled,result:got};});
}
return {judge,naive,suite,states};
});
