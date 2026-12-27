const {test}=require('node:test'),assert=require('node:assert/strict'),p=require('./live-proof.js');
const valid=c=>({_embedded:{records:c.expected.map((e,i)=>({...e,asset_type:'native',id:String(i+1),_links:{operation:{href:'https://horizon-testnet.stellar.org/operations/'+c.operation}}}))}});
test('verifies both exact public effect pairs',()=>p.cases.forEach(c=>assert.equal(p.evaluate(c,valid(c)).state,'VERIFIED_EFFECTS')));
test('wrong recipient, amount, asset, or operation is refused',()=>{const c=p.cases[1];for(const patch of [{account:'wrong'},{amount:'98.0000000'},{asset_type:'credit_alphanum4'},{_links:{operation:{href:'https://evil.invalid/operations/123'}}}]){const v=valid(c);Object.assign(v._embedded.records[1],patch);assert.equal(p.evaluate(c,v).state,'UNVERIFIED');}});
test('duplicate and extra effect fail closed',()=>{const c=p.cases[0];const v=valid(c);v._embedded.records[1].id='1';assert.equal(p.evaluate(c,v).state,'UNVERIFIED');v._embedded.records.push(v._embedded.records[0]);assert.equal(p.evaluate(c,v).state,'UNVERIFIED');});
test('HTTP error stays unavailable',async()=>assert.equal((await p.check(p.cases[0],async()=>({ok:false,status:404}))).state,'UNAVAILABLE'));
test('network exception stays unavailable',async()=>assert.equal((await p.check(p.cases[0],async()=>{throw new Error('offline')})).state,'UNAVAILABLE'));
test('request pinned to exact testnet transaction, no credentials',async()=>{const c=p.cases[0];const r=await p.check(c,async(url,opt)=>{assert.equal(url,p.url(c));assert.equal(opt.credentials,'omit');return{ok:true,json:async()=>valid(c)}});assert.equal(r.state,'VERIFIED_EFFECTS');});

