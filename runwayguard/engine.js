/* RunwayGuard decision lab - independently built offline demonstration, not the deployed contract. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunwayModel = factory();
})(globalThis, function () {
  'use strict';
  const U = 10000000;
  function amount(x) {
    const s = String(x).trim();
    if (!/^\d{1,8}(\.\d{1,7})?$/.test(s)) throw new Error('Enter a non-negative amount, with up to seven decimals.');
    const parts = s.split('.');
    return BigInt(parts[0]) * BigInt(U) + BigInt((parts[1] || '').padEnd(7,'0'));
  }
  function display(x) {
    const neg = x < 0n; x = neg ? -x : x;
    const a = x / BigInt(U), b = String(x % BigInt(U)).padStart(7,'0').replace(/0+$/,'');
    return (neg?'-':'') + a.toString() + (b ? '.'+b : '');
  }
  function initial() {
    return {cash:amount(1000), commitments:[{id:'payroll',label:'Payroll commitments',due:'Day 1',left:amount(600)},{id:'bills',label:'Other dated bills',due:'Day 2',left:amount(300)}], pendingIncome:amount(200), vault:0n, reserve:0n, vaultShares:null, revision:0, payments:[], redemptionIds:[]};
  }
  function clone(s) {return {...s, commitments:s.commitments.map(c=>({...c})), payments:[...s.payments], redemptionIds:[...s.redemptionIds]};}
  function obligations(s) {return s.commitments.reduce((n,c)=>n+c.left,0n);}
  function available(s) {const v=s.cash-obligations(s)-(s.reserve||0n); return v>0n?v:0n;}
  function stateKey(s) {
    // Logical snapshot binding protects against a stale plan even when a copied state reuses a revision.
    return JSON.stringify([s.revision,Dstring(s.cash),Dstring(s.vault),Dstring(s.reserve||0n),Dstring(s.vaultShares??0n),
      Dstring(s.pendingIncome),s.commitments.map(c=>[c.id,c.label,c.due,Dstring(c.left)]),s.payments,s.redemptionIds]);
  }
  function Dstring(v) { return v.toString(); }
  function reserveFloor(s,units) {
    if(typeof units!=='bigint'||units<0n)return {ok:false,reason:'INVALID_RESERVE',state:s};
    const n=clone(s);n.reserve=units;n.revision++;return {ok:true,reason:'RESERVE_SET',state:n};
  }
  function validDate(due) {
    if(['Day 1','Day 2','Now'].includes(due))return true;
    if(typeof due!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(due))return false;
    const dt=new Date(due+'T00:00:00Z');return Number.isFinite(dt.getTime())&&dt.toISOString().slice(0,10)===due;
  }
  function decision(s, proposed) {
    try {if(typeof proposed!=='bigint') proposed=amount(proposed);}catch(e){return {ok:false,reason:'INVALID_AMOUNT',message:e.message};}
    if(proposed<=0n)return {ok:false,reason:'INVALID_AMOUNT',message:'Enter an amount greater than zero.'};
    const safe=available(s), owed=obligations(s), reserve=s.reserve||0n, fit=proposed<=safe;
    const after=s.cash-proposed, positive=v=>v>0n?v:0n;
    return {ok:fit,reason:fit?'SAFE':'INSUFFICIENT_CASH',proposed,available:safe,owed,reserve,
      shortfall:fit?0n:positive(owed+reserve-after),billShortfall:positive(owed-after),
      preexistingShortfall:positive(owed+reserve-s.cash),revision:s.revision,stateKey:stateKey(s),cash:s.cash,
      message:fit?'This leaves enough liquid cash for every recorded obligation and reserve floor.':'This would leave recorded obligations or the reserve floor uncovered.'};
  }
  function execute(s, plan) {
    if(!plan || !plan.ok)return {ok:false,reason:'NO_APPROVED_PLAN',state:s};
    if(plan.revision!==s.revision||plan.stateKey!==stateKey(s))return {ok:false,reason:'STALE_PLAN',state:s};
    const fresh=decision(s,plan.proposed);
    if(!fresh.ok)return {ok:false,reason:fresh.reason,state:s};
    const n=clone(s);n.cash-=fresh.proposed;n.vault+=fresh.proposed;n.revision++;
    return {ok:true,reason:'ALLOCATED',state:n};
  }
  function addBill(s,id,label,units,due='Day 2') {
    if(typeof id!=='string'||!id.trim()||typeof label!=='string'||!label.trim()||label.length>120||typeof units!=='bigint'||!validDate(due))return {ok:false,reason:'INVALID_AMOUNT',state:s};
    if(s.commitments.some(c=>c.id===id))return {ok:false,reason:'DUPLICATE_BILL',state:s};
    if(units<=0n)return {ok:false,reason:'INVALID_AMOUNT',state:s};
    const n=clone(s);n.commitments.push({id,label,due,left:units});n.revision++;
    return {ok:true,reason:'BILL_ADDED',state:n};
  }
  function settle(s,id,units,eventId) {
    if(typeof units!=='bigint')return {ok:false,reason:'INVALID_PAYMENT',state:s};
    if(typeof eventId!=='string' || !eventId || s.payments.includes(eventId))return {ok:false,reason:'DUPLICATE_PAYMENT',state:s};
    const c=s.commitments.find(x=>x.id===id);
    if(!c || units<=0n || units>c.left)return {ok:false,reason:'INVALID_PAYMENT',state:s};
    if(s.cash<units)return {ok:false,reason:'INSUFFICIENT_LIQUID_CASH',state:s};
    const n=clone(s);n.cash-=units;n.commitments.find(x=>x.id===id).left-=units;n.payments.push(eventId);n.revision++;
    return {ok:true,reason:'PAID',state:n};
  }
  function redeem(s,receipt) {
    if(s.vaultShares!==null&&s.vaultShares!==undefined)return {ok:false,reason:'SHARE_RECEIPT_REQUIRED',state:s};
    if(!receipt || typeof receipt.id!=='string' || !receipt.id || receipt.status!=='SETTLED' || typeof receipt.units!=='bigint' || receipt.units<=0n || receipt.units>s.vault)
      return {ok:false,reason:'EXIT_UNCONFIRMED',state:s};
    if(s.redemptionIds.includes(receipt.id))return {ok:false,reason:'DUPLICATE_REDEMPTION',state:s};
    const n=clone(s);n.vault-=receipt.units;n.cash+=receipt.units;n.redemptionIds.push(receipt.id);n.revision++;
    return {ok:true,reason:'REDEEMED',state:n};
  }
  function redeemAllShares(s,receipt) {
    // Only the separate historical replay uses this all-share accounting branch.
    // Proceeds and book principal are distinct; yield/loss does not create phantom shares.
    if(!receipt||receipt.status!=='SETTLED'||typeof receipt.id!=='string'||!receipt.id||typeof receipt.shares!=='bigint'||
       typeof receipt.proceeds!=='bigint'||receipt.shares<=0n||receipt.shares!==s.vaultShares||receipt.proceeds<=0n)
      return {ok:false,reason:'EXIT_UNCONFIRMED',state:s};
    if(s.redemptionIds.includes(receipt.id))return {ok:false,reason:'DUPLICATE_REDEMPTION',state:s};
    const n=clone(s),principal=n.vault;n.cash+=receipt.proceeds;n.vault=0n;n.vaultShares=0n;
    n.redemptionIds.push(receipt.id);n.revision++;
    return {ok:true,reason:'ALL_SHARES_REDEEMED',realizedDelta:receipt.proceeds-principal,state:n};
  }
  function historicalFinalLeg(archive) {
    // Reconstruct ONLY the final leg of the archived receipt; not a new protocol execution.
    const r=archive?.results, tx=archive?.tx;
    if(!r||!tx||r.success_unique!==11||r.unsigned_expected_refusals!==8||r.paid_test_xlm!==999||
       JSON.stringify(r.bills)!=='[600,300,99]'||r.final_vault_shares!==0||r.buffer_restored!==false||
       !Number.isSafeInteger(r.shares_raw)||r.shares_raw<=0||!/^[0-9a-f]{64}$/.test(tx.redemption||'')||
       !/^[0-9a-f]{64}$/.test(tx.final_payout||''))throw Error('Historical receipt inconsistency');
    const proceeds=amount(r.redeemed_test_xlm),final=amount(r.final_guard_cash_test_xlm),pay=amount(r.bills[2]);
    const s=exitFixture();s.cash=final+pay-proceeds;s.vault=amount(r.deposit_test_xlm);s.vaultShares=BigInt(r.shares_raw);s.reserve=amount(r.buffer_target);
    if(s.cash!==amount(95)||pay!==amount(99)||s.vault!==amount(5))throw Error('Historical amounts do not reconcile');
    const refusal=settle(s,'last',pay,'historical-refusal');
    const unconfirmed=redeemAllShares(s,{id:tx.redemption,status:'UNAVAILABLE',shares:s.vaultShares,proceeds});
    if(refusal.ok||unconfirmed.ok)throw Error('Historical refusal not reproduced');
    const receipt={id:tx.redemption,status:'SETTLED',shares:s.vaultShares,proceeds};
    const redeemed=redeemAllShares(s,receipt);
    const paid=settle(redeemed.state,'last',pay,tx.final_payout);
    if(!redeemed.ok||!paid.ok||paid.state.cash!==final||paid.state.vaultShares!==0n||obligations(paid.state)!==0n)
      throw Error('Historical final leg does not reconcile');
    return {start:s,refusal,unconfirmed,receipt,redeemed,paid,priorPaid:amount(r.bills[0])+amount(r.bills[1]),
      totalPaid:amount(r.paid_test_xlm),bufferDeficit:s.reserve-paid.state.cash};
  }
  function baseline(s,proposed,cap=amount(100)) {
    // Explicitly illustrative: a fixed allocation cap ignores changed obligations.
    return proposed>0n&&proposed<=cap&&proposed<=s.cash;
  }
  function exitFixture() {const s=initial();s.cash=amount(95);s.vault=amount(5);s.pendingIncome=amount(0);s.commitments=[{id:'last',label:'Final dated payment',due:'Now',left:amount(99)}];return s;}
  function compareFixture() {
    // Two equal one-day intervals; same new bill, payout schedule and unavailable exit.
    // Synthetic policies only, no yield projection, no named incumbent claim.
    return ['cash-only','fixed-cap','dynamic-guard'].map(policy=>{
      let s=addBill(initial(),'extra','New dated bill',amount(50)).state;
      let deployed=0n;
      if(policy==='fixed-cap'){deployed=amount(100);const n=clone(s);n.cash-=deployed;n.vault+=deployed;n.revision++;s=n;}
      if(policy==='dynamic-guard'){deployed=available(s);s=execute(s,decision(s,deployed)).state;}
      let idleDays=available(s),deployedDays=s.vault;
      s=settle(s,'payroll',amount(200),'day1-part').state;
      idleDays+=available(s);deployedDays+=s.vault;
      for(const bill of [{id:'payroll',value:amount(400)},{id:'bills',value:amount(300)},{id:'extra',value:amount(50)}]){
        const r=settle(s,bill.id,bill.value,'day2-'+bill.id);s=r.state;
      }
      return {policy,deployed,idleDays,deployedDays,uncovered:obligations(s),cash:s.cash,exit:'UNAVAILABLE'};
    });
  }
  return {amount,display,initial,obligations,available,decision,execute,addBill,settle,redeem,redeemAllShares,reserveFloor,historicalFinalLeg,baseline,exitFixture,compareFixture,validDate,stateKey};
});