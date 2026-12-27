import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {createHash,randomBytes} from 'node:crypto';
import {Account,Address,Asset,BASE_FEE,Contract,Keypair,Networks,Operation,TransactionBuilder,nativeToScVal,scValToNative,xdr,rpc} from '@stellar/stellar-sdk';
const ex=promisify(execFile),root=resolve('..','runwayguard-workflow'),publicDir=root+'/evidence/live',privateDir=resolve('.','private-testnet-only');
const rpcUrl='https://soroban-testnet.stellar.org',hz='https://horizon-testnet.stellar.org',fb='https://friendbot.stellar.org',net=Networks.TESTNET;
const vault='CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6',asset='CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC',code='f345228dca59c6605789620e9ec62ff4847a0927c33dac7581a955fe746016be',wasmPin='4f56567fb1477ea9d3cf68793c0836170c2408b84c18cb2210784747a3453839',U=10_000_000n;
const data=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n', h=x=>createHash('sha256').update(x).digest('hex'),must=(b,e)=>{if(!b)throw Error(e)},pause=x=>new Promise(r=>setTimeout(r,x));
const a=x=>new Address(x).toScVal(), n=x=>nativeToScVal(BigInt(x),{type:'i128'}),t=x=>nativeToScVal(BigInt(x),{type:'u64'}),u=x=>nativeToScVal(Number(x),{type:'u32'}),key=x=>nativeToScVal(Buffer.alloc(32,x),{type:'bytes'}),cv=(f,...args)=>new Contract(vault).call(f,...args);
await mkdir(publicDir,{recursive:true});const save=(name,x)=>writeFile(publicDir+'/'+name+'.json',data(x));const exists=async p=>{try{await access(p);return true}catch{return false}};const rn=async f=>JSON.parse(await readFile(f,'utf8'));
let seq=0,kp,pub,pay,cachedSequence;
async function http(url,body){
 must([rpcUrl,hz,fb].includes(new URL(url).origin),'unknown endpoint');
 const args=['-fsS','--max-time','40','--proto','=https','--max-redirs','0',url];if(body)args.push('-H','Content-Type: application/json','--data-binary','@-');
 // Never place an envelope or secret in process arguments, output, or logs.
 const {spawn}=await import('node:child_process');
 return await new Promise((res,rej)=>{let b='',d='',child=spawn('curl',args,{stdio:['pipe','pipe','pipe']});
 child.stdout.on('data',s=>{b+=s;if(b.length>16e6)child.kill()});child.stderr.on('data',s=>d+=s);
 child.on('error',()=>rej(Error('curl transport setup error')));child.on('close',c=>{if(c!==0)return rej(Error('transport HTTP failure '+c+': '+d.slice(0,100)));try{res(JSON.parse(b))}catch{rej(Error('not JSON from pinned transport'))}});child.stdin.on('error',()=>{});child.stdin.end(body??'')});
}
async function api(method,params={}){must(['getNetwork','getLatestLedger','getLedgerEntries','simulateTransaction','getTransaction','sendTransaction'].includes(method),'unknown RPC');let j=await http(rpcUrl,JSON.stringify({jsonrpc:'2.0',id:++seq,method,params}));if(j.error)throw Error('RPC '+method+' error '+j.error.code);return j.result}
async function instance(id){let r=await api('getLedgerEntries',{keys:[new Contract(id).getFootprint().toXDR('base64')]});must(r.entries?.length===1,'contract instance missing');return {ledger:r.latestLedger,wasmHash:Buffer.from(xdr.LedgerEntryData.fromXDR(r.entries[0].xdr,'base64').contractData.val.instance.executable.wasmHash.value).toString('hex')}}
async function makeTx(op){
 if(!cachedSequence){const accountKey=xdr.LedgerKey.account(new xdr.LedgerKeyAccount({accountId:Keypair.fromPublicKey(pub).xdrPublicKey()}));const r=await api('getLedgerEntries',{keys:[accountKey.toXDR('base64')]});must(r.entries?.length===1,'funded RPC source missing');const ac=xdr.LedgerEntryData.fromXDR(r.entries[0].xdr,'base64').account;cachedSequence=ac.seqNum.toString();}
 return new TransactionBuilder(new Account(pub,cachedSequence),{networkPassphrase:net,fee:BASE_FEE}).addOperation(op).setTimeout(180).build();
}
async function simulate(op){let tx=await makeTx(op),raw=await api('simulateTransaction',{transaction:tx.toXDR()});return {tx,raw}}
const decode=r=>scValToNative(xdr.ScVal.fromXDR(r.results[0].xdr,'base64'));
async function view(op,label,floor=0){let last;for(let i=0;i<4;i++){last=await simulate(op);if(last.raw.latestLedger>=floor)break;await pause(1000)}
 let r=last.raw;must(!r.error&&r.results?.length===1&&!r.results[0].auth?.length&&r.latestLedger>=floor,'view '+label+' failed');let v=decode(r);await save(label,{kind:'INDEPENDENT_UNSIGNED_READ',ledger:r.latestLedger,value:v});return v}
