import {isConnected,requestAccess,getNetworkDetails,getAddress,disconnect,signTransaction} from '@stellar/varial-sdk';
import {GUARD,OWNER,connectWallet,recheckWallet,makeTransport,readGuard,prepare,xlm,signPrepared,makeSubmitTransport} from './core.mjs';
const api={isConnected,requestAccess,getNetworkDetails,getAddress,disconnect,signTransaction};
const $=id=>document.getElementById(id), val=id=>$(id).value.trim();
let t=makeTransport(),submitter=makeSubmitTransport(),wallet=null,guard=null,prepared=null,signed=null,busy=false,generation=0,pendingIntent=null;
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error)}
function setFlow(index,message){
 const ids=['stepReview','stepSign','stepSend','stepReceipt'];
 ids.forEach((id,j)=>{$(id).classList.toggle('current',j===index);$(id).classList.toggle('done',j<index);if(j===index)$(id).setAttribute('aria-current','step');else $(id).removeAttribute('aria-current')});
 $('flowStatus').textContent=message;
}
function controls(){
 const owned=!!wallet&&guard?.owner===wallet.address&&guard?.address===val('guard');
 $('ownerGate').textContent=owned?'Verified owner — actions available':!wallet?'Connect wallet & open your guard':guard?'Not your guard — inspect only':'Open your deployed guard';
 document.querySelectorAll('[data-action]').forEach(el=>el.disabled=busy||!wallet||(el.dataset.action!=='deploy'&&(guard?.owner!==wallet.address||guard?.address!==val('guard'))));$('connect').disabled=busy;$('disconnect').disabled=busy||!wallet;$('refresh').disabled=busy;$('example').disabled=busy;$('exampleLatest').disabled=busy;$('copy').disabled=busy||!prepared;$('download').disabled=busy||!prepared;$('sign').disabled=busy||!prepared||!wallet||!!signed;$('confirmSubmit').disabled=busy||!signed;$('submit').disabled=busy||!signed||!$('confirmSubmit').checked;$('checkReceipt').disabled=busy;$('openReceiptGuard').disabled=busy||!wallet||wallet.address!==pendingIntent?.source}
