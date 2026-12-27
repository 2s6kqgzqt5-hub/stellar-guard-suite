"use strict";
const fs=require("node:fs"),crypto=require("node:crypto"),path=require("node:path");
const A=require("./integration-adapter");
const RULE="one booked credit closes exactly one obligation";
const FIXTURE_SCHEMA="clearreceipt.local_decision_demo.v1";
const RECORD_SCHEMA="clearreceipt.local_decision_record.v1";
const FIXTURE_NAME="local-decision-demo.fixture.json";
const RECORD_NAME="local-decision-record.json";
function require_(ok,msg){if(!ok)throw new Error(msg);}
function buildRecord(fixturePath=path.join(__dirname,FIXTURE_NAME)){
  const raw=fs.readFileSync(fixturePath,"utf8");
  const fixture=JSON.parse(raw);
  require_(fixture&&typeof fixture==="object"&&fixture.schema===FIXTURE_SCHEMA,"Invalid local decision fixture schema");
  require_(fixture.rule===RULE,"Fixture rule text mismatch");
  const allowed=["schema","fixtureId","rule","description","expectedOrder","captureOrigin","demo","expected"];
  require_(Object.keys(fixture).every(k=>allowed.includes(k)),"Fixture has unsupported fields");
  const packet=A.examplePacket();
  require_(packet.captures.length===1,"Expected one capture-origin packet");
  require_(JSON.stringify(packet.obligation)===JSON.stringify(fixture.expectedOrder),"Fixture expected order differs from bundled expected order");
  const co=fixture.captureOrigin;
  require_(co&&co.captureCount===1&&co.operationId===packet.captures[0].operation.id&&co.transactionHash===packet.expectedOrigin.transactionHash&&co.ledger===packet.captures[0].ledger.sequence&&co.ledgerHash===packet.captures[0].ledger.hash&&co.capturedAt===packet.captures[0].capturedAt,"Fixture capture origin differs from bundled packet");
  const d=fixture.demo||{};
  require_(d.retryCount===1&&d.fictionalCredit===true&&d.expectedOrderCount===1&&d.captureOriginPacketCount===1&&d.fictionalBookingCount===1&&d.lateDuplicateCount===1,"Fixture demo controls must be one order, one packet, one booking and one late duplicate");
  const r=A.replayDemo({retryCount:d.retryCount,fictionalCredit:d.fictionalCredit});
  require_(r.errors.length===0,"Demo returned errors");
  const closed=r.audit.rows.filter(row=>row.status==="PAID");
  const originEvents=r.events.filter(e=>e.kind==="CHAIN_CONFIRMED");
  const bookingEvents=r.events.filter(e=>e.kind==="CREDIT_BOOKED");
  require_(closed.length===1&&closed[0].id===fixture.expectedOrder.id,"One booked credit must close exactly one obligation");
  require_(originEvents.length===2&&new Set(originEvents.map(e=>e.providerId)).size===1,"Expected one origin and one late duplicate delivery");
  require_(bookingEvents.length===1,"Expected one fictional booking");
  require_(r.events.length===3,"Expected exactly three replay events");
  require_(Date.parse(originEvents[1].receivedAt)>Date.parse(bookingEvents[0].receivedAt)&&originEvents[1].at===originEvents[0].at&&originEvents[1].providerId===originEvents[0].providerId,"Late duplicate must arrive after the fictional booking with unchanged occurrence");
  require_(r.proofs.length===1,"Expected exactly one origin proof");
  const exp=fixture.expected||{};
  const actual={simulatedDecision:r.decision,simulatedPaidObligations:r.audit.paidCount,closedObligationIds:closed.map(x=>x.id),originProofCount:r.proofs.length,repeatedOriginDeliveries:r.duplicateCount,retryCount:d.retryCount,fictionalBookingCount:bookingEvents.length,realPaidCount:r.realPaidCount,actualExternalCreditVerified:r.actualExternalCreditVerified,proof:closed[0].proof||[]};
  for(const k of Object.keys(exp))require_(JSON.stringify(actual[k])===JSON.stringify(exp[k]),"Fixture expectation mismatch: "+k);
  const fixtureSha=crypto.createHash("sha256").update(raw).digest("hex");
  return {
    schema:RECORD_SCHEMA,
    generatedBy:"local-decision-record.js",
    deterministic:true,
    fixture:path.basename(fixturePath),
    fixtureSha256:fixtureSha,
    fixtureId:fixture.fixtureId,
    rule:RULE,
    input:{
      expectedOrderCount:1,
      expectedOrder:packet.obligation,
      captureOriginPacketCount:1,
      captureOrigin:{operationId:co.operationId,transactionHash:co.transactionHash,ledger:co.ledger,ledgerHash:co.ledgerHash,capturedAt:co.capturedAt},
      fictionalBookingCount:bookingEvents.length,
      lateDuplicateCount:1,
      retryCount:d.retryCount
    },
    simulation:{
      simulatedDecision:r.decision,
      simulatedPaidObligations:r.audit.paidCount,
      closedObligationIds:closed.map(x=>x.id),
      originProofCount:r.proofs.length,
      repeatedOriginDeliveries:r.duplicateCount,
      retryCount:d.retryCount,
      fictionalBookingCount:bookingEvents.length,
      realPaidCount:r.realPaidCount,
      actualExternalCreditVerified:r.actualExternalCreditVerified,
      proof:closed[0].proof||[],
      fictionalBooking:{providerId:bookingEvents[0].providerId,at:bookingEvents[0].at,receivedAt:bookingEvents[0].receivedAt,verified:bookingEvents[0].verified},
      lateDuplicate:{providerId:originEvents[1].providerId,at:originEvents[1].at,receivedAt:originEvents[1].receivedAt,duplicate:true},
      events:r.events.map(e=>({kind:e.kind,source:e.source,providerId:e.providerId,orderId:e.orderId,at:e.at,receivedAt:e.receivedAt,verified:e.verified}))
    },
    decision:{
      ruleSatisfied:closed.length===1&&closed[0].id===fixture.expectedOrder.id,
      closedObligationIds:closed.map(x=>x.id),
      closedOneOfOne:closed.length===1,
      nonClosedObligations:r.audit.rows.length-closed.length,
      duplicateDeliveriesDeduplicated:r.duplicateCount,
      retryCount:d.retryCount,
      realPaidCount:r.realPaidCount,
      actualExternalCreditVerified:r.actualExternalCreditVerified,
      simulatedPaidCount:r.audit.paidCount,
      simulatedDecision:r.decision
    },
    boundaries:["Local fictional simulation only. No real USDC, SDP, SEP-31 settlement, bank credit, wallet, network or chain call.","Actual external verified credit count is 0; the fictional booking is simulation-only."]
  };
}
if(require.main===module){
  const outPath=process.argv[2]?path.resolve(process.argv[2]):path.join(__dirname,RECORD_NAME);
  const record=buildRecord();
  fs.writeFileSync(outPath,JSON.stringify(record,null,2)+"\n","utf8");
  console.log(JSON.stringify({record:outPath,sha256:crypto.createHash("sha256").update(fs.readFileSync(outPath)).digest("hex")}));
}
module.exports={RULE,FIXTURE_SCHEMA,RECORD_SCHEMA,FIXTURE_NAME,RECORD_NAME,buildRecord};
