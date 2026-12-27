/* ClearReceipt integration adapter — source-qualified TESTNET origin only, no network. */
(function(root,factory){
  const api=typeof module==="object"&&module.exports
     ?factory(require("./engine"),require("./public-testnet-capture.json"))
     :factory(root.ClearReceipt,root.ClearReceiptPublicCapture);
  if(typeof module==="object"&&module.exports)module.exports=api;else root.ClearReceiptIntegration=api;
})(typeof globalThis==="object"?globalThis:this,function(engine,capture){
  "use strict";
  const SCHEMA="clearreceipt.horizon_origin_review.v1", TESTNET="Test SDF Network ; September 2015", BASE="https://horizon-testnet.stellar.org";
  const clone=x=>JSON.parse(JSON.stringify(x));
  const frozenCapture=clone(capture);
  const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const has=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
  const equal=(a,b)=>a===b;
  const str=(x,max=120)=>typeof x==="string"&&x.length>0&&x.length<=max&&x.trim().length>0&&!/[\u0000-\u001f\u007f]/.test(x);
  const validTime=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString()===s.replace("Z",".000Z");
  const hex=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
  const account=x=>typeof x==="string"&&/^G[A-Z2-7]{55}$/.test(x);
  const id=x=>typeof x==="string"&&/^[1-9][0-9]{0,18}$/.test(x)&&BigInt(x)<=9223372036854775807n;
  const positive=x=>Number.isSafeInteger(x)&&x>0;
  function amountStroops(x){
    if(typeof x!=="string"||! /^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,7})?$/.test(x))throw new Error("Invalid Stellar decimal amount");
    const [integer,frac=""]=x.split(".");
    const n=BigInt(integer)*10000000n+BigInt((frac+"0000000").slice(0,7));
    if(n<=0n||n>9223372036854775807n)throw new Error("Stellar amount outside positive int64 range");
    return n.toString();
  }
  function assetIdentity(x){
    if(x.asset_type==="native"){
      if(x.asset_code!==undefined||x.asset_issuer!==undefined)throw new Error("Native asset cannot carry code or issuer");
      return "native:XLM";
    }
    const t=x.asset_type, code=x.asset_code, issuer=x.asset_issuer;
    if(!["credit_alphanum4","credit_alphanum12"].includes(t)||typeof code!=="string"||! /^[A-Za-z0-9]{1,12}$/.test(code)||!account(issuer)||
      (t==="credit_alphanum4"&&code.length>4)||(t==="credit_alphanum12"&&code.length<5))throw new Error("Invalid Stellar asset identity");
    return t+":"+code+":"+issuer;
  }
  function expectOrder(o){
    return obj(o)&&str(o.id)&&o.flow==="SEP31"&&positive(o.amountMinor)&&typeof o.currency==="string"&&/^[A-Z]{3}$/.test(o.currency)&&str(o.destination)&&str(o.reference)&&validTime(o.createdAt);
  }
  function opProjection(o){
    return ["id","paging_token","type","transaction_successful","transaction_hash","created_at","source_account","from","to","asset_type","asset_code","asset_issuer","amount","from_muxed","to_muxed"].map(k=>o[k]??null);
  }
  // Only fields needed for proof are retained. Never echo pasted raw JSON, memo, XDR or receiver records.
  function validateCapture(p, expected, order, index) {
    const errors=[], err=s=>errors.push("Capture "+(index+1)+": "+s);
    if(!obj(p))return {errors:["Capture "+(index+1)+": missing object"]};
    if(p.chain!=="stellar-testnet"||p.networkPassphrase!==TESTNET||p.sourceBase!==BASE)err("wrong or unsupported source network");
    if(!validTime(p.capturedAt))err("invalid capture/arrival time");
    const op=p.operation, tx=p.transaction, led=p.ledger, listed=p.transactionPayment;
    if(!obj(op)||!obj(tx)||!obj(led)||!obj(listed))return {errors:errors.concat(["Capture "+(index+1)+": operation, transaction, transaction payment and ledger are required"] )};
    if(!id(op.id)||op.paging_token!==op.id||op.type!=="payment"||op.transaction_successful!==true||
      !account(op.from)||!account(op.to)||!account(op.source_account)||op.from===op.to||
      op.from_muxed!==undefined||op.to_muxed!==undefined||op.source_account_muxed!==undefined||listed.source_account_muxed!==undefined)err("only successful, plain, distinct-account payment operations are supported");
    if(JSON.stringify(opProjection(op))!==JSON.stringify(opProjection(listed)))err("operation differs from the transaction payments response");
    if(!hex(op.transaction_hash)||tx.id!==op.transaction_hash||tx.hash!==op.transaction_hash||tx.successful!==true||
      !positive(tx.operation_count)||!positive(tx.ledger)||tx.ledger!==led.sequence||!hex(led.hash))err("transaction/ledger identity or success differs");
    if(!validTime(op.created_at)||tx.created_at!==op.created_at||led.closed_at!==op.created_at||
      Date.parse(op.created_at)<Date.parse(order.createdAt)||Date.parse(op.created_at)>Date.parse(p.capturedAt))err("underlying ledger occurrence/arrival times disagree");
    let stroops=null,asset=null;
    try{stroops=amountStroops(op.amount);asset=assetIdentity(op);}
    catch(e){err(e.message);}
    try {
      if(op.id!==expected.operationId||op.transaction_hash!==expected.transactionHash||op.from!==expected.from||op.to!==expected.to||
         op.source_account!==expected.source_account||asset!==assetIdentity(expected)||
         stroops!==amountStroops(expected.amount)||tx.ledger!==expected.ledgerSequence||led.hash!==expected.ledgerHash)
        err("operation is not the exact predeclared origin (transaction, operation, account, asset, amount, ledger)");
    } catch(e){err(e.message);}
    const urls=[BASE+"/operations/"+op.id,BASE+"/transactions/"+op.transaction_hash,BASE+"/transactions/"+op.transaction_hash+"/payments?limit=200",BASE+"/ledgers/"+tx.ledger];
    if(!Array.isArray(p.responseMeta)||p.responseMeta.length!==4||
       urls.some(u=>p.responseMeta.filter(a=>obj(a)&&a.url===u&&a.httpStatus===200&&hex(a.sha256Raw)).length!==1))err("required public read receipt metadata is missing or mismatched");
    if(errors.length)return {errors};
    const semantic=JSON.stringify([opProjection(op),tx.hash,tx.ledger,tx.successful,led.hash,led.closed_at]);
    return {errors:[],semantic,proof:{operationId:op.id,transactionHash:op.transaction_hash,ledger:tx.ledger,ledgerHash:led.hash,
      amountStroops:stroops,assetType:op.asset_type,assetCode:op.asset_code??"XLM",assetIssuer:op.asset_issuer??null,
      occurredAt:op.created_at,capturedAt:p.capturedAt,source:BASE,urls},
      event:{kind:"CHAIN_CONFIRMED",source:"origin",providerId:"stellar-testnet:"+op.id,orderId:order.id,
         at:op.created_at,receivedAt:p.capturedAt,verified:false}};
  }
  function normalize(packet, trustedBuiltInOnly){
    const errors=[], proofs=[], events=[], seen=new Map();
    if(!obj(packet)||packet.schema!==SCHEMA)return {mode:"UNTRUSTED_IMPORT",errors:["Unsupported review packet schema"],proofs,events,duplicateCount:0,audit:null,decision:"REVIEW"};
    const o=packet.obligation, expected=packet.expectedOrigin, caps=packet.captures;
    if(!expectOrder(o)||!obj(expected)||!id(expected.operationId)||!hex(expected.transactionHash)||
      !account(expected.from)||!account(expected.to)||!account(expected.source_account)||expected.from===expected.to||!positive(expected.ledgerSequence)||!hex(expected.ledgerHash)||!Array.isArray(caps)||caps.length<1||caps.length>8)
      return {mode:"UNTRUSTED_IMPORT",errors:["Invalid synthetic/review obligation, expected origin or capture count (1–8)"],proofs,events,duplicateCount:0,audit:null,decision:"REVIEW"};
    // Strict local shape: reject hidden top-level or nested fields instead of silently ignoring them.
    const topKeys=Object.keys(packet), allowedTop=["schema","obligation","expectedOrigin","captures"],
      orderKeys=["id","flow","amountMinor","currency","destination","reference","createdAt"],
      expectedKeys=["operationId","transactionHash","from","to","source_account","asset_type","asset_code","asset_issuer","amount","ledgerSequence","ledgerHash"],
      bannedTop=["receiverEvidence","bankCredits","events","verified","trustMode"],
      unknownTop=topKeys.filter(k=>!allowedTop.includes(k));
    // Reject attempts to smuggle receiver-side claims into this origin-only schema.
    if(unknownTop.some(k=>bannedTop.includes(k)))
      errors.push("Untrusted input cannot provide bank credits, verified flags or trust mode.");
    if(unknownTop.some(k=>!bannedTop.includes(k)))
      errors.push("Untrusted input contains unsupported top-level fields.");
    if(obj(o)&&Object.keys(o).some(k=>!orderKeys.includes(k)))
      errors.push("Obligation contains unsupported fields.");
    if(obj(expected)&&Object.keys(expected).some(k=>!expectedKeys.includes(k)))
      errors.push("Expected origin contains unsupported fields.");
    let duplicates=0;
    for(const [i,p] of caps.entries()){
      const a=validateCapture(p,expected,o,i);
      errors.push(...a.errors);
      if(a.errors.length)continue;
      const key=a.event.providerId;
      if(seen.has(key)){
        if(seen.get(key)!==a.semantic){errors.push("Conflicting repeated origin operation");continue;}
        duplicates++;
      }else{seen.set(key,a.semantic);proofs.push(a.proof);}
      events.push({...a.event,verified:trustedBuiltInOnly===true});
    }
    const obligations=[{id:o.id,flow:o.flow,amountMinor:o.amountMinor,currency:o.currency,destination:o.destination,reference:o.reference,createdAt:o.createdAt}];
    if(errors.length)return {mode:trustedBuiltInOnly?"PUBLIC_TESTNET_DEMO":"UNTRUSTED_IMPORT",errors,proofs,events:[],duplicateCount:duplicates,audit:null,decision:"REVIEW"};
    const audit=engine.reconcile(obligations,events);
    return {mode:trustedBuiltInOnly?"PUBLIC_TESTNET_DEMO":"UNTRUSTED_IMPORT",errors:[],proofs,events,duplicateCount:duplicates,audit,
      decision:audit.rows[0].status,obligations,structureMatched:true,sourceAuthenticated:false,publicObservationAdmitted:trustedBuiltInOnly===true,
      disclaimer:trustedBuiltInOnly?"Built-in public testnet snapshot; observation, synthetic obligation and no bank receipt.":"Structure checks only: pasted data is not authenticated. No origin or bank facts admitted."};
  }
  // This order is authored solely for replay after observing the public operation.
  // Its EUR amount/reference are deliberately independent of the testnet token.
  function examplePacket(){
    const p=clone(frozenCapture), op=p.operation;
    return {schema:SCHEMA,obligation:{id:"DEMO-SEP31-001",flow:"SEP31",amountMinor:10000,currency:"EUR",
      destination:"FICTIONAL-RECEIVER-001",reference:"FICTIONAL-EXT-001",createdAt:new Date(Date.parse(op.created_at)-60000).toISOString().replace(".000Z","Z")},
      expectedOrigin:{operationId:op.id,transactionHash:op.transaction_hash,from:op.from,to:op.to,source_account:op.source_account,
        asset_type:op.asset_type,...(op.asset_code?{asset_code:op.asset_code,asset_issuer:op.asset_issuer}:{}),
        amount:op.amount,ledgerSequence:p.ledger.sequence,ledgerHash:p.ledger.hash},
      captures:[p]};
  }
  // The only source-qualified path is a bundled, fixed public testnet capture. No caller-supplied packet can enter it.
  function replayDemo(options={}){
    if(!obj(options))throw new Error("Invalid demo replay controls");
    if(Object.keys(options).some(k=>!["retryCount","fictionalCredit"].includes(k)))throw new Error("Unknown demo replay control");
    const {retryCount=0,fictionalCredit=false}=options;
    if(!Number.isSafeInteger(retryCount)||retryCount<0||retryCount>3||typeof fictionalCredit!=="boolean")throw new Error("Invalid demo replay controls");
    const packet=examplePacket();
    for(let i=0;i<retryCount;i++){const p=clone(packet.captures[0]);p.capturedAt=new Date(Date.parse(p.capturedAt)+(i+121)*60000).toISOString().replace(".000Z","Z");packet.captures.push(p);}
    const r=normalize(packet,true);
    if(!r.audit||r.errors.length)return r;
    // Deliberately fictional receiver record; no authenticated bank or SEP31 provider read.
    if(fictionalCredit){
      if(r.obligations.length!==1||r.audit.rows.length!==1){r.errors=["Demo requires exactly one obligation"];r.decision="REVIEW";return r;}
      const o=r.obligations[0], at=new Date(Date.parse(frozenCapture.operation.created_at)+3600000).toISOString().replace(".000Z","Z");
      const e={kind:"CREDIT_BOOKED",source:"bank",providerId:"synthetic-bank-booking-001",orderId:o.id,reference:o.reference,amountMinor:o.amountMinor,currency:o.currency,destination:o.destination,at,receivedAt:at,verified:true};
      r.events.splice(1,0,e);r.audit=engine.reconcile(r.obligations,r.events);r.decision=r.audit.rows[0].status;
      if(r.audit.rows.filter(row=>row.status==="PAID").length>1){r.errors=["Demo breached one-booked-credit-one-obligation invariant"];r.decision="REVIEW";}
    }
    r.fictionalCredit=fictionalCredit;r.actualExternalCreditVerified=false;r.realPaidCount=0;
    return r;
  }
  function reviewImport(packet){
    const r=normalize(packet,false);
    r.actualExternalCreditVerified=false;r.realPaidCount=0;
    // Imported data gets schema validation, never production verification or a PAID decision.
    return r;
  }
  return Object.freeze({SCHEMA,amountStroops,assetIdentity,examplePacket,replayDemo,reviewImport});
});

