'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const crypto = require('node:crypto');
const engine = require('./engine.js');
const LS = require('./local-store.js');

class LocalStorage {
  constructor(seed) { this.map = new Map(Object.entries(seed || {})); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}
class MockFileReader {
  readAsText(file) { this.result = file.content; if (typeof this.onload === 'function') this.onload(); }
}
const HTML = path.join(__dirname, 'SwapProof-Lab.html');
async function mount(storage) {
  const html = fs.readFileSync(HTML, 'utf8');
  storage = storage || new LocalStorage();
  let lastBlob = null;
  const downloads = [];
  class El {
    constructor(tag, id) { this.tagName = String(tag).toUpperCase(); this.id = id || ''; this.children = []; this.listeners = {}; this.value = ''; this.textContent = ''; this.className = ''; this.disabled = false; this.href = ''; this.download = ''; this.files = []; }
    append(...xs) { this.children.push(...xs); }
    replaceChildren(...xs) { this.children = [...xs]; }
    addEventListener(n, cb) { (this.listeners[n] = this.listeners[n] || []).push(cb); }
    dispatch(n) { for (const cb of this.listeners[n] || []) cb({ target: this }); }
    click() { if (this.tagName === 'A' && this.download) downloads.push({ name: this.download, blob: lastBlob, href: this.href }); this.dispatch('click'); }
    focus() {}
  }
  const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m => [m[1], new El('node', m[1])]));
  const document = { getElementById: id => elements.get(id), createElement: tag => new El(tag) };
  for (const id of ['downloadReport']) { const el = elements.get(id); if (el) el.disabled = true; }
  const URL = { createObjectURL: b => { lastBlob = b; return 'blob:local'; }, revokeObjectURL() {} };
  const ctx = vm.createContext({ document, console, Blob, FileReader: MockFileReader, localStorage: storage, crypto: crypto.webcrypto, TextEncoder, URL, setTimeout: fn => { fn(); } });
  vm.runInContext('globalThis.window=globalThis;', ctx);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.equal(scripts.length, 6, 'standalone entrypoint keeps six inline scripts');
  for (const [i, src] of scripts.entries()) vm.runInContext(src, ctx, { filename: 'inline-' + i + '.js' });
  if (ctx.PublicPathInitial && typeof ctx.PublicPathInitial.then === 'function') await ctx.PublicPathInitial;
  return { html, storage, ctx, by: id => elements.get(id), click: id => elements.get(id).click(), download: () => downloads, page: () => ctx.SwapProofLocalPage };
}
const FIELD_IDS = { caseName: 'localCaseName', network: 'localNetwork', intentId: 'localIntentId', recipient: 'localRecipient', assetIn: 'localAssetIn', assetOut: 'localAssetOut', amountIn: 'localAmountIn', minOut: 'localMinOut', platform: 'localPlatform', feeRevision: 'localFeeRevision', evidenceStage: 'localEvidenceStage', observedOutput: 'localObservedOutput' };
function ownCase() {
  return { schema: LS.CASE_SCHEMA, localOnly: true, synthetic: true, caseName: 'My hosting swap', network: 'testnet', intentId: 'my-swap-01', recipient: 'my-alias', assetIn: 'synthetic-XLM', assetOut: 'synthetic-USDC', amountIn: '250000000', minOut: '12000000', platform: 'aggregator', feeRevision: 'fee-my-v2', evidenceStage: 'confirmed-output', observedOutput: '12500000' };
}
function fillCase(h, input) {
  for (const [field, id] of Object.entries(FIELD_IDS)) h.by(id).value = input[field] == null ? '' : String(input[field]);
}
function domState(h) {
  return JSON.stringify({ title: h.by('localVerdictTitle').textContent, reason: h.by('localReason').textContent, next: h.by('localNext').textContent, label: h.by('localVerdictLabel').textContent, revision: h.by('localRevision').textContent, timeline: h.by('localTimeline').children.map(x => x.children.map(y => y.textContent).join('|')) });
}
const canonical = value => LS.stableStringify(value);

