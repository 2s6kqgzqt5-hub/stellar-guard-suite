"""Headless disposable browser smoke. Public example uses real GETs; wallet is explicitly mocked afterwards."""
import base64, contextlib, http.server, json, os, pathlib, subprocess, tempfile, threading, time, urllib.request, websocket
DIR=pathlib.Path(__file__).resolve().parent
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw): super().__init__(*a,directory=str(DIR.parent),**kw)
    def log_message(self,*a): pass
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
chrome=pathlib.Path(os.environ.get("ProgramFiles",r"C:\Program Files"))/"Google/Chrome/Application/chrome.exe"
outputs={"public_receipt":"NOT_CHECKED","mock_wallet":"NOT_CHECKED"}
with tempfile.TemporaryDirectory(prefix="swapproof-browser-") as t:
    proc=subprocess.Popen([str(chrome),"--headless=new","--no-first-run","--disable-extensions","--disable-sync","--disable-background-networking","--disable-gpu","--remote-debugging-port=0","--remote-allow-origins=*","--user-data-dir="+t,"about:blank"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    try:
        f=pathlib.Path(t)/"DevToolsActivePort"
        for i in range(100):
            if f.exists(): break
            time.sleep(.1)
        port=f.read_text().splitlines()[0]
        targets=json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json"))
        ws=websocket.create_connection(next(x["webSocketDebuggerUrl"] for x in targets if x["type"]=="page"),timeout=30)
        i=0
        def call(method,params=None):
            global i
            i+=1; target=i
            ws.send(json.dumps({"id":target,"method":method,"params":params or {}}))
            while True:
                r=json.loads(ws.recv())
                if r.get("id")==target:
                    if "error" in r: raise RuntimeError(str(r))
                    return r.get("result",{})
        def js(src):
            r=call("Runtime.evaluate",{"expression":src,"returnByValue":True,"awaitPromise":True})
            if "exceptionDetails" in r: raise RuntimeError(str(r["exceptionDetails"]))
            return r["result"].get("value")
        def wait(expr,t=25):
            end=time.time()+t
            while time.time()<end:
                if js(expr): return
                time.sleep(.2)
            raise AssertionError(f"Timeout {expr}: {js('document.body.innerText')}")
        call("Page.enable")
        call("Emulation.setDeviceMetricsOverride",{"width":1440,"height":900,"deviceScaleFactor":1,"mobile":False})
        call("Page.navigate",{"url":base+"/swapproof/wallet.html"})
        wait("document.readyState==='complete' && typeof SwapWallet==='object'")
        outputs["sdk"] = js("({varial:typeof window.freighterApi,stellar:typeof window.StellarSdk})")
        assert outputs["sdk"]=={"varial":"object","stellar":"object"},outputs
        assert js("document.getElementById('quote').disabled && document.getElementById('prepare').disabled && document.getElementById('verify').disabled")
        js("document.getElementById('example').click()")
        wait("document.getElementById('receiptResult').innerText.startsWith('VERIFIED')")
        outputs["public_receipt"]=js("document.getElementById('receiptResult').innerText")
        assert "0.6186949 XLM" in outputs["public_receipt"] and "1.0000000 USDC" in outputs["public_receipt"]
        assert js("document.getElementById('explorer').href.includes(SwapWallet.SAMPLE)")
        if os.environ.get("SWAPPROOF_SCREENSHOT"):
            pathlib.Path(os.environ["SWAPPROOF_SCREENSHOT"]).write_bytes(base64.b64decode(call("Page.captureScreenshot",{"format":"png"})["data"]))
        for width,height in [(1440,900),(390,844)]:
            call("Emulation.setDeviceMetricsOverride",{"width":width,"height":height,"deviceScaleFactor":1,"mobile":width<500})
            assert js("document.documentElement.scrollWidth<=window.innerWidth")
        call("Emulation.setDeviceMetricsOverride",{"width":1440,"height":900,"deviceScaleFactor":1,"mobile":False})
        # The wallet and Horizon are intercepted from this point; no public-account impersonation or live tx.
        mock="""(()=>{
        const id='GCCINSXGAIF5DY76OTT22IHT6ENLYCHLE2GWRT7CKBI7GDBMBA7S7ZRA',issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',path={source_asset_type:'native',source_amount:'1.0000000',destination_asset_type:'credit_alphanum4',destination_asset_code:'USDC',destination_asset_issuer:issuer,destination_amount:'1.6',path:[]};
        let net=SwapWallet.NET;Object.defineProperty(window,'freighterApi',{value:{isConnected:async()=>({isConnected:true}),requestAccess:async()=>({address:id}),getAddress:async()=>({address:id}),getNetworkDetails:async()=>({networkPassphrase:net})},configurable:true});window.changeMockNetwork=()=>net='wrong';
        window.fetch=async(url,opt)=>{if(opt.method!=='GET')throw Error('non-GET blocked');const p=new URL(url).pathname;let d=p==='/'?{network_passphrase:SwapWallet.NET}:p.startsWith('/accounts/')?{id,sequence:'123',subentry_count:2,num_sponsoring:0,num_sponsored:0,balances:[{asset_type:'native',balance:'9999.3',selling_liabilities:'0',buying_liabilities:'0'},{asset_type:'credit_alphanum4',asset_code:'USDC',asset_issuer:issuer,balance:'0.48',limit:'1000000',is_authorized:true,selling_liabilities:'0',buying_liabilities:'0'}]}:p==='/fee_stats'?{last_ledger_base_fee:'100',fee_charged:{p95:'1000'}}:p==='/ledgers'?{_embedded:{records:[{base_reserve_in_stroops:5000000}]}}:p==='/paths/strict-send'?{_embedded:{records:[path]}}:null;if(!d)throw Error('unrecognized mocked path '+p);return {ok:true,json:async()=>d}}
        })()"""
        js(mock)
        js("document.getElementById('connect').click()")
        wait("document.getElementById('status').innerText.startsWith('Testnet account verified')")
        assert js("document.getElementById('buy').options.length===2")
        js("document.getElementById('floor').value='1.2';document.getElementById('floor').dispatchEvent(new Event('input'));document.getElementById('quote').click()")
        wait("document.getElementById('status').innerText.startsWith('Live path found')")
        js("document.getElementById('prepare').click()")
        wait("document.getElementById('status').innerText.startsWith('Unsigned testnet XDR prepared')")
        outputs["mock_unsigned_decoded"]=js("(()=>{const d=StellarSdk.TransactionBuilder.fromXDR(document.getElementById('xdr').value,SwapWallet.NET);return {signatures:d.signatures.length,operation:d.operations[0].type,destMin:d.operations[0].destMin,hashMatches:d.hash().toString('hex')===document.getElementById('tx').value}})()")
        assert outputs["mock_unsigned_decoded"]=={"signatures":0,"operation":"pathPaymentStrictSend","destMin":"1.2000000","hashMatches":True}
        js("changeMockNetwork();document.getElementById('quote').click()")
        wait("document.getElementById('status').classList.contains('error')")
        assert js("document.getElementById('quote').disabled && !document.getElementById('xdr').value")
        outputs["mock_wallet"]="PASS — UI connect, exact quote, unsigned build/decode, wrong-network invalidation. All wallet/API data mocked after public proof."
        ws.close()
    finally:
        proc.terminate()
        try: proc.wait(timeout=10)
        except subprocess.TimeoutExpired: proc.kill();proc.wait()
        server.shutdown()
print(json.dumps(outputs,indent=2,ensure_ascii=True))
