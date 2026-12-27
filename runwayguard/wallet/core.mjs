import { Account,Address,Contract,Keypair,Networks,Operation,StrKey,TransactionBuilder,nativeToScVal,scValToNative,xdr } from '@stellar/stellar-sdk/base';
import { assembleTransaction } from '@stellar/stellar-sdk/rpc';

export const NET=Networks.TESTNET, RPC='https://soroban-testnet.stellar.org', HORIZON='https://horizon-testnet.stellar.org';
export const GUARD='CDAJNVIY4LEHUOU24VT6IAA5X2HWCTKSDVUKWX5BECBRJ7ENXEE7BFFP', OWNER='GA4YYUXETZ6SUB4NHUPZL6VQKUGDV73YQ42RRZGF2FETSEGFZYAPN7OS';
export const ASSET='CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC', VAULT='CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6';
export const WASM='4f56567fb1477ea9d3cf68793c0836170c2408b84c18cb2210784747a3453839';
const VAULT_WASM='f345228dca59c6605789620e9ec62ff4847a0927c33dac7581a955fe746016be';
export const assert=(v,msg)=>{if(!v)throw Error(msg);return v};
export const publicKey=x=>assert(typeof x==='string'&&StrKey.isValidEd25519PublicKey(x),'Expected a checksummed Stellar G address')&&x;
export const contractKey=x=>assert(typeof x==='string'&&StrKey.isValidContract(x),'Expected a checksummed Stellar C contract ID')&&x;
export function parseXlm(x,allowZero=false){assert(typeof x==='string'&&/^\d{1,10}(\.\d{1,7})?$/.test(x),'Use a decimal XLM amount with at most 7 places');const [a,b='']=x.split('.'),n=BigInt(a)*10000000n+BigInt(b.padEnd(7,'0'));assert(allowZero?n>=0n:n>0n,'Amount is too small');return n}
export function xlm(n){n=BigInt(n);const negative=n<0n;if(negative)n=-n;return (negative?'-':'')+(n/10000000n).toString()+'.'+(n%10000000n).toString().padStart(7,'0')}
const a=x=>new Address(x).toScVal(), i=x=>nativeToScVal(BigInt(x),{type:'i128'}), u=x=>nativeToScVal(BigInt(x),{type:'u64'}), id=x=>nativeToScVal(Number(x),{type:'u32'});
const hex=x=>Array.from(x).map(b=>b.toString(16).padStart(2,'0')).join('');
const bytes=x=>Uint8Array.from(x.match(/../g),p=>parseInt(p,16));
const sameXdr=(a,b)=>a.toXDR('base64')===b.toXDR('base64');
const decoded=raw=>scValToNative(xdr.ScVal.fromXDR(raw.results[0].xdr,'base64'));
const ledger=x=>assert(Number.isSafeInteger(x)&&x>0,'Invalid ledger height')&&x;
function boundedInt(v,min,max,label){assert(/^\d+$/.test(String(v)),label+' must be an integer');const n=BigInt(v);assert(n>=BigInt(min)&&n<=BigInt(max),label+' outside allowed range');return n}
export async function connectWallet(api) {
 const available=await api.isConnected();assert(available?.isConnected===true&&!available.error,'Varial (formerly Freighter) extension not detected.');
 const access=await api.requestAccess();assert(!access?.error&&access?.address,'Wallet access declined.');
 const address=publicKey(access.address);
 const network=await api.getNetworkDetails();assert(!network?.error&&network?.networkPassphrase===NET,'Switch Varial to Stellar TESTNET and connect again.');
 const current=await api.getAddress();assert(!current?.error&&current?.address===address,'Wallet account changed during connection. Reconnect.');
 return {address,network:NET};
}
export async function recheckWallet(api,expected) {
 const [who,network]=await Promise.all([api.getAddress(),api.getNetworkDetails()]);
 assert(!who?.error&&!network?.error&&who?.address===expected&&network?.networkPassphrase===NET,'Wallet account or network changed. Reconnect and prepare again.');
}
export function makeTransport(fetcher=globalThis.fetch) {
 let seq=0;
 async function read(url,options={}){const r=await fetcher(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000),...options});assert(r.ok,'Testnet endpoint HTTP '+r.status);return r.json()}
 return {
 async rpc(method,params={}) {
  assert(['getNetwork','getLatestLedger','getLedgerEntries','simulateTransaction'].includes(method),'Only read and simulation RPC methods permitted');
  const id=++seq;const r=await read(RPC,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params})});
  assert(r?.id===id&&!r.error&&r.result,'RPC request failed: '+method+(r?.error?.code?' ('+r.error.code+')':''));return r.result;
 },
 async account(address) {
  publicKey(address);const v=await read(HORIZON+'/accounts/'+address);
  assert(v.account_id===address&&/^\d+$/.test(v.sequence),'Returned account identity or sequence mismatch');
  const native=v.balances?.find(x=>x.asset_type==='native');assert(native,'Native XLM balance missing');parseXlm(native.balance,true);
  return {address,sequence:v.sequence,balance:native.balance,subentryCount:v.subentry_count};
 }
 };
}
export async function verifyNetwork(t){const n=await t.rpc('getNetwork');assert(n.passphrase===NET,'RPC is not Stellar TESTNET');return n}
async function getInstance(t,address,hash){
 const q=await t.rpc('getLedgerEntries',{keys:[new Contract(contractKey(address)).getFootprint().toXDR('base64')]});
 assert(q.entries?.length===1,'Contract instance unavailable (unfunded/expired/unknown).');
 const entry=xdr.LedgerEntryData.fromXDR(q.entries[0].xdr,'base64');
 const d=entry.contractData;
 assert(Address.fromScAddress(d.contract).toString()===address,'Wrong contract entry returned');
 const h=hex(d.val.instance.executable.wasmHash.value);assert(h===hash,'Contract WASM does not match known RunwayGuard/vault code.');
 return ledger(q.latestLedger);
}
function rawTx(account,op){return new TransactionBuilder(new Account(account.address,account.sequence),{networkPassphrase:NET,fee:'100'}).addOperation(op).setTimeout(180).build()}
async function sim(t,account,op){
 const tx=rawTx(account,op),r=await t.rpc('simulateTransaction',{transaction:tx.toXDR()});
 assert(!r.error&&!r.restorePreamble&&r.results?.length===1&&r.results[0]?.xdr,'Simulation refused: '+String(r.error||'archive or incomplete result').slice(0,180));
 ledger(r.latestLedger);return {tx,r,value:decoded(r)};
}
async function readCall(t,account,target,method,args=[]){
 const {r,value}=await sim(t,account,new Contract(target).call(method,...args));
 assert(!r.results[0].auth?.length,'Read unexpectedly needs authorization.');return {value,ledger:r.latestLedger}
}
export async function readGuard(t,account,address=GUARD){
 await verifyNetwork(t);await getInstance(t,address,WASM);
 const state=await readCall(t,account,address,'state');const s=state.value;
 publicKey(s.owner);assert(s.asset===ASSET&&s.vault===VAULT&&Array.isArray(s.bills),'Guard asset/vault or state mismatch');
 await getInstance(t,VAULT,VAULT_WASM);
 // Read all live values; read revision again so changes during the view cannot be hidden.
 const cash=await readCall(t,account,ASSET,'balance',[a(address)]);const reserve=await readCall(t,account,address,'reserve');const shares=await readCall(t,account,VAULT,'balance',[a(address)]);
 const closing=await readCall(t,account,address,'state');
 assert(BigInt(s.rev)===BigInt(closing.value.rev),'Guard changed during read. Refresh.');
 for(const v of [cash.value,reserve.value,shares.value])assert(typeof v==='bigint'&&v>=0n,'Unexpected ledger quantity');
 const last=Math.max(state.ledger,cash.ledger,reserve.ledger,shares.ledger,closing.ledger),first=Math.min(state.ledger,cash.ledger,reserve.ledger,shares.ledger,closing.ledger);
 assert(last-first<=8,'Snapshot spans too many ledgers; refresh.');
 return {address,owner:s.owner,revision:BigInt(s.rev),bills:s.bills,cash:cash.value,reserve:reserve.value,shares:shares.value,firstLedger:first,lastLedger:last,snapshotAt:new Date().toISOString()};
}
function checkAuth(tx,result,kind,value){
 const auth=result.results[0].auth||[];assert(auth.length===1,'Expected exactly one source-account authorization');
 const entry=xdr.SorobanAuthorizationEntry.fromXDR(auth[0],'base64');
 const root=entry.rootInvocation,host=tx.operations[0].func;
 assert(entry.credentials.type==='sorobanCredentialsSourceAccount','Unexpected non-source authorization');
 const fn=root.function,children=root.subInvocations;
 if(kind==='deploy'){
  assert(fn.type==='sorobanAuthorizedFunctionTypeCreateContractV2HostFn'&&sameXdr(fn.createContractV2HostFn,host.createContractV2)&&children.length===1,'Deployment authorization mismatch');
  const child=children[0],cf=child.function.contractFn;
  assert(child.subInvocations.length===0&&Address.fromScAddress(cf.contractAddress).toString()===value&&new TextDecoder().decode(cf.functionName.bytes)==='__constructor','Unexpected constructor authorization');
  assert(cf.args.length===host.createContractV2.constructorArgs.length&&cf.args.every((v,j)=>sameXdr(v,host.createContractV2.constructorArgs[j])),'Constructor argument mismatch');
 }else{
  assert(fn.type==='sorobanAuthorizedFunctionTypeContractFn'&&sameXdr(fn.contractFn,host.invokeContract)&&children.length===0,'Unexpected authorization invocation');
 }
}
export async function prepare(t,account,kind,data){
 await verifyNetwork(t);
 // Re-fetch sequence; never build using a stale UI account snapshot.
 const fresh=await t.account(publicKey(account.address));
 let op,description;
 if(kind==='deploy'){
  await getInstance(t,VAULT,VAULT_WASM);
  const buffer=parseXlm(data.buffer,true),cap=parseXlm(data.cap),hours=boundedInt(data.hours,1,8760,'Reserve horizon (hours)');
  assert(buffer<=cap,'Buffer may not exceed cap in this wizard.');
  op=Operation.createCustomContract({address:new Address(fresh.address),wasmHash:bytes(WASM),salt:globalThis.crypto.getRandomValues(new Uint8Array(32)),constructorArgs:[a(fresh.address),a(ASSET),a(VAULT),u(hours*3600n),i(buffer),i(cap)]});
  description='Deploy new owner-bound RunwayGuard | reserve '+xlm(buffer)+' XLM | horizon '+hours+'h | max vault assets '+xlm(cap)+' XLM';
 }else{
  const address=contractKey(data.guard),s=await readGuard(t,fresh,address);
  assert(s.owner===fresh.address,'Connected wallet is not this guard\'s owner. Deploy your own guard.');
  if(kind==='fund'){
   const amount=parseXlm(data.amount);assert(amount<parseXlm(fresh.balance,true),'Insufficient wallet balance for amount and fees');
   op=new Contract(ASSET).call('transfer',a(fresh.address),a(address),i(amount));description='Fund your own guard '+address+' with '+xlm(amount)+' test XLM';
  }else if(kind==='bill'){
   const bill=boundedInt(data.bill,1,4294967295,'Bill ID'),amount=parseXlm(data.amount),payee=publicKey(data.payee);
   const due=BigInt(Math.floor(new Date(data.due).getTime()/1000));assert(due>=0n&&due<=253402300799n,'Invalid due date');
   assert(!s.bills.some(x=>BigInt(x.id)===bill),'Bill ID already exists.');
   op=new Contract(address).call('add_bill',u(s.revision),id(bill),a(payee),i(amount),u(due));description='Add bill #'+bill+' for '+xlm(amount)+' test XLM to '+payee+' | due '+new Date(Number(due)*1000).toISOString();
  }else if(kind==='allocate'){
   const amount=parseXlm(data.allocateAmount),minShares=boundedInt(data.minShares,1,10n**30n,'Minimum raw vault shares'),minValue=parseXlm(data.minValue);
   assert(minValue<=amount,'Minimum value cannot exceed the allocation.');
   assert(s.cash>=s.reserve&&amount<=s.cash-s.reserve,'Not enough live cash above reserve. Allocation is blocked.');
   const key=nativeToScVal(globalThis.crypto.getRandomValues(new Uint8Array(32)),{type:'bytes'}),deadline=u(BigInt(Math.floor(Date.now()/1000)+180));
   op=new Contract(address).call('allocate',key,u(s.revision),deadline,i(amount),i(minShares),i(minValue));
   description='Allocate '+xlm(amount)+' test XLM to pinned vault | minimum '+minShares+' raw share units | minimum redeemable value '+xlm(minValue)+' XLM';
  }else if(kind==='redeem'){
   const shares=boundedInt(data.redeemShares,1,10n**30n,'Raw vault shares'),minOut=parseXlm(data.minOut);
   assert(shares<=s.shares,'Insufficient live vault shares. Redemption is blocked.');
   const key=nativeToScVal(globalThis.crypto.getRandomValues(new Uint8Array(32)),{type:'bytes'}),deadline=u(BigInt(Math.floor(Date.now()/1000)+180));
   op=new Contract(address).call('redeem',key,u(s.revision),deadline,i(shares),i(minOut));description='Redeem '+shares+' raw vault share units | minimum received '+xlm(minOut)+' test XLM';
  }else if(kind==='payout'){
   const bill=boundedInt(data.bill,1,4294967295,'Bill ID'),b=s.bills.find(x=>BigInt(x.id)===bill&&!x.paid);
   assert(b,'Unpaid bill not found.');const key=nativeToScVal(globalThis.crypto.getRandomValues(new Uint8Array(32)),{type:'bytes'}),deadline=u(BigInt(Math.floor(Date.now()/1000)+180));
   op=new Contract(address).call('payout',key,u(s.revision),deadline,id(bill));description='Pay recorded bill #'+bill+' | '+xlm(b.amount)+' test XLM | '+b.payee;
  }else throw Error('Unsupported action');
 }
 const {tx,r,value}=await sim(t,fresh,op);
 checkAuth(tx,r,kind,value);
 const ready=assembleTransaction(tx,r).build();
 assert(ready.signatures.length===0&&ready.source===fresh.address&&ready.operations.length===1,'Unsigned envelope identity mismatch');
 const cap=kind==='deploy'?250000000n:30000000n;assert(BigInt(ready.fee)>0n&&BigInt(ready.fee)<=cap,'Estimated fee exceeds wizard cap.');
 return {kind,source:fresh.address,xdr:ready.toXDR(),hash:hex(ready.hash()),fee:xlm(ready.fee),description,ledger:r.latestLedger,expectedContract:kind==='deploy'?contractKey(value):null,expiresAt:new Date(Date.now()+150000).toISOString()};
}