test('local-store SHA-256 matches Node crypto and canonical local case builds a valid state', () => {
  for (const s of ['', 'abc', 'SwapProof café € 100']) assert.equal(LS.sha256Hex(s), crypto.createHash('sha256').update(s, 'utf8').digest('hex'));
  const v = LS.validateCase(LS.defaultCase());
  assert.equal(v.ok, true);
  const trace = LS.buildTrace(v.value);
  assert.equal(trace.schema, 'swapproof.trace.v1');
  assert.equal(engine.judge(trace).phase, 'QUOTED');
  const state = LS.freshState(engine, '2026-12-26T00:00:00.000Z');
  assert.equal(state.revision, 0);
  assert.equal(state.lastDecision.synthetic, true);
  assert.equal(LS.validateState(state, engine).ok, true);
  assert.equal(state.lastDecision.stateKey, LS.stateKeyOf(state.caseInput, state.trace));
});

test('first-user form input creates an own synthetic swap case with clear verdict, checks and persisted state', async () => {
  const h = await mount();
  const input = ownCase();
  fillCase(h, input);
  h.click('localEvaluate');
  const page = h.page();
  const st = page.getState();
  assert.equal(h.by('localVerdictTitle').textContent, 'Fixture output reconciled');
  assert.equal(h.by('localVerdictLabel').textContent, 'SYNTHETIC RECONCILED (not real funds)');
  assert.match(h.by('localReason').textContent, /Matching recorded network success/);
  assert.match(h.by('localNext').textContent, /not a cryptographic audit/);
  assert.equal(h.by('localRevision').textContent, '1');
  assert.equal(h.by('localTimeline').children.length, 5);
  assert.equal(st.caseInput.caseName, 'My hosting swap');
  assert.equal(st.caseInput.occurred, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(st.caseInput)), input);
  assert.equal(st.lastDecision.verdict, 'RECONCILED');
  assert.equal(st.lastDecision.caseName, 'My hosting swap');
  assert.equal(st.lastDecision.synthetic, true);
  assert.equal(st.lastDecision.revision, 1);
  assert.equal(st.lastDecision.checks.length, 5);
  assert.equal(st.lastDecision.checks.at(-1).state, 'RECONCILED');
  assert.equal(st.lastDecision.calculation.events, 5);
  assert.match(h.by('localEvidenceJson').textContent, /"schema": "swapproof.local.evidence.v1"/);
  assert.match(h.by('localMessage').textContent, /Evaluated local synthetic case\. Verdict RECONCILED; revision 1 saved locally/);
  assert.ok(h.storage.getItem(LS.STATE_KEY));
  assert.ok(h.storage.getItem(LS.BACKUP_KEY));
  assert.equal(JSON.parse(h.storage.getItem(LS.STATE_KEY)).state.revision, 1);
  assert.equal(JSON.parse(h.storage.getItem(LS.BACKUP_KEY)).state.revision, 0);
});

test('local case stages produce each clear verdict and revision increments', async () => {
  const h = await mount();
  const cases = [
    [{ evidenceStage: 'quote-only', observedOutput: '' }, 'QUOTED', 'Quote only'],
    [{ evidenceStage: 'build-ready', observedOutput: '' }, 'READY_TO_SIGN', 'Build ready for review'],
    [{ evidenceStage: 'signed-only', observedOutput: '' }, 'SIGNED', 'Signed, not submitted'],
    [{ evidenceStage: 'confirmed-output', observedOutput: '11000000' }, 'CONFIRMED_UNRECONCILED', 'Network success; output unverified'],
    [{ evidenceStage: 'confirmed-output', observedOutput: '12000000' }, 'RECONCILED', 'Fixture output reconciled']
  ];
  for (const [i, [change, phase, title]] of cases.entries()) {
    fillCase(h, Object.assign(ownCase(), change));
    h.click('localEvaluate');
    const d = h.page().getLastDecision();
    assert.equal(d.verdict, phase);
    assert.equal(d.title, title);
    assert.equal(h.by('localVerdictTitle').textContent, title);
    assert.equal(d.revision, i + 1);
    assert.equal(h.by('localRevision').textContent, String(i + 1));
    assert.equal(h.page().getState().caseInput.evidenceStage, change.evidenceStage);
    assert.equal(h.page().getState().caseInput.observedOutput, change.observedOutput);
  }
});

