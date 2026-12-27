/* ClearReceipt: fixed-host, testnet-only public data, never signs or transmits a payment. */
(function(root,factory){const api=factory(); if(typeof module==='object'&&module.exports)module.exports=api;else root.CRWallet=api;})(globalThis,()=>{
'use strict';
const BASE='https://horizon-testnet.stellar.org', PASS='Test SDF Network ; September 2015';
const SAMPLE='GB24RIC7JMWTDYNPUZCFQ3KFB7SYZDEMIIBSMNJZ6CH56LC7R4JE7URN';
const ok=(condition,msg)=>{if(!condition)throw Error(msg);};
function address(s){
 if(typeof s!=='string'||!/^G[A-Z2-7]{55}$/.test(s))return false;
 const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let n=0,bits=0,bytes=[];
 for(const c of s){n=(n<<5)|abc.indexOf(c);bits+=5;if(bits>=8){bits-=8;bytes.push((n>>bits)&255);n&=(1<<bits)-1;}}
 if(bytes.length!==35||bytes[0]!==48)return false;
 let crc=0;for(const byte of bytes.slice(0,33)){crc^=byte<<8;for(let i=0;i<8;i++)crc=((crc<<1)^((crc&32768)?4129:0))&65535;}
 return bytes[33]===(crc&255)&&bytes[34]===(crc>>8);
}
const opid=s=>typeof s==='string'&&/^[0-9]{1,19}$/.test(s)&&BigInt(s)>0n&&BigInt(s)<=9223372036854775807n;
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function amount(s){ok(typeof s==='string'&&/^\d{1,12}(?:\.\d{1,7})?$/.test(s),'Invalid decimal amount');const [w,d='']=s.split('.');const a=BigInt(w)*10000000n+BigInt(d.padEnd(7,'0'));ok(a>0n&&a<=9223372036854775807n,'Amount outside range');return a;}
function asset(o){if(o.asset_type==='native'){ok(!o.asset_code&&!o.asset_issuer,'Invalid native identity');return 'native';}
 ok(['credit_alphanum4','credit_alphanum12'].includes(o.asset_type)&&typeof o.asset_code==='string'&&/^[a-zA-Z0-9]{1,12}$/.test(o.asset_code)&&o.asset_code.length<=(o.asset_type==='credit_alphanum4'?4:12)&&address(o.asset_issuer),'Unsupported credit asset');return o.asset_type+':'+o.asset_code+':'+o.asset_issuer;}
function normalize(o,a){ok(o&&o.type==='payment'&&o.transaction_successful===true&&opid(o.id)&&hex(o.transaction_hash),'Not a successful plain payment');ok(address(o.from)&&address(o.to)&&o.from!==o.to&&o.source_account===o.from&&!o.from_muxed&&!o.to_muxed,'Unsupported payment account');ok(o.from===a||o.to===a,'Payment does not involve this account');ok(typeof o.created_at==='string'&&Number.isFinite(Date.parse(o.created_at)),'Missing timestamp');amount(o.amount);return {id:o.id,hash:o.transaction_hash,from:o.from,to:o.to,direction:o.to===a?'received':'sent',asset:asset(o),amount:o.amount,time:o.created_at};}
function equalPayment(a,b){return ['id','hash','from','to','direction','asset','time'].every(k=>a[k]===b[k])&&amount(a.amount)===amount(b.amount);}
async function get(path,fetcher=globalThis.fetch){
 ok(/^\/(accounts\/G[A-Z2-7]{55}\/payments\?limit=25&order=desc|operations\/\d{1,19}(?:\/effects\?limit=100)?|transactions\/[a-f0-9]{64}|ledgers\/\d{1,10})$/.test(path),'Unapproved read path');
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
 try{const r=await fetcher(BASE+path,{method:'GET',signal:c.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{Accept:'application/json'}});ok(r.ok,'Horizon HTTP '+r.status);const raw=await r.text();ok(raw.length<=2000000,'Source response too large');return JSON.parse(raw);}finally{clearTimeout(timer);}
}
async function verifyWallet(api){ok(api&&typeof api.isConnected==='function'&&typeof api.requestAccess==='function'&&typeof api.getNetworkDetails==='function'&&typeof api.getAddress==='function','Varial/Freighter SDK unavailable; use public-address view.');
 const d=await api.isConnected();ok(d&&!d.error&&d.isConnected===true,'Wallet extension not detected. Install Varial/Freighter or use public-address view.');
 const n=await api.getNetworkDetails();ok(n&&!n.error&&n.networkPassphrase===PASS,'Select Stellar TESTNET in your wallet; mainnet is not accepted.');
 const a=await api.requestAccess();ok(a&&!a.error&&address(a.address),'Wallet access rejected or invalid account.');
 await requireWallet(api,a.address);return a.address;
}
async function requireWallet(api,a){const [n,k]=await Promise.all([api.getNetworkDetails(),api.getAddress()]);ok(n&&!n.error&&n.networkPassphrase===PASS&&k&&!k.error&&k.address===a,'Wallet network or active account changed. Reconnect.');return true}
async function list(a,fetcher){ok(address(a),'Enter a valid Stellar G-address.');const r=await get('/accounts/'+a+'/payments?limit=25&order=desc',fetcher);ok(Array.isArray(r?._embedded?.records)&&r._embedded.records.length<=25,'Invalid account payment response');const rows=[],seen=new Set();let excluded=0;for(const o of r._embedded.records){try{const p=normalize(o,a);if(seen.has(p.id))throw Error('Duplicate');seen.add(p.id);rows.push(p);}catch{excluded++;}}return {rows,excluded,window:r._embedded.records.length};}
async function check(a,p,fetcher){ok(address(a)&&p&&opid(p.id)&&hex(p.hash),'Invalid selected payment');const [o,t,e]=await Promise.all([get('/operations/'+p.id,fetcher),get('/transactions/'+p.hash,fetcher),get('/operations/'+p.id+'/effects?limit=100',fetcher)]);
 const fresh=normalize(o,a);ok(equalPayment(fresh,p),'Selected and re-read operation disagree');
 ok(t&&t.hash===p.hash&&t.successful===true&&Number.isSafeInteger(t.ledger)&&t.ledger>0&&t.created_at===p.time,'Transaction success, ledger or time mismatch');
 const l=await get('/ledgers/'+t.ledger,fetcher);ok(l&&l.sequence===t.ledger&&hex(l.hash)&&l.closed_at===p.time,'Ledger proof mismatch');
 const es=e?._embedded?.records;ok(Array.isArray(es)&&es.length===2,'Expected exactly one debit and one credit effect');
 const d=es.filter(x=>x.type==='account_debited'),c=es.filter(x=>x.type==='account_credited');ok(d.length===1&&c.length===1,'Missing distinct debit and credit');
 for(const [x,acct] of [[d[0],p.from],[c[0],p.to]]){ok(x.account===acct&&asset(x)===p.asset&&amount(x.amount)===amount(p.amount)&&typeof x.id==='string'&&x.id.split('-')[0].replace(/^0+/,'')===p.id&&x.created_at===p.time,'Effect identity, amount or recipient mismatch');}
 ok(d[0].id!==c[0].id,'Duplicate effect ID');
 return {schema:'clearreceipt.testnet_wallet_receipt.v1',network:'stellar-testnet',source:BASE,account:a,payment:fresh,ledger:t.ledger,ledgerHash:l.hash,creditEffect:c[0].id,debitEffect:d[0].id,stellarWalletCreditVerified:true,externalBookedCreditVerified:false,checkedAt:new Date().toISOString()};
}
return {BASE,PASS,SAMPLE,address,amount,asset,normalize,equalPayment,get,list,check,verifyWallet,requireWallet};
});
