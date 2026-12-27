import {readFileSync} from 'node:fs';
import {scenario,X,reconcile} from './src/workflow.mjs';
import {depositArgs,withdrawArgs,quoteArgs} from './src/invocation.mjs';
const p=JSON.parse(readFileSync(new URL('./evidence/archive.json',import.meta.url)));
const tx=p.vaultCalls;
const checked=depositArgs(p.vault,p.owner,5n*X)===tx.deposit.invokeContractArgsXdr && withdrawArgs(p.vault,p.owner,BigInt(p.sharesMinted),BigInt(p.minimumOut))===tx.withdraw.invokeContractArgsXdr;
if(!checked)throw Error('vault ABI does not reproduce recorded bytes');
const flag=process.argv[2];if(flag&&!['--json','--preview'].includes(flag))throw Error('Options: --json or --preview PUBLIC_CANDIDATE_CONTRACT');
if(flag==='--preview'){
 const candidate=process.argv[3];if(!candidate?.startsWith('C')||[p.vault,p.asset,p.guardFixtureContract].includes(candidate))throw Error('Supply a distinct, new candidate guard contract ID; the old fixture cannot be reused.');
 console.log(JSON.stringify({kind:'UNSIGNED_INNER_VAULT_CALLS_ONLY',note:'Example base units from historical proof, not a live quote or a sendable transaction. A new deployed guard, fresh quote/limits and outer owner authorization would be required.',from:candidate,vault:p.vault,deposit:depositArgs(p.vault,candidate,5n*X),quote:quoteArgs(p.vault,BigInt(p.sharesMinted)),withdraw:withdrawArgs(p.vault,candidate,BigInt(p.sharesMinted),BigInt(p.minimumOut))},null,2));
}else{
 const data={scope:'LOCAL SIMULATION · archive ABI verified · no network, accounts or transactions',verifiedArchiveInvocationShapes:2,events:scenario(p),historicalReadbacks:Object.fromEntries(Object.entries(tx).map(([k,r])=>[k,{hash:r.txHash,ledger:r.ledger,classification:reconcile(r.txHash,{method:'getTransaction',network:'TESTNET',requested:r.txHash,response:r})}]))};
 if(flag==='--json')console.log(JSON.stringify(data,(_,v)=>typeof v==='bigint'?String(v):v,2));else{console.log('RUNWAYGUARD / PAYROLL BEFORE SURPLUS\n'+data.scope+'\n');
 for(const [n,r] of data.events.entries()){let cash=String(r.cash/X)+'.'+String(r.cash%X).padStart(7,'0');console.log(String(n+1).padStart(2,'0')+'  '+r.step+'\n    '+r.outcome+' | '+cash+' cash | '+String(r.required/X)+' reserved | '+r.shares+' share units')}
 console.log('\nThis is not an integrated on-chain proof. The prior standalone deposit and withdraw call bytes match exactly.');}
}

