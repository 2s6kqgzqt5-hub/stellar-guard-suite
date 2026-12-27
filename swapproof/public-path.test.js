"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {evaluate,digest}=require("./public-path"),original=require("./public-path-receipt.json");
const done=Math.max(Date.parse(original.captured_at),Date.parse(original.records.at(-1).response_date));
const replay=new Date(done+1000).toISOString();
const cloned=()=>structuredClone(original);
async function changed(label,change){
 const copy=cloned(),rec=copy.records.find(a=>a.label===label),raw=JSON.parse(rec.body_utf8);
 change(raw);rec.body_utf8=JSON.stringify(raw);rec.body_sha256=await digest(rec.body_utf8);return copy;
}
async function check(p,state,reason,at=replay){
 const r=await evaluate(p,at);assert.equal(r.state,state);if(reason)assert.match(r.reason,reason);
 for(const k of ["transaction_built","signed","submitted","confirmed","reconciled","execution_fee_verified","soroswap_quote_verified","live_integration"])assert.equal(r[k],false,k);
 return r;
}
test("actual recorded response normalizes exact units and no executed swap",async()=>{
 const r=await check(original,"OBSERVED_PATH_ONLY",/actual network fee/);
 assert.equal(r.observation.destination_amount_units,"11527220");
 assert.equal(r.observation.ledger_before,66194920);
 assert.equal(r.observation.ledger_after,66194921);
 assert.equal(r.observation.exact_quote_ledger,null);
 assert.equal(r.observation.fee_observations.actual_fee,null);
 assert.equal(r.observation.fee_observations.charged_p95_stroops,"6991");
});
test("aged real packet is explicitly stale",async()=>check(original,"STALE_CAPTURE",/60-second/,new Date(done+121000).toISOString()));
test("future replay time is rejected",async()=>check(original,"INVALID_EVIDENCE",/predates/,new Date(done-1000).toISOString()));
test("altered raw bytes fail digest",async()=>{const p=cloned();p.records[2].body_utf8+=" ";await check(p,"INVALID_EVIDENCE",/integrity mismatch/);});
test("tampered policy cannot relabel output or fee floor",async()=>{const p=cloned();p.intent.min_out_units="1";await check(p,"INVALID_EVIDENCE",/policy mismatch/);});
test("fake network with recalculated digest is rejected",async()=>check(await changed("root_after",r=>r.network_passphrase="Test SDF Network ; September 2015"),"INVALID_EVIDENCE",/passphrase/));
test("source amount mismatch is rejected",async()=>check(await changed("strict_send",r=>r._embedded.records[0].source_amount="9.9999999"),"INVALID_EVIDENCE",/amount mismatch/));
test("different USDC issuer is rejected",async()=>check(await changed("strict_send",r=>r._embedded.records[0].destination_asset_issuer="G"+"A".repeat(55)),"INVALID_EVIDENCE",/issuer/));
test("float units are rejected",async()=>check(await changed("strict_send",r=>r._embedded.records[0].destination_amount=1.15),"INVALID_EVIDENCE",/fixed-7/));
test("nothing on path is not a quote",async()=>check(await changed("strict_send",r=>r._embedded.records=[]),"INVALID_EVIDENCE",/No qualifying path/));
test("ledger gap in fee source is rejected",async()=>check(await changed("fee_stats",r=>r.last_ledger="66194922"),"INVALID_EVIDENCE",/outside/));
test("stale network history is rejected even at replay time",async()=>check(await changed("root_before",r=>r.history_latest_ledger_closed_at="2026-12-25T06:00:00Z"),"INVALID_EVIDENCE",/too old/));
test("output below demo minimum is blocked",async()=>check(await changed("strict_send",r=>r._embedded.records[0].destination_amount="0.9999999"),"MINIMUM_NOT_MET",/minimum/));
test("base fee exceeds demo budget",async()=>check(await changed("fee_stats",r=>r.last_ledger_base_fee="10001"),"FEE_BUDGET_RISK",/budget/));
test("p95 fee evidence exceeds demo budget",async()=>check(await changed("fee_stats",r=>r.fee_charged.p95="10001"),"FEE_BUDGET_RISK",/budget/));
test("absent fee evidence never becomes free",async()=>check(await changed("fee_stats",r=>delete r.fee_charged),"INVALID_EVIDENCE",/fee context/));
test("unknown Soroswap access response cannot be advertised as observed",async()=>{const p=cloned();p.records[0].http_status=200;await check(p,"INVALID_EVIDENCE",/HTTP status/);});
test("unexpected network endpoint is rejected",async()=>{const p=cloned();p.records[2].url="https://horizon-testnet.stellar.org/paths/strict-send";await check(p,"INVALID_EVIDENCE",/Wrong endpoint/);});
