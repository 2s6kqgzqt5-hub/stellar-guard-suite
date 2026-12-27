import {makeTransport,readGuard,prepare,OWNER,GUARD,xlm} from './core.mjs';
const t=makeTransport();const a=await t.account(OWNER),s=await readGuard(t,a,GUARD);
console.log(JSON.stringify({kind:'LIVE_READ_ONLY',account:a.address,guard:s.address,revision:String(s.revision),cash:xlm(s.cash),reserve:xlm(s.reserve),shares:String(s.shares),bills:s.bills.length,firstLedger:s.firstLedger,lastLedger:s.lastLedger}));
for(const [kind,data] of [['deploy',{hours:'168',buffer:'50',cap:'400'}],['fund',{guard:GUARD,amount:'10'}],['bill',{guard:GUARD,bill:'42',amount:'12.5',payee:'GA62W2A4S5ES5G2BG6RGZNMK5QCVZ7ZBRZGRLB3PTKEWMYECPYZ6QHRB',due:new Date(Date.now()+86400000).toISOString()}]]){
 const {xdr,...r}=await prepare(t,a,kind,data);console.log(JSON.stringify({kind:'LIVE_UNSIGNED_SIMULATION',...r}));}