test('case inputs, decision, revision and last verdict survive reload and browser restart', async () => {
  const storage = new LocalStorage();
  const h = await mount(storage);
  fillCase(h, ownCase());
  h.click('localEvaluate');
  const beforeDom = domState(h), beforeState = JSON.stringify(h.page().getState()), beforeDecision = JSON.stringify(h.page().getLastDecision()), beforeRaw = storage.getItem(LS.STATE_KEY);
  const reload = await mount(storage);
  assert.equal(domState(reload), beforeDom);
  assert.equal(JSON.stringify(reload.page().getState()), beforeState);
  assert.equal(JSON.stringify(reload.page().getLastDecision()), beforeDecision);
  assert.match(reload.by('localMessage').textContent, /Restored local case from this browser/);
  assert.match(reload.by('localStatus').textContent, /revision 1 · last verdict RECONCILED/);
  assert.equal(storage.getItem(LS.STATE_KEY), beforeRaw);
  const restart = await mount(storage);
  assert.equal(domState(restart), beforeDom);
  assert.equal(JSON.stringify(restart.page().getState()), beforeState);
  assert.equal(JSON.stringify(restart.page().getLastDecision()), beforeDecision);
  assert.match(restart.by('localMessage').textContent, /Restored local case from this browser/);
  assert.equal(restart.by('localCaseName').value, 'My hosting swap');
});

test('invalid or refused local case leaves saved state, revision and decision unchanged', async () => {
  const storage = new LocalStorage();
  const h = await mount(storage);
  fillCase(h, ownCase());
  h.click('localEvaluate');
  const raw = storage.getItem(LS.STATE_KEY), backup = storage.getItem(LS.BACKUP_KEY);
  const beforeDom = domState(h), beforeEvidence = h.by('localEvidenceJson').textContent, beforeState = JSON.stringify(h.page().getState()), beforeDecision = JSON.stringify(h.page().getLastDecision());
  const badCases = [
    Object.assign(ownCase(), { amountIn: '0' }),
    Object.assign(ownCase(), { amountIn: '1.5' }),
    Object.assign(ownCase(), { minOut: '-1' }),
    Object.assign(ownCase(), { observedOutput: 'not-a-number' }),
    Object.assign(ownCase(), { assetIn: 'same', assetOut: 'same' }),
    Object.assign(ownCase(), { caseName: '   ' }),
    Object.assign(ownCase(), { evidenceStage: 'bogus' }),
    Object.assign(ownCase(), { network: 'mainnet2' })
  ];
  for (const bad of badCases) {
    fillCase(h, bad);
    h.click('localEvaluate');
    assert.match(h.by('localCaseError').textContent, /Case refused:/);
    assert.match(h.by('localMessage').textContent, /Evaluation refused/);
    assert.equal(domState(h), beforeDom);
    assert.equal(h.by('localEvidenceJson').textContent, beforeEvidence);
    assert.equal(JSON.stringify(h.page().getState()), beforeState);
    assert.equal(JSON.stringify(h.page().getLastDecision()), beforeDecision);
    assert.equal(storage.getItem(LS.STATE_KEY), raw);
    assert.equal(storage.getItem(LS.BACKUP_KEY), backup);
  }
  assert.equal(h.page().getState().revision, 1);
  assert.equal(h.page().getLastDecision().verdict, 'RECONCILED');
});

