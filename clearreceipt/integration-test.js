const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const A=require("./integration-adapter"), engine=require("./engine"), capture=require("./public-testnet-capture.json");
const p=()=>A.examplePacket(), reject=(f)=>{const x=p();f(x);const r=A.reviewImport(x);assert.equal(r.decision,"REVIEW");assert.ok(r.errors.length);assert.equal(r.realPaidCount,0);assert.equal(r.actualExternalCreditVerified,false);assert.ok(!r.audit||r.audit.paidCount===0);return r;};
const both=(x,fn)=>{fn(x.captures[0].operation);fn(x.captures[0].transactionPayment);};
test("real public testnet fixture: exact distinct-account, transaction, payment index and ledger identity",()=>{
 assert.equal(capture.operation.id,"27695959169351681");
 assert.equal(capture.operation.amount,"120.0000000");
 assert.equal(capture.operation.asset_code,"USDC");
 assert.notEqual(capture.operation.from,capture.operation.to);
 assert.equal(capture.operation.transaction_hash,"37a919e219fe03ada260a13511803b23f4d137f0928b9b62fc4ac29d4748b2a4");
 assert.equal(capture.transaction.successful,true);assert.equal(capture.ledger.sequence,6448468);
 assert.equal(capture.capturedAt,"2026-12-26T06:20:19Z");
 assert.equal(capture.responseMeta.length,4);assert.ok(capture.responseMeta.every(x=>x.httpStatus===200&&x.sha256Raw.length===64));
 assert.deepEqual(capture.operation,capture.transactionPayment);
});
test("actual testnet origin observation does not prove an external paid obligation",()=>{
 const r=A.replayDemo();assert.equal(r.decision,"AWAIT_CREDIT");assert.equal(r.audit.paidCount,0);
 assert.equal(r.realPaidCount,0);assert.equal(r.actualExternalCreditVerified,false);assert.equal(r.sourceAuthenticated,false);
 assert.equal(r.publicObservationAdmitted,true);assert.equal(r.proofs[0].amountStroops,"1200000000");
 assert.equal(r.events[0].kind,"CHAIN_CONFIRMED");assert.match(r.events[0].providerId,/^stellar-testnet:/);
});
test("fictional beneficiary credit changes only simulation, actual paid count remains zero",()=>{
 const r=A.replayDemo({fictionalCredit:true});assert.equal(r.audit.paidCount,1);assert.equal(r.decision,"PAID");
 assert.equal(r.realPaidCount,0);assert.equal(r.actualExternalCreditVerified,false);assert.equal(r.fictionalCredit,true);
 assert.equal(r.events[1].providerId,"synthetic-bank-booking-001");assert.equal(r.events[1].currency,"EUR");
});
test("late repeated delivery after simulated booking once, unchanged underlying occurrence and stable ID",()=>{
 const r=A.replayDemo({retryCount:2,fictionalCredit:true});assert.equal(r.decision,"PAID");assert.equal(r.duplicateCount,2);assert.equal(r.audit.duplicateCount,2);
 assert.equal(r.realPaidCount,0);assert.ok(Date.parse(r.events[2].receivedAt)>Date.parse(r.events[1].receivedAt));
 assert.equal(r.events[2].at,r.events[0].at);assert.equal(r.events[2].providerId,r.events[0].providerId);
 assert.deepEqual(r.audit.rows[0].proof,["bank:synthetic-bank-booking-001","origin:stellar-testnet:27695959169351681"]);
});
test("replayed actual receipt alone never changes awaiting credit",()=>{
 const r=A.replayDemo({retryCount:3});assert.equal(r.decision,"AWAIT_CREDIT");assert.equal(r.audit.duplicateCount,3);assert.equal(r.audit.paidCount,0);
});
test("importing the identical real snapshot remains unauthenticated",()=>{
 const r=A.reviewImport(p());assert.equal(r.decision,"AWAIT_ORIGIN");assert.equal(r.mode,"UNTRUSTED_IMPORT");
 assert.equal(r.sourceAuthenticated,false);assert.equal(r.publicObservationAdmitted,false);assert.ok(r.events.every(e=>e.verified===false));
 assert.equal(r.audit.paidCount,0);assert.equal(r.realPaidCount,0);
});
test("input cannot declare its own trust or bank proof",()=>{
 for(const flag of ["verified","trustMode","receiverEvidence","bankCredits","events"])reject(x=>x[flag]=true);
 const x=p();x.captures[0].operation.verified=true;x.captures[0].transaction.verified=true;
 const r=A.reviewImport(x);assert.equal(r.decision,"AWAIT_ORIGIN");assert.equal(r.audit.paidCount,0);
});
test("untrusted duplicate arrival is recognized structurally but cannot close",()=>{
 const x=p(),again=JSON.parse(JSON.stringify(x.captures[0]));again.capturedAt="2026-12-26T09:00:00Z";x.captures.push(again);
 const r=A.reviewImport(x);assert.equal(r.duplicateCount,1);assert.equal(r.audit.paidCount,0);assert.equal(r.decision,"AWAIT_ORIGIN");
});
test("conflicting same operation ID not admitted",()=>reject(x=>{
 const again=JSON.parse(JSON.stringify(x.captures[0]));again.operation.amount="121.0000000";again.transactionPayment.amount=again.operation.amount;
 again.capturedAt="2026-12-26T09:00:00Z";x.captures.push(again);
}));
test("mismatched amount, even consistently reported in both operation surfaces",()=>reject(x=>both(x,a=>a.amount="120.0000001")));
test("mismatched asset issuer, code, or kind is not a match",()=>{
 reject(x=>both(x,a=>a.asset_issuer=x.expectedOrigin.from));reject(x=>both(x,a=>a.asset_code="FAKE"));
 reject(x=>both(x,a=>{a.asset_type="native";delete a.asset_issuer;delete a.asset_code;}));
});
test("mismatched destination, source and declared origin",()=>{
 reject(x=>both(x,a=>a.to=x.expectedOrigin.from));
 reject(x=>both(x,a=>a.from=x.expectedOrigin.to));
 reject(x=>x.expectedOrigin.source_account=x.expectedOrigin.to);
});
test("failed tx, failed operation and path payment fail closed",()=>{
 reject(x=>x.captures[0].transaction.successful=false);
 reject(x=>both(x,a=>a.transaction_successful=false));
 reject(x=>both(x,a=>a.type="path_payment_strict_send"));
 reject(x=>both(x,a=>a.type="invoke_host_function"));
});
test("wrong transaction IDs, operation identity and ledger identity are rejected",()=>{
 reject(x=>x.captures[0].transaction.hash="a".repeat(64));
 reject(x=>both(x,a=>a.id="999"));
 reject(x=>x.captures[0].transaction.ledger++);
 reject(x=>x.captures[0].ledger.hash="b".repeat(64));
 reject(x=>x.captures[0].transactionPayment.amount="121.0000000");
});
test("plain distinct account scope: unsupported muxed addressing or self transfer",()=>{
 reject(x=>both(x,a=>a.to_muxed="M"+"A".repeat(68)));
 reject(x=>both(x,a=>a.from_muxed="M"+"A".repeat(68)));
 reject(x=>both(x,a=>a.to=a.from));
});
test("occurrence, ledger closure and delivery time are separately validated",()=>{
 reject(x=>x.captures[0].ledger.closed_at="2026-12-26T06:20:01Z");
 reject(x=>x.captures[0].capturedAt="2026-12-26T06:19:59Z");
 reject(x=>x.obligation.createdAt="2026-12-26T06:20:01Z");
 reject(x=>x.captures[0].capturedAt="2026-02-30T06:20:01Z");
});
test("wrong network or source host does not qualify",()=>{
 reject(x=>x.captures[0].networkPassphrase="Public Global Stellar Network ; September 2015");
 reject(x=>x.captures[0].chain="stellar-mainnet");
 reject(x=>x.captures[0].sourceBase="https://example.com");
});
test("missing or malformed public read metadata does not qualify",()=>{
 reject(x=>x.captures[0].responseMeta.pop());reject(x=>x.captures[0].responseMeta[0].httpStatus=404);
 reject(x=>x.captures[0].responseMeta[0].sha256Raw="not-a-hash");
 reject(x=>x.captures[0].responseMeta[0].url="https://example.com/operations/1");
});
test("non-WWW source exact URLs cannot be replaced by lookalike host",()=>reject(x=>x.captures[0].responseMeta[0].url=x.captures[0].responseMeta[0].url.replace("horizon-testnet.stellar.org","horizon-testnet.stellar.org.example.com")));
test("decimal conversion avoids Number rounding and supports exact 7-digit Stellar stroops",()=>{
 assert.equal(A.amountStroops("0.0000001"),"1");assert.equal(A.amountStroops("120.0000000"),"1200000000");
 assert.equal(A.amountStroops("922337203685.4775807"),"9223372036854775807");
 for(const n of ["0","0.0000000","0.00000001","1e2","-1","NaN","001","922337203685.4775808","9999999999999",1.1])assert.throws(()=>A.amountStroops(n));
});
test("invalid money units, reference and unrecognized packet rejected",()=>{
 reject(x=>x.obligation.amountMinor=1.1);reject(x=>x.obligation.reference="");
 for(const q of [null,[],{}, {schema:A.SCHEMA}]){const r=A.reviewImport(q);assert.equal(r.decision,"REVIEW");assert.equal(r.realPaidCount,0);}
});
test("packet size limit and no private recipient facts retained in source proof",()=>{
 reject(x=>x.captures=Array(9).fill(x.captures[0]));
 const r=A.replayDemo();const text=JSON.stringify(r.proofs);
 assert.ok(!text.includes(capture.operation.from));assert.ok(!text.includes(capture.operation.to));
 assert.ok(!text.includes("memo"));assert.ok(!text.includes("result_xdr"));
});
test("self-contained HTML embeds exact adapter, capture and UI, no auto-network",()=>{
 const html=fs.readFileSync(path.join(__dirname,"ClearReceipt.html"),"utf8");
 for(const f of ["engine.js","fixtures.js","integration-adapter.js","integration-ui.js"])assert.ok(html.includes(fs.readFileSync(path.join(__dirname,f),"utf8")));
 assert.ok(html.includes("globalThis.ClearReceiptPublicCapture="+JSON.stringify(capture)+";"));
 assert.ok(html.includes("connect-src 'none'"));assert.ok(!/<script[^>]+src=/i.test(html));
 assert.ok(!/\bfetch\s*\(|XMLHttpRequest\s*\(|WebSocket\s*\(/.test(html));
 const sourceHash=crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname,"public-testnet-capture.json"))).digest("hex");
 console.log("public-testnet-capture sha256="+sourceHash);
});
test("strict seam rejects unknown top-level and obligation/expected fields instead of ignoring them",()=>{
 const x=p();x.extra=true;let r=A.reviewImport(x);assert.equal(r.decision,"REVIEW");assert.ok(r.errors.some(e=>/unsupported top-level fields/.test(e)));
 const y=p();y.obligation.customerName="Private Person";r=A.reviewImport(y);assert.equal(r.decision,"REVIEW");assert.ok(r.errors.some(e=>/Obligation contains unsupported fields/.test(e)));
 const z=p();z.expectedOrigin.extra="x";r=A.reviewImport(z);assert.equal(r.decision,"REVIEW");assert.ok(r.errors.some(e=>/Expected origin contains unsupported fields/.test(e)));
 assert.throws(()=>A.replayDemo({retryCount:1,unknown:true}),/Unknown demo replay control/);
 assert.throws(()=>A.replayDemo(null),/Invalid demo replay controls/);
});
test("documented local demo: one order, one origin packet, one fictional booking, one late retry, zero real credits",()=>{
 const packet=A.examplePacket();assert.equal(packet.captures.length,1);assert.equal(packet.obligation.id,"DEMO-SEP31-001");
 const r=A.replayDemo({retryCount:1,fictionalCredit:true});
 assert.equal(r.decision,"PAID");assert.equal(r.audit.paidCount,1);assert.equal(r.audit.rows.length,1);
 assert.equal(r.duplicateCount,1);assert.equal(r.audit.duplicateCount,1);
 assert.equal(r.proofs.length,1);assert.equal(r.realPaidCount,0);assert.equal(r.actualExternalCreditVerified,false);assert.equal(r.fictionalCredit,true);
 assert.deepEqual(r.audit.rows.filter(row=>row.status==="PAID").map(row=>row.id),["DEMO-SEP31-001"]);
 assert.equal(r.events.filter(e=>e.kind==="CREDIT_BOOKED").length,1);assert.equal(r.events.filter(e=>e.kind==="CHAIN_CONFIRMED").length,2);
 assert.ok(Date.parse(r.events[2].receivedAt)>Date.parse(r.events[1].receivedAt));
});
test("local decision record from local JSON fixture is deterministic and matches committed record",()=>{
 const D=require("./local-decision-record.js");
 const record=D.buildRecord(),again=D.buildRecord();assert.deepEqual(record,again);
 assert.equal(record.rule,"one booked credit closes exactly one obligation");
 assert.equal(record.input.expectedOrderCount,1);assert.equal(record.input.captureOriginPacketCount,1);
 assert.equal(record.input.fictionalBookingCount,1);assert.equal(record.input.lateDuplicateCount,1);assert.equal(record.input.retryCount,1);
 assert.deepEqual(record.simulation.closedObligationIds,["DEMO-SEP31-001"]);assert.equal(record.simulation.simulatedPaidObligations,1);
 assert.equal(record.simulation.originProofCount,1);assert.equal(record.simulation.repeatedOriginDeliveries,1);
 assert.equal(record.simulation.realPaidCount,0);assert.equal(record.simulation.actualExternalCreditVerified,false);
 assert.equal(record.decision.simulatedDecision,"PAID");
 assert.deepEqual(record.simulation.proof,["bank:synthetic-bank-booking-001","origin:stellar-testnet:27695959169351681"]);
 assert.equal(record.decision.ruleSatisfied,true);assert.equal(record.decision.closedOneOfOne,true);assert.equal(record.decision.nonClosedObligations,0);
 assert.equal(record.simulation.events.length,3);assert.equal(record.simulation.events[2].receivedAt,"2026-12-26T08:21:19Z");
 assert.ok(Date.parse(record.simulation.events[2].receivedAt)>Date.parse(record.simulation.events[1].receivedAt));
 const fixtureRaw=fs.readFileSync(path.join(__dirname,"local-decision-demo.fixture.json"));
 assert.equal(record.fixtureSha256,crypto.createHash("sha256").update(fixtureRaw).digest("hex"));
 assert.equal(fs.readFileSync(path.join(__dirname,"local-decision-record.json"),"utf8"),JSON.stringify(record,null,2)+"\n");
});

