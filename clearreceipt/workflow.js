/* ClearReceipt local read-only persistent workflow. No network. */
(function(root,factory){
  const api=typeof module==="object"&&module.exports?factory(require("./engine")):factory(root.ClearReceipt);
  if(typeof module==="object"&&module.exports)module.exports=api;else root.ClearReceiptWorkflow=api;
})(typeof globalThis==="object"?globalThis:this,function(engine){
  "use strict";
  const STATE_SCHEMA="clearreceipt.local_state.v1";
  const IMPORT_SCHEMA="clearreceipt.local_import.v1";
  const EXPORT_SCHEMA="clearreceipt.local_evidence_export.v1";
  const STORAGE_KEY="clearreceipt.local.workflow.v1";
  const BACKUP_KEY=STORAGE_KEY+".backup";
  const DATA_CLASSES=Object.freeze(["SYNTHETIC_DEMO","AUTHORIZED_REDACTED"]);
  const RULE="one booked credit closes exactly one obligation";
  const MAX_TEXT=1000000, MAX_ORDERS=500, MAX_EVENTS=5000;
  const ORDER_KEYS=["id","flow","amountMinor","currency","destination","reference","createdAt","buyer"];
  const ORDER_REQUIRED=["id","flow","amountMinor","currency","destination","reference","createdAt"];
  const TOP_KEYS=["schema","dataClass","sourceLabel","note","orders","events"];
  const EVENT_KEYS=["kind","source","providerId","orderId","reference","amountMinor","currency","destination","at","receivedAt","verified","reversesId"];
  const TRUSTED_ROLES={ORDER_PENDING:"origin",SHARES_BURNED:"origin",CHAIN_CONFIRMED:"origin",FUNDS_SENT:"provider",PENDING_EXTERNAL:"provider",PROVIDER_COMPLETED:"provider",CANCELED:"origin",REFUND_REPORTED:"provider",CREDIT_BOOKED:"bank",CREDIT_PROVISIONAL:"bank",CREDIT_REVERSED:"bank"};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const isObj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const isStr=(x,max=120)=>typeof x==="string"&&x.length>0&&x.length<=max&&x.trim().length>0&&!/[\u0000-\u001f\u007f]/.test(x);
  const validTime=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString()===s.replace("Z",".000Z");
  const nowIso=()=>new Date().toISOString().replace(/\.\d{3}Z$/,"Z");
  const amountOk=n=>Number.isSafeInteger(n)&&n>0;
  const HEX="0123456789abcdef";
  function rotr(x,n){return (x>>>n)|(x<<(32-n));}
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  function utf8Bytes(str){
    const out=[];for(let i=0;i<str.length;i++){let c=str.charCodeAt(i);
      if(c<0x80)out.push(c);else if(c<0x800)out.push(0xc0|(c>>6),0x80|(c&63));
      else if(c>=0xd800&&c<=0xdbff&&i+1<str.length){const c2=str.charCodeAt(++i),cp=0x10000+((c-0xd800)<<10)+(c2-0xdc00);out.push(0xf0|(cp>>18),0x80|((cp>>12)&63),0x80|((cp>>6)&63),0x80|(cp&63));}
      else out.push(0xe0|(c>>12),0x80|((c>>6)&63),0x80|(c&63));}
    return out;
  }
  function sha256Hex(str){
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bytes=utf8Bytes(String(str)),bitLen=bytes.length*8,msg=bytes.concat([0x80]);
    while(msg.length%64!==56)msg.push(0);
    const hi=Math.floor(bitLen/0x100000000),lo=bitLen>>>0;
    msg.push((hi>>>24)&255,(hi>>>16)&255,(hi>>>8)&255,hi&255,(lo>>>24)&255,(lo>>>16)&255,(lo>>>8)&255,lo&255);
    const w=new Array(64);
    for(let off=0;off<msg.length;off+=64){
      for(let i=0;i<16;i++)w[i]=(msg[off+i*4]<<24)|(msg[off+i*4+1]<<16)|(msg[off+i*4+2]<<8)|msg[off+i*4+3];
      for(let i=16;i<64;i++){const s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3),s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)|0;}
      let [a,b,c,d,e,f,g,h]=H;
      for(let i=0;i<64;i++){const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+K[i]+w[i])|0,S0=rotr(a,2)^rotr(a,13)^rotr(a,22),maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}
      H[0]=(H[0]+a)|0;H[1]=(H[1]+b)|0;H[2]=(H[2]+c)|0;H[3]=(H[3]+d)|0;H[4]=(H[4]+e)|0;H[5]=(H[5]+f)|0;H[6]=(H[6]+g)|0;H[7]=(H[7]+h)|0;
    }
    return H.map(x=>(x>>>0).toString(16).padStart(8,"0")).join("");
  }
  function stableStringify(v){
    if(Array.isArray(v))return "["+v.map(stableStringify).join(",")+"]";
    if(isObj(v))return "{"+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+stableStringify(v[k])).join(",")+"}";
    return JSON.stringify(v);
  }
  function validateOrder(o,index,prefix="Order"){
    const errors=[];
    if(!isObj(o))return [prefix+" "+index+" must be an object"];
    for(const k of Object.keys(o))if(!ORDER_KEYS.includes(k))errors.push(prefix+" "+index+": unsupported field "+k);
    for(const k of ORDER_REQUIRED)if(!has(o,k))errors.push(prefix+" "+index+": missing "+k);
    if(errors.length)return errors;
    if(!isStr(o.id)||!isStr(o.destination)||!isStr(o.reference))errors.push(prefix+" "+index+": invalid id, destination or reference");
    if(!["REDEMPTION","SEP31"].includes(o.flow))errors.push(prefix+" "+index+": flow must be REDEMPTION or SEP31");
    if(!amountOk(o.amountMinor))errors.push(prefix+" "+index+": amountMinor must be a positive safe integer");
    if(typeof o.currency!=="string"||!/^[A-Z]{3}$/.test(o.currency))errors.push(prefix+" "+index+": currency must be three uppercase letters");
    if(!validTime(o.createdAt))errors.push(prefix+" "+index+": createdAt must be UTC YYYY-MM-DDTHH:MM:SSZ");
    if(o.buyer!==undefined&&!isStr(o.buyer))errors.push(prefix+" "+index+": buyer must be a short redacted alias");
    return errors;
  }
  function validateEvent(e,index,prefix="Event"){
    const errors=[];
    if(!isObj(e))return [prefix+" "+index+" must be an object"];
    for(const k of Object.keys(e))if(!EVENT_KEYS.includes(k))errors.push(prefix+" "+index+": unsupported field "+k);
    for(const k of ["kind","source","providerId","at","verified"])if(!has(e,k))errors.push(prefix+" "+index+": missing "+k);
    if(errors.length)return errors;
    if(!has(TRUSTED_ROLES,e.kind)||e.source!==TRUSTED_ROLES[e.kind])errors.push(prefix+" "+index+": invalid kind/source role");
    if(!isStr(e.providerId,160))errors.push(prefix+" "+index+": invalid providerId");
    if(!validTime(e.at))errors.push(prefix+" "+index+": at must be UTC YYYY-MM-DDTHH:MM:SSZ");
    if(e.receivedAt!==undefined&&!validTime(e.receivedAt))errors.push(prefix+" "+index+": receivedAt must be UTC YYYY-MM-DDTHH:MM:SSZ");
    if(typeof e.verified!=="boolean")errors.push(prefix+" "+index+": verified must be boolean");
    if(["CREDIT_BOOKED","CREDIT_PROVISIONAL"].includes(e.kind)){
      if(!amountOk(e.amountMinor))errors.push(prefix+" "+index+": credit amountMinor invalid");
      if(typeof e.currency!=="string"||!/^[A-Z]{3}$/.test(e.currency))errors.push(prefix+" "+index+": credit currency invalid");
      if(!isStr(e.destination))errors.push(prefix+" "+index+": credit destination invalid");
      if(e.reference!==undefined&&e.reference!==null&&!isStr(e.reference))errors.push(prefix+" "+index+": credit reference invalid");
      if(e.orderId!==undefined&&e.orderId!==null&&!isStr(e.orderId))errors.push(prefix+" "+index+": credit orderId invalid");
    }else if(e.kind==="CREDIT_REVERSED"){
      if(!isStr(e.reversesId))errors.push(prefix+" "+index+": reversesId required");
    }else if(!isStr(e.orderId))errors.push(prefix+" "+index+": orderId required");
    return errors;
  }
  function cleanOrder(o){
    const out={id:o.id,flow:o.flow,amountMinor:o.amountMinor,currency:o.currency,destination:o.destination,reference:o.reference,createdAt:o.createdAt};
    if(o.buyer!==undefined)out.buyer=o.buyer;
    return out;
  }
  function cleanEvent(e){
    const out={};
    for(const k of EVENT_KEYS)if(e[k]!==undefined)out[k]=e[k];
    return out;
  }
  function eventKey(e){return e.source+":"+e.providerId;}
  function eventSemantic(e){return JSON.stringify([e.kind,e.source,e.providerId,e.orderId??null,e.reference??null,e.amountMinor??null,e.currency??null,e.destination??null,e.at??null,e.reversesId??null,e.verified]);}
  function splitCsv(text){
    const rows=[];let row=[""],cell="",q=false;
    for(let i=0;i<text.length;i++){const c=text[i];
      if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}
      else if(c==='"')q=true;
      else if(c===','){row[row.length-1]=cell;row.push("");cell="";}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row[row.length-1]=cell;rows.push(row);row=[""];cell="";}
      else cell+=c;
    }
    row[row.length-1]=cell;if(row.length>1||row[0].trim()!=="")rows.push(row);
    return rows;
  }
  function parseCsvOrders(text,opts){
    const errors=[],orders=[];const withoutComments=text.split(/\r?\n/).filter(line=>!line.trim().startsWith("#")).join("\n");const rows=splitCsv(withoutComments).filter(r=>r.some(c=>c.trim()!==""));
    if(!rows.length)return {ok:false,errors:["CSV is empty."]};
    const header=rows[0].map(x=>x.trim());
    const allowed=["id","flow","amountMinor","currency","destination","reference","createdAt","buyer"];
    const required=allowed.slice(0,7);
    for(const c of header)if(!allowed.includes(c))errors.push("CSV unsupported column "+c);
    for(const c of required)if(!header.includes(c))errors.push("CSV missing column "+c);
    if(new Set(header).size!==header.length)errors.push("CSV has duplicate columns");
    if(errors.length)return {ok:false,errors};
    for(let i=1;i<rows.length;i++){
      if(rows[i].length!==header.length){errors.push("CSV row "+(i+1)+": expected "+header.length+" columns, got "+rows[i].length);continue;}
      const raw={};header.forEach((h,j)=>raw[h]=rows[i][j].trim());
      const o={id:raw.id,flow:raw.flow,currency:raw.currency,destination:raw.destination,reference:raw.reference,createdAt:raw.createdAt};
      if(!/^[1-9][0-9]*$/.test(raw.amountMinor)){errors.push("CSV row "+(i+1)+": amountMinor must be a positive integer");continue;}
      o.amountMinor=Number(raw.amountMinor);
      if(raw.buyer!=="")o.buyer=raw.buyer;
      const oe=validateOrder(o,i+1,"CSV row");
      if(oe.length){errors.push(...oe);continue;}
      orders.push(cleanOrder(o));
    }
    if(!orders.length&&!errors.length)errors.push("CSV has a header but no order rows.");
    const ids=new Set(),refs=new Set();
    for(const o of orders){if(ids.has(o.id))errors.push("CSV duplicate order id "+o.id);ids.add(o.id);if(refs.has(o.reference))errors.push("CSV duplicate reference "+o.reference);refs.add(o.reference);}
    if(errors.length)return {ok:false,errors};
    const dataClass=opts.dataClass||"SYNTHETIC_DEMO";
    if(!DATA_CLASSES.includes(dataClass))return {ok:false,errors:["Invalid dataClass"]};
    return {ok:true,format:"csv",packet:{schema:IMPORT_SCHEMA,dataClass,sourceLabel:(opts.sourceLabel||"CSV local order import").slice(0,160),orders,events:[]}};
  }
  function normalizePacket(input,opts={}){
    const errors=[],warnings=[];
    let raw=input,format=opts.format||null;
    if(typeof input==="string"){
      if(input.length===0||input.length>MAX_TEXT)return {ok:false,errors:["Local input must be non-empty and no larger than 1 MB."],warnings};
      const trimmed=input.trim();
      if(!format)format=trimmed.startsWith("{")||trimmed.startsWith("[")?"json":"csv";
      if(format==="csv")return parseCsvOrders(input,opts);
      if(format!=="json")return {ok:false,errors:["Unsupported local input format; use JSON or CSV."],warnings};
      try{raw=JSON.parse(input);}catch(e){return {ok:false,errors:["Local JSON could not be parsed."],warnings};}
    }
    if(!isObj(raw))return {ok:false,errors:["Local JSON input must be one object."],warnings};
    for(const k of Object.keys(raw))if(!TOP_KEYS.includes(k))errors.push("Unsupported top-level field: "+k);
    if(raw.schema!==IMPORT_SCHEMA)errors.push("Schema must be "+IMPORT_SCHEMA);
    const dataClass=raw.dataClass!==undefined?raw.dataClass:(opts.dataClass||"SYNTHETIC_DEMO");
    if(!DATA_CLASSES.includes(dataClass))errors.push("dataClass must be SYNTHETIC_DEMO or AUTHORIZED_REDACTED");
    if(raw.sourceLabel!==undefined&&!isStr(raw.sourceLabel,160))errors.push("sourceLabel must be 1-160 characters");
    if(raw.note!==undefined&&typeof raw.note!=="string")errors.push("note must be text");
    if(raw.orders!==undefined&&!Array.isArray(raw.orders))errors.push("orders must be an array");
    if(raw.events!==undefined&&!Array.isArray(raw.events))errors.push("events must be an array");
    const rawOrders=raw.orders??[],rawEvents=raw.events??[];
    if(rawOrders.length>MAX_ORDERS)errors.push("Too many orders; limit is "+MAX_ORDERS);
    if(rawEvents.length>MAX_EVENTS)errors.push("Too many events; limit is "+MAX_EVENTS);
    const orders=[],events=[];
    const ids=new Set(),refs=new Set(),seenKeys=new Map();
    rawOrders.forEach((o,i)=>{const oe=validateOrder(o,i);if(oe.length){errors.push(...oe);return;}const co=cleanOrder(o);if(ids.has(co.id))errors.push("Duplicate order id in packet: "+co.id);if(refs.has(co.reference))errors.push("Duplicate reference in packet: "+co.reference);ids.add(co.id);refs.add(co.reference);orders.push(co);});
    rawEvents.forEach((e,i)=>{const ee=validateEvent(e,i);if(ee.length){errors.push(...ee);return;}const ce=cleanEvent(e),key=eventKey(ce),sem=eventSemantic(ce);
      if(seenKeys.has(key)){if(seenKeys.get(key)!==sem)errors.push("Conflicting repeated event in packet: "+key);}
      else seenKeys.set(key,sem);
      events.push(ce);
    });
    if(errors.length)return {ok:false,errors,warnings};
    return {ok:true,format:format||"object",packet:{schema:IMPORT_SCHEMA,dataClass,sourceLabel:raw.sourceLabel||"Local import",note:raw.note||"",orders,events}};
  }
  function packetHashOf(packet){
    return sha256Hex(stableStringify({schema:packet.schema,dataClass:packet.dataClass,sourceLabel:packet.sourceLabel||"",orders:packet.orders,events:packet.events}));
  }
  function selectedAudit(state){return engine.reconcile(state.orders||[],state.events||[]);}
  function summarizeClosed(audit){return audit.rows.filter(r=>r.status==="PAID").map(r=>({id:r.id,amountMinor:r.amountMinor,currency:r.currency,destination:r.destination,reference:r.reference,flow:r.flow,proof:r.proof,why:r.why}));}
  function createEmptyState({now=nowIso(),dataClass="SYNTHETIC_DEMO"}={}){
    return {schema:STATE_SCHEMA,revision:0,createdAt:now,updatedAt:now,lastReconciledAt:now,dataClass:DATA_CLASSES.includes(dataClass)?dataClass:"SYNTHETIC_DEMO",orders:[],events:[],seenEvents:{},imports:[],duplicates:[],recoveries:[],pendingImport:null,lastImport:null,closedObligations:[],realPaidCount:0,actualExternalCreditVerified:false};
  }
  function validateStateShape(state){
    return isObj(state)&&state.schema===STATE_SCHEMA&&Array.isArray(state.orders)&&Array.isArray(state.events)&&isObj(state.seenEvents)&&Array.isArray(state.imports)&&Array.isArray(state.duplicates)&&Array.isArray(state.recoveries);
  }
  function prepareImport(state,input,opts={}){
    const norm=normalizePacket(input,opts);
    if(!norm.ok)return {ok:false,outcome:"refuse",state,errors:norm.errors,warnings:norm.warnings||[],audit:selectedAudit(state)};
    const packet=norm.packet,packetHash=packetHashOf(packet);
    if((state.imports||[]).some(imp=>imp.packetHash===packetHash))
      return {ok:true,outcome:"replay",replay:true,idempotent:true,state,packet,packetHash,errors:[],warnings:[],audit:selectedAudit(state),ordersAdded:0,eventsAdded:0,duplicatesIgnored:0,duplicates:[]};
    const errors=[],warnings=[];
    const orders=(state.orders||[]).map(clone),byId=new Map(orders.map(o=>[o.id,o])),byRef=new Map(orders.map(o=>[o.reference,o]));
    let ordersAdded=0;
    for(const o of packet.orders){
      const existing=byId.get(o.id);
      if(existing){if(stableStringify(existing)!==stableStringify(o))errors.push("Conflicting order ID "+o.id);continue;}
      const refOrder=byRef.get(o.reference);
      if(refOrder&&refOrder.id!==o.id){errors.push("Duplicate obligation reference "+o.reference);continue;}
      orders.push(clone(o));byId.set(o.id,o);byRef.set(o.reference,o);ordersAdded++;
    }
    const seen=Object.assign({},state.seenEvents||{}),events=(state.events||[]).map(clone),duplicates=[];
    let newEvents=0,duplicatesIgnored=0;
    const now=opts.now||nowIso();
    for(const e of packet.events){
      const key=eventKey(e),sem=eventSemantic(e);
      if(has(seen,key)){
        if(seen[key]!==sem){errors.push("Conflicting duplicate event key "+key);continue;}
        duplicatesIgnored++;
        duplicates.push({key,kind:e.kind,providerId:e.providerId,at:e.at,receivedAt:e.receivedAt||now,detectedAt:now,reason:"same stable event already recorded"});
        continue;
      }
      seen[key]=sem;events.push(clone(e));newEvents++;
    }
    if(errors.length)return {ok:false,outcome:"refuse",state,errors,warnings,audit:selectedAudit(state)};
    const next=clone(state);
    next.orders=orders;next.events=events;next.seenEvents=seen;next.dataClass=packet.dataClass;
    next.duplicates=(state.duplicates||[]).concat(duplicates);
    next.revision=(state.revision||0)+1;next.updatedAt=now;next.lastReconciledAt=now;
    const audit=engine.reconcile(next.orders,next.events);
    next.closedObligations=summarizeClosed(audit);
    next.lastImport=clone(packet);
    next.pendingImport=null;
    next.realPaidCount=0;next.actualExternalCreditVerified=false;
    const outcome=audit.rows.some(r=>r.status==="REVIEW")?"refuse":(newEvents===0&&ordersAdded===0&&duplicatesIgnored>0?"duplicate":(audit.paidCount>0?"settle":"hold"));
    const importRecord={id:"import-"+(next.imports.length+1),packetHash,importedAt:now,recordedAt:now,sourceLabel:packet.sourceLabel||"",fileName:opts.fileName||null,format:opts.format||norm.format||"object",dataClass:packet.dataClass,ordersAdded,eventsAdded:newEvents,duplicatesIgnored,outcome,paidCount:audit.paidCount,closedObligationIds:audit.rows.filter(r=>r.status==="PAID").map(r=>r.id)};
    next.imports.push(importRecord);
    return {ok:true,outcome,state:next,audit,packet,packetHash,errors:[],warnings,ordersAdded,eventsAdded:newEvents,duplicatesIgnored,duplicates,importRecord,idempotent:false};
  }
  function applyImport(state,input,opts={}){return prepareImport(state,input,opts);}
  function stageImport(state,input,opts={}){
    const norm=normalizePacket(input,opts);
    if(!norm.ok)return {ok:false,outcome:"refuse",state,errors:norm.errors,warnings:norm.warnings||[],audit:selectedAudit(state)};
    const dry=prepareImport(state,input,opts);
    if(!dry.ok)return dry;
    if(dry.outcome==="replay")return {ok:true,outcome:"replay",replay:true,state,packetHash:dry.packetHash,audit:dry.audit,errors:[],warnings:dry.warnings||[]};
    const staged=clone(state);
    staged.pendingImport={packetHash:dry.packetHash,stagedAt:opts.now||nowIso(),sourceLabel:norm.packet.sourceLabel||"",dataClass:norm.packet.dataClass,format:opts.format||norm.format||"object",fileName:opts.fileName||null,ordersCount:norm.packet.orders.length,eventsCount:norm.packet.events.length,packet:norm.packet};
    return {ok:true,outcome:"staged",state:staged,packet:norm.packet,packetHash:dry.packetHash,errors:[],warnings:dry.warnings||[],audit:dry.audit};
  }
  function commitImport(stagedState,opts={}){
    if(!isObj(stagedState)||!stagedState.pendingImport)return {ok:false,outcome:"refuse",state:stagedState,errors:["No staged import is pending."],audit:selectedAudit(stagedState)};
    const pending=clone(stagedState.pendingImport),base=clone(stagedState);
    base.pendingImport=null;
    const res=prepareImport(base,pending.packet,{now:opts.now,format:pending.format,fileName:pending.fileName,dataClass:pending.dataClass});
    if(!res.ok){
      const now=opts.now||nowIso();
      base.recoveries=(base.recoveries||[]).concat([{kind:"interrupted_import",detectedAt:now,packetHash:pending.packetHash||null,sourceLabel:pending.sourceLabel||"",note:"Staged import could not commit; last committed state kept."}]);
      base.revision=(base.revision||0)+1;base.updatedAt=now;
      return {...res,state:base};
    }
    return res;
  }
  function recoverState(state,{now=nowIso()}={}){
    const next=clone(state||createEmptyState({now}));
    let recovered=false;
    if(next.pendingImport){
      const p=next.pendingImport;
      next.pendingImport=null;
      next.recoveries=(next.recoveries||[]).concat([{kind:"interrupted_import",detectedAt:now,packetHash:p.packetHash||null,sourceLabel:p.sourceLabel||"",note:"Incomplete staged import discarded; last committed state kept."}]);
      next.revision=(next.revision||0)+1;next.updatedAt=now;recovered=true;
    }
    next.orders=Array.isArray(next.orders)?next.orders:[];next.events=Array.isArray(next.events)?next.events:[];
    next.seenEvents=isObj(next.seenEvents)?next.seenEvents:{};next.imports=Array.isArray(next.imports)?next.imports:[];
    next.duplicates=Array.isArray(next.duplicates)?next.duplicates:[];next.recoveries=Array.isArray(next.recoveries)?next.recoveries:[];
    next.dataClass=DATA_CLASSES.includes(next.dataClass)?next.dataClass:"SYNTHETIC_DEMO";
    next.realPaidCount=0;next.actualExternalCreditVerified=false;
    const audit=engine.reconcile(next.orders,next.events);
    next.closedObligations=summarizeClosed(audit);
    next.lastReconciledAt=next.lastReconciledAt||now;
    return {state:next,recovered,audit};
  }
  function memoryStorage(seed){
    const map=new Map(Object.entries(seed||{}));
    return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),dump:()=>Object.fromEntries(map)};
  }
  function saveState(storage,state){
    try{
      const raw=JSON.stringify(state),prev=storage.getItem(STORAGE_KEY);
      if(prev){try{const p=JSON.parse(prev);if(validateStateShape(p)&&!p.pendingImport)storage.setItem(BACKUP_KEY,prev);}catch(e){}}
      storage.setItem(STORAGE_KEY,raw);
      return {ok:true,bytes:raw.length};
    }catch(e){return {ok:false,error:String(e&&e.message||e)};}
  }
  function loadPersistedState(storage,{now=nowIso()}={}){
    const errors=[];let state=null,source="fresh";
    try{const raw=storage.getItem(STORAGE_KEY);if(raw){try{const p=JSON.parse(raw);if(validateStateShape(p)){state=p;source="main";}else errors.push("Saved local state has an invalid shape; trying backup.");}catch(e){errors.push("Saved local state is unreadable; trying backup.");}}}catch(e){errors.push("Local storage is unavailable: "+String(e&&e.message||e));}
    if(!state){try{const raw=storage.getItem(BACKUP_KEY);if(raw){try{const p=JSON.parse(raw);if(validateStateShape(p)){state=p;source="backup";}}catch(e){errors.push("Backup local state is unreadable.");}}}catch(e){}}
    if(!state){
      state=createEmptyState({now});
      if(errors.length){state.revision=1;state.updatedAt=now;state.recoveries.push({kind:"corrupt_state",detectedAt:now,note:"No valid saved state; started a fresh local state."});}
    }else if(source==="backup"){
      state=clone(state);state.recoveries=(state.recoveries||[]).concat([{kind:"backup_restore",detectedAt:now,note:"Main local state was unreadable; last valid backup restored."}]);state.revision=(state.revision||0)+1;state.updatedAt=now;
    }
    const rec=recoverState(state,{now});
    return {state:rec.state,source,recovered:rec.recovered,audit:rec.audit,errors};
  }
  function clearState(storage){
    try{if(storage){storage.removeItem(STORAGE_KEY);storage.removeItem(BACKUP_KEY);}return {ok:true};}catch(e){return {ok:false,error:String(e&&e.message||e)};}
  }
  function applyDuplicate(state,event,{now=nowIso(),receivedAt=null}={}){
    const cloned=clone(event);cloned.receivedAt=receivedAt||now;
    const packet={schema:IMPORT_SCHEMA,dataClass:state.dataClass||"SYNTHETIC_DEMO",sourceLabel:"Late duplicate replay",orders:[],events:[cloned]};
    return prepareImport(state,packet,{now,format:"object"});
  }
  function pickLateDuplicateEvent(state){
    const events=state.events||[];
    const origin=events.find(e=>e.kind==="CHAIN_CONFIRMED")||events.find(e=>e.kind==="SHARES_BURNED")||events[events.length-1];
    return origin?clone(origin):null;
  }
  function auditFor(state){return selectedAudit(state);}
  function classifyStatus(status){
    if(status==="PAID")return "settle";
    if(status==="REVIEW")return "refuse";
    return "hold";
  }
  function buildEvidenceExport(state,{now=nowIso()}={}){
    const audit=auditFor(state),closed=audit.rows.filter(r=>r.status==="PAID");
    const closedObligations=closed.map(r=>({id:r.id,status:r.status,amountMinor:r.amountMinor,currency:r.currency,destination:r.destination,reference:r.reference,flow:r.flow,proof:r.proof,why:r.why,next:r.next,decision:classifyStatus(r.status)}));
    const inputs={orders:state.orders||[],events:state.events||[],imports:state.imports||[],duplicates:state.duplicates||[],recoveries:state.recoveries||[],lastImport:state.lastImport||null};
    const decisions={policy:audit.policy,rows:audit.rows.map(r=>({id:r.id,status:r.status,decision:classifyStatus(r.status),why:r.why,next:r.next,proof:r.proof,amountMinor:r.amountMinor,currency:r.currency,destination:r.destination,reference:r.reference,flow:r.flow})),paidCount:audit.paidCount,closedObligationIds:closed.map(r=>r.id),errors:audit.errors,warnings:audit.warnings,duplicateCount:audit.duplicateCount,admittedCount:audit.admittedCount,receivedCount:audit.receivedCount};
    const reasons=audit.rows.map(r=>({id:r.id,status:r.status,why:r.why,next:r.next}));
    const timestamps={stateCreatedAt:state.createdAt,stateUpdatedAt:state.updatedAt,lastReconciledAt:state.lastReconciledAt,exportedAt:now,imports:(state.imports||[]).map(x=>({id:x.id,importedAt:x.importedAt,recordedAt:x.recordedAt})),duplicates:(state.duplicates||[]).map(x=>({detectedAt:x.detectedAt,receivedAt:x.receivedAt})),recoveries:(state.recoveries||[]).map(x=>({kind:x.kind,detectedAt:x.detectedAt}))};
    const base={schema:EXPORT_SCHEMA,rule:RULE,localOnly:true,readOnly:true,localCandidate:true,dataClass:state.dataClass,realPaidCount:0,actualExternalCreditVerified:false,state:{schema:state.schema,revision:state.revision,createdAt:state.createdAt,updatedAt:state.updatedAt,pendingImport:!!state.pendingImport},inputs,decisions,reasons,timestamps,closedObligations,closedObligationIds:closed.map(r=>r.id),hashes:{inputsSha256:sha256Hex(stableStringify(inputs)),decisionsSha256:sha256Hex(stableStringify(decisions)),stateSha256:sha256Hex(stableStringify({orders:state.orders||[],events:state.events||[],imports:state.imports||[],duplicates:state.duplicates||[],recoveries:state.recoveries||[]}))}};
    const exportSha256=sha256Hex(stableStringify(base));
    base.hashes={...base.hashes,exportSha256};
    return base;
  }
  return Object.freeze({STATE_SCHEMA,IMPORT_SCHEMA,EXPORT_SCHEMA,STORAGE_KEY,BACKUP_KEY,DATA_CLASSES,RULE,createEmptyState,normalizePacket,applyImport,stageImport,commitImport,recoverState,loadPersistedState,saveState,clearState,memoryStorage,applyDuplicate,pickLateDuplicateEvent,auditFor,buildEvidenceExport,classifyStatus,sha256Hex,stableStringify,validateOrder,validateEvent});
});
