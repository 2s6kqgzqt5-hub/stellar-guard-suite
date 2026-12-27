(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AcceptanceProof=api})(globalThis,()=>{
'use strict';
const BASE='https://horizon-testnet.stellar.org/transactions/';
const guard='CDR2UC6PACS3Z3E5OVTLYUGJZTP6FKFX3JTBP4BYFU5BFLSFHBP72OWG', owner='GD6FLZS23NMXM4FOIJIKWVVR5WHFRPEWTXEMAQW2PQMSDFOLHX72EPHJ';
const rows=[
['Deploy guard','21f76b706716e9ad1f35bfbeeb64dba299e79da12e3e3619d3c72d3211fcb36f',6474901,'55042'],
['Fund 30 test XLM','f3ef4f81f25cc9f5baf0bddfc02355c975237d5b76140a908e52f2b2e2ac8bfc',6474903,'105016'],
['Allocate 5 test XLM','fc44a9b8c2bef2a537670dd09dc54fc5f66d509d30670ae61ae7bc4a18741970',6474906,'301305'],
['Register matured 28 XLM bill','876d276a4a56abb559ccf6d17e0bdec826c1af6ccaaf244cc87ccad3ca6aeef4',6474908,'21209'],
['Redeem vault shares','01db436505d1a3995136b096de070afab3d798cf69f59c034850ae2fc931f786',6474911,'49385'],
['Pay 28 test XLM','ebb9f95f0974c58dcf4acab5e424fd05f4de4bca9e9e9110968cdeab10d8c9da',6474913,'38570']
].map(([label,hash,ledger,fee])=>({label,hash,ledger,fee}));
const payout=rows[5];
function txOK(row,tx){return tx?.hash===row.hash&&tx.successful===true&&tx.ledger===row.ledger&&tx.source_account===owner&&String(tx.fee_charged)===row.fee}
function payoutOK(body){const r=body?._embedded?.records;if(!Array.isArray(r)||r.length!==2)return false;
const a=r.find(x=>x.id==='0027809539579629569-0000000001'),b=r.find(x=>x.id==='0027809539579629569-0000000002');
return !!(a&&b&&a.type==='contract_debited'&&a.contract===guard&&b.type==='account_credited'&&b.account===owner&&a.asset_type==='native'&&b.asset_type==='native'&&a.amount==='28.0000000'&&b.amount==='28.0000000'&&a._links?.operation?.href==='https://horizon-testnet.stellar.org/operations/27809539579629569'&&b._links?.operation?.href===a._links.operation.href);}
async function get(url,fetcher){const r=await fetcher(url,{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
async function verify(fetcher=fetch){
const results=await Promise.all(rows.map(async row=>{try{return {...row,verified:txOK(row,await get(BASE+row.hash,fetcher))}}catch{return {...row,verified:false}}}));
let effects=false;try{effects=payoutOK(await get(BASE+payout.hash+'/effects?limit=100',fetcher))}catch{}
return {results,effects,verified:results.filter(r=>r.verified).length};
}
return{rows,owner,guard,txOK,payoutOK,verify};
});