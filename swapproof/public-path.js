(function(root,factory){"use strict";const api=factory(typeof module==="object"&&module.exports?require("node:crypto").webcrypto:root.crypto);if(typeof module==="object"&&module.exports)module.exports=api;else root.PublicPathProof=api;})(typeof globalThis==="object"?globalThis:this,function(crypto){
"use strict";
const CIRCLE="GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const BASE="https://horizon.stellar.org/";
const PASS="Public Global Stellar Network ; September 2015";
const LABELS=["soroswap_auth","root_before","strict_send","fee_stats","root_after"];
const TRUSTED={
  soroswap_auth:"https://api.soroswap.finance/protocols?network=mainnet",
  root_before:BASE, root_after:BASE, fee_stats:BASE+"fee_stats",
  strict_send:BASE+"paths/strict-send?source_asset_type=native&source_amount=10.0000000&destination_assets=USDC%3A"+CIRCLE
};
const policy={network:"mainnet",source_asset:"native",source_amount_units:"100000000",destination_asset:"USDC:"+CIRCLE,min_out_units:"10000000",base_fee_budget_stroops:"10000",max_observation_age_seconds:60};
const isUInt=s=>typeof s==="string"&&/^(0|[1-9][0-9]{0,18})$/.test(s);
const units=s=>{if(typeof s!=="string"||!/^(0|[1-9][0-9]{0,10})\.\d{7}$/.test(s))throw Error("Invalid Stellar fixed-7 amount");return BigInt(s.replace(".",""));};
const iso=s=>Date.parse(s);
const positiveLedger=n=>Number.isSafeInteger(n)&&n>0;
const requireFact=(v,m)=>{if(!v)throw Error(m);};
const format7=u=>(u/10000000n)+"."+(u%10000000n).toString().padStart(7,"0");
const none=(state,reason,observation=null)=>({schema:"swapproof.horizon.path-observation.v1",state,reason,observation,transaction_built:false,signed:false,submitted:false,confirmed:false,reconciled:false,execution_fee_verified:false,soroswap_quote_verified:false,live_integration:false});
async function digest(value){requireFact(crypto&&crypto.subtle,"Local SHA-256 unavailable; cannot check receipt");return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");}
function validAsset(a){return a&&((a.asset_type==="native"&&a.asset_code===undefined&&a.asset_issuer===undefined)||(["credit_alphanum4","credit_alphanum12"].includes(a.asset_type)&&typeof a.asset_code==="string"&&/^[A-Za-z0-9]{1,12}$/.test(a.asset_code)&&/^G[A-Z2-7]{55}$/.test(a.asset_issuer)));}
async function evaluate(packet,at=new Date().toISOString()){
 try{
  requireFact(packet&&packet.schema==="swapproof.horizon.public-path-receipt.v1"&&Array.isArray(packet.records)&&packet.records.length===5,"Expected fixed public path receipt");
  requireFact(packet.intent&&Object.keys(policy).every(k=>packet.intent[k]===policy[k]),"Demo intent or fee/age policy mismatch");
  const bodies={}, times={};let prior=-Infinity;
  for(const [i,rec]of packet.records.entries()){
   const label=LABELS[i];requireFact(rec&&rec.label===label&&rec.method==="GET"&&rec.url===TRUSTED[label],"Wrong endpoint, method, or order: "+label);
   requireFact(rec.http_status===(label==="soroswap_auth"?401:200),"Expected observed HTTP status missing: "+label);
   const start=iso(rec.requested_at),end=iso(rec.received_at),server=iso(rec.response_date);
   requireFact(Number.isFinite(start)&&Number.isFinite(end)&&Number.isFinite(server)&&start>=prior&&end>=start&&end-start<=20000&&Math.abs(server-end)<=30000,"Missing or inconsistent response time: "+label);
   requireFact(typeof rec.body_utf8==="string"&&rec.body_utf8.length<=2000000&&/^[a-f0-9]{64}$/.test(rec.body_sha256),"Invalid body or digest: "+label);
   requireFact(await digest(rec.body_utf8)===rec.body_sha256,"Response integrity mismatch: "+label);
   bodies[label]=JSON.parse(rec.body_utf8);times[label]={start,end,server};prior=end;
  }
  requireFact(packet.captured_at===packet.records.at(-1).received_at,"Capture completion mismatch");
  requireFact(bodies.soroswap_auth.code==="MISSING_CREDENTIAL"&&bodies.soroswap_auth.statusCode===401,"Soroswap authentication observation not established");
  const b=bodies.root_before,a=bodies.root_after;
  requireFact(b.network_passphrase===PASS&&a.network_passphrase===PASS,"Horizon network passphrase mismatch");
  const lo=b.ingest_latest_ledger,hi=a.ingest_latest_ledger;
  requireFact(positiveLedger(lo)&&positiveLedger(hi)&&hi>=lo&&hi-lo<=12&&b.history_latest_ledger===lo&&a.history_latest_ledger===hi,"Ingested ledger bracket mismatch");
  for(const [label,body] of [["root_before",b],["root_after",a]]){
    const closed=iso(body.history_latest_ledger_closed_at),server=times[label].server;
    requireFact(Number.isFinite(closed)&&closed<=server+1000&&server-closed<=60000,"Horizon ledger too old or future-dated");
  }
  requireFact(times.root_before.server<=times.strict_send.server&&times.strict_send.server<=times.fee_stats.server&&times.fee_stats.server<=times.root_after.server,"Server observation order mismatch");
  requireFact(times.root_after.server-times.root_before.server<=60000,"Receipt collection exceeded local 60-second policy");
  const rows=bodies.strict_send._embedded?.records;
  requireFact(Array.isArray(rows)&&rows.length>0&&rows.length<=100,"No qualifying path returned; no quote evidence");
  let best=null;
  for(const r of rows){
   requireFact(r.source_asset_type==="native"&&r.source_asset_code===undefined&&r.source_asset_issuer===undefined&&units(r.source_amount)===BigInt(policy.source_amount_units),"Source asset or amount mismatch");
   requireFact(r.destination_asset_type==="credit_alphanum4"&&r.destination_asset_code==="USDC"&&r.destination_asset_issuer===CIRCLE,"Destination issuer or asset mismatch");
   requireFact(Array.isArray(r.path)&&r.path.length<=5&&r.path.every(validAsset),"Invalid intermediary asset path");
   const out=units(r.destination_amount);requireFact(out>0n,"Nonpositive output");
   if(!best||out>best.out)best={out,path:r.path};
  }
  const fee=bodies.fee_stats;
  requireFact(isUInt(fee.last_ledger)&&Number(fee.last_ledger)>=lo&&Number(fee.last_ledger)<=hi,"Fee context outside the ledger observation bracket");
  requireFact(isUInt(fee.last_ledger_base_fee)&&BigInt(fee.last_ledger_base_fee)>0n&&isUInt(fee.fee_charged?.p95)&&BigInt(fee.fee_charged.p95)>0n&&isUInt(fee.max_fee?.p95),"Incomplete fee context");
  const quoteAt=times.strict_send.server;
  const evaluation=iso(at);requireFact(Number.isFinite(evaluation)&&evaluation>=Math.max(times.root_after.server,times.root_after.end),"Evaluation predates completed receipt");
  const age=Math.floor((evaluation-quoteAt)/1000);
  const observation={provider:"Stellar Horizon",network:"mainnet",source_amount:"10.0000000 XLM",source_amount_units:policy.source_amount_units,destination_amount:format7(best.out)+" USDC",destination_amount_units:best.out.toString(),destination_issuer:CIRCLE,intermediate_assets:best.path,quote_at:new Date(quoteAt).toISOString(),age_seconds:age,ledger_before:lo,ledger_after:hi,exact_quote_ledger:null,fee_observations:{last_ledger:fee.last_ledger,base_fee_stroops:fee.last_ledger_base_fee,charged_p95_stroops:fee.fee_charged.p95,max_bid_p95_stroops:fee.max_fee.p95,capacity_usage:fee.ledger_capacity_usage,demo_budget_stroops:policy.base_fee_budget_stroops,actual_fee:null},demo_min_out:"1.0000000 USDC",source_receipt_integrity:"SHA-256 checks matched recorded HTTP bodies; not an attestation of source authenticity"};
  if(age>policy.max_observation_age_seconds)return none("STALE_CAPTURE","Historical public path, over 60-second local age policy. Re-capture to inspect current state; do not build or sign.",observation);
  if(best.out<BigInt(policy.min_out_units))return none("MINIMUM_NOT_MET","Output misses this fixed demo's minimum. No executable quote.",observation);
  if(BigInt(fee.last_ledger_base_fee)>BigInt(policy.base_fee_budget_stroops)||BigInt(fee.fee_charged.p95)>BigInt(policy.base_fee_budget_stroops))return none("FEE_BUDGET_RISK","Observed network base or recent p95 charged fee exceeds the fixed demo budget. Actual fee remains unknown.",observation);
  return none("OBSERVED_PATH_ONLY","Public path and dated network fee context match the demo request. No transaction was built, simulated, signed or submitted; actual network fee, trustline, balance and recipient are unverified. No Soroswap quote (authentication required).",observation);
 }catch(e){return none("INVALID_EVIDENCE",e.message||"Unusable public evidence");}
}
return {evaluate,digest,policy};
});