function clearReview(){generation++;prepared=null;signed=null;$('confirmSubmit').checked=false;$('envelope').value='';$('reviewDetails').textContent='Choose an action to prepare a live testnet transaction.';setFlow(0,'Ready to prepare');controls()}
function clearGuard(){guard=null;for(const k of ['cash','reserve','available'])$(k).textContent='—';$('details').replaceChildren();const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='State';dd.textContent='No verified snapshot.';$('details').append(dt,dd);$('bills').replaceChildren();const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=4;td.textContent='No verified bill data loaded.';tr.append(td);$('bills').append(tr);$('guardTag').textContent='No snapshot';$('guardTag').classList.remove('warning');controls()}
function showGuard(s){
 guard=s;$('cash').textContent=xlm(s.cash);$('reserve').textContent=xlm(s.reserve);$('available').textContent=xlm(s.cash>s.reserve?s.cash-s.reserve:0n);
 $('guardTag').textContent=wallet?.address===s.owner?'Your guard':'Inspection only';$('guardTag').classList.toggle('warning',wallet?.address!==s.owner);
 $('details').replaceChildren();
 for(const [key,v] of Object.entries({Owner:s.owner,Revision:s.revision,'Vault share units':s.shares,'Observed ledgers':s.firstLedger+'–'+s.lastLedger,'Read at':s.snapshotAt,'Reserve deficit':xlm(s.reserve>s.cash?s.reserve-s.cash:0n)+' XLM'})){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=String(v);$('details').append(dt,dd)}
 $('bills').replaceChildren();
 if(!s.bills.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=4;td.textContent='No bills recorded.';tr.append(td);$('bills').append(tr)}
 for(const b of s.bills){const tr=document.createElement('tr');for(const text of [b.id,xlm(b.amount),new Date(Number(b.due)*1000).toISOString().slice(0,16)+'Z',b.paid?'Paid':'Open']){const td=document.createElement('td');td.textContent=String(text);tr.append(td)}$('bills').append(tr)}
}
async function run(fn){if(busy)return;busy=true;controls();try{await fn()}catch(e){status(e.message||String(e),true)}finally{busy=false;controls()}}
async function load(){clearGuard();clearReview();const account=wallet?(await recheckWallet(api,wallet.address), await t.account(wallet.address)):await t.account(OWNER);const address=val('guard');if(wallet)$('accountDetails').textContent='Wallet '+account.address+' · '+account.balance+' test XLM (Horizon)';else $('accountDetails').textContent='Public inspection using historical test account as the read-only simulation source.';const snapshot=await readGuard(t,account,address);if(val('guard')!==address)throw Error('Guard input changed during read; refresh again.');showGuard(snapshot);status('Live testnet snapshot verified. '+(wallet?.address===snapshot.owner?'Owner actions available.':'This is an inspection-only snapshot.'));$('dashboard').scrollIntoView({block:'start'})}
$('connect').addEventListener('click',()=>run(async()=>{clearReview();clearGuard();wallet=null;$('walletStatus').textContent='Connecting…';$('accountDetails').textContent='Wallet not connected.';try{const w=await connectWallet(api);await recheckWallet(api,w.address);const account=await t.account(w.address);wallet=w;$('walletStatus').textContent='Connected · TESTNET';$('accountDetails').textContent='Wallet '+account.address+' · '+account.balance+' test XLM';status('Wallet connected. Review deployment to create your guard, or open your existing guard. No signature requested.');}catch(e){$('walletStatus').textContent='Not connected';throw e}}));
$('disconnect').addEventListener('click',()=>run(async()=>{wallet=null;clearReview();clearGuard();$('walletStatus').textContent='Not connected';$('accountDetails').textContent='Wallet not connected.';const r=await api.disconnect();if(r?.error)throw Error('Local session cleared; revoke site access in Varial if needed.');status('Disconnected.')}));
$('example').addEventListener('click',()=>run(async()=>{$('guard').value=GUARD; await load()}));
$('exampleLatest').addEventListener('click',()=>run(async()=>{$('guard').value='CDR2UC6PACS3Z3E5OVTLYUGJZTP6FKFX3JTBP4BYFU5BFLSFHBP72OWG'; await load()}));
$('refresh').addEventListener('click',()=>run(load));
$('guard').addEventListener('input',()=>{clearReview();clearGuard()});
for(const name of ['hours','buffer','cap','fund','bill','payee','amount','due','payoutBill','allocateAmount','minShares','minValue','redeemShares','minOut'])$(name).addEventListener('input',clearReview);
document.querySelectorAll('[data-action]').forEach(el=>el.addEventListener('click',()=>run(async()=>{
 clearReview();const g=generation;await recheckWallet(api,wallet.address);const kind=el.dataset.action, data={guard:val('guard'),hours:val('hours'),buffer:val('buffer'),cap:val('cap'),amount:kind==='fund'?val('fund'):val('amount'),bill:kind==='payout'?val('payoutBill'):val('bill'),payee:val('payee'),due:val('due'),allocateAmount:val('allocateAmount'),minShares:val('minShares'),minValue:val('minValue'),redeemShares:val('redeemShares'),minOut:val('minOut')};
 const receipt=await prepare(t,wallet,kind,data);await recheckWallet(api,wallet.address);
 if(g!==generation||(kind!=='deploy'&&data.guard!==val('guard')))throw Error('Guard changed during simulation.');prepared=receipt;
 $('reviewDetails').textContent=receipt.description+'\nSource: '+receipt.source+'\nRPC preflight ledger: '+receipt.ledger+' · Estimated fee: '+receipt.fee+' XLM\nUnsigned hash: '+receipt.hash+(receipt.expectedContract?'\nPredicted new contract (NOT deployed): '+receipt.expectedContract:'')+'\nReprepare after: '+receipt.expiresAt;$('envelope').value=receipt.xdr;setFlow(1,'Preflight passed — sign next');status('Live RPC preflight passed. Review the exact action, then sign with Varial. Nothing has been sent.');$('review').scrollIntoView({block:'start'});
})));
async function checkedReview(){if(!prepared||!wallet||Date.now()>=Date.parse(prepared.expiresAt)){clearReview();throw Error('Envelope expired or unavailable; prepare again.')}try{await recheckWallet(api,wallet.address)}catch(e){clearReview();throw e}return prepared}
$('copy').addEventListener('click',()=>run(async()=>{const r=await checkedReview();await navigator.clipboard.writeText(r.xdr);status('Unsigned XDR copied. No signature or submission.')}));
$('download').addEventListener('click',()=>run(async()=>{const r=await checkedReview();const url=URL.createObjectURL(new Blob([r.xdr],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='runwayguard-testnet-unsigned.xdr';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Unsigned XDR downloaded. No signature or submission.')}));
$('reset').addEventListener('click',()=>{clearReview();status('Review cleared.')});
const d=new Date(Date.now()+86400000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());$('due').value=d.toISOString().slice(0,16);setFlow(0,'Ready to prepare');controls();

$('confirmSubmit').addEventListener('change',controls);
$('sign').addEventListener('click',()=>run(async()=>{
 const r=await checkedReview(),g=generation;
 const result=await signPrepared(api,r);
 if(g!==generation||prepared?.hash!==result.hash)throw Error('Review changed during signing. Signature discarded.');
 signed=result;$('confirmSubmit').checked=false;setFlow(2,'Signed — send next');status('Wallet signature verified. Your transaction is signed, not sent. Confirm the action and click Send to submit it.');
}));
$('submit').addEventListener('click',()=>run(async()=>{
 if(!signed||!$('confirmSubmit').checked)throw Error('Review and confirm the exact signed action.');
 const r=signed;pendingIntent={hash:r.hash,expectedContract:r.expectedContract,source:r.source,kind:r.kind};setFlow(3,'Verify ledger outcome');$('openReceiptGuard').hidden=true;$('receiptHash').value=r.hash;$('receiptStatus').textContent='Submission attempt in progress; check receipt before retrying.';
 // Intentionally clear signed envelope before the first RPC attempt; no automatic resubmit.
 signed=null;$('confirmSubmit').checked=false;controls();
 try{const ack=await submitter.submit(api,r);$('receiptStatus').textContent='RPC '+ack.status+' — not final. Check receipt for ledger confirmation.';status('Submission attempted on TESTNET only. Check transaction receipt independently.');}catch(e){$('receiptStatus').textContent='Submission outcome unknown or refused. Check this hash; no automatic resend.';throw e}
}));
$('checkReceipt').addEventListener('click',()=>run(async()=>{
 const tx=await submitter.status(val('receiptHash'));$('openReceiptGuard').hidden=true;if(pendingIntent?.hash===tx.hash){if(tx.status==='SUCCESS'){setFlow(4,'Ledger confirmed');if(pendingIntent.expectedContract&&wallet?.address===pendingIntent.source)$('openReceiptGuard').hidden=false;}else if(tx.status==='FAILED')setFlow(3,'Ledger rejected');else setFlow(3,'Not yet confirmed');}$('receiptStatus').textContent=tx.status==='NOT_FOUND'?'Not found on testnet; not a successful or finalized action.':tx.status+' on ledger '+tx.ledger+' · '+tx.hash;status('Receipt read complete. '+(tx.status==='SUCCESS'?'Testnet ledger confirmed success.':'Do not assume payment or deployment succeeded.'));
}));

$('receiptHash').addEventListener('input',()=>{$('openReceiptGuard').hidden=true});
$('openReceiptGuard').addEventListener('click',()=>run(async()=>{
 const r=pendingIntent;if(!r?.expectedContract||val('receiptHash')!==r.hash)throw Error('Verified deployment receipt is not the current intent.');
 if(!wallet||wallet.address!==r.source)throw Error('Connect the deploying wallet first.');await recheckWallet(api,wallet.address);const tx=await submitter.status(r.hash);
 if(tx.status!=='SUCCESS')throw Error('Deployment receipt is not confirmed.');
 $('guard').value=r.expectedContract;$('openReceiptGuard').hidden=true;await load();$('dashboard').scrollIntoView({block:'start'});
}));