const hex=x=>Buffer.from(x.toXDR()).toString('hex');
function authCheck(op,r){
 let host=op.body.invokeHostFunctionOp.hostFunction,auth=r.results?.[0]?.auth||[];
 if(host.type==='hostFunctionTypeUploadContractWasm'){must(auth.length===0,'unexpected upload auth');return 'no_auth_upload'}
 must(auth.length===1,'expected one exact owner auth');
 let entry=xdr.SorobanAuthorizationEntry.fromXDR(auth[0],'base64'),inv=entry.rootInvocation;must(entry.credentials.type==='sorobanCredentialsSourceAccount','non-source signature requested');
 if(host.type==='hostFunctionTypeInvokeContract'){must(inv.function.type==='sorobanAuthorizedFunctionTypeContractFn'&&hex(inv.function.contractFn)===hex(host.invokeContract)&&inv.subInvocations.length===0,'unexpected root or child auth');return 'source_owner_exact_call_no_children'}
 if(host.type==='hostFunctionTypeCreateContractV2'){
  must(inv.function.type==='sorobanAuthorizedFunctionTypeCreateContractV2HostFn'&&hex(inv.function.createContractV2HostFn)===hex(host.createContractV2),'unexpected deploy authority');
  must(inv.subInvocations.length===1,'unexpected deploy auth subtree');const child=inv.subInvocations[0],cf=child.function.contractFn;
  const constructorTarget=decode(r);must(!child.subInvocations.length&&Address.fromScAddress(cf.contractAddress).toString()===constructorTarget&&Buffer.from(cf.functionName.bytes).toString()==='__constructor'&&cf.args.length===host.createContractV2.constructorArgs.length&&cf.args.every((v,i)=>hex(v)===hex(host.createContractV2.constructorArgs[i])),'unexpected constructor');
  return 'exact_create_and_constructor';
 }
 throw Error('unexpected operation');
}
async function verifyFinal(hash,label){
 let x;for(let i=0;i<22;i++){try{x=await api('getTransaction',{hash})}catch{await pause(2000);continue}
 if(x.status==='NOT_FOUND'){await pause(2000);continue}
 must(x.txHash===hash&&Number.isSafeInteger(x.ledger)&&x.ledger>0,'unexpected final identity');
 const compact={kind:'FINAL_RPC',txHash:hash,status:x.status,ledger:x.ledger,createdAt:x.createdAt,returnMetaSha256:h(Buffer.from(x.resultMetaXdr||'','base64')),resultSha256:h(Buffer.from(x.resultXdr||'','base64'))};await save(label+'-final',compact);
 must(x.status==='SUCCESS','final transaction '+x.status+' '+label+' '+hash);return compact}
 throw Error('UNKNOWN; no resubmission '+label+' '+hash)
}
async function send(label,op){
 const ip=publicDir+'/'+label+'-intent.json', prior=await exists(ip)?await rn(ip):null;
 if(prior){must(prior.operationSha256===h(op.toXDR())&&prior.source===pub,'intent changed, hold');return await verifyFinal(prior.txHash,label)}
 const {tx,raw}=await simulate(op);if(raw.error)throw Error(label+' simulation rejected: '+String(raw.error).slice(0,320));
 const auth=authCheck(op,raw),ready=rpc.assembleTransaction(tx,raw).build();let max=3n*U;
 if(label==='03-upload'){const q=await rn(publicDir+'/02-upload-fee-quote.json');must(q.kind==='UNSIGNED_UPLOAD_ONLY'&&q.network==='TESTNET'&&q.wasmBytes===13350&&BigInt(q.assembledFee)>0&&BigInt(q.assembledFee)<=25n*U,'unexpected fee quote for upload');max=(BigInt(q.assembledFee)*101n+99n)/100n;must(max<=25n*U,'storage fee ceiling');}await save(label+'-fee',{kind:'TESTNET_FEE_PREFLIGHT',simulated:ready.fee,cap:max,ledger:raw.latestLedger});must(BigInt(ready.fee)<=max,'unexpected testnet fee, hold');
 const hash=Buffer.from(ready.hash()).toString('hex');let v=decode(raw);
 await writeFile(ip,data({kind:'TESTNET_INTENT_ONLY',txHash:hash,source:pub,operationSha256:h(op.toXDR()),auth,feeLimit:ready.fee,preview:v}),{flag:'wx'});
 ready.sign(kp);
 try{let r=await api('sendTransaction',{transaction:ready.toXDR()});await save(label+'-ack',{kind:'SEND_NOT_FINAL',status:r.status,hash:r.hash});if(r.hash&&r.hash!==hash)throw Error('submission hash mismatch')}catch{/* reconcile intended hash, never retry */}
 let final=await verifyFinal(hash,label);cachedSequence=ready.sequence;console.log(label,final.status,final.ledger,hash);return final;
}
const initial=await api('getNetwork');must(initial.passphrase===net&&initial.friendbotUrl==='https://friendbot.stellar.org/','not pinned testnet');must(Asset.native().contractId(net)===asset,'wrong native asset binding');
const oldInst=await instance(vault);must(oldInst.wasmHash===code,'published XLM vault code changed; cannot rely on archived ABI');
await save('00-network-and-vault',{network:'STELLAR_TESTNET',passphrase:net,protocolVersion:initial.protocolVersion,vault,asset,expectedVaultCodeHash:code,instance:oldInst});console.log('Verified protocol',initial.protocolVersion,'pinned vault code',code,'ledger',oldInst.ledger);
if(process.argv[2]!=='--authorized-testnet-only')process.exit(0);
await mkdir(privateDir,{recursive:true,mode:0o700});let identityFile=privateDir+'/fixture.json';
if(!await exists(identityFile)){const owner=Keypair.random(),payee=Keypair.random();await writeFile(identityFile,data({tag:'FRESH_RUNWAYGUARD_TESTNET_20261222',source:owner.publicKey(),payee:payee.publicKey(),seed:owner.secret(),salt:randomBytes(32).toString('hex')}),{flag:'wx',mode:0o600})}
const ident=await rn(identityFile);must(ident.tag==='FRESH_RUNWAYGUARD_TESTNET_20261222','unexpected fixture');kp=Keypair.fromSecret(ident.seed);pub=kp.publicKey();pay=ident.payee;must(pub===ident.source&&pub!==pay,'fixture mismatch');
async function fundFresh(who){
 let account;try{account=await http(hz+'/accounts/'+who)}catch(e){if(!e.message.includes('404'))throw e}
 if(!account){const mark=privateDir+'/friendbot-'+who+'.txt';if(!await exists(mark)){await writeFile(mark,'requested\n',{flag:'wx'});try{await http(fb+'/?addr='+who)}catch{/* reconcile account, no double */}}}
 for(let i=0;i<15;i++){try{account=await http(hz+'/accounts/'+who);if(account.account_id===who)return}catch{}await pause(2000)}throw Error('faucet pending '+who)}
