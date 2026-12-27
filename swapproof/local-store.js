/* SwapProof Lab 0.2 local product: cases, persistence, proof pack export/import. No network. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SwapProofLocalStore = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const CASE_SCHEMA = 'swapproof.case.v1';
  const STATE_SCHEMA = 'swapproof.local.state.v1';
  const DECISION_SCHEMA = 'swapproof.local.decision.v1';
  const EVIDENCE_SCHEMA = 'swapproof.local.evidence.v1';
  const PENDING_SCHEMA = 'swapproof.local.pending.v1';
  const STATE_KEY = 'swapproof.local.state.v1';
  const BACKUP_KEY = STATE_KEY + '.backup';
  const PENDING_KEY = 'swapproof.local.pending.v1';
  const PRODUCT = 'SwapProof Lab 0.2 local workflow';
  const RULE = 'Local synthetic normalized-trace consistency check. RECONCILED requires a matching positive receipt with exact intent, assets, recipient, amount and minimum. This is not an on-chain audit, signature check, wallet action or swap.';
  const LIMIT = { text: 1000000, recoveries: 20 };
  const clone = x => JSON.parse(JSON.stringify(x));
  const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const isHex64 = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
  const isTime = x => typeof x === 'string' && x.length > 0 && x.length <= 40 && !Number.isNaN(Date.parse(x));
  const isText = (x, max) => typeof x === 'string' && x.length > 0 && x.length <= max && x.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(x);
  const isId = x => typeof x === 'string' && /^[a-zA-Z0-9_.:-]{1,100}$/.test(x);
  const isInt = x => typeof x === 'string' && /^(0|[1-9][0-9]{0,78})$/.test(x);
  const isPos = x => isInt(x) && BigInt(x) > 0n;
  const keysExact = (obj, keys) => isObj(obj) && Object.keys(obj).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(obj, k));
  const STAGES = ['quote-only', 'build-ready', 'signed-only', 'confirmed-output'];
  const NETWORKS = ['testnet', 'mainnet'];
  const PLATFORMS = ['aggregator', 'router', 'sdex'];
  const CASE_KEYS = ['schema', 'localOnly', 'synthetic', 'caseName', 'network', 'intentId', 'recipient', 'assetIn', 'assetOut', 'amountIn', 'minOut', 'platform', 'feeRevision', 'evidenceStage', 'observedOutput'];
  const STATE_KEYS = ['caseInput', 'trace', 'revision', 'lastDecision', 'recoveries'];
  const DECISION_KEYS = ['schema', 'product', 'synthetic', 'caseName', 'verdict', 'title', 'reconciled', 'reason', 'next', 'checks', 'calculation', 'inputs', 'revision', 'stateKey', 'timestamp'];
  const PACK_KEYS = ['schema', 'product', 'exportedAt', 'localOnly', 'readOnly', 'synthetic', 'rule', 'inputs', 'trace', 'decision', 'verdict', 'reason', 'timestamp', 'revision', 'hashes'];
  const HASH_KEYS = ['inputsSha256', 'traceSha256', 'decisionSha256', 'exportSha256'];
  const RECOVERY_KINDS = ['backup_restore', 'interrupted_import', 'import_completed', 'corrupt_reset'];

  function stableStringify(value) {
    if (value === null) return 'null';
    const t = typeof value;
    if (t === 'string' || t === 'boolean') return JSON.stringify(value);
    if (t === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
    if (t !== 'object') return 'null';
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
  }
  function utf8(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.codePointAt(i);
      if (c > 0xffff) i++;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  function sha256Hex(str) {
    const bytes = utf8(String(str));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (Math.floor(bitLen / Math.pow(2, i * 8)) & 0xff));
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const w = new Array(64);
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = ((bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3]) >>> 0;
      for (let i = 16; i < 64; i++) {
        const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
        const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        const ch = ((e & f) ^ (~e & g)) >>> 0;
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H = [(H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0, (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0];
    }
    return H.map(x => x.toString(16).padStart(8, '0')).join('');
  }
  function memoryStorage(seed) {
    const map = new Map(Object.entries(seed || {}));
    return { getItem: k => map.has(k) ? map.get(k) : null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k), dump: () => Object.fromEntries(map) };
  }

  function defaultCase() {
    return {
      schema: CASE_SCHEMA, localOnly: true, synthetic: true,
      caseName: 'local-example', network: 'testnet', intentId: 'local-case-01', recipient: 'local-recipient',
      assetIn: 'local-XLM', assetOut: 'local-USDC', amountIn: '100000000', minOut: '5000000',
      platform: 'aggregator', feeRevision: 'fee-local-v1', evidenceStage: 'quote-only', observedOutput: ''
    };
  }
  function validateCase(obj) {
    const errors = [];
    if (!keysExact(obj, CASE_KEYS)) return { ok: false, errors: ['Case inputs have missing or unknown fields.'] };
    if (obj.schema !== CASE_SCHEMA || obj.localOnly !== true || obj.synthetic !== true) errors.push('Case must be schema swapproof.case.v1 with localOnly and synthetic true.');
    if (!isText(obj.caseName, 100)) errors.push('Case name must be 1-100 visible characters.');
    if (!NETWORKS.includes(obj.network)) errors.push('Network must be testnet or mainnet.');
    if (!isId(obj.intentId)) errors.push('Intent ID must be 1-100 letters, numbers, underscore, dot, colon or dash.');
    if (!isId(obj.recipient)) errors.push('Recipient alias must be 1-100 letters, numbers, underscore, dot, colon or dash.');
    if (!isId(obj.assetIn) || !isId(obj.assetOut) || obj.assetIn === obj.assetOut) errors.push('Asset in and asset out must be distinct valid aliases.');
    if (!isPos(obj.amountIn)) errors.push('Amount in must be a positive integer string in smallest units.');
    if (!isPos(obj.minOut)) errors.push('Minimum output must be a positive integer string in smallest units.');
    if (!PLATFORMS.includes(obj.platform)) errors.push('Platform must be aggregator, router or sdex.');
    if (!isId(obj.feeRevision)) errors.push('Fee revision must be a valid alias.');
    if (!STAGES.includes(obj.evidenceStage)) errors.push('Evidence stage must be quote-only, build-ready, signed-only or confirmed-output.');
    if (typeof obj.observedOutput !== 'string') errors.push('Observed output must be a string.');
    else if (obj.evidenceStage === 'confirmed-output' && !isPos(obj.observedOutput)) errors.push('Confirmed output stage requires a positive integer-string observed output.');
    else if (obj.observedOutput !== '' && !isPos(obj.observedOutput)) errors.push('Observed output must be blank or a positive integer string.');
    return errors.length ? { ok: false, errors } : { ok: true, value: clone(obj) };
  }
  function buildTrace(input) {
    const c = clone(input);
    const events = [];
    events.push({ type: 'quote', at: 10, network: c.network, intentId: c.intentId, quoteId: 'local-quote-1', platform: c.platform, amountIn: c.amountIn, minOut: c.minOut, feeRevision: c.feeRevision, assetIn: c.assetIn, assetOut: c.assetOut });
    if (c.evidenceStage !== 'quote-only') {
      events.push({ type: 'build', at: 12, network: c.network, intentId: c.intentId, quoteId: 'local-quote-1', buildId: 'local-build-1', platform: c.platform, feeRevision: c.feeRevision, validUntil: 192, prerequisites: 0, simulated: true, assetIn: c.assetIn, assetOut: c.assetOut, recipient: c.recipient, amountIn: c.amountIn, minOut: c.minOut });
    }
    if (c.evidenceStage === 'signed-only' || c.evidenceStage === 'confirmed-output') {
      const txHash = sha256Hex('swapproof.local.synthetic|' + [c.network, c.intentId, c.caseName, c.amountIn, c.minOut, c.observedOutput].join('|'));
      events.push({ type: 'signed', at: 14, network: c.network, intentId: c.intentId, buildId: 'local-build-1', txHash });
      if (c.evidenceStage === 'confirmed-output') {
        events.push({ type: 'rpc_pending', at: 16, network: c.network, intentId: c.intentId, buildId: 'local-build-1', txHash, submittedAt: 16 });
        events.push({ type: 'rpc_result', at: 18, network: c.network, intentId: c.intentId, buildId: 'local-build-1', txHash, submittedAt: 16, status: 'SUCCESS', ledger: 100, result: { type: 'swap', amountIn: c.amountIn, amountOut: c.observedOutput, assetIn: c.assetIn, asset: c.assetOut, recipient: c.recipient } });
      }
    }
    return { schema: 'swapproof.trace.v1', intent: { intentId: c.intentId, network: c.network, recipient: c.recipient, assetIn: c.assetIn, assetOut: c.assetOut, amountIn: c.amountIn, minOut: c.minOut }, events };
  }
  function stateKeyOf(caseInput, trace) {
    return sha256Hex(stableStringify({ inputs: caseInput, trace }));
  }
  function makeDecision(caseInput, trace, result, revision, timestamp) {
    const checks = (result.records || []).map(r => ({ index: r.index, type: r.type, at: r.at, state: r.state, detail: r.detail }));
    return {
      schema: DECISION_SCHEMA, product: PRODUCT, synthetic: true, caseName: caseInput.caseName,
      verdict: result.phase, title: result.title, reconciled: result.reconciled,
      reason: (result.reasons || []).join(' '), next: result.next, checks,
      calculation: { rule: RULE, events: trace.events.length, lastState: result.phase, reconciled: result.reconciled },
      inputs: clone(caseInput), revision, stateKey: stateKeyOf(caseInput, trace), timestamp
    };
  }
  function buildState(caseInput, engine, revision, timestamp, recoveries) {
    const v = validateCase(caseInput);
    if (!v.ok) return v;
    if (!Number.isSafeInteger(revision) || revision < 0) return { ok: false, errors: ['Revision must be a non-negative integer.'] };
    if (!isTime(timestamp)) return { ok: false, errors: ['Timestamp must be an ISO time.'] };
    const trace = buildTrace(v.value);
    const result = engine.judge(trace);
    if (!result || !Array.isArray(result.records) || result.phase === 'BLOCKED' || result.phase === 'INPUT_ERROR') return { ok: false, errors: ['Local case was refused: ' + (result && result.reasons ? result.reasons.join(' ') : 'generated trace was rejected.')] };
    const rec = Array.isArray(recoveries) ? clone(recoveries) : [];
    const state = { caseInput: v.value, trace, revision, lastDecision: makeDecision(v.value, trace, result, revision, timestamp), recoveries: rec };
    return { ok: true, state };
  }
  function validateRecoveries(list) {
    const errors = [];
    if (!Array.isArray(list) || list.length > LIMIT.recoveries) return { ok: false, errors: ['Recovery log must be an array with at most 20 items.'] };
    for (const r of list) {
      if (!keysExact(r, ['kind', 'at', 'detail']) || !RECOVERY_KINDS.includes(r.kind) || !isTime(r.at) || !isText(r.detail, 500)) errors.push('Recovery log contains an invalid item.');
    }
    return errors.length ? { ok: false, errors } : { ok: true };
  }
  function validateState(state, engine) {
    if (!keysExact(state, STATE_KEYS)) return { ok: false, errors: ['Saved state has missing or unknown fields.'] };
    const v = validateCase(state.caseInput);
    if (!v.ok) return v;
    const trace = buildTrace(v.value);
    if (stableStringify(trace) !== stableStringify(state.trace)) return { ok: false, errors: ['Saved trace does not match the saved case inputs.'] };
    if (!Number.isSafeInteger(state.revision) || state.revision < 0) return { ok: false, errors: ['Saved revision must be a non-negative integer.'] };
    const rec = validateRecoveries(state.recoveries);
    if (!rec.ok) return rec;
    const d = state.lastDecision;
    if (!keysExact(d, DECISION_KEYS)) return { ok: false, errors: ['Saved decision has missing or unknown fields.'] };
    if (!isTime(d.timestamp)) return { ok: false, errors: ['Saved decision timestamp is invalid.'] };
    const result = engine.judge(trace);
    if (!result || !Array.isArray(result.records) || result.phase === 'BLOCKED' || result.phase === 'INPUT_ERROR') return { ok: false, errors: ['Saved trace is refused by the engine.'] };
    const expected = makeDecision(v.value, trace, result, state.revision, d.timestamp);
    if (stableStringify(expected) !== stableStringify(d)) return { ok: false, errors: ['Saved decision does not match the saved inputs, trace, revision or engine result.'] };
    return { ok: true };
  }
  function buildEnvelope(state, savedAt) {
    return { schema: STATE_SCHEMA, savedAt, state: clone(state) };
  }
  function validateEnvelope(obj, engine) {
    if (!isObj(obj) || !keysExact(obj, ['schema', 'savedAt', 'state']) || obj.schema !== STATE_SCHEMA) return { ok: false, errors: ['Saved state envelope has invalid fields or schema.'] };
    if (!isTime(obj.savedAt)) return { ok: false, errors: ['Saved state timestamp is invalid.'] };
    return validateState(obj.state, engine);
  }
  function freshState(engine, now) {
    const r = buildState(defaultCase(), engine, 0, now, []);
    if (!r.ok) throw new Error('Baseline local case failed: ' + r.errors.join(' '));
    return r.state;
  }
  function readSlot(storage, key, engine) {
    let raw = null;
    try { raw = storage.getItem(key); } catch (e) { return { status: 'invalid', raw: null, errors: ['Local storage could not be read: ' + e.message] }; }
    if (raw === null || raw === undefined || raw === '') return { status: 'absent', raw: null };
    try {
      const obj = JSON.parse(raw);
      const v = validateEnvelope(obj, engine);
      return v.ok ? { status: 'valid', raw, state: obj.state } : { status: 'invalid', raw, errors: v.errors };
    } catch (e) { return { status: 'invalid', raw, errors: ['Saved local state is unreadable JSON.'] }; }
  }
  function saveEnvelope(storage, state, now, engine) {
    const previous = engine ? readSlot(storage, STATE_KEY, engine) : { status: 'absent' };
    if (previous.status === 'valid' && previous.raw) {
      try { storage.setItem(BACKUP_KEY, previous.raw); } catch (e) {}
    }
    storage.setItem(STATE_KEY, JSON.stringify(buildEnvelope(state, now)));
  }
  function appendRecovery(state, kind, now, detail) {
    const next = clone(state);
    next.recoveries = (next.recoveries || []).concat({ kind, at: now, detail }).slice(-LIMIT.recoveries);
    return next;
  }
  function stagePending(storage, expectedStateKey, revision, now) {
    if (!isHex64(expectedStateKey)) return { ok: false, error: 'Pending import needs a valid expected state key.' };
    try { storage.setItem(PENDING_KEY, JSON.stringify({ schema: PENDING_SCHEMA, expectedStateKey, revision, at: now })); return { ok: true }; }
    catch (e) { return { ok: false, error: 'Could not stage import: ' + e.message }; }
  }
  function loadLocal(storage, engine, now) {
    let pendingRaw = null;
    try { pendingRaw = storage.getItem(PENDING_KEY); } catch (e) { pendingRaw = null; }
    const main = readSlot(storage, STATE_KEY, engine);
    const backup = readSlot(storage, BACKUP_KEY, engine);
    if (pendingRaw !== null && pendingRaw !== undefined) {
      let pending = null, validPending = false;
      try { pending = JSON.parse(pendingRaw); validPending = isObj(pending) && pending.schema === PENDING_SCHEMA && isHex64(pending.expectedStateKey); } catch (e) {}
      let base = null, source = 'fresh', errors = [];
      if (main.status === 'valid') { base = main.state; source = 'main'; }
      else if (backup.status === 'valid') { base = backup.state; source = 'backup'; errors = errors.concat(main.errors || []); }
      let kind = 'interrupted_import', detail = 'Pending import was not committed. Kept the last committed local state.';
      if (validPending && main.status === 'valid' && stateKeyOf(main.state.caseInput, main.state.trace) === pending.expectedStateKey) {
        kind = 'import_completed'; detail = 'Staged import committed before interruption. Kept the imported local state.';
      }
      const baseState = base || freshState(engine, now);
      const state = appendRecovery(baseState, kind, now, detail);
      try { saveEnvelope(storage, state, now, engine); } catch (e) { errors.push('Could not repair local state after pending import: ' + e.message); }
      try { storage.removeItem(PENDING_KEY); } catch (e) {}
      return { ok: true, source, state, recovery: state.recoveries[state.recoveries.length - 1], errors };
    }
    if (main.status === 'valid') return { ok: true, source: 'main', state: main.state, recovery: null, errors: [] };
    if (main.status === 'invalid' || backup.status === 'valid') {
      if (backup.status === 'valid') {
        const state = appendRecovery(backup.state, 'backup_restore', now, 'Current saved state failed validation. Restored the last valid local backup.');
        const errors = (main.errors || []).slice();
        try { saveEnvelope(storage, state, now, engine); } catch (e) { errors.push('Could not repair saved state from backup: ' + e.message); }
        return { ok: true, source: 'backup', state, recovery: state.recoveries[state.recoveries.length - 1], errors };
      }
      if (main.status === 'invalid') {
        const state = appendRecovery(freshState(engine, now), 'corrupt_reset', now, 'Saved state and backup failed validation. Started from the fresh local baseline.');
        const errors = (main.errors || []).slice();
        try { saveEnvelope(storage, state, now, engine); } catch (e) { errors.push('Could not repair saved state: ' + e.message); }
        return { ok: true, source: 'fresh', state, recovery: state.recoveries[state.recoveries.length - 1], errors };
      }
    }
    const state = freshState(engine, now);
    const errors = [];
    try { saveEnvelope(storage, state, now, engine); } catch (e) { errors.push('Could not save the fresh local baseline: ' + e.message); }
    return { ok: true, source: 'fresh', state, recovery: null, errors };
  }
  function resetLocal(storage, engine, now) {
    try { storage.removeItem(PENDING_KEY); } catch (e) {}
    try { storage.removeItem(STATE_KEY); } catch (e) {}
    try { storage.removeItem(BACKUP_KEY); } catch (e) {}
    const state = freshState(engine, now);
    saveEnvelope(storage, state, now, engine);
    return state;
  }
  function evaluateLocal(storage, inputs, engine, now) {
    const v = validateCase(inputs);
    if (!v.ok) return { ok: false, errors: v.errors };
    const loaded = loadLocal(storage, engine, now);
    const current = loaded.state;
    const built = buildState(v.value, engine, current.revision + 1, now, current.recoveries || []);
    if (!built.ok) return built;
    try { saveEnvelope(storage, built.state, now, engine); } catch (e) { return { ok: false, errors: ['Could not save the evaluated case locally: ' + e.message], state: current }; }
    return { ok: true, state: built.state, decision: built.state.lastDecision };
  }
  function evidencePack(state, exportedAt) {
    const decision = clone(state.lastDecision);
    const inputs = clone(state.caseInput);
    const trace = clone(state.trace);
    const hashes = {
      inputsSha256: sha256Hex(stableStringify(inputs)),
      traceSha256: sha256Hex(stableStringify(trace)),
      decisionSha256: sha256Hex(stableStringify(decision)),
      exportSha256: ''
    };
    const pack = {
      schema: EVIDENCE_SCHEMA, product: PRODUCT, exportedAt, localOnly: true, readOnly: true, synthetic: true, rule: RULE,
      inputs, trace, decision, verdict: decision.verdict, reason: decision.reason, timestamp: decision.timestamp, revision: decision.revision, hashes
    };
    const unsigned = clone(pack); delete unsigned.hashes.exportSha256;
    pack.hashes.exportSha256 = sha256Hex(stableStringify(unsigned));
    return pack;
  }
  function parseImport(text, engine, now) {
    if (typeof text !== 'string' || text.length === 0 || text.length > LIMIT.text) return { ok: false, error: 'Proof pack must be a non-empty JSON text under 1 MB.' };
    let pack;
    try { pack = JSON.parse(text); } catch (e) { return { ok: false, error: 'Proof pack is not valid JSON.' }; }
    if (!keysExact(pack, PACK_KEYS)) return { ok: false, error: 'Proof pack has missing or unknown top-level fields.' };
    if (pack.schema !== EVIDENCE_SCHEMA || pack.product !== PRODUCT || pack.localOnly !== true || pack.readOnly !== true || pack.synthetic !== true || pack.rule !== RULE) return { ok: false, error: 'Proof pack schema, product, rule or local-only boundary is wrong.' };
    if (!isTime(pack.exportedAt)) return { ok: false, error: 'Proof pack export time is invalid.' };
    const v = validateCase(pack.inputs);
    if (!v.ok) return { ok: false, error: 'Proof pack inputs are invalid: ' + v.errors.join(' ') };
    const trace = buildTrace(v.value);
    if (stableStringify(trace) !== stableStringify(pack.trace)) return { ok: false, error: 'Proof pack trace does not match its inputs.' };
    if (!keysExact(pack.decision, DECISION_KEYS)) return { ok: false, error: 'Proof pack decision has missing or unknown fields.' };
    if (!Number.isSafeInteger(pack.revision) || pack.revision < 0 || !isTime(pack.timestamp)) return { ok: false, error: 'Proof pack revision or timestamp is invalid.' };
    const result = engine.judge(trace);
    if (!result || !Array.isArray(result.records) || result.phase === 'BLOCKED' || result.phase === 'INPUT_ERROR') return { ok: false, error: 'Proof pack trace is refused by the engine.' };
    const expected = makeDecision(v.value, trace, result, pack.revision, pack.timestamp);
    if (stableStringify(expected) !== stableStringify(pack.decision)) return { ok: false, error: 'Proof pack decision does not match its inputs, trace, revision or engine result.' };
    if (pack.verdict !== pack.decision.verdict || pack.reason !== pack.decision.reason || pack.timestamp !== pack.decision.timestamp || pack.revision !== pack.decision.revision) return { ok: false, error: 'Proof pack summary fields do not match its decision.' };
    if (!keysExact(pack.hashes, HASH_KEYS) || !HASH_KEYS.every(k => isHex64(pack.hashes[k]))) return { ok: false, error: 'Proof pack hashes are missing or malformed.' };
    try {
      if (sha256Hex(stableStringify(pack.inputs)) !== pack.hashes.inputsSha256) throw new Error('Proof pack inputs hash mismatch.');
      if (sha256Hex(stableStringify(pack.trace)) !== pack.hashes.traceSha256) throw new Error('Proof pack trace hash mismatch.');
      if (sha256Hex(stableStringify(pack.decision)) !== pack.hashes.decisionSha256) throw new Error('Proof pack decision hash mismatch.');
      const unsigned = clone(pack); delete unsigned.hashes.exportSha256;
      if (sha256Hex(stableStringify(unsigned)) !== pack.hashes.exportSha256) throw new Error('Proof pack export hash mismatch.');
    } catch (e) { return { ok: false, error: e.message }; }
    return { ok: true, pack, state: { caseInput: v.value, trace, revision: pack.revision, lastDecision: clone(pack.decision), recoveries: [] } };
  }
  function commitImport(storage, parsed, engine, now) {
    const expectedStateKey = stateKeyOf(parsed.state.caseInput, parsed.state.trace);
    const staged = stagePending(storage, expectedStateKey, parsed.state.revision, now);
    if (!staged.ok) return { ok: false, error: staged.error };
    try { saveEnvelope(storage, parsed.state, now, engine); }
    catch (e) { try { storage.removeItem(PENDING_KEY); } catch (x) {} return { ok: false, error: 'Could not commit import: ' + e.message }; }
    try { storage.removeItem(PENDING_KEY); } catch (e) {}
    return { ok: true, state: parsed.state };
  }
  return {
    CASE_SCHEMA, STATE_SCHEMA, DECISION_SCHEMA, EVIDENCE_SCHEMA, PENDING_SCHEMA, STATE_KEY, BACKUP_KEY, PENDING_KEY, PRODUCT, RULE, LIMIT,
    stableStringify, sha256Hex, memoryStorage, defaultCase, validateCase, buildTrace, stateKeyOf, buildState, validateState, buildEnvelope, validateEnvelope,
    freshState, loadLocal, resetLocal, evaluateLocal, evidencePack, parseImport, stagePending, commitImport, appendRecovery, saveEnvelope
  };
});
