(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RunwayProof=api;})(globalThis,()=>{
'use strict';
const GUARD='CDAJNVIY4LEHUOU24VT6IAA5X2HWCTKSDVUKWX5BECBRJ7ENXEE7BFFP',VAULT='CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6',PAYEE='GA62W2A4S5ES5G2BG6RGZNMK5QCVZ7ZBRZGRLB3PTKEWMYECPYZ6QHRB';
const BASE='https://horizon-testnet.stellar.org/transactions/';
const cases=[
 {label:'Vault redemption',operation:'27404060307107841',tx:'6feb52619259287ab11cc75bf0e2ce4413d3c424d74fc0175c04ba34fc554409',expected:[{type:'contract_debited',contract:VAULT,amount:'4.9998492'},{type:'contract_credited',contract:GUARD,amount:'4.9998492'}]},
 {label:'Final bill payment',operation:'27404137616429057',tx:'ed082934491b014e07e85ec292b0dd177cb80969e86f5d47ff549e76d7904e22',expected:[{type:'contract_debited',contract:GUARD,amount:'99.0000000'},{type:'account_credited',account:PAYEE,amount:'99.0000000'}]}
];
function url(c){return BASE+c.tx+'/effects?limit=200';}
function evaluate(c,body){
 const records=body?._embedded?.records;
 if(!Array.isArray(records)||records.length!==2)return {state:'UNVERIFIED',reason:'Expected exactly two distinct effects'};
 if(new Set(records.map(x=>x.id??x.paging_token)).size!==2||records.some(x=>!x.id&&!x.paging_token))return {state:'UNVERIFIED',reason:'Missing or duplicated effect identity'};
 const ops=records.map(x=>x._links?.operation?.href);
 if(!ops[0]||ops[0]!==ops[1]||ops[0]!==('https://horizon-testnet.stellar.org/operations/'+c.operation))return {state:'UNVERIFIED',reason:'Effects do not bind to one testnet operation'};
 const matches=c.expected.every(e=>records.filter(x=>x.asset_type==='native'&&Object.entries(e).every(([k,v])=>x[k]===v)).length===1);
 return matches?{state:'VERIFIED_EFFECTS',reason:'Exact native XLM debit and credit match',operation:ops[0]}:{state:'UNVERIFIED',reason:'Asset, amount or recipient mismatch'};
}
async function check(c,fetcher=fetch){
 try{const r=await fetcher(url(c),{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)}); if(!r.ok)return {state:'UNAVAILABLE',reason:'HTTP '+r.status};return evaluate(c,await r.json());}
 catch(e){return {state:'UNAVAILABLE',reason:e?.name==='TimeoutError'?'Timeout':'Network or response unavailable'};}
}
return {cases,url,evaluate,check,GUARD,VAULT,PAYEE};
});

