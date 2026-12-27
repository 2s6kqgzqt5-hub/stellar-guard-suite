(function(){
"use strict";
const $=id=>document.getElementById(id),packet=window.PublicPathReceipt;let seq=0;
const complete=Math.max(Date.parse(packet.captured_at),Date.parse(packet.records.at(-1).response_date));
const replayAt=new Date(complete+1000).toISOString();
$("publicRaw").textContent=JSON.stringify(packet,null,2);
function render(result,mode,at){
 const r=result.observation;
 $("publicState").textContent=result.state.replaceAll("_"," ");
 $("publicMode").textContent=mode==="replay"?"HISTORICAL REPLAY at "+at+" (not a live quote)":"LOCAL CLOCK CHECK at "+at+" (no network refresh)";
 $("publicReason").textContent=result.reason;
 $("publicAmounts").textContent=r?r.source_amount+" → "+r.destination_amount:"No matched quote";
 $("publicLedger").textContent=r?"Captured "+r.quote_at+" | surrounding ledgers "+r.ledger_before+"–"+r.ledger_after+" | age "+r.age_seconds+" s":"Evidence rejected";
 $("publicFees").textContent=r?"Base "+r.fee_observations.base_fee_stroops+" stroops · recent charged p95 "+r.fee_observations.charged_p95_stroops+" · actual fee unknown":"No verified fee context";
 $("publicDecision").textContent=JSON.stringify(result,null,2);
}
async function check(mode){
 const id=++seq,at=mode==="replay"?replayAt:new Date().toISOString();
 $("publicMode").textContent="Checking captured receipt; no network request.";
 const result=await window.PublicPathProof.evaluate(packet,at);
 if(id===seq)render(result,mode,at);
}
$("publicCheck").addEventListener("click",()=>{window.PublicPathLast=check("current");});
$("publicReplay").addEventListener("click",()=>{window.PublicPathLast=check("replay");});
window.PublicPathInitial=check("current");
})();
