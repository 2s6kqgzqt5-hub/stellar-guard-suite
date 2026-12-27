(function(){
 const M=RunwayModel,$=id=>document.getElementById(id),D=M.display,A=M.amount;let state=M.initial(),lastPlan=null,scenario='Starting cash',events=[];
 const labels={STALE_PLAN:'Plan expired when a new bill arrived.',NO_APPROVED_PLAN:'Only a currently safe plan can apply.',INSUFFICIENT_CASH:'Known bills would be uncovered.',INSUFFICIENT_LIQUID_CASH:'Liquid cash is insufficient. The bill remains unpaid.',EXIT_UNCONFIRMED:'Exit is not confirmed. No funds are counted.',DUPLICATE_PAYMENT:'This payment was already recorded. No second debit.'};
 const LS=globalThis.RunwayLocalStore;
 const now=()=>new Date().toISOString();
 let storage=null,lastDecision=null,recoveries=[];
 try{storage=globalThis.localStorage||null;if(storage)storage.getItem(LS.STATE_KEY);else storage=LS.memoryStorage();}catch(e){storage=LS.memoryStorage();}
 function setLocalMessage(text,isError){const el=$('localMessage');if(!el)return;el.textContent=text;el.style.borderLeftColor=isError?'#ffc1a6':'#9de9bb';}
 function setLocalStatus(text){const el=$('localStatus');if(el)el.textContent=text;}
 function decisionInputs(){return{cash:D(state.cash),obligations:D(M.obligations(state)),reserveFloor:D(state.reserve||0n),pendingIncome:D(state.pendingIncome),vault:D(state.vault),vaultShares:state.vaultShares===null||state.vaultShares===undefined?'null':String(state.vaultShares),revision:state.revision,bills:state.commitments.map(c=>({id:c.id,label:c.label,due:c.due,left:D(c.left)}))};}
 function decisionCalculation(plan,proposedText,afterOverride){const ptext=String(proposedText===undefined?'':proposedText);let proposed=null;try{proposed=A(ptext);}catch(e){proposed=null;}const cash=state.cash,owed=M.obligations(state),reserve=state.reserve||0n;const has=plan&&typeof plan.available==='bigint';const available=has?plan.available:M.available(state);const after=afterOverride!==undefined?afterOverride:(proposed!==null?cash-proposed:null);const short=plan&&typeof plan.shortfall==='bigint'?plan.shortfall:0n;const billS=plan&&typeof plan.billShortfall==='bigint'?plan.billShortfall:0n;const gap=short>billS?short-billS:0n;return{formula:'deployable surplus = liquid cash - unpaid bills - reserve floor; requested = proposed; after cash = cash - proposed; shortfall = max(0, unpaid bills + reserve floor - after cash)',cash:D(cash),obligations:D(owed),reserveFloor:D(reserve),deployableSurplus:D(available),proposed:ptext,afterCash:after===null?'':D(after),shortfall:plan&&typeof plan.shortfall==='bigint'?D(short):'',billShortfall:plan&&typeof plan.billShortfall==='bigint'?D(billS):'',reserveFloorGap:plan&&typeof plan.shortfall==='bigint'&&typeof plan.billShortfall==='bigint'?D(gap):'',preexistingShortfall:plan&&typeof plan.preexistingShortfall==='bigint'?D(plan.preexistingShortfall):''};}
 function persist(){if(!storage||!LS)return false;const env=LS.buildStateEnvelope(state,lastDecision,events,recoveries,now());const r=LS.saveEnvelope(storage,env);if(!r.ok){setLocalMessage('Local save failed: '+r.error+' Export your ledger now.',true);return false;}setLocalStatus('Saved locally at '+env.savedAt+' · revision '+state.revision+' · last decision '+(lastDecision?lastDecision.verdict+' at '+lastDecision.timestamp:'none')+' · keys '+LS.STATE_KEY+' + .backup');return true;}
 function recordFromDom(plan,kind,opts){if(!LS)return;const o=opts||{};const proposed=o.proposed!==undefined?o.proposed:(plan&&typeof plan.proposed==='bigint'?D(plan.proposed):String($('proposed').value||'').trim());const calculation=o.calculation||decisionCalculation(plan,proposed,o.afterOverride);const rec={schema:LS.DECISION_SCHEMA,kind:kind||'decision',proposed,verdict:$('verdict').textContent,reason:$('reason').textContent,detail:$('decisionDetail').textContent,baseline:$('baseline').textContent,guard:$('guard').textContent,className:$('decision').className,inputs:decisionInputs(),calculation,revision:state.revision,stateKey:M.stateKey(state),timestamp:now()};lastDecision=rec;persist();}
 function allocationCalculation(moved){return decisionCalculation(null,D(moved),state.cash);}
 function applyStoredDecision(record){if(!record)return;$('proposed').value=record.proposed||$('proposed').value;$('decision').className=record.className||'decision '+(record.verdict==='BLOCKED'?'unsafe':'safe');$('verdict').textContent=record.verdict;$('reason').textContent=record.reason;$('decisionDetail').textContent=record.detail;$('baseline').textContent=record.baseline;$('guard').textContent=record.guard;$('baseline').className='neutral';$('guard').className='neutral';lastPlan=null;if(record.verdict==='SAFE TO ALLOCATE'){try{const fresh=M.decision(state,record.proposed);if(fresh.ok&&fresh.revision===state.revision&&fresh.stateKey===record.stateKey&&fresh.stateKey===M.stateKey(state))lastPlan=fresh;}catch(e){}}$('apply').disabled=!lastPlan;}
 function buildExportText(){if(!lastDecision)recordFromDom(lastPlan,'decision');const pack=LS.buildEvidencePack(state,lastDecision,now());return JSON.stringify(pack,null,2);}
 function exportLocal(){const text=buildExportText();const pack=JSON.parse(text);const blob=new Blob([text],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='runwayguard-local-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setLocalMessage('Exported ledger + decision evidence pack. Schema '+pack.schema+'; revision '+pack.ledger.revision+'; export hash '+pack.hashes.exportSha256+'.');return pack;}
 function importLocalText(text,sourceName){if(!text||!String(text).trim()){setLocalMessage('Import refused: enter or choose an exported JSON file. Saved ledger unchanged.',true);return false;}const parsed=LS.parseImport(String(text),M);if(!parsed.ok){setLocalMessage('Import refused: '+parsed.errors.join(' · ')+' Saved ledger and decision unchanged.',true);return false;}const env=LS.buildStateEnvelope(parsed.state,parsed.decision,[],[],now());const committed=LS.commitImport(storage,env,parsed,now(),M);if(!committed.ok){setLocalMessage('Import failed; ledger unchanged: '+committed.error,true);return false;}state=parsed.state;lastDecision=parsed.decision;events=[];recoveries=[];scenario='Imported local ledger';metric();applyStoredDecision(lastDecision);setLocalMessage('Imported validated ledger and decision evidence pack'+(sourceName?' from '+sourceName:'')+'. Bills, reserve floor, revision and last decision restored. Export hash '+parsed.importHash+'.');setLocalStatus('Imported locally at '+now()+' · revision '+state.revision+' · last decision '+lastDecision.verdict+' at '+lastDecision.timestamp+' · keys '+LS.STATE_KEY+' + .backup');return true;}
 function initLocal(){const loaded=LS.loadLocal(storage,M,now());recoveries=loaded.recoveries||[];if(loaded.source!=='fresh'||loaded.recovery){state=loaded.state;lastDecision=loaded.lastDecision;events=loaded.events||[];scenario=loaded.source==='backup'?'Restored backup ledger':'Saved local ledger';metric();if(lastDecision)applyStoredDecision(lastDecision);else{if(!$('proposed').value)$('proposed').value='150';check($('proposed').value);}if(loaded.recovery){persist();setLocalMessage(loaded.recovery.kind==='backup_restore'?'Recovered last valid local backup after unreadable main state. Ledger and last decision restored.':loaded.recovery.kind==='interrupted_import'?'Recovered interrupted import. Last committed ledger kept; pending import discarded.':loaded.recovery.kind==='import_completed'?'Recovered completed import. Imported ledger kept; pending marker cleared.':'Recovered local state. '+loaded.recovery.note,loaded.recovery.kind==='corrupt_state');}else{setLocalStatus('Restored saved local ledger at '+now()+' · revision '+state.revision+' · last decision '+(lastDecision?lastDecision.verdict+' at '+lastDecision.timestamp:'none')+' · source '+loaded.source+' · keys '+LS.STATE_KEY+' + .backup');setLocalMessage('Restored local ledger from this browser. Bills, reserve floor, revision and last decision survived reload.');}}else{reset(true,false);setLocalMessage('No saved local ledger yet. Fresh ledger saved locally in this browser. Enter your own bill, reload, export, then import the exported JSON.');}if(loaded.errors&&loaded.errors.length&&!loaded.recovery)setLocalMessage('Recovered with note: '+loaded.errors.join(' '),true);globalThis.RunwayGuardLocalPage=Object.freeze({getLedger:()=>LS.encodeState(state),getLastDecision:()=>lastDecision?JSON.parse(JSON.stringify(lastDecision)):null,exportText:()=>buildExportText(),importText:(text)=>importLocalText(text,'pasted JSON'),getRecovery:()=>JSON.parse(JSON.stringify(recoveries))});}
 function metric(){ $('cash').textContent=D(state.cash);$('owed').textContent=D(M.obligations(state));$('safe').textContent=D(M.available(state));$('vault').textContent=D(state.vault);$('pending').textContent=D(state.pendingIncome);$('floor').textContent=D(state.reserve||0n);$('rev').textContent=String(state.revision);$('scenarioLabel').textContent=scenario; const owed=M.obligations(state);$('bar').style.width=(state.cash>0n?Math.min(100,Math.round(Number(owed)*100/Number(state.cash))):100)+'%';$('commitmentRows').replaceChildren();for(const c of state.commitments){const row=document.createElement('div');row.className='ledger-row';const a=document.createElement('span'),b=document.createElement('span'),v=document.createElement('strong');a.textContent=c.label;b.textContent=c.due;v.textContent=D(c.left)+' test XLM';row.append(a,b,v);$('commitmentRows').append(row);}$('floorExplain').textContent='Liquid cash '+D(state.cash)+' − unpaid bills '+D(owed)+' − reserve floor '+D(state.reserve||0n)+' = deployable surplus '+D(M.available(state))+'. The reserve floor is extra cash kept beyond known bills, not a bill and not vault book principal.';$('safeNote').textContent='Cash minus unpaid bills and reserve floor';}
 function addLog(title,body,kind='muted'){events.unshift({title,body,kind});events=events.slice(0,5);$('events').replaceChildren();for(const e of events){const row=document.createElement('div');row.className='event '+e.kind;const a=document.createElement('strong'),b=document.createElement('div');a.textContent=e.title;b.textContent=e.body;row.append(a,b);$('events').append(row);}}
 function compare(plan){const p=plan?.proposed;$('baseline').textContent=typeof p==='bigint'?(M.baseline(state,p)?'Would allow':'Would reject'):'No valid amount';$('guard').textContent=plan?.ok?'Would allow':'Would reject';$('baseline').className=typeof p==='bigint'&&M.baseline(state,p)&&!plan.ok?'danger':'neutral';$('guard').className=plan?.ok?'success':'danger';}
 function renderDecision(plan){lastPlan=plan;$('decision').className='decision '+(plan.ok?'safe':'unsafe');$('verdict').textContent=plan.ok?'SAFE TO ALLOCATE':'BLOCKED';$('reason').textContent=plan.message+(plan.shortfall>0n?' Shortfall: '+D(plan.shortfall)+' test XLM.':'');$('apply').disabled=!plan.ok;$('decisionDetail').textContent=plan.ok?'Remaining liquid cash: '+D(state.cash-plan.proposed)+' test XLM. Bills protected: '+D(plan.owed)+' test XLM.':'No allocation occurs. Cash and bills stay unchanged.';compare(plan);recordFromDom(plan,'decision');}
 function check(v){if(v!==undefined)$('proposed').value=String(v);renderDecision(M.decision(state,$('proposed').value));}
 function reset(log=true,persistReset=true){if(persistReset&&storage&&LS){LS.clearLocal(storage);recoveries=[];}state=M.initial();scenario='Starting cash';events=[];metric();check('150');if(log){addLog('Start','1,000 cash / 900 dated bills / 100 surplus. Forecast income excluded.');$('newBillAmount').value='50';$('newBillDue').value='2027-01-02';$('reserveFloor').value='0';$('guidedResult').textContent='Choose a new bill. The guard will recompute the safe amount instead of trusting the original cap.';$('heroOutcome').textContent='100 is initially available.';$('operatorName').value='';$('operatorAmount').value='';$('operatorDue').value='';$('operatorFloor').value='0';$('operatorCsv').value='';$('operatorResult').textContent='Enter your own bill, or paste CSV rows. No ledger change happens until all input is valid.';}$('confirmExit').hidden=true;if(log)setLocalMessage('Local state reset. Fresh ledger saved locally.');}
 function apply(){const r=M.execute(state,lastPlan); if(r.ok){const moved=lastPlan.proposed;state=r.state;scenario='Simulated allocation';metric();addLog('Allocation applied','Only the sandbox state changed. '+D(moved)+' test XLM moved into the model vault.','success');lastPlan=null;$('decision').className='decision safe';$('verdict').textContent='ALLOCATED IN SANDBOX';$('reason').textContent=D(moved)+' test XLM moved into the model vault.';$('decisionDetail').textContent=D(state.cash)+' liquid; '+D(M.obligations(state))+' in known bills still covered. Enter another amount to check.';$('apply').disabled=true;$('baseline').textContent='Check a new amount';$('guard').textContent='Check a new amount';$('baseline').className='neutral';$('guard').className='neutral';recordFromDom(null,'allocation',{proposed:D(moved),calculation:allocationCalculation(moved)});}else {addLog('Allocation rejected',labels[r.reason]||r.reason,'danger');check();}}
 $('customBill').onclick=()=>{
   let bill,floor;try{bill=A($('newBillAmount').value);floor=A($('reserveFloor').value);if(bill<=0n)throw Error('Enter a positive bill amount.');}catch(e){$('guidedResult').textContent='Invalid input: '+e.message+' No sandbox state changed.';return}
   let b=M.reserveFloor(M.initial(),floor);const before=M.decision(b.state,'100');
   const added=M.addBill(b.state,'custom-bill','New dated bill',bill,$('newBillDue').value);
   if(!added.ok){$('guidedResult').textContent='Invalid bill date or amount. Use a real calendar date and positive amount. No sandbox state changed.';return}
   state=added.state;events=[];scenario='Custom bill changes the decision';metric();check('100');$('confirmExit').hidden=true;
   const p=M.decision(state,'100'),old=M.execute(state,before),cap=M.baseline(state,A(100));
   const billGap=p.billShortfall>0n?D(p.billShortfall)+' bill funds would be uncovered. ':'No recorded bill gap after this hypothetical request. ';
   const cushion=p.shortfall>p.billShortfall?D(p.shortfall-p.billShortfall)+' additional reserve-floor gap. ':'';
   $('heroOutcome').textContent='Last test: '+D(p.available)+' deployable. Fixed cap '+(cap?'allows':'refuses')+' / guard '+(p.ok?'allows':'refuses')+' the 100 request.';$('guidedResult').textContent='Before: '+D(before.available)+' deployable. After '+D(bill)+' bill: '+D(p.available)+' deployable. Fixed 100 cap '+(cap?'allows':'refuses')+'; guard '+(p.ok?'allows':'refuses')+'. '+billGap+cushion+' Prior plan: '+(old.reason==='STALE_PLAN'?'invalidated by new state':old.reason==='NO_APPROVED_PLAN'?'never safe with the selected reserve floor':old.reason)+'.';
   addLog('Recomputed before any allocation','Bill '+D(bill)+' due '+$('newBillDue').value+'; reserve floor '+D(floor)+'. Safe maximum '+D(p.available)+'. No money moved.',p.ok?'success':'danger');
 };
 $('quickStart').onclick=()=>{$('newBillAmount').value='50';$('newBillDue').value='2027-01-02';$('reserveFloor').value='0';$('customBill').onclick();};
 $('check').onclick=()=>check();$('apply').onclick=()=>apply();$('reset').onclick=()=>reset();$('risky').onclick=()=>{reset(false);scenario='Unsafe request';metric();check('150');addLog('150 requested, 100 available','50 of known bills would be left uncovered. No change.','danger');};
 $('safeTest').onclick=()=>{reset(false);scenario='Safe preview';metric();check('100');addLog('100 is available','Check the comparison, then apply in sandbox if you want.','success');};
 $('newBill').onclick=()=>{reset(false);const plan=M.decision(state,'100');state=M.addBill(state,'extra','Newly dated bill',A(50)).state;const r=M.execute(state,plan);scenario='New bill changes available cash';metric();check('100');addLog('Cached plan refused','The original 100 allocation was safe; a new 50 bill increased obligations to 950. Fixed cap would still allow 100; fresh guard rejects it. Old plan: '+r.reason+'.','danger');};
 $('settlement').onclick=()=>{reset(false);let r=M.settle(state,'payroll',A(200),'payment-demo-1');state=r.state;const repeat=M.settle(state,'payroll',A(200),'payment-demo-1');scenario='Dated payment settled';metric();check('100');addLog('200 paid once','Cash 1,000→800; outstanding obligations 900→700. Surplus stays 100. Repeat operation refused: '+repeat.reason+'.','success');};
 $('exitTest').onclick=()=>{state=M.exitFixture();events=[];const attempt=M.settle(state,'last',A(99),'exit-demo-payment');const red=M.redeem(state,{id:'exit-demo',status:'UNAVAILABLE',units:A(5)});scenario='Exit liquidity unavailable';metric();lastPlan=null;$('decision').className='decision unsafe';$('verdict').textContent='PAYMENT BLOCKED';$('reason').textContent='99 due, 95 liquid. Cash shortfall: 4 test XLM.';$('decisionDetail').textContent='No verified exit, so the payment remains unpaid. The vault is not counted as cash.';$('apply').disabled=true;$('baseline').textContent='Not evaluated';$('guard').textContent='Not evaluated';$('baseline').className='neutral';$('guard').className='neutral';addLog('99 payment refused','Only 95 liquid. Vault balance is not cash. Payment: '+attempt.reason+'; exit: '+red.reason+'.','danger');recordFromDom(null,'exit_blocked',{proposed:'99'});$('confirmExit').hidden=false;};
 $('confirmExit').onclick=()=>{const red=M.redeem(state,{id:'end-demo',status:'SETTLED',units:A(5)});if(!red.ok){addLog('No new credit',red.reason,'danger');return;}state=red.state;const pay=M.settle(state,'last',A(99),'exit-demo-payment');state=pay.state;scenario='Confirmed exit, then payment';metric();lastPlan=null;$('decision').className='decision safe';$('verdict').textContent='PAYMENT SETTLED IN SANDBOX';$('reason').textContent='Confirmed 5 test XLM enters cash; 99 test XLM then paid.';$('decisionDetail').textContent='Ending cash: 1. Remaining obligations: 0. This is a simulated outcome.';$('apply').disabled=true;$('baseline').textContent='Not evaluated';$('guard').textContent='Not evaluated';addLog('Simulated redemption and payment','Confirmed 5 enters cash, 99 then paid once. Ending cash 1. No chain transaction; this is a synthetic example.','success');recordFromDom(null,'exit_settled',{proposed:'99'});$('confirmExit').hidden=true;};
 function slug(s){const x=String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,32);return x||'bill';}
 function csvSplit(text){
   const rows=[];let row=[''],cell='',q=false;
   for(let i=0;i<text.length;i++){const c=text[i];
     if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}
     else if(c==='"')q=true;
     else if(c===','){row[row.length-1]=cell;row.push('');cell='';}
     else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row[row.length-1]=cell;rows.push(row);row=[''];cell='';}
     else cell+=c;
   }
   row[row.length-1]=cell;if(row.length>1||row[0].trim()!=='')rows.push(row);
   return rows.map(r=>r.map(x=>x.trim())).filter(r=>r.some(x=>x!==''));
 }
 function applyOperatorBills(list,floorText){
   if(!list.length){$('operatorResult').textContent='No bills found. Enter a name, amount and due date, or paste CSV rows. No ledger change.';return false;}
   let next=state;
   try{
     if(floorText!==undefined&&floorText!==null&&String(floorText).trim()!==''){const fr=M.reserveFloor(next,A(floorText));if(!fr.ok)throw Error('Invalid reserve floor.');next=fr.state;}
     let n=0;
     for(const b of list){
       const name=String(b.label||'').trim();
       if(!name)throw Error('Enter a bill name.');
       if(name.length>120)throw Error('Bill name is too long.');
       const units=A(b.amount);
       if(units<=0n)throw Error('Enter a positive bill amount.');
       const used=new Set(next.commitments.map(c=>c.id));let id='operator-'+slug(name)+'-'+(n+1);while(used.has(id)){n++;id='operator-'+slug(name)+'-'+(n+1);}
       const r=M.addBill(next,id,name,units,String(b.due||'').trim());
       if(!r.ok)throw Error(r.reason==='DUPLICATE_BILL'?'Duplicate bill.':'Use a positive amount and a real due date (YYYY-MM-DD, Day 1, Day 2, or Now).');
       next=r.state;n++;
     }
   }catch(e){$('operatorResult').textContent='Invalid input: '+e.message+' No sandbox state changed.';return false;}
   state=next;scenario='Operator bill input';metric();check($('proposed').value);
   const req=String($('proposed').value||'').trim(),p=M.decision(state,req);
   const billGap=p.billShortfall>0n?D(p.billShortfall)+' bill funds':'0 bill funds';
   const floorGap=p.shortfall-p.billShortfall;
   const names=list.map(b=>String(b.label).trim()).join(', ');
   const floorNote='Liquid cash '+D(state.cash)+' − unpaid bills '+D(M.obligations(state))+' − reserve floor '+D(state.reserve||0n)+' = deployable '+D(M.available(state))+'. Reserve floor is extra cash kept after known bills; it is not a bill and not liquid cash in the vault.';
   let outcome;
   if(p.ok)outcome='A '+req+' allocation would be safe in this model.';
   else if(p.reason==='INVALID_AMOUNT')outcome='Enter an amount to check the allocation.';
   else outcome='The '+req+' allocation is refused: '+billGap+(floorGap>0n?' and '+D(floorGap)+' reserve-floor funds':'')+' would be uncovered. No state changed.';
   $('operatorResult').textContent='Added '+names+' ('+list.length+(list.length===1?' bill':' bills')+'). '+floorNote+' '+outcome;
   addLog('Operator bill added',names+'; unpaid bills now '+D(M.obligations(state))+'; deployable '+D(M.available(state))+'. Refused requests do not change the ledger.',p.ok?'success':'danger');
   return true;
 }
 $('addOperatorBill').onclick=()=>applyOperatorBills([{label:$('operatorName').value,amount:$('operatorAmount').value,due:$('operatorDue').value}],$('operatorFloor').value);
 $('importOperatorCsv').onclick=()=>{
   const rows=csvSplit($('operatorCsv').value);
   if(!rows.length){$('operatorResult').textContent='CSV is empty. Use one bill per line: label,amount,due. No ledger change.';return;}
   let start=0;const h=rows[0].map(x=>x.toLowerCase());
   if(['label','name','bill','obligation'].includes(h[0])&&['amount','xlm','value'].includes(h[1]))start=1;
   const list=[];
   for(let i=start;i<rows.length;i++){
     const r=rows[i];
     if(r.length!==3){$('operatorResult').textContent='CSV row '+(i+1)+': expected exactly label,amount,due. No ledger change.';return;}
     list.push({label:r[0],amount:r[1],due:r[2]});
   }
   if(!list.length){$('operatorResult').textContent='CSV has a header but no bill rows. No ledger change.';return;}
   applyOperatorBills(list,$('operatorFloor').value);
 };
 $('proposed').addEventListener('input',()=>check());
 $('exportLocal').onclick=()=>exportLocal();
 $('importPastedLocal').onclick=()=>importLocalText($('localImportText').value,'pasted JSON');
 $('importLocalFile').onchange=()=>{const input=$('importLocalFile'),file=input.files&&input.files[0];if(!file)return;setLocalMessage('Reading local file: '+file.name);const reader=new FileReader();reader.onload=()=>{input.value='';importLocalText(String(reader.result||''),file.name);};reader.onerror=()=>{input.value='';setLocalMessage('Could not read the local file. Saved ledger unchanged.',true);};reader.readAsText(file);};
 initLocal();
 // A separate historical receipt final-leg replay: independent of the introductory synthetic ledger.
 const saved=M.historicalFinalLeg(globalThis.RunwayArchive);let replayStage=0;
 function replayPaint(){
   const r=replayStage<2?saved.start:replayStage===2?saved.redeemed.state:saved.paid.state;
   $('replayCash').textContent=D(r.cash);$('replayDue').textContent=D(M.obligations(r));$('replayShares').textContent=r.vaultShares.toLocaleString('en-US');
   $('replayRefuse').disabled=replayStage!==0;$('replayRedeem').disabled=replayStage!==1;$('replayPay').disabled=replayStage!==2;
   const p=$('replayStatus');p.className='decision '+(replayStage>=2?'safe':'unsafe');
   if(replayStage===0)p.textContent='99 due, 95 liquid. A 5 XLM book position is not cash.';
   if(replayStage===1)p.textContent='REFUSED: '+D(saved.start.cash)+' liquid is 4 short. Unavailable exit is not credited. No balances changed.';
   if(replayStage===2)p.textContent='ARCHIVED EXIT: '+D(saved.receipt.proceeds)+' credited. All '+saved.receipt.shares.toLocaleString('en-US')+' raw shares consumed. Book-value difference '+D(saved.redeemed.realizedDelta)+' XLM. Now '+D(r.cash)+' liquid.';
   if(replayStage===3)p.textContent='PAYOUT REPLAYED: exactly 99 paid, '+D(r.cash)+' liquid and 0 shares remain. 900 already paid + 99 = '+D(saved.totalPaid)+' test XLM total. Target buffer still short '+D(saved.bufferDeficit)+' XLM.';
 }
 $('replayRefuse').onclick=()=>{if(replayStage===0){replayStage=1;replayPaint()}};
 $('replayRedeem').onclick=()=>{if(replayStage===1){replayStage=2;replayPaint()}};
 $('replayPay').onclick=()=>{if(replayStage===2){replayStage=3;replayPaint()}};
 $('replayReset').onclick=()=>{replayStage=0;replayPaint()};
 replayPaint();
 const bl=$('benchmarkRows');for(const item of M.compareFixture()){
 const tr=document.createElement('tr');for(const value of [item.policy==='cash-only'?'Cash only':item.policy==='fixed-cap'?'Fixed 100 cap':'Recomputed guard',D(item.deployed),D(item.uncovered),D(item.idleDays),D(item.deployedDays)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}bl.append(tr);}

})();