test('evidence export contains inputs, trace checks, verdict, reason, timestamp, revision and verifiable hashes', async () => {
  const h = await mount();
  fillCase(h, ownCase());
  h.click('localEvaluate');
  h.click('localExport');
  assert.equal(h.download().length, 1);
  assert.equal(h.download()[0].name, 'swapproof-local-proof-pack.json');
  const pack = JSON.parse(await h.download()[0].blob.text());
  assert.equal(pack.schema, LS.EVIDENCE_SCHEMA);
  assert.equal(pack.product, LS.PRODUCT);
  assert.equal(pack.localOnly, true);
  assert.equal(pack.readOnly, true);
  assert.equal(pack.synthetic, true);
  assert.equal(pack.rule, LS.RULE);
  assert.ok(!Number.isNaN(Date.parse(pack.exportedAt)));
  assert.deepEqual(pack.inputs, ownCase());
  assert.equal(pack.trace.schema, 'swapproof.trace.v1');
  assert.equal(pack.trace.events.length, 5);
  assert.equal(pack.decision.schema, LS.DECISION_SCHEMA);
  assert.equal(pack.decision.verdict, 'RECONCILED');
  assert.equal(pack.verdict, 'RECONCILED');
  assert.match(pack.reason, /Matching recorded network success/);
  assert.equal(pack.decision.reason, pack.reason);
  assert.ok(pack.decision.timestamp);
  assert.equal(pack.timestamp, pack.decision.timestamp);
  assert.equal(pack.revision, 1);
  assert.equal(pack.decision.revision, 1);
  assert.equal(pack.decision.checks.length, 5);
  assert.ok(Array.isArray(pack.decision.calculation) || typeof pack.decision.calculation === 'object');
  assert.equal(pack.decision.calculation.events, 5);
  assert.deepEqual(pack.decision.inputs, pack.inputs);
  assert.equal(pack.decision.stateKey, LS.stateKeyOf(pack.inputs, pack.trace));
  for (const k of ['inputsSha256', 'traceSha256', 'decisionSha256', 'exportSha256']) assert.match(pack.hashes[k], /^[0-9a-f]{64}$/);
  assert.equal(pack.hashes.inputsSha256, crypto.createHash('sha256').update(canonical(pack.inputs)).digest('hex'));
  assert.equal(pack.hashes.traceSha256, crypto.createHash('sha256').update(canonical(pack.trace)).digest('hex'));
  assert.equal(pack.hashes.decisionSha256, crypto.createHash('sha256').update(canonical(pack.decision)).digest('hex'));
  const copy = JSON.parse(JSON.stringify(pack)), claimed = copy.hashes.exportSha256; delete copy.hashes.exportSha256;
  assert.equal(LS.sha256Hex(canonical(copy)), claimed);
  assert.match(h.by('localMessage').textContent, /Exported local proof pack/);
  assert.match(h.by('localMessage').textContent, new RegExp(claimed));
  assert.equal(JSON.stringify(h.page().getLastDecision()), JSON.stringify(pack.decision));
});

