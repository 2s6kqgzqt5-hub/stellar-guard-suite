/* Embedded integration UI, real source snapshot separated from fictional closure. */
(function(){
  "use strict";
  const A=window.ClearReceiptIntegration, $=id=>document.getElementById(id);
  const RULE="one booked credit closes exactly one obligation";
  let mode="demo", retries=0, fiction=false, last=null;
  function setText(id,value){$(id).textContent=String(value)}
  function closedRows(result){return Array.isArray(result?.audit?.rows)?result.audit.rows.filter(r=>r&&r.status==="PAID"):[];}
  function draw(result){
    if(!result||typeof result!=="object")result={errors:["No result available; no facts admitted."],proofs:[],events:[],duplicateCount:0,decision:"REVIEW"};
    last=result;
    const matched=result.proofs?.[0], failed=(result.errors??[]).length>0, demo=mode==="demo", fake=demo&&result.fictionalCredit===true;
    const closed=closedRows(result), oneToOne=!fake||(closed.length===1&&closed[0].id===result.obligations?.[0]?.id);
    setText("integrationMode",demo?"BUILT-IN PUBLIC TESTNET SNAPSHOT":"UNTRUSTED IMPORT · STRUCTURE ONLY");
    setText("integrationOrigin",failed||!oneToOne?"REVIEW":demo?"TESTNET CONFIRMED":matched?"MATCHES STRUCTURE":"UNKNOWN");
    setText("integrationDecision",failed||!oneToOne?"REVIEW REQUIRED":fake&&result.decision==="PAID"?"DEMO-ONLY PAID":demo?"AWAIT BOOKED CREDIT":result.decision==="AWAIT_ORIGIN"?"AWAIT AUTHENTICATED ORIGIN":result.decision);
    setText("integrationRealPaid","0");
    setText("integrationDuplicates",result.duplicateCount??0);
    setText("integrationDetail",failed?"No facts admitted. Repair the evidence packet.":demo
      ?"The public chain payment was observed. The order, EUR amount, external reference and destination alias were authored for this replay; they are not a real customer's data."
      :"The packet may match all expected fields, but a pasted JSON document is not an authenticated bank, anchor or chain feed.");
    setText("integrationProof",matched?"Operation "+matched.operationId+" · ledger "+matched.ledger+" · "+matched.amountStroops+" stroops · "+matched.assetCode+" TESTNET · "+matched.occurredAt:"No matching source record.");
    setText("integrationNotice",failed||!oneToOne?"REVIEW REQUIRED: integration invariant failed. Do not mark any obligation paid.":fake?"SIMULATION ONLY: a fictional booked credit has been added. One booked credit closes exactly one obligation; actual receiver settlement remains unverified.":"No independent receiving-side credit exists in this snapshot. Do not resend or mark a real obligation paid.");
    setText("integrationErrors",(result.errors??[]).join(" · "));
    $("integrationErrors").hidden=!failed;
    $("integrationRetry").disabled=!demo||retries>=3;
    $("integrationBooked").disabled=!demo||fiction;
    $("integrationExport").disabled=!result;
    $("integrationDecision").className=fake&&!failed&&oneToOne?"int-value amber":failed||!oneToOne?"int-value danger":"int-value";
    $("integrationOrigin").className=demo&&!failed&&oneToOne?"int-value good":"int-value amber";
  }
  function demo(){mode="demo";try{draw(A.replayDemo({retryCount:retries,fictionalCredit:fiction}));}catch(e){draw({errors:["Integration result unavailable; no facts admitted."],proofs:[],events:[],duplicateCount:0,decision:"REVIEW"});}}
  $("integrationLoad").addEventListener("click",()=>{retries=0;fiction=false;demo();});
  $("integrationRetry").addEventListener("click",()=>{if(mode==="demo"&&retries<3){retries++;demo();}});
  $("integrationBooked").addEventListener("click",()=>{if(mode==="demo"&&!fiction){fiction=true;demo();}});
  $("integrationExample").addEventListener("click",()=>{$("integrationInput").value=JSON.stringify(A.examplePacket(),null,2);$("integrationInput").focus();});
  $("integrationReview").addEventListener("click",()=>{
    mode="import";retries=0;fiction=false;
    const text=$("integrationInput").value??"";
    try{
      if(text.length===0||text.length>100000)throw new Error("Use a review packet under 100 KB.");
      const result=A.reviewImport(JSON.parse(text));
      if(result.fictionalCredit===true||result.realPaidCount!==0||result.actualExternalCreditVerified!==false||result.publicObservationAdmitted===true||result.sourceAuthenticated===true)throw new Error("Untrusted import cannot assert trust.");
      draw(result);
    }catch(e){draw({errors:["Unreadable, invalid or trust-asserting JSON; no facts admitted."],proofs:[],events:[],duplicateCount:0,decision:"REVIEW"});}
  });
  $("integrationExport").addEventListener("click",()=>{
    if(!last)return;
    const closed=closedRows(last), fake=last.fictionalCredit===true;
    const oneToOne=!fake||(closed.length===1&&closed[0].id===last.obligations?.[0]?.id);
    const content={schema:"clearreceipt.integration_review_export.v1",rule:RULE,mode:last.mode??"UNTRUSTED_IMPORT",realPaidCount:0,
      actualExternalCreditVerified:false,decision:oneToOne?(fake&&last.decision==="PAID"?"DEMO_ONLY_PAID":last.decision):"REVIEW",simulationDecision:fake?last.decision:null,fictionalCredit:fake,
      publicObservationAdmitted:last.publicObservationAdmitted===true,sourceAuthenticated:false,
      proof:last.proofs??[],errors:[...(last.errors??[]),...(oneToOne?[]:["Simulated decision failed one-booked-credit-one-obligation invariant."])],duplicateCount:last.duplicateCount??0,
      closedObligations:closed.map(r=>({id:r.id,status:r.status,proof:r.proof??[]})),oneBookedCreditClosesOneObligation:fake?oneToOne:null,
      audit:last.audit??null,disclaimer:"Read-only review. Built-in testnet origin or untrusted import; never proof of actual off-chain settlement."};
    const url=URL.createObjectURL(new Blob([JSON.stringify(content,null,2)],{type:"application/json"})), a=document.createElement("a");
    a.href=url;a.download="clearreceipt-origin-review.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  demo();
})();