if(!await exists(publicDir+'/01-public-fixtures.json'))await Promise.all([fundFresh(pub),fundFresh(pay)]);console.log('Fresh faucet accounts verified',pub,pay);await save('01-public-fixtures',{owner:pub,payee:pay,kind:'NEW_FAUCET_TESTNET_IDENTITIES'});
const assets=await view(cv('get_assets'),'02-current-assets');must(assets?.length===1&&assets[0].address===asset,'current vault asset mismatch');
const wasm=await readFile(root+'/artifacts/runwayguard_reserve.wasm');must(h(wasm)===wasmPin,'candidate WASM digest mismatch');
await send('03-upload',Operation.uploadContractWasm({wasm}));
const ctor=[a(pub),a(asset),a(vault),t(7*86400),n(50n*U),n(400n*U)];
const d=await send('04-deploy',Operation.createCustomContract({address:new Address(pub),wasmHash:Buffer.from(wasmPin,'hex'),constructorArgs:ctor,salt:Buffer.from(ident.salt,'hex')}));
const guard=(await rn(publicDir+'/04-deploy-intent.json')).preview,instanceRead=await instance(guard);must(instanceRead.wasmHash===wasmPin&&instanceRead.ledger>=d.ledger,'deployed guard mismatch');await save('04-verified-instance',{guard,...instanceRead});
const g=(f,...args)=>new Contract(guard).call(f,...args),bal=(who,label,floor=0)=>view(new Contract(asset).call('balance',a(who)),label,floor);
await send('05-fund-guard',new Contract(asset).call('transfer',a(pub),a(guard),n(1000n*U)));

