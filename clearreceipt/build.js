const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=__dirname,read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const sha=name=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,name))).digest('hex');
const pinned={'engine.js':'8f8ca1cf16a09c22b0d6d19570ec6bbb3e733cc364e662f6e0f7b1f4450168c2','fixtures.js':'10b00f05884332562c352290451f59f3602b6f7f340f51f87d1951de0282600d','public-testnet-capture.json':'af7d52ab9908edd5e4500ed95cbb28964cb4100aca16416957e28d3b218a377d'};
for(const [name,expected] of Object.entries(pinned)){
 if(!fs.existsSync(path.join(dir,name)))throw new Error('Missing pinned source '+name);
 if(sha(name)!==expected)throw new Error('Pinned source changed: '+name);
}
const template=read('template.html');
const captureText=read('public-testnet-capture.json');
const capture=JSON.parse(captureText);
if(!Array.isArray(capture.responseMeta)||capture.responseMeta.length!==4)throw new Error('Pinned capture metadata invalid');
const localDemo=JSON.parse(read('fixtures/local-demo-synthetic.json'));
if(localDemo.schema!=='clearreceipt.local_import.v1'||localDemo.dataClass!=='SYNTHETIC_DEMO')throw new Error('Local demo fixture is not marked synthetic');
const sources={ENGINE:read('engine.js'),FIXTURES:read('fixtures.js'),PUBLIC_CAPTURE:'globalThis.ClearReceiptPublicCapture='+JSON.stringify(capture)+';',INTEGRATION_ADAPTER:read('integration-adapter.js'),INTEGRATION_UI:read('integration-ui.js'),LOCAL_DEMO:'globalThis.ClearReceiptDemoImport='+JSON.stringify(localDemo)+';',WORKFLOW:read('workflow.js'),WORKFLOW_UI:read('workflow-ui.js')};
let html=template;
for(const [name,source] of Object.entries(sources)){
 if(typeof source!=='string'||!source.length||source.includes('\0'))throw new Error('Invalid source text '+name);
 if(/<\/script/i.test(source))throw new Error('Unsafe closing script in source '+name);
 const marker='/*__'+name+'__*/';if(html.split(marker).length!==2)throw new Error('Bad placeholder '+name);
 html=html.replace(marker,()=>source);
}
if(/\/\*__[A-Z_]+__\*\//.test(html))throw new Error('Build placeholders remain');
if(!/Content-Security-Policy[^>]*connect-src 'none'/.test(html))throw new Error('Offline CSP missing from template');
if(/<script\b[^>]*\bsrc\s*=/i.test(html))throw new Error('External script tag is not allowed');
if(/\bfetch\s*\(|XMLHttpRequest\s*\(|WebSocket\s*\(/.test(html))throw new Error('Network API is not allowed in built HTML');
const out=path.join(dir,'ClearReceipt.html');
fs.writeFileSync(out,html,'utf8');
console.log('Built self-contained ClearReceipt.html: '+Buffer.byteLength(html)+' bytes sha256='+sha('ClearReceipt.html'));