test('exported proof pack re-imports into a fresh ledger and reloads; bad or tampered imports change nothing', async () => {
  const source = await mount();
  fillCase(source, ownCase());
  source.click('localEvaluate');
  const text = source.page().exportText(), exported = JSON.parse(text), exportedState = JSON.stringify(source.page().getState());
  const targetStorage = new LocalStorage();
  const target = await mount(targetStorage);
  const raw = targetStorage.getItem(LS.STATE_KEY), backup = targetStorage.getItem(LS.BACKUP_KEY), beforeDom = domState(target), beforeState = JSON.stringify(target.page().getState());
  const bads = ['{not json', '{}'];
  const wrongSchema = JSON.parse(text); wrongSchema.schema = 'wrong.schema'; bads.push(JSON.stringify(wrongSchema));
  const tamperedInput = JSON.parse(text); tamperedInput.inputs.amountIn = '999999999'; bads.push(JSON.stringify(tamperedInput));
  const tamperedDecision = JSON.parse(text); tamperedDecision.decision.verdict = 'QUOTED'; tamperedDecision.verdict = 'QUOTED'; bads.push(JSON.stringify(tamperedDecision));
  const tamperedReason = JSON.parse(text); tamperedReason.reason = 'fake'; bads.push(JSON.stringify(tamperedReason));
  const tamperedHash = JSON.parse(text); tamperedHash.hashes.exportSha256 = '0'.repeat(64); bads.push(JSON.stringify(tamperedHash));
  const missingField = JSON.parse(text); delete missingField.hashes; bads.push(JSON.stringify(missingField));
  for (const bad of bads) {
    assert.equal(target.page().importText(bad), false);
    assert.match(target.by('localMessage').textContent, /Import refused:.*Saved local case, decision and revision are unchanged/s);
    assert.equal(targetStorage.getItem(LS.STATE_KEY), raw);
    assert.equal(targetStorage.getItem(LS.BACKUP_KEY), backup);
    assert.equal(domState(target), beforeDom);
    assert.equal(JSON.stringify(target.page().getState()), beforeState);
  }
  assert.equal(target.page().importText(text), true);
  assert.equal(JSON.stringify(target.page().getState()), exportedState);
  assert.equal(target.by('localRevision').textContent, '1');
  assert.equal(target.by('localVerdictTitle').textContent, 'Fixture output reconciled');
  assert.match(target.by('localMessage').textContent, /Imported validated local proof pack/);
  assert.equal(targetStorage.getItem(LS.PENDING_KEY), null);
  const reload = await mount(targetStorage);
  assert.equal(reload.by('localRevision').textContent, '1');
  assert.equal(reload.by('localVerdictTitle').textContent, 'Fixture output reconciled');
  assert.deepEqual(JSON.parse(JSON.stringify(reload.page().getLastDecision())), exported.decision);
  const fileTarget = await mount();
  const fileInput = fileTarget.by('localImportFile');
  fileInput.files = [{ name: 'my-swap-proof.json', content: text }];
  fileInput.dispatch('change');
  assert.equal(fileTarget.by('localRevision').textContent, '1');
  assert.equal(fileTarget.by('localVerdictTitle').textContent, 'Fixture output reconciled');
  assert.match(fileTarget.by('localMessage').textContent, /my-swap-proof\.json/);
  const pasteTarget = await mount();
  pasteTarget.by('localImportText').value = text;
  pasteTarget.click('localImportPaste');
  assert.equal(pasteTarget.by('localRevision').textContent, '1');
  assert.equal(pasteTarget.by('localVerdictTitle').textContent, 'Fixture output reconciled');
});

test('interrupted import recovers the last committed state and completed pending import is noted', async () => {
  const storage = new LocalStorage();
  const h = await mount(storage);
  fillCase(h, ownCase());
  h.click('localEvaluate');
  const beforeState = JSON.stringify(h.page().getState()), beforeRaw = storage.getItem(LS.STATE_KEY);
  LS.stagePending(storage, 'a'.repeat(64), 99, '2026-12-26T00:05:00.000Z');
  assert.ok(storage.getItem(LS.PENDING_KEY));
  const recovered = await mount(storage);
  assert.equal(JSON.stringify(recovered.page().getState()).replace(/"recoveries":\[.*?\]/, '"recoveries":[]'), beforeState.replace(/"recoveries":\[.*?\]/, '"recoveries":[]'));
  assert.equal(recovered.by('localRevision').textContent, '1');
  assert.equal(recovered.by('localVerdictTitle').textContent, 'Fixture output reconciled');
  assert.equal(storage.getItem(LS.PENDING_KEY), null);
  assert.equal(recovered.page().getRecovery().at(-1).kind, 'interrupted_import');
  assert.match(recovered.by('localMessage').textContent, /Recovered an interrupted import/);
  assert.ok(JSON.parse(storage.getItem(LS.STATE_KEY)).state.recoveries.some(r => r.kind === 'interrupted_import'));
  const again = await mount(storage);
  assert.equal(again.by('localRevision').textContent, '1');
  assert.ok(again.page().getRecovery().some(r => r.kind === 'interrupted_import'));
  const storage2 = new LocalStorage();
  const h2 = await mount(storage2);
  fillCase(h2, ownCase());
  h2.click('localEvaluate');
  const st2 = h2.page().getState();
  LS.stagePending(storage2, LS.stateKeyOf(st2.caseInput, st2.trace), 1, '2026-12-26T00:06:00.000Z');
  const completed = await mount(storage2);
  assert.equal(completed.by('localRevision').textContent, '1');
  assert.equal(storage2.getItem(LS.PENDING_KEY), null);
  assert.equal(completed.page().getRecovery().at(-1).kind, 'import_completed');
  assert.match(completed.by('localMessage').textContent, /Recovered a completed import/);
});