const stored=(name)=>exists(publicDir+'/'+name+'.json'),load=name=>rn(publicDir+'/'+name+'.json');
async function captured(name,fn,validate){
 if(await stored(name))return (await load(name)).value;
 const value=await fn();if(validate)validate(value);await save(name,{value});return value;
}
const schedule=await captured('06-schedule',async()=>{let now=Number((await api('getLatestLedger')).closeTime);return {due:now+900,deadline:now+7200}},x=>must(x.due<x.deadline,'bad deadline'));
const {due,deadline}=schedule;
const cash0=await captured('06-initial',()=>bal(guard,'06-initial-cash-read'),z=>must(z===1000n*U,'initial balance'));
const first=await send('07-payroll-registered',g('add_bill',t(1),u(1),a(pay),n(600n*U),t(due)));
await captured('07-review',async()=>{let floor=await view(g('reserve'),'07-reserve',first.ledger);must(floor===650n*U,'first reserve');return {priorRevision:2,hypotheticalSurplus:String(350n*U),reserve:String(floor),note:'review only, no 350 XLM deposit was signed'}});
const both=await send('08-vendor-registered',g('add_bill',t(2),u(2),a(pay),n(300n*U),t(due)));
async function refused(label,op,code){
 if(await stored(label))return load(label);let {raw}=await simulate(op);const msg=String(raw.error||'');must(new RegExp('Error\\(Contract, #'+code+'\\)').test(msg)||msg.includes('Error(Contract, #'+code+')'),'Unexpected '+label+' error: '+msg.slice(0,250));let out={kind:'UNSIGNED_REFUSAL_NO_SEND',ledger:raw.latestLedger,contractError:code,diagnostic:msg.split('\n')[0].slice(0,250)};await save(label,out);console.log(label,'REFUSED #'+code,'ledger',raw.latestLedger);return out;
}
const alloc=(id,r,amt,minS,minV)=>g('allocate',key(id),t(r),t(deadline),n(amt),n(minS),n(minV));
await refused('09-stale-plan',alloc(77,2,350n*U,1n,1n),2);
await captured('09-readback',async()=>{const [balance,sh,r]=await Promise.all([bal(guard,'09-cash-after-refusal',both.ledger),view(cv('balance',a(guard)),'09-shares-after-refusal',both.ledger),view(g('reserve'),'09-dated-reserve',both.ledger)]);must(balance===1000n*U&&sh===0n&&r===950n*U,'did not preserve funds/floor');return {cash:balance,shares:sh,reserve:r}});
const limits=await captured('10-fresh-deposit-preview',async()=>{let {raw}=await simulate(alloc(1,3,5n*U,1n,1n));must(!raw.error,'5 XLM deposit simulation: '+String(raw.error).slice(0,330));let result=decode(raw),sh=result.shares;must(typeof sh==='bigint'&&sh>0n&&result.cash===995n*U&&result.delta===5n*U,'unexpected deposit preview');let position=await view(cv('get_asset_amounts_per_shares',n(sh)),'10-indicative-position');must(position.length===1&&position[0]>=5n*U*99n/100n,'fresh asset valuation too low');return {ledger:raw.latestLedger,simulatedShares:sh,minShares:sh*99n/100n,minValue:5n*U*99n/100n,currentValuation:position[0],note:'quote is indicative, not exit proof'}});
const allocation=await send('11-vault-allocation',alloc(1,3,5n*U,BigInt(limits.minShares),BigInt(limits.minValue)));
const deposited=await captured('11-verified-position',async()=>{const [cs,vs,receipt]=await Promise.all([bal(guard,'11-independent-cash',allocation.ledger),view(cv('balance',a(guard)),'11-independent-shares',allocation.ledger),view(g('receipt',key(1)),'11-action-receipt',allocation.ledger)]);must(cs===995n*U&&vs>0n&&receipt.cash===cs&&receipt.shares===vs&&receipt.revision===4n&&receipt.delta===5n*U,'guard deposit readbacks mismatch');return {guard,shares:vs,cash:cs,receipt}});
await refused('12-repeated-deposit',alloc(1,4,5n*U,1n,1n),3);
const pay0=BigInt(await captured('13-before-payee',()=>bal(pay,'13-payee-balance')));
if(!await stored('13-due')){console.log('Awaiting the two dated obligations',new Date(due*1000).toISOString());for(let i=0;i<90;i++){const l=await api('getLatestLedger');if(Number(l.closeTime)>=due){await save('13-due',{ledger:l.sequence,closeTime:l.closeTime,due});break}await pause(3000)}must(await stored('13-due'),'maturity timeout')}
await refused('13-due-beats-surplus',alloc(2,4,5n*U,1n,1n),4);
const payop=(id,rev,bill)=>g('payout',key(id),t(rev),t(deadline),u(bill));
const salary=await send('14-pay-payroll',payop(3,4,1));
await captured('14-settled',async()=>{let [p1,c1,r]=await Promise.all([bal(pay,'14-payee-delta',salary.ledger),bal(guard,'14-guard-delta',salary.ledger),view(g('receipt',key(3)),'14-receipt',salary.ledger)]);must(p1-pay0===600n*U&&c1===395n*U&&r.revision===5n,'payroll delta');return {credited:p1-pay0,guardCash:c1,receipt:r}});
const vendor=await send('15-pay-vendor',payop(4,5,2));
await captured('15-settled',async()=>{let [p2,c2]=await Promise.all([bal(pay,'15-payee-delta',vendor.ledger),bal(guard,'15-guard-delta',vendor.ledger)]);must(p2-pay0===900n*U&&c2===95n*U,'vendor delta');return {creditedTotal:p2-pay0,guardCash:c2}});
await refused('15-no-repeat-payment',payop(3,6,1),3);await refused('15-paid-bill-new-id',payop(66,6,1),8);
await send('16-urgent-obligation',g('add_bill',t(6),u(3),a(pay),n(99n*U),t(due)));
await refused('16-payout-cannot-spend-quote',payop(5,7,3),9);
const exit=await captured('17-fresh-exit-quote',async()=>{let ss=BigInt(deposited.shares),q=await view(cv('get_asset_amounts_per_shares',n(ss)),'17-quote');must(q.length===1&&q[0]>=4n*U,'position cannot cover bill');return {shares:ss,quote:q[0],minOut:q[0]*99n/100n}});
const redeem=(floor)=>g('redeem',key(6),t(7),t(deadline),n(BigInt(exit.shares)),n(floor));
await refused('17-too-high-minimum',redeem(BigInt(exit.quote)*2n),7);
const realExit=await send('18-actual-redemption',redeem(BigInt(exit.minOut)));
const er=await captured('18-redeemed',async()=>{const [cash,sh,r]=await Promise.all([bal(guard,'18-guard-cash',realExit.ledger),view(cv('balance',a(guard)),'18-shares',realExit.ledger),view(g('receipt',key(6)),'18-receipt',realExit.ledger)]);must(sh===0n&&r.revision===8n&&cash-95n*U===r.delta&&r.delta>=BigInt(exit.minOut)&&cash>=99n*U,'redemption verification failed');return {received:r.delta,cash,shares:sh,receipt:r}});
const settled=await send('19-pay-urgent',payop(5,8,3));
const last=await captured('19-settled',async()=>{const [cb,pb,s,sh]=await Promise.all([bal(guard,'19-guard-final',settled.ledger),bal(pay,'19-recipient-final',settled.ledger),view(g('state'),'19-mandate-final',settled.ledger),view(cv('balance',a(guard)),'19-shares-final',settled.ledger)]);must(pb-pay0===999n*U&&sh===0n&&cb===BigInt(er.cash)-99n*U&&cb<50n*U&&s.rev===9n&&s.bills.length===3&&s.bills.every(x=>x.paid),'final independent state mismatch');return {creditedTotal:pb-pay0,guardCash:cb,shares:sh,allThreeBillsMarkedPaid:true,buffer:50n*U}});
await refused('20-buffer-no-surplus',alloc(9,9,1n,1n,1n),5);
await save('SUMMARY',{status:'FRESH_TESTNET_GUARD_OWNED_DEFINDEX_PAYOUT_VERIFIED',network:net,source:pub,payee:pay,contract:guard,asset,vault,wasm:wasmPin,vaultWasm:code,depositHash:allocation.txHash,redeemHash:realExit.txHash,payouts:[salary.txHash,vendor.txHash,settled.txHash],lastLedger:settled.ledger,sharesMinted:deposited.shares,actualExitCredit:er.received,last,claim:'Faucet-only test XLM. Testnet integration and independent receipt/balance proof; not production, a buyer pilot, or a contest submission.'});
console.log('VERIFIED: three dated obligations settled; new guard owns the real vault roundtrip on Stellar testnet.');

