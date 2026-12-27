from pathlib import Path
import html,json
root=Path(__file__).parent
p=lambda n:(root/n).read_text(encoding='utf-8')
archive=json.loads(p('historical-receipt.json'))
reads=json.loads(p('historical-readback.json'))
def proof(label,typ,amount):
  return any(x.get('label')==label and x.get('resource')=='/effects' and x.get('http')==200 and
    any(z.get('type')==typ and z.get('amount')==amount and z.get('contract')==archive['guard'] and z.get('asset_type')=='native' for z in x.get('records',[]))
    for x in reads.get('follow_up_checks',[]))
red=proof('redemption','contract_credited','4.9998492')
pay=proof('final_payout','contract_debited','99.0000000')
if red and pay:
  label='Fresh read-only Horizon effects, '+reads['follow_up_observed_at'][:10]+': verified 4.9998492 native XLM credited to guard and 99 debited for payout. Raw shares and final state are from archived acceptance; allocation and standalone redemption transaction read unavailable. '
else:label='Fresh read-only Horizon evidence incomplete; final leg numbers are drawn from the archived acceptance receipt.'
label+='No new transactions.'
out=p('template.html').replace('__ARCHIVE__',json.dumps(archive,separators=(',',':')).replace('<','\\u003c')).replace('__ENGINE__',p('engine.js')).replace('__LOCAL_STORE__',p('local-store.js')).replace('__UI__',p('ui.js')).replace('__READBACK_LABEL__',html.escape(label))
assert not any(k in out for k in ['__ARCHIVE__','__ENGINE__','__LOCAL_STORE__','__UI__','__READBACK_LABEL__'])
(root/'START-RUNWAYGUARD.html').write_text(out,encoding='utf-8',newline='\n')
