'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const M=require('./engine.js'),A=M.amount,D=M.display,LS=require('./local-store.js');
class LocalStorage{constructor(seed){this.map=new Map(Object.entries(seed||{}));}getItem(k){return this.map.has(k)?this.map.get(k):null;}setItem(k,v){this.map.set(k,String(v));}removeItem(k){this.map.delete(k);}}
class MockFileReader{readAsText(file){this.result=file.content;if(typeof this.onload==='function')this.onload();}}
test('initial 1000 - 900 = 100, expected income excluded',()=>{let s=M.initial();assert.equal(D(M.available(s)),'100');assert.equal(D(M.obligations(s)),'900');assert.equal(D(s.pendingIncome),'200');});
test('100 boundary safe; 100.0000001 rejected unchanged',()=>{let s=M.initial();const p=M.decision(s,'100');assert.equal(p.ok,true);assert.equal(M.decision(s,'100.0000001').ok,false);let q=M.execute(s,M.decision(s,'150'));assert.equal(q.state,s);assert.equal(q.ok,false);});
test('safe 100 allocation applies once, retains 900 cash',()=>{let s=M.initial();let p=M.decision(s,'100');let r=M.execute(s,p);assert.equal(D(r.state.cash),'900');assert.equal(D(r.state.vault),'100');assert.equal(M.execute(r.state,p).reason,'STALE_PLAN');});
test('new bill invalidates old plan and guards against fixed cap',()=>{let s=M.initial(),p=M.decision(s,'100');s=M.addBill(s,'extra','New',A(50)).state;assert.equal(M.execute(s,p).reason,'STALE_PLAN');assert.equal(M.baseline(s,A(100)),true);assert.equal(M.decision(s,'100').ok,false);assert.equal(D(M.available(s)),'50');});
test('settling 200 preserves 100 surplus, no double debit',()=>{let s=M.initial(),r=M.settle(s,'payroll',A(200),'p1');assert.equal(D(r.state.cash),'800');assert.equal(D(M.obligations(r.state)),'700');assert.equal(D(M.available(r.state)),'100');assert.equal(M.settle(r.state,'payroll',A(200),'p1').reason,'DUPLICATE_PAYMENT');});
test('unknown, unavailable and malformed exit fail closed',()=>{let s=M.exitFixture();for(const receipt of [undefined,{}, {status:'UNAVAILABLE',id:'r',units:A(5)},{status:'SETTLED',id:'r'}, {status:'SETTLED',id:'r',units:A(6)}]){const r=M.redeem(s,receipt);assert.equal(r.ok,false);assert.equal(r.state,s);}const p=M.settle(s,'last',A(99),'p');assert.equal(p.reason,'INSUFFICIENT_LIQUID_CASH');assert.equal(p.state,s);});
test('confirmed synthetic exit before 99 payment, no replay',()=>{let s=M.exitFixture();let r=M.redeem(s,{id:'r',status:'SETTLED',units:A(5)});assert.equal(D(r.state.cash),'100');assert.equal(M.redeem(r.state,{id:'r',status:'SETTLED',units:A(1)}).ok,false);let p=M.settle(r.state,'last',A(99),'p');assert.equal(D(p.state.cash),'1');assert.equal(D(M.obligations(p.state)),'0');assert.equal(M.settle(p.state,'last',A(99),'p').ok,false);});
test('fixed point seven decimal input exact and malformed fails',()=>{assert.equal(D(A('4.9998492')),'4.9998492');for(let s of ['-1','NaN','1e5','1.00000001','', '1,000'])assert.throws(()=>A(s));assert.equal(M.decision(M.initial(),'abc').reason,'INVALID_AMOUNT');});
test('duplicate bill, invalid payment and invalid receipt leave state intact',()=>{let s=M.initial();assert.equal(M.addBill(s,'payroll','dup',A(20)).state,s);assert.equal(M.settle(s,'payroll',A(601),'p').state,s);assert.equal(M.settle(s,'payroll','20','p').state,s);assert.equal(M.redeem(s,{id:'r',status:'SETTLED',units:'5'}).state,s);});
function harness(storage,htmlOverride){
 const html=htmlOverride||fs.readFileSync(path.join(__dirname,'START-RUNWAYGUARD.html'),'utf8');
 storage=storage||new LocalStorage();
 class El {constructor(id){this.id=id;this.textContent='';this.value='';this.className='';this.style={};this.children=[];this.hidden=false;this.disabled=false;this.listeners={};this.files=[];}
  replaceChildren(...ch){this.children=ch;} append(...ch){this.children.push(...ch);} addEventListener(n,cb){this.listeners[n]=cb;} setAttribute(k,v){this[k]=String(v);}
 }
 const map=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new El(m[1])]));
 const downloads=[];
 const document={getElementById(id){if(!map.has(id))throw new Error('Missing element '+id);return map.get(id);},createElement(tag){return new El(tag);}};
 const context=vm.createContext({document,console,Intl,Blob,FileReader:MockFileReader,localStorage:storage,URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:local';},revokeObjectURL:()=>{}},setTimeout:()=>0});
 for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],context);
 const by=id=>map.get(id),click=id=>{if(!by(id).disabled)by(id).onclick();};
 return {by,click,html,storage,downloads,page:()=>context.RunwayGuardLocalPage};
}
function enterOwnBill(h){h.by('operatorName').value='Server hosting';h.by('operatorAmount').value='75';h.by('operatorDue').value='2027-02-01';h.by('operatorFloor').value='10';h.by('proposed').value='100';h.by('proposed').listeners.input();h.click('addOperatorBill');}
function ledgerDom(h){return JSON.stringify({cash:h.by('cash').textContent,owed:h.by('owed').textContent,safe:h.by('safe').textContent,floor:h.by('floor').textContent,vault:h.by('vault').textContent,rev:h.by('rev').textContent,verdict:h.by('verdict').textContent,reason:h.by('reason').textContent,rows:h.by('commitmentRows').children.map(r=>r.children.map(x=>x.textContent).join('|'))});}
test('no-install entry point initializes in DOM and unsafe 150 is visible',()=>{const h=harness();assert.equal(h.by('cash').textContent,'1000');assert.equal(h.by('owed').textContent,'900');assert.equal(h.by('safe').textContent,'100');assert.equal(h.by('verdict').textContent,'BLOCKED');assert.equal(h.by('apply').disabled,true);assert.match(h.by('reason').textContent,/Shortfall: 50/);assert.equal(h.by('commitmentRows').children.length,2);});
test('UI safe amount then apply updates exact displayed balances',()=>{const h=harness();h.click('safeTest');assert.equal(h.by('verdict').textContent,'SAFE TO ALLOCATE');assert.equal(h.by('apply').disabled,false);h.click('apply');assert.equal(h.by('cash').textContent,'900');assert.equal(h.by('vault').textContent,'100');assert.equal(h.by('safe').textContent,'0');assert.equal(h.by('verdict').textContent,'ALLOCATED IN SANDBOX');assert.equal(h.by('apply').disabled,true);});
test('UI baseline comparison meaningful after new bill',()=>{const h=harness();h.click('newBill');assert.equal(h.by('cash').textContent,'1000');assert.equal(h.by('owed').textContent,'950');assert.equal(h.by('safe').textContent,'50');assert.equal(h.by('baseline').textContent,'Would allow');assert.equal(h.by('guard').textContent,'Would reject');assert.equal(h.by('apply').disabled,true);});
test('UI partial settlement preserves deployable amount',()=>{const h=harness();h.click('settlement');assert.equal(h.by('cash').textContent,'800');assert.equal(h.by('owed').textContent,'700');assert.equal(h.by('safe').textContent,'100');});
test('UI exit unavailable preserves 95 cash until confirmed; then 99 paid',()=>{const h=harness();h.click('exitTest');assert.equal(h.by('cash').textContent,'95');assert.equal(h.by('owed').textContent,'99');assert.equal(h.by('confirmExit').hidden,false);assert.equal(h.by('verdict').textContent,'PAYMENT BLOCKED');assert.match(h.by('reason').textContent,/shortfall: 4/);h.click('confirmExit');assert.equal(h.by('cash').textContent,'1');assert.equal(h.by('owed').textContent,'0');assert.equal(h.by('vault').textContent,'0');assert.equal(h.by('confirmExit').hidden,true);assert.equal(h.by('verdict').textContent,'PAYMENT SETTLED IN SANDBOX');});
test('UI malformed custom amount and reset fail safely',()=>{const h=harness();h.by('proposed').value='abc';h.by('proposed').listeners.input();assert.equal(h.by('apply').disabled,true);h.click('reset');assert.equal(h.by('proposed').value,'150');assert.equal(h.by('cash').textContent,'1000');});
test('HTML offline resources and historical proof hashes are separate',()=>{const h=harness(),html=h.html;assert.doesNotMatch(html,/<script[^>]+src=|<link[^>]+href=|<img[^>]+src=|\bfetch\(|XMLHttpRequest|WebSocket/);assert.match(html,/HISTORICAL REAL TESTNET EVIDENCE/);assert.match(html,/not a new chain execution/);const receipt=JSON.parse(fs.readFileSync(path.join(__dirname,'historical-receipt.json'),'utf8'));for(const value of Object.values(receipt.tx))assert.ok(html.includes(value));assert.equal(receipt.results.success_unique,11);assert.equal(receipt.results.unsigned_expected_refusals,8);assert.equal(receipt.results.paid_test_xlm,999);assert.equal(receipt.results.final_vault_shares,0);});

test('bounded comparison same obligation stream, no forecast income or exit',()=>{const rows=M.compareFixture().map(r=>[r.policy,D(r.deployed),D(r.uncovered),D(r.idleDays),D(r.deployedDays)]);assert.deepEqual(rows,[['cash-only','0','0','100','0'],['fixed-cap','100','50','0','200'],['dynamic-guard','50','0','0','100']]);});
test('comparison table rendered directly from simulation, not static values',()=>{const h=harness(),r=h.by('benchmarkRows').children.map(tr=>tr.children.map(td=>td.textContent));assert.deepEqual(r,[['Cash only','0','0','100','0'],['Fixed 100 cap','100','50','0','200'],['Recomputed guard','50','0','0','100']]);});

test('optional reserve floor protects cash without blocking due bills',()=>{
 let s=M.reserveFloor(M.initial(),A(20)).state;assert.equal(D(M.available(s)),'80');
 let p=M.decision(s,'100');assert.equal(p.ok,false);assert.equal(D(p.billShortfall),'0');assert.equal(D(p.shortfall),'20');
 s=M.addBill(s,'new','New dated bill',A(50),'2027-01-02').state;assert.equal(D(M.available(s)),'30');
 p=M.decision(s,'100');assert.equal(D(p.billShortfall),'50');assert.equal(D(p.shortfall),'70');
 assert.equal(M.settle(s,'payroll',A(600),'p').ok,true);
});
test('state snapshot binding refuses a different ledger even at same revision',()=>{
 const s=M.initial(),p=M.decision(s,'100'),different={...s,cash:A(1100)};
 assert.equal(M.execute(different,p).reason,'STALE_PLAN');assert.equal(M.execute(different,p).state,different);
});
test('preexisting shortage and requested shortage are distinct',()=>{
 const s=M.addBill(M.initial(),'new','Large bill',A(150),'2027-02-01').state,p=M.decision(s,'100');
 assert.equal(D(p.preexistingShortfall),'50');assert.equal(D(p.billShortfall),'150');assert.equal(D(p.shortfall),'150');assert.equal(M.execute(s,p).state,s);
});
test('invalid reserve/date/cash request leave state unchanged',()=>{
 const s=M.initial();assert.equal(M.reserveFloor(s,-1n).state,s);assert.equal(M.reserveFloor(s,'0').state,s);
 for(const date of ['2027-02-29','2027-13-01','invalid','2027-1-1',''])assert.equal(M.addBill(s,'new','New',A(1),date).state,s);
 assert.equal(M.addBill(s,'new','New',A(1),'2028-02-29').ok,true);
});
test('actual historical final-leg receipt: count shares, not book principal',()=>{
 const a=JSON.parse(fs.readFileSync(path.join(__dirname,'historical-receipt.json'),'utf8'));
 const r=M.historicalFinalLeg(a);assert.equal(D(r.start.cash),'95');assert.equal(D(r.start.vault),'5');assert.equal(r.start.vaultShares,29981n);
 assert.equal(r.refusal.reason,'INSUFFICIENT_LIQUID_CASH');assert.equal(r.unconfirmed.state,r.start);
 assert.equal(D(r.redeemed.state.cash),'99.9998492');assert.equal(r.redeemed.state.vaultShares,0n);
 assert.equal(D(r.redeemed.state.vault),'0');assert.equal(D(r.redeemed.realizedDelta),'-0.0001508');
 assert.equal(D(r.paid.state.cash),'0.9998492');assert.equal(D(M.obligations(r.paid.state)),'0');
 assert.equal(D(r.bufferDeficit),'49.0001508');assert.equal(D(r.totalPaid),'999');
 assert.equal(M.redeemAllShares(r.redeemed.state,r.receipt).ok,false);
 assert.equal(M.redeem(r.start,{id:'fake',status:'SETTLED',units:A(5)}).ok,false);
 const wrong={...r.receipt,shares:29980n};assert.equal(M.redeemAllShares(r.start,wrong).state,r.start);
 const tampered=structuredClone(a);tampered.results.final_guard_cash_test_xlm=1;assert.throws(()=>M.historicalFinalLeg(tampered));
});
test('custom flow uses user bill, date, and floor, then malformed input preserves state',()=>{
 const h=harness();h.by('newBillAmount').value='75';h.by('newBillDue').value='2027-01-02';h.by('reserveFloor').value='10';h.click('customBill');
 assert.equal(h.by('safe').textContent,'15');assert.equal(h.by('owed').textContent,'975');assert.equal(h.by('floor').textContent,'10');
 assert.equal(h.by('baseline').textContent,'Would allow');assert.equal(h.by('guard').textContent,'Would reject');assert.equal(h.by('apply').disabled,true);
 assert.match(h.by('guidedResult').textContent,/75 bill funds would be uncovered.*10 additional reserve-floor gap/);
 h.by('newBillDue').value='bad';h.click('customBill');assert.equal(h.by('safe').textContent,'15');assert.match(h.by('guidedResult').textContent,/No sandbox state changed/);
});
test('historical replay uses separate three-step gated state and no fake final 1',()=>{
 const h=harness();assert.equal(h.by('replayCash').textContent,'95');h.click('replayPay');assert.equal(h.by('replayCash').textContent,'95');
 h.click('replayRefuse');assert.match(h.by('replayStatus').textContent,/REFUSED/);assert.equal(h.by('replayCash').textContent,'95');
 h.click('replayRedeem');assert.equal(h.by('replayShares').textContent,'0');assert.equal(h.by('replayCash').textContent,'99.9998492');
 h.click('replayPay');assert.equal(h.by('replayCash').textContent,'0.9998492');assert.equal(h.by('replayDue').textContent,'0');
 assert.match(h.by('replayStatus').textContent,/999 test XLM total.*49.0001508/);assert.equal(h.by('cash').textContent,'1000');
 h.click('replayReset');assert.equal(h.by('replayCash').textContent,'95');
});
test('first-screen operator button runs exact default changing bill',()=>{
 const h=harness();h.click('quickStart');assert.equal(h.by('safe').textContent,'50');assert.equal(h.by('cash').textContent,'1000');
 assert.match(h.by('heroOutcome').textContent,/50 deployable.*Fixed cap allows.*guard refuses/);
});
test('operator enters own bill and floor; unsafe 100 refused with no state change and floor explained',()=>{
 const h=harness();
 h.by('proposed').value='100';h.by('proposed').listeners.input();
 h.by('operatorName').value='Server hosting';h.by('operatorAmount').value='75';h.by('operatorDue').value='2027-02-01';h.by('operatorFloor').value='10';h.click('addOperatorBill');
 assert.equal(h.by('cash').textContent,'1000');assert.equal(h.by('owed').textContent,'975');assert.equal(h.by('floor').textContent,'10');assert.equal(h.by('safe').textContent,'15');
 assert.equal(h.by('commitmentRows').children.length,3);
 const row=h.by('commitmentRows').children[2].children.map(x=>x.textContent).join('|');
 assert.match(row,/Server hosting\|2027-02-01\|75 test XLM/);
 const rev=h.by('rev').textContent;
 assert.equal(h.by('verdict').textContent,'BLOCKED');assert.equal(h.by('apply').disabled,true);
 assert.equal(h.by('cash').textContent,'1000');assert.equal(h.by('owed').textContent,'975');assert.equal(h.by('floor').textContent,'10');assert.equal(h.by('safe').textContent,'15');assert.equal(h.by('vault').textContent,'0');assert.equal(h.by('rev').textContent,rev);
 assert.match(h.by('reason').textContent,/Shortfall: 85/);
 assert.match(h.by('operatorResult').textContent,/Liquid cash 1000 − unpaid bills 975 − reserve floor 10 = deployable 15/);
 assert.match(h.by('operatorResult').textContent,/reserve floor is extra cash/i);
 assert.match(h.by('operatorResult').textContent,/75 bill funds and 10 reserve-floor funds/);
 assert.match(h.by('floorExplain').textContent,/reserve floor is extra cash/i);
});
test('operator CSV import adds valid rows and rejects bad row with no partial state',()=>{
 const h=harness();
 h.by('operatorCsv').value='label,amount,due\nServer hosting,75,2027-02-01\n"Audit, fee",20.5,2027-02-05\n';
 h.click('importOperatorCsv');
 assert.equal(h.by('owed').textContent,'995.5');assert.equal(h.by('safe').textContent,'4.5');assert.equal(h.by('commitmentRows').children.length,4);
 assert.match(h.by('commitmentRows').children[3].children.map(x=>x.textContent).join('|'),/Audit, fee\|2027-02-05\|20.5 test XLM/);
 const owed=h.by('owed').textContent,rev=h.by('rev').textContent;
 h.by('operatorCsv').value='Server hosting,10,2027-02-01\nBad date,5,2027-02-30';
 h.click('importOperatorCsv');
 assert.equal(h.by('owed').textContent,owed);assert.equal(h.by('rev').textContent,rev);assert.equal(h.by('commitmentRows').children.length,4);
 assert.match(h.by('operatorResult').textContent,/No sandbox state changed/);
});
test('operator bill with reserve floor: refused execute returns same state object',()=>{
 let s=M.addBill(M.reserveFloor(M.initial(),A(10)).state,'operator-server-hosting-1','Server hosting',A(75),'2027-02-01').state;
 const p=M.decision(s,'100');assert.equal(p.ok,false);assert.equal(D(p.billShortfall),'75');assert.equal(D(p.shortfall),'85');
 const r=M.execute(s,p);assert.equal(r.ok,false);assert.equal(r.state,s);assert.equal(D(M.obligations(s)),'975');assert.equal(D(M.available(s)),'15');
});