test('transactional import keeps old state when the main storage write fails', async () => {
  const source = await mount();
  fillCase(source, ownCase());
  source.click('localEvaluate');
  const parsed = LS.parseImport(source.page().exportText(), engine, '2026-12-26T00:07:00.000Z');
  assert.equal(parsed.ok, true);
  const storage = new LocalStorage();
  const target = await mount(storage);
  const oldRaw = storage.getItem(LS.STATE_KEY), oldState = JSON.stringify(target.page().getState());
  const failing = { getItem: k => storage.getItem(k), removeItem: k => storage.removeItem(k), setItem: (k, v) => { if (k === LS.STATE_KEY) throw new Error('disk full'); storage.setItem(k, v); } };
  const result = LS.commitImport(failing, parsed, engine, '2026-12-26T00:07:00.000Z');
  assert.equal(result.ok, false);
  assert.match(result.error, /disk full/);
  assert.equal(storage.getItem(LS.STATE_KEY), oldRaw);
  assert.equal(storage.getItem(LS.PENDING_KEY), null);
  const reload = await mount(storage);
  assert.equal(reload.by('localRevision').textContent, '0');
  assert.equal(JSON.stringify(reload.page().getState()), oldState);
  assert.equal(LS.loadLocal(storage, engine, '2026-12-26T00:08:00.000Z').source, 'main');
});

test('corrupt main saved state restores last valid backup and repairs main on reload', async () => {
  const storage = new LocalStorage();
  const h = await mount(storage);
  fillCase(h, ownCase());
  h.click('localEvaluate');
  fillCase(h, Object.assign(ownCase(), { observedOutput: '13000000' }));
  h.click('localEvaluate');
  assert.equal(h.page().getState().revision, 2);
  assert.equal(JSON.parse(storage.getItem(LS.BACKUP_KEY)).state.revision, 1);
  storage.setItem(LS.STATE_KEY, '{broken');
  const recovered = await mount(storage);
  const state = recovered.page().getState();
  assert.equal(state.revision, 1);
  assert.equal(state.caseInput.caseName, 'My hosting swap');
  assert.equal(state.lastDecision.verdict, 'RECONCILED');
  assert.equal(recovered.by('localRevision').textContent, '1');
  assert.match(recovered.by('localMessage').textContent, /Recovered the last valid local backup/);
  assert.equal(recovered.page().getRecovery().at(-1).kind, 'backup_restore');
  assert.equal(JSON.parse(storage.getItem(LS.STATE_KEY)).schema, LS.STATE_SCHEMA);
  assert.equal(JSON.parse(storage.getItem(LS.STATE_KEY)).state.revision, 1);
  const next = await mount(storage);
  assert.equal(next.by('localRevision').textContent, '1');
  assert.match(next.by('localMessage').textContent, /Restored local case from this browser/);
});

test('reset returns the fresh synthetic baseline and existing public and synthetic flows remain intact', async () => {
  const h = await mount();
  assert.equal(h.by('verdictTitle').textContent, 'Quote only');
  assert.equal(h.by('publicState').textContent, 'STALE CAPTURE');
  fillCase(h, ownCase());
  h.click('localEvaluate');
  assert.equal(h.by('localRevision').textContent, '1');
  h.click('localReset');
  assert.equal(h.by('localRevision').textContent, '0');
  assert.equal(h.by('localVerdictTitle').textContent, 'Quote only');
  assert.equal(h.by('localCaseName').value, 'local-example');
  assert.match(h.by('localMessage').textContent, /Reset local case to the fresh synthetic baseline/);
  h.by('runAll').click();
  assert.equal(h.by('total').textContent, '41/41');
  assert.equal(h.by('strictFalse').textContent, '0');
  h.click('publicReplay');
  await h.ctx.PublicPathLast;
  assert.equal(h.by('publicState').textContent, 'OBSERVED PATH ONLY');
  const d = JSON.parse(h.by('publicDecision').textContent);
  assert.equal(d.confirmed, false);
  assert.equal(d.reconciled, false);
});
