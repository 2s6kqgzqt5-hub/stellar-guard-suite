import {Account,Contract,TransactionBuilder,nativeToScVal} from '@stellar/stellar-sdk/base';
import {makeTransport,readGuard,OWNER,GUARD,NET} from './core.mjs';
const t=makeTransport(),a=await t.account(OWNER),s=await readGuard(t,a,GUARD);
const key=()=>nativeToScVal(crypto.getRandomValues(new Uint8Array(32)),{type:'bytes'}), u=n=>nativeToScVal(BigInt(n),{type:'u64'}),i=n=>nativeToScVal(BigInt(n),{type:'i128'});
for(const [kind,rest,code] of [['allocate',[i(10000000),i(1),i(10000000)],5],['redeem',[i(1),i(10000000)],7]]){
 const tx=new TransactionBuilder(new Account(a.address,a.sequence),{networkPassphrase:NET,fee:'100'}).addOperation(new Contract(GUARD).call(kind,key(),u(s.revision),u(Math.floor(Date.now()/1000)+180),...rest)).setTimeout(180).build();
 const r=await t.rpc('simulateTransaction',{transaction:tx.toXDR()});if(!r.error||!r.error.includes('#'+code))throw Error(kind+' did not refuse with expected guard error '+JSON.stringify(r).slice(0,300));console.log(JSON.stringify({kind:'LIVE_UNSIGNED_REFUSAL',action:kind,ledger:r.latestLedger,error:r.error.slice(0,180)}));
}
