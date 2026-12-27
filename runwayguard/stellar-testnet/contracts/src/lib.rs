#![no_std]
// Testnet candidate, new code. This is not the contract deployed in 2026-12-21's receipts.
use soroban_sdk::{auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation}, contract, contracterror, contractimpl, contracttype, token, vec, Address, BytesN, Env, IntoVal, Map, Symbol, Val, Vec};
#[contracttype] #[derive(Clone)] pub struct Bill { pub id:u32,pub payee:Address,pub amount:i128,pub due:u64,pub paid:bool }
#[contracttype] #[derive(Clone)] pub struct Config { pub owner:Address,pub asset:Address,pub vault:Address,pub horizon:u64,pub buffer:i128,pub max_assets:i128,pub rev:u64,pub bills:Vec<Bill> }
#[contracttype] #[derive(Clone)] pub struct Receipt {pub kind:u32,pub revision:u64,pub cash:i128,pub shares:Option<i128>,pub delta:i128}
#[contracttype] enum Key {Config, Done(BytesN<32>)}
#[contracterror] #[derive(Clone,Copy,Debug,Eq,PartialEq)] #[repr(u32)]
pub enum E {Invalid=1,Stale=2,Repeated=3,DueFirst=4,Reserve=5,Venue=6,Position=7,NotDue=8,Unpaid=9}
#[contract] pub struct Guard;
fn cfg(e:&Env)->Config {e.storage().instance().get(&Key::Config).unwrap()}
fn write(e:&Env,c:&Config){e.storage().instance().set(&Key::Config,c)}
fn start(e:&Env,id:&BytesN<32>,rev:u64,deadline:u64)->Result<Config,E>{
 let c=cfg(e);c.owner.require_auth();
 if e.storage().persistent().has(&Key::Done(id.clone())){return Err(E::Repeated)}
 if c.rev!=rev||e.ledger().timestamp()>deadline{return Err(E::Stale)} Ok(c)
}
fn reserve(e:&Env,c:&Config)->Result<i128,E>{
 let end=e.ledger().timestamp().checked_add(c.horizon).ok_or(E::Invalid)?;
 c.bills.iter().filter(|b|!b.paid&&b.due<=end).try_fold(c.buffer,|v,b|v.checked_add(b.amount).ok_or(E::Invalid))
}
fn earliest(e:&Env,c:&Config)->Option<(u32,Bill)> {
 c.bills.iter().enumerate().filter(|(_,b)|!b.paid&&b.due<=e.ledger().timestamp()).min_by_key(|(_,b)|(b.due,b.id)).map(|(i,b)|(i as u32,b))
}
fn cash(e:&Env,c:&Config)->i128 {token::Client::new(e,&c.asset).balance(&e.current_contract_address())}
fn shares(e:&Env,c:&Config)->i128{token::Client::new(e,&c.vault).balance(&e.current_contract_address())}
fn method(e:&Env,name:&str)->Symbol {Symbol::new(e,name)}
fn asset_match(e:&Env,c:&Config)->Result<(),E>{
 let sets:Vec<Map<Symbol,Val>>=e.invoke_contract(&c.vault,&method(e,"get_assets"),vec![e]);
 if sets.len()!=1{return Err(E::Venue)}
 let a=sets.get(0).unwrap().get(method(e,"address")).ok_or(E::Venue)?;
 let matched:Address=soroban_sdk::TryFromVal::try_from_val(e,&a).map_err(|_|E::Venue)?;
 if matched!=c.asset{return Err(E::Venue)} Ok(())
}
fn quote(e:&Env,c:&Config,n:i128)->Result<i128,E>{
 let out:Vec<i128>=e.invoke_contract(&c.vault,&method(e,"get_asset_amounts_per_shares"),vec![e,n.into_val(e)]);
 if out.len()!=1||out.get(0).unwrap()<=0{return Err(E::Position)} Ok(out.get(0).unwrap())
}
fn end(e:&Env,mut c:Config,id:BytesN<32>,kind:u32,delta:i128)->Result<Receipt,E>{
 c.rev=c.rev.checked_add(1).ok_or(E::Invalid)?;
 let r=Receipt{kind,revision:c.rev,cash:cash(e,&c),shares:if kind==3 {None} else {Some(shares(e,&c))},delta};
 write(e,&c);e.storage().persistent().set(&Key::Done(id),&r);Ok(r)
}
#[contractimpl] impl Guard {
 pub fn __constructor(e:Env,owner:Address,asset:Address,vault:Address,horizon:u64,buffer:i128,max_assets:i128){
  owner.require_auth();assert!(asset!=vault&&vault!=e.current_contract_address()&&buffer>=0&&max_assets>=0&&horizon<=31536000);
  let c=Config{owner,asset,vault,horizon,buffer,max_assets,rev:1,bills:Vec::new(&e)};asset_match(&e,&c).unwrap();write(&e,&c);
 }
 pub fn state(e:Env)->Config{cfg(&e)}
 pub fn reserve(e:Env)->Result<i128,E>{reserve(&e,&cfg(&e))}
 pub fn receipt(e:Env,id:BytesN<32>)->Option<Receipt>{e.storage().persistent().get(&Key::Done(id))}
 pub fn add_bill(e:Env,rev:u64,id:u32,payee:Address,amount:i128,due:u64)->Result<u64,E>{
  let mut c=cfg(&e);c.owner.require_auth();if rev!=c.rev{return Err(E::Stale)}
  if c.bills.len()>=32||c.bills.iter().any(|b|b.id==id)||amount<=0||payee==e.current_contract_address()||payee==c.vault||payee==c.asset{return Err(E::Invalid)}
  c.bills.push_back(Bill{id,payee,amount,due,paid:false});c.rev=c.rev.checked_add(1).ok_or(E::Invalid)?;reserve(&e,&c)?;write(&e,&c);Ok(c.rev)
 }
 // min_shares is explicitly reviewed; after the call independent balance checks and current valuation
 // must pass. Neither the valuation nor a previous redeem is treated as available payroll cash.
 pub fn allocate(e:Env,id:BytesN<32>,rev:u64,deadline:u64,amount:i128,min_shares:i128,min_value:i128)->Result<Receipt,E>{
  let c=start(&e,&id,rev,deadline)?;if earliest(&e,&c).is_some(){return Err(E::DueFirst)} asset_match(&e,&c)?;
  if amount<=0||min_shares<=0||min_value<=0||min_value>amount{return Err(E::Invalid)}
  let before=cash(&e,&c);let old=shares(&e,&c);let floor=reserve(&e,&c)?;
  if before.checked_sub(amount).ok_or(E::Invalid)?<floor{return Err(E::Reserve)}
  let prior=if old>0 {quote(&e,&c,old)?} else {0};if prior.checked_add(amount).ok_or(E::Invalid)?>c.max_assets{return Err(E::Position)}
  let guard=e.current_contract_address();let v=vec![&e,amount];
  // Direct vault.require_auth(guard) follows from immediate invocation. Authorize only the
  // exact downstream SAC transfer; no general invocation or blanket auth.
  e.authorize_as_current_contract(vec![&e,InvokerContractAuthEntry::Contract(SubContractInvocation{
   context:ContractContext{contract:c.asset.clone(),fn_name:method(&e,"transfer"),args:(guard.clone(),c.vault.clone(),amount).into_val(&e)},
   sub_invocations:vec![&e]})]);
  let _:Val=e.invoke_contract(&c.vault,&method(&e,"deposit"),(v.clone(),v,guard,true).into_val(&e));
  let after=cash(&e,&c);let minted=shares(&e,&c).checked_sub(old).ok_or(E::Position)?;
  if before.checked_sub(after)!=Some(amount)||after<floor||minted<min_shares||quote(&e,&c,minted)?<min_value{return Err(E::Position)}
  end(&e,c,id,1,amount)
 }
 // If the vault cannot deliver the exact cash floor, this transaction must revert. Quote alone
 // never pays a bill. Separate redeem lets a funded treasury recover a position without a due bill.
 pub fn redeem(e:Env,id:BytesN<32>,rev:u64,deadline:u64,n:i128,min_out:i128)->Result<Receipt,E>{
  let c=start(&e,&id,rev,deadline)?;asset_match(&e,&c)?;let s=shares(&e,&c);let b=cash(&e,&c);
  if n<=0||n>s||min_out<=0||quote(&e,&c,n)?<min_out{return Err(E::Position)}
  let out:Vec<i128>=e.invoke_contract(&c.vault,&method(&e,"withdraw"),(n,vec![&e,min_out],e.current_contract_address()).into_val(&e));
  let delta=cash(&e,&c).checked_sub(b).ok_or(E::Position)?;
  if out.len()!=1||delta<min_out||out.get(0)!=Some(delta)||s.checked_sub(shares(&e,&c))!=Some(n){return Err(E::Position)}
  end(&e,c,id,2,delta)
 }
 // Pay the first matured open bill (due,id); never accept a caller-supplied destination/amount.
 pub fn payout(e:Env,id:BytesN<32>,rev:u64,deadline:u64,bill:u32)->Result<Receipt,E>{
  let mut c=start(&e,&id,rev,deadline)?;let(i,mut b)=earliest(&e,&c).ok_or(E::NotDue)?;
  if b.id!=bill{return Err(E::DueFirst)}let before=cash(&e,&c);if before<b.amount{return Err(E::Unpaid)}
  let t=token::Client::new(&e,&c.asset);let dest=t.balance(&b.payee);
  t.transfer(&e.current_contract_address(),&b.payee,&b.amount);
  if before.checked_sub(cash(&e,&c))!=Some(b.amount)||t.balance(&b.payee).checked_sub(dest)!=Some(b.amount){return Err(E::Unpaid)}
  b.paid=true;c.bills.set(i,b.clone());end(&e,c,id,3,b.amount)
 }
}
#[cfg(test)]
mod tests {
 use super::*;
 use soroban_sdk::testutils::{Address as _,Ledger};
 #[contract] struct Vault;
 #[contractimpl] impl Vault {
  pub fn __constructor(e:Env,asset:Address){e.storage().instance().set(&method(&e,"asset"),&asset)}
  pub fn get_assets(e:Env)->Vec<Map<Symbol,Val>> {let asset:Address=e.storage().instance().get(&method(&e,"asset")).unwrap();let mut m:Map<Symbol,Val>=Map::new(&e);m.set(method(&e,"address"),asset.into_val(&e));m.set(method(&e,"strategies"),Vec::<Val>::new(&e).into_val(&e));vec![&e,m]}
  pub fn outage(e:Env,down:bool){e.storage().instance().set(&method(&e,"down"),&down)}
  pub fn balance(e:Env,from:Address)->i128 {assert!(!e.storage().instance().get(&method(&e,"down")).unwrap_or(false));e.storage().persistent().get(&from).unwrap_or(0)}
  pub fn get_asset_amounts_per_shares(e:Env,n:i128)->Vec<i128> {assert!(n==29981);vec![&e,49998490]}
  pub fn deposit(e:Env,desired:Vec<i128>,min:Vec<i128>,from:Address,invest:bool)->(Vec<i128>,i128,Option<Vec<Val>>){
   from.require_auth();assert!(desired==min&&min.len()==1&&min.get(0)==Some(50000000)&&invest);
   let asset:Address=e.storage().instance().get(&method(&e,"asset")).unwrap();
   token::Client::new(&e,&asset).transfer(&from,&e.current_contract_address(),&50000000);
   let old=Self::balance(e.clone(),from.clone());e.storage().persistent().set(&from,&(old+29981));
   (desired,29981,None)
  }
  pub fn withdraw(e:Env,n:i128,min:Vec<i128>,from:Address)->Vec<i128>{
   from.require_auth();let old=Self::balance(e.clone(),from.clone());assert!(n==29981&&old>=n&&min.len()==1&&min.get(0).unwrap()<=49998490);
   let asset:Address=e.storage().instance().get(&method(&e,"asset")).unwrap();
   token::Client::new(&e,&asset).transfer(&e.current_contract_address(),&from,&49998490);
   e.storage().persistent().set(&from,&(old-n));vec![&e,49998490]
  }
 }
 fn fixture()->(Env,Address,Address,Address,Address){
  let e=Env::default();e.mock_all_auths();e.ledger().set_timestamp(1000);
  let owner=Address::generate(&e);let asset=e.register_stellar_asset_contract_v2(owner.clone()).address();
  let vault=e.register(Vault,(asset.clone(),));let guard=e.register(Guard,(owner.clone(),asset.clone(),vault.clone(),7u64*86400,500000000i128,4000000000i128));
  token::StellarAssetClient::new(&e,&asset).mint(&guard,&10000000000);
  (e,owner,asset,vault,guard)
 }
 fn key(e:&Env,b:u8)->BytesN<32>{BytesN::from_array(e,&[b;32])}
 #[test] fn cash_first_abi_roundtrip_and_settle(){
  let(e,_,asset,vault,guard)=fixture();let g=GuardClient::new(&e,&guard);let t=token::Client::new(&e,&asset);let v=VaultClient::new(&e,&vault);
  let payee=Address::generate(&e);g.add_bill(&1,&1,&payee,&6000000000,&2000);g.add_bill(&2,&2,&payee,&3000000000,&3000);
  assert_eq!(g.try_allocate(&key(&e,1),&2,&1100,&3500000000,&1,&1).err(),Some(Ok(E::Stale)));
  let r=g.allocate(&key(&e,1),&3,&1100,&50000000,&29981,&49498505);assert_eq!(r.cash,9950000000);assert_eq!(v.balance(&guard),29981);assert_eq!(t.balance(&vault),50000000);
  assert_eq!(g.try_allocate(&key(&e,1),&4,&1100,&50000000,&29981,&49498505).err(),Some(Ok(E::Repeated)));
  e.ledger().set_timestamp(2000);assert_eq!(g.try_allocate(&key(&e,2),&4,&2100,&1,&1,&1).err(),Some(Ok(E::DueFirst)));
  v.outage(&true);let paid=g.payout(&key(&e,2),&4,&2100,&1);assert!(paid.shares.is_none());assert_eq!(t.balance(&payee),6000000000);v.outage(&false);
  let r=g.redeem(&key(&e,3),&5,&2100,&29981,&49498505);assert_eq!(r.delta,49998490);assert_eq!(v.balance(&guard),0);
  assert_eq!(t.balance(&guard),3999998490);assert_eq!(g.reserve(),3500000000);
 }
 #[test] fn postcondition_failure_rolls_back_underlying_shares_and_action(){
  let(e,_,asset,vault,guard)=fixture();let g=GuardClient::new(&e,&guard);let v=VaultClient::new(&e,&vault);let t=token::Client::new(&e,&asset);
  let id=key(&e,4);assert_eq!(g.try_allocate(&id,&1,&1200,&50000000,&29982,&49498505).err(),Some(Ok(E::Position)));
  assert_eq!(t.balance(&guard),10000000000);assert_eq!(t.balance(&vault),0);assert_eq!(v.balance(&guard),0);assert!(g.receipt(&id).is_none());assert_eq!(g.state().rev,1);
 }
 #[test] fn insufficient_cash_and_duplicate_payment_fail_closed(){
  let(e,_,asset,_,guard)=fixture();let g=GuardClient::new(&e,&guard);let p=Address::generate(&e);let t=token::Client::new(&e,&asset);
  g.add_bill(&1,&4,&p,&10000000001,&1000);let id=key(&e,5);assert_eq!(g.try_payout(&id,&2,&1100,&4).err(),Some(Ok(E::Unpaid)));assert_eq!(t.balance(&p),0);
  assert!(g.receipt(&id).is_none());t.balance(&guard);
 }
 #[test] fn owner_auth_is_required_for_mandate_and_allocation(){
  let(e,_,_,_,guard)=fixture();e.mock_auths(&[]);let g=GuardClient::new(&e,&guard);let p=Address::generate(&e);
  assert!(g.try_add_bill(&1,&1,&p,&100,&1100).is_err());assert!(g.try_allocate(&key(&e,7),&1,&1100,&50000000,&29981,&49498505).is_err());
 }
}

