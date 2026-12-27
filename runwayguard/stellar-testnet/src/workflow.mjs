// Offline ledger/venue test double. BigInt amounts are test XLM base units, not quoted future returns.
export const X=10000000n,D=86400;
const must=(b,e)=>{if(!b)throw Error(e)}, nat=n=>typeof n==='bigint'&&n>=0n&&n<(1n<<127n);
export const reserve=s=>s.bills.filter(b=>!b.paid&&b.due<=s.now+s.horizon).reduce((v,b)=>v+b.amount,s.buffer);
export const earliest=s=>s.bills.filter(b=>!b.paid&&b.due<=s.now).sort((a,b)=>a.due-b.due||a.id-b.id)[0];
export function state(cash,buffer,cap=400n*X){must(nat(cash)&&nat(buffer)&&nat(cap),'INVALID');return {cash,buffer,cap,shares:0n,rev:1,horizon:7*D,now:0,bills:[],done:[],paid:{}}}
export function bill(s,id,payee,amount,due){must(Number.isSafeInteger(id)&&id>=0&&id<=0xffffffff&&/^[a-z][a-z0-9-]*$/.test(payee)&&nat(amount)&&amount>0n&&Number.isSafeInteger(due)&&due>=0&&s.bills.length<32&&!s.bills.some(b=>b.id===id),'INVALID_BILL');s.bills.push({id,payee,amount,due,paid:false});s.rev++}
export function plan(s,kind,data={},deadline=s.now+180){return {id:'intent-'+s.rev+'-'+kind,kind,rev:s.rev,deadline,...data}}
export function venue(p){return {assetBound:true,liquid:true,quote(n){must(n===BigInt(p.sharesMinted),'UNKNOWN_QUOTE');return BigInt(p.quotedUnderlying)},deposit(a){must(a===5n*X,'OUT_OF_SAMPLE');return {debited:a,shares:BigInt(p.sharesMinted)}},withdraw(n,min){must(this.liquid,'EXIT_UNAVAILABLE');let received=this.quote(n);must(received>=min,'SLIPPAGE');return {burned:n,credited:received,reported:received}}}}
export function execute(s,v,a){must(!s.done.includes(a.id),'DUPLICATE');must(a.rev===s.rev&&a.deadline>=s.now,'STALE');const w=structuredClone(s);
 if(a.kind==='deposit'){
  must(v.assetBound,'ASSET_BINDING');must(!earliest(w),'PAYOUT_FIRST');
  must(nat(a.amount)&&a.amount>0n&&nat(a.minShares)&&a.minShares>0n&&nat(a.minValue)&&a.minValue>0n&&a.minValue<=a.amount,'INVALID');
  must(w.cash-a.amount>=reserve(w),'RESERVE');must((w.shares?v.quote(w.shares):0n)+a.amount<=w.cap,'CAP');
  const d=v.deposit(a.amount);must(d.debited===a.amount&&nat(d.shares)&&d.shares>=a.minShares&&v.quote(d.shares)>=a.minValue,'DEPOSIT_POSTCONDITION');w.cash-=d.debited;w.shares+=d.shares;
 }else if(a.kind==='withdraw'){
  must(v.assetBound,'ASSET_BINDING');must(nat(a.shares)&&a.shares>0n&&a.shares<=w.shares&&nat(a.minOut)&&a.minOut>0n&&v.quote(a.shares)>=a.minOut,'POSITION_FLOOR');
  let r=v.withdraw(a.shares,a.minOut);must(r.burned===a.shares&&nat(r.credited)&&r.credited>=a.minOut&&r.reported===r.credited,'EXIT_POSTCONDITION');w.shares-=r.burned;w.cash+=r.credited;
 }else if(a.kind==='payout'){
  let b=earliest(w);must(b&&b.id===a.bill,'NOT_FIRST_DUE');must(w.cash>=b.amount,'INSUFFICIENT_CASH');w.cash-=b.amount;b.paid=true;w.paid[b.payee]=(Object.hasOwn(w.paid,b.payee)?w.paid[b.payee]:0n)+b.amount;
 }else throw Error('UNKNOWN_ACTION');
 w.rev++;w.done.push(a.id);Object.assign(s,w);return w;
}
export function reconcile(hash,x){
 must(/^[0-9a-f]{64}$/.test(hash),'INVALID_HASH');
 if(x?.method!=='getTransaction'||x.network!=='TESTNET'||x.requested!==hash||!['SUCCESS','FAILED'].includes(x.response?.status))return 'UNKNOWN_NO_RESEND';
 let r=x.response;if(r.txHash!==hash||!Number.isSafeInteger(r.ledger)||r.ledger<=0)return 'MISMATCH_HOLD';
 return r.status==='SUCCESS'?'COMMITTED_NEEDS_READBACK':'FAILED_FINAL';
}
export function scenario(p){
 let rows=[],s=state(1000n*X,50n*X),v=venue(p);
 function row(step,outcome){rows.push({step,outcome,cash:s.cash,required:reserve(s),shares:s.shares,revision:s.rev})}
 function attempt(label,a,want='LOCAL_COMMIT'){let r;try{execute(s,v,a);r='LOCAL_COMMIT'}catch(e){r=e.message}must(r===want,'Unexpected: '+label+' => '+r);row(label,r)}
 bill(s,1,'payroll',600n*X,D);let old=plan(s,'deposit',{amount:350n*X,minShares:1n,minValue:1n});row('Review 350 XLM surplus','REVIEW_ONLY');
 bill(s,2,'vendor',300n*X,D*2);row('New vendor obligation','RESERVE_NOW_950');attempt('Old 350 approval',old,'STALE');
 let pilot=plan(s,'deposit',{amount:5n*X,minShares:BigInt(p.sharesMinted),minValue:BigInt(p.minimumOut)});attempt('Pilot: use only 5 of the 50 surplus',pilot);attempt('Replay same intent',pilot,'DUPLICATE');
 s.now=D;attempt('Deposit while payroll due',plan(s,'deposit',{amount:X,minShares:1n,minValue:1n}),'PAYOUT_FIRST');attempt('Settle payroll',plan(s,'payout',{bill:1}));
 s.now=2*D;attempt('Settle vendor',plan(s,'payout',{bill:2}));
 bill(s,3,'urgent',99n*X,s.now);attempt('New urgent bill (99); cash only 95',plan(s,'payout',{bill:3}),'INSUFFICIENT_CASH');
 v.liquid=false;let exit=plan(s,'withdraw',{shares:s.shares,minOut:BigInt(p.minimumOut)});attempt('Position quote but no exit',exit,'EXIT_UNAVAILABLE');
 v.liquid=true;attempt('Exit available and 4.999849 actually credited in fixture',exit);attempt('Settle urgent bill',plan(s,'payout',{bill:3}));
 row('Do not allocate; reserve buffer is now underfunded',s.cash<s.buffer?'HOLD_NO_SURPLUS':'FAIL');return rows;
}