// The app never signs in the background; the next two functions are called only by distinct explicit button clicks.
// Validate network and body using the official SDK before exposing any signed envelope to the fixed TESTNET RPC.
export async function signPrepared(api,prepared){
 assert(prepared&&Date.now()<Date.parse(prepared.expiresAt),'Envelope expired; prepare again.');
 await recheckWallet(api,prepared.source);
 const tx=TransactionBuilder.fromXDR(prepared.xdr,NET);
 assert(tx.source===prepared.source&&tx.signatures.length===0&&hex(tx.hash())===prepared.hash,'Prepared transaction identity mismatch');
 const result=await api.signTransaction(prepared.xdr,{networkPassphrase:NET,address:prepared.source});
 assert(!result.error&&result.signerAddress===prepared.source&&result.signedTxXdr,'User declined or unexpected signer');
 await recheckWallet(api,prepared.source);
 const signed=TransactionBuilder.fromXDR(result.signedTxXdr,NET);
 assert(signed.source===prepared.source&&hex(signed.hash())===prepared.hash&&signed.signatures.length===1,'Signed envelope changed or unexpected signature count');
 assert(Keypair.fromPublicKey(prepared.source).verify(signed.hash(),signed.signatures[0].signature),'Wallet signature verification failed');
 return {...prepared,signedXdr:result.signedTxXdr};
}
export function makeSubmitTransport(fetcher=globalThis.fetch){
 let req=90000;const attempted=new Set();
 async function rpc(method,params){
  assert(['getNetwork','sendTransaction','getTransaction'].includes(method),'RPC method not permitted');
  const id=++req,r=await fetcher(RPC,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
  assert(r.ok,'Testnet RPC HTTP '+r.status);const j=await r.json();assert(j?.id===id&&!j.error&&j.result,'Testnet RPC '+method+' failed');return j.result;
 }
 return {
 async submit(api,signed){
  assert(signed&&Date.now()<Date.parse(signed.expiresAt),'Envelope expired; prepare again.');
  assert(!attempted.has(signed.hash),'This hash was already attempted; check the ledger status instead.');
  await recheckWallet(api,signed.source);const network=await rpc('getNetwork',{});assert(network.passphrase===NET,'Not Stellar TESTNET');
  const tx=TransactionBuilder.fromXDR(signed.signedXdr,NET);
  assert(tx.source===signed.source&&hex(tx.hash())===signed.hash&&tx.signatures.length===1&&Keypair.fromPublicKey(signed.source).verify(tx.hash(),tx.signatures[0].signature),'Signed envelope identity mismatch');
  // Recheck after asynchronous network validation. Once RPC is attempted, no automatic re-send, even on timeout.
  await recheckWallet(api,signed.source);attempted.add(signed.hash);
  const r=await rpc('sendTransaction',{transaction:signed.signedXdr});assert(r.hash===signed.hash,'Submission hash mismatch; check exact intended hash.');return {hash:signed.hash,status:r.status};
 },
 async status(hash){
  assert(/^[a-f0-9]{64}$/.test(hash),'Invalid transaction hash');
  const network=await rpc('getNetwork',{});assert(network.passphrase===NET,'Not Stellar TESTNET');
  const r=await rpc('getTransaction',{hash});
  if(r.status==='NOT_FOUND')return {hash,status:'NOT_FOUND',ledger:null};
  assert(r.txHash===hash&&Number.isSafeInteger(r.ledger)&&r.ledger>0&&['SUCCESS','FAILED'].includes(r.status),'Unverified transaction status');
  return {hash,status:r.status,ledger:r.ledger,createdAt:r.createdAt};
 }
 };
}
