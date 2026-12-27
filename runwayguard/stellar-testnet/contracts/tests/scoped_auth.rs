use runwayguard_reserve::{Guard,GuardClient};
use soroban_sdk::{contract,contractimpl,token,Address,BytesN,Env,IntoVal,Map,Symbol,Val,Vec,vec};
use soroban_sdk::testutils::{Address as _,MockAuth,MockAuthInvoke,Ledger};
#[contract] struct ExactVault;
#[contractimpl] impl ExactVault{
 pub fn __constructor(e:Env,a:Address){e.storage().instance().set(&1u32,&a)}
 pub fn get_assets(e:Env)->Vec<Map<Symbol,Val>>{let mut m=Map::new(&e);let a:Address=e.storage().instance().get(&1u32).unwrap();m.set(Symbol::new(&e,"address"),a.into_val(&e));vec![&e,m]}
 pub fn balance(e:Env,who:Address)->i128{e.storage().persistent().get(&who).unwrap_or(0)}
 pub fn get_asset_amounts_per_shares(e:Env,n:i128)->Vec<i128>{assert_eq!(n,29981);vec![&e,49998490]}
 pub fn deposit(e:Env,desired:Vec<i128>,min:Vec<i128>,from:Address,invest:bool)->(Vec<i128>,i128,Option<Vec<Val>>){
  from.require_auth();assert!(invest&&desired==min&&desired.get(0)==Some(50000000));
  let a:Address=e.storage().instance().get(&1u32).unwrap();
  token::Client::new(&e,&a).transfer(&from,&e.current_contract_address(),&50000000);
  e.storage().persistent().set(&from,&29981i128);(desired,29981,None)
 }
}
#[test] fn allocation_authorizes_only_owner_action_not_a_blanket_vault_or_sac_grant(){
 let e=Env::default();e.mock_all_auths();e.ledger().set_timestamp(1000);let owner=Address::generate(&e);
 let asset=e.register_stellar_asset_contract_v2(owner.clone()).address();let vault=e.register(ExactVault,(asset.clone(),));
 let guard=e.register(Guard,(owner.clone(),asset.clone(),vault.clone(),86400u64,10i128,50000000i128));
 token::StellarAssetClient::new(&e,&asset).mint(&guard,&50000010);
 let g=GuardClient::new(&e,&guard);let k=BytesN::from_array(&e,&[55;32]);
 // Reset bootstrap blanket mocks. This owner auth has *zero* authorized subinvocations.
 // The nested asset transfer can only obtain guard authorization from contract code.
 e.mock_auths(&[MockAuth{address:&owner,invoke:&MockAuthInvoke{contract:&guard,fn_name:"allocate",args:(k.clone(),1u64,1100u64,50000000i128,29981i128,49498505i128).into_val(&e),sub_invokes:&[]}}]);
 let r=g.allocate(&k,&1,&1100,&50000000,&29981,&49498505);
 assert_eq!(r.cash,10);assert_eq!(r.shares,Some(29981));assert_eq!(token::Client::new(&e,&asset).balance(&vault),50000000);
}

