/* RunwayGuard v2 local persistence, evidence export and transactional import. No network. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunwayLocalStore = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const STATE_SCHEMA = 'runwayguard.local.state.v1';
  const EVIDENCE_SCHEMA = 'runwayguard.local.evidence.v1';
  const PENDING_SCHEMA = 'runwayguard.local.pending.v1';
  const DECISION_SCHEMA = 'runwayguard.local.decision.v1';
  const STATE_KEY = 'runwayguard.local.state.v1';
  const BACKUP_KEY = STATE_KEY + '.backup';
  const PENDING_KEY = 'runwayguard.local.pending.v1';
  const RULE = 'Deployable surplus = liquid cash - unpaid bills - reserve floor. Refused allocations never change the ledger. A new bill invalidates an old plan.';
  const LIMITS = { text: 1000000, bills: 200, payments: 1000, redemptions: 500, events: 20, recoveries: 20 };
  const clone = x => JSON.parse(JSON.stringify(x));
  const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const isStr = (x, max) => typeof x === 'string' && x.length > 0 && x.length <= max && x.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(x);
  const isTime = x => typeof x === 'string' && x.length > 0 && x.length <= 40 && !Number.isNaN(Date.parse(x));
  const isHex64 = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
  const keysExact = (obj, allowed, required) => {
    if (!isObj(obj)) return false;
    const keys = Object.keys(obj);
    if (keys.some(k => !allowed.includes(k))) return false;
    return (required || allowed).every(k => Object.prototype.hasOwnProperty.call(obj, k));
  };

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

  const U = 10000000n;
  function disp(x) { const neg = x < 0n; x = neg ? -x : x; const a = x / U, b = String(x % U).padStart(7, '0').replace(/0+$/, ''); return (neg ? '-' : '') + a.toString() + (b ? '.' + b : ''); }
  function encodeState(state) {
    return {
      revision: Number(state.revision),
      cash: disp(state.cash),
      commitments: (state.commitments || []).map(c => ({ id: c.id, label: c.label, due: c.due, left: disp(c.left) })),
      pendingIncome: disp(state.pendingIncome),
      vault: disp(state.vault),
      reserve: disp(state.reserve === undefined || state.reserve === null ? 0n : state.reserve),
      vaultShares: state.vaultShares === null || state.vaultShares === undefined ? null : String(state.vaultShares),
      payments: (state.payments || []).map(String),
      redemptionIds: (state.redemptionIds || []).map(String)
    };
  }

  function decodeState(obj, M) {
    const errors = [];
    const keys = ['revision','cash','commitments','pendingIncome','vault','reserve','vaultShares','payments','redemptionIds'];
    if (!keysExact(obj, keys, keys)) return { ok: false, errors: ['Ledger object has missing or unknown fields.'] };
    if (!Number.isSafeInteger(obj.revision) || obj.revision < 0) errors.push('Ledger revision must be a non-negative integer.');
    const money = (v, label) => {
      if (typeof v !== 'string' || v.length > 40) { errors.push(label + ' must be a decimal string.'); return null; }
      try { const n = M.amount(v); return n >= 0n ? n : (errors.push(label + ' must not be negative.'), null); }
      catch (e) { errors.push(label + ' is not a valid amount.'); return null; }
    };
    const cash = money(obj.cash, 'cash');
    const pendingIncome = money(obj.pendingIncome, 'pendingIncome');
    const vault = money(obj.vault, 'vault');
    const reserve = money(obj.reserve, 'reserve floor');
    let vaultShares = null;
    if (obj.vaultShares !== null) {
      if (typeof obj.vaultShares !== 'string' || !/^(0|[1-9][0-9]{0,30})$/.test(obj.vaultShares)) errors.push('vaultShares must be null or a non-negative integer string.');
      else vaultShares = BigInt(obj.vaultShares);
    }
    const commitments = [];
    if (!Array.isArray(obj.commitments) || obj.commitments.length > LIMITS.bills) errors.push('Bills must be an array with at most ' + LIMITS.bills + ' entries.');
    else {
      const seen = new Set();
      obj.commitments.forEach((c, i) => {
        if (!keysExact(c, ['id','label','due','left'], ['id','label','due','left'])) { errors.push('Bill ' + (i + 1) + ' has missing or unknown fields.'); return; }
        if (!isStr(c.id, 80)) errors.push('Bill ' + (i + 1) + ' has an invalid id.');
        if (!isStr(c.label, 120)) errors.push('Bill ' + (i + 1) + ' has an invalid label.');
        if (!M.validDate(c.due)) errors.push('Bill ' + (i + 1) + ' has an invalid due date.');
        if (typeof c.id === 'string' && seen.has(c.id)) errors.push('Duplicate bill id ' + c.id + '.');
        if (typeof c.id === 'string') seen.add(c.id);
        const left = money(c.left, 'Bill ' + (i + 1) + ' amount');
        if (c.id && c.label && M.validDate(c.due) && left !== null) commitments.push({ id: c.id, label: c.label, due: c.due, left });
      });
    }
    const idList = (arr, label, max, limit) => {
      if (!Array.isArray(arr) || arr.length > limit) { errors.push(label + ' must be an array with at most ' + limit + ' entries.'); return []; }
      const out = [], seen = new Set();
      for (const x of arr) {
        if (!isStr(x, max)) { errors.push(label + ' contains an invalid id.'); continue; }
        if (seen.has(x)) { errors.push(label + ' contains a duplicate id.'); continue; }
        seen.add(x); out.push(x);
      }
      return out;
    };
    const payments = idList(obj.payments, 'payments', 128, LIMITS.payments);
    const redemptionIds = idList(obj.redemptionIds, 'redemptionIds', 128, LIMITS.redemptions);
    if (errors.length) return { ok: false, errors };
    return { ok: true, state: { cash, commitments, pendingIncome, vault, reserve, vaultShares, revision: obj.revision, payments, redemptionIds }, errors: [] };
  }

  const CALC_KEYS = ['formula','cash','obligations','reserveFloor','deployableSurplus','proposed','afterCash','shortfall','billShortfall','reserveFloorGap','preexistingShortfall'];
  function validateDecision(d) {
    const errors = [];
    const keys = ['schema','kind','proposed','verdict','reason','detail','baseline','guard','className','inputs','calculation','revision','stateKey','timestamp'];
    if (!keysExact(d, keys, keys)) return { ok: false, errors: ['Decision evidence has missing or unknown fields.'] };
    if (d.schema !== DECISION_SCHEMA) errors.push('Decision schema is invalid.');
    for (const [k, max] of [['kind',40],['verdict',100],['reason',1200],['detail',1200],['baseline',120],['guard',120],['className',80]]) if (!isStr(d[k], max)) errors.push('Decision ' + k + ' is invalid.');
    if (typeof d.proposed !== 'string' || d.proposed.length > 80) errors.push('Decision proposed amount is invalid.');
    if (!isStr(d.stateKey, 2000)) errors.push('Decision stateKey is invalid.');
    if (!Number.isSafeInteger(d.revision) || d.revision < 0) errors.push('Decision revision is invalid.');
    if (!isTime(d.timestamp)) errors.push('Decision timestamp is invalid.');
    const inputKeys = ['cash','obligations','reserveFloor','pendingIncome','vault','vaultShares','revision','bills'];
    if (!keysExact(d.inputs, inputKeys, inputKeys)) errors.push('Decision inputs have missing or unknown fields.');
    else {
      for (const k of ['cash','obligations','reserveFloor','pendingIncome','vault','vaultShares']) if (typeof d.inputs[k] !== 'string' || d.inputs[k].length > 60) errors.push('Decision input ' + k + ' is invalid.');
      if (!Number.isSafeInteger(d.inputs.revision) || d.inputs.revision < 0) errors.push('Decision input revision is invalid.');
      if (!Array.isArray(d.inputs.bills) || d.inputs.bills.length > LIMITS.bills) errors.push('Decision input bills are invalid.');
      else for (const b of d.inputs.bills) {
        if (!keysExact(b, ['id','label','due','left'], ['id','label','due','left']) || !isStr(b.id,80) || !isStr(b.label,120) || typeof b.due !== 'string' || !isStr(b.left,60)) { errors.push('Decision input bill is invalid.'); break; }
      }
    }
    if (!keysExact(d.calculation, CALC_KEYS, CALC_KEYS)) errors.push('Decision calculation has missing or unknown fields.');
    else for (const k of CALC_KEYS) if (typeof d.calculation[k] !== 'string' || d.calculation[k].length > 300) errors.push('Decision calculation ' + k + ' is invalid.');
    return errors.length ? { ok: false, errors } : { ok: true, decision: clone(d), errors: [] };
  }

  function validateEvents(events) {
    if (events === undefined) return { ok: true, events: [] };
    if (!Array.isArray(events) || events.length > LIMITS.events) return { ok: false, errors: ['Events must be an array with at most ' + LIMITS.events + ' entries.'] };
    const out = [];
    for (const e of events) {
      if (!keysExact(e, ['title','body','kind'], ['title','body','kind']) || !isStr(e.title, 160) || !isStr(e.body, 600) || !isStr(e.kind, 20)) return { ok: false, errors: ['Event entry is invalid.'] };
      out.push({ title: e.title, body: e.body, kind: e.kind });
    }
    return { ok: true, events: out };
  }
  function validateRecoveries(list) {
    if (list === undefined) return { ok: true, recoveries: [] };
    if (!Array.isArray(list) || list.length > LIMITS.recoveries) return { ok: false, errors: ['Recovery log must be an array with at most ' + LIMITS.recoveries + ' entries.'] };
    const out = [];
    for (const r of list) {
      if (!keysExact(r, ['kind','at','note'], ['kind','at','note']) || !isStr(r.kind, 40) || !isTime(r.at) || !isStr(r.note, 400)) return { ok: false, errors: ['Recovery entry is invalid.'] };
      out.push({ kind: r.kind, at: r.at, note: r.note });
    }
    return { ok: true, recoveries: out };
  }

  function validateEnvelope(env, M) {
    const errors = [];
    const keys = ['schema','savedAt','state','lastDecision','events','recoveries'];
    if (!isObj(env)) return { ok: false, errors: ['Saved envelope is not an object.'] };
    const optional = ['events','recoveries'];
    if (!keysExact(env, keys, keys.filter(k => !optional.includes(k)))) return { ok: false, errors: ['Saved envelope has missing or unknown fields.'] };
    if (env.schema !== STATE_SCHEMA) errors.push('Saved envelope schema is invalid.');
    if (!isTime(env.savedAt)) errors.push('Saved envelope timestamp is invalid.');
    const st = decodeState(env.state, M);
    if (!st.ok) errors.push(...st.errors);
    let decision = null;
    if (env.lastDecision !== null && env.lastDecision !== undefined) { const d = validateDecision(env.lastDecision); if (!d.ok) errors.push(...d.errors); else decision = d.decision; }
    else if (env.lastDecision === undefined) errors.push('Saved envelope is missing lastDecision.');
    const ev = validateEvents(env.events); if (!ev.ok) errors.push(...ev.errors);
    const rc = validateRecoveries(env.recoveries); if (!rc.ok) errors.push(...rc.errors);
    if (errors.length) return { ok: false, errors };
    return { ok: true, state: st.state, lastDecision: decision, events: ev.events, recoveries: rc.recoveries, savedAt: env.savedAt, errors: [] };
  }

  function buildStateEnvelope(state, lastDecision, events, recoveries, now) {
    return { schema: STATE_SCHEMA, savedAt: now, state: encodeState(state), lastDecision: lastDecision ? clone(lastDecision) : null, events: clone(events || []).slice(0, LIMITS.events), recoveries: clone(recoveries || []).slice(-LIMITS.recoveries) };
  }

  function buildEvidencePack(state, lastDecision, now) {
    if (!lastDecision) throw new Error('A decision is required for the evidence pack.');
    const ledger = encodeState(state);
    const decision = clone(lastDecision);
    if (decision.schema !== DECISION_SCHEMA) decision.schema = DECISION_SCHEMA;
    const ledgerSha256 = sha256Hex(stableStringify(ledger));
    const decisionSha256 = sha256Hex(stableStringify(decision));
    const body = { schema: EVIDENCE_SCHEMA, product: 'RunwayGuard v2 local decision lab', exportedAt: now, localOnly: true, readOnly: true, rule: RULE, ledger, decision, hashes: { ledgerSha256, decisionSha256 } };
    body.hashes.exportSha256 = sha256Hex(stableStringify(body));
    return body;
  }

  function parseImport(text, M) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, errors: ['Import text is empty.'] };
    if (text.length > LIMITS.text) return { ok: false, errors: ['Import file is too large.'] };
    let data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, errors: ['Import is not valid JSON.'] }; }
    const errors = [];
    const keys = ['schema','product','exportedAt','localOnly','readOnly','rule','ledger','decision','hashes'];
    if (!keysExact(data, keys, keys)) return { ok: false, errors: ['Export file has missing or unknown top-level fields.'] };
    if (data.schema !== EVIDENCE_SCHEMA) errors.push('Import schema is not ' + EVIDENCE_SCHEMA + '.');
    if (data.localOnly !== true || data.readOnly !== true) errors.push('Import is not marked localOnly and readOnly.');
    if (!isStr(data.product, 120) || !isStr(data.rule, 300)) errors.push('Import product or rule field is invalid.');
    if (!isTime(data.exportedAt)) errors.push('Export timestamp is invalid.');
    const hKeys = ['ledgerSha256','decisionSha256','exportSha256'];
    if (!keysExact(data.hashes, hKeys, hKeys) || !hKeys.every(k => isHex64(data.hashes[k]))) errors.push('Export hashes are invalid.');
    const st = decodeState(data.ledger, M); if (!st.ok) errors.push(...st.errors);
    const dec = validateDecision(data.decision); if (!dec.ok) errors.push(...dec.errors);
    if (st.ok && dec.ok) {
      if (dec.decision.revision !== st.state.revision) errors.push('Decision revision does not match ledger revision.');
      if (dec.decision.stateKey !== M.stateKey(st.state)) errors.push('Decision stateKey does not match ledger state.');
      if (dec.decision.inputs.revision !== st.state.revision) errors.push('Decision input revision does not match ledger revision.');
    }
    if (!errors.length) {
      const ledgerSha = sha256Hex(stableStringify(data.ledger));
      const decisionSha = sha256Hex(stableStringify(data.decision));
      if (ledgerSha !== data.hashes.ledgerSha256) errors.push('Ledger hash mismatch.');
      if (decisionSha !== data.hashes.decisionSha256) errors.push('Decision hash mismatch.');
      const copy = clone(data), claimed = copy.hashes.exportSha256; delete copy.hashes.exportSha256;
      if (sha256Hex(stableStringify(copy)) !== claimed) errors.push('Export hash mismatch.');
    }
    if (errors.length) return { ok: false, errors };
    return { ok: true, state: st.state, decision: dec.decision, ledger: clone(data.ledger), decisionSha256: data.hashes.decisionSha256, ledgerSha256: data.hashes.ledgerSha256, importHash: data.hashes.exportSha256, exportedAt: data.exportedAt, errors: [] };
  }

  function saveEnvelope(storage, envelope) {
    try {
      const raw = JSON.stringify(envelope), prev = storage.getItem(STATE_KEY);
      if (prev) { try { const p = JSON.parse(prev); if (isObj(p) && p.schema === STATE_SCHEMA && isObj(p.state)) storage.setItem(BACKUP_KEY, prev); } catch (e) {} }
      storage.setItem(STATE_KEY, raw);
      return { ok: true, bytes: raw.length };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  function clearLocal(storage) {
    try { storage.removeItem(STATE_KEY); storage.removeItem(BACKUP_KEY); storage.removeItem(PENDING_KEY); return { ok: true }; }
    catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  function stagePending(storage, importHash, ledgerSha256, now) {
    const pending = { schema: PENDING_SCHEMA, stagedAt: now, importHash: importHash || null, ledgerSha256: ledgerSha256 || null };
    try { storage.setItem(PENDING_KEY, JSON.stringify(pending)); return { ok: true, pending }; }
    catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  function commitImport(storage, newEnvelope, parsed, now, M) {
    if (!parsed || !parsed.ok) return { ok: false, error: 'Invalid import.' };
    const pre = validateEnvelope(newEnvelope, M);
    if (!pre.ok) return { ok: false, error: 'Import envelope is invalid: ' + pre.errors.join(' ') };
    if (sha256Hex(stableStringify(encodeState(pre.state))) !== parsed.ledgerSha256) return { ok: false, error: 'Import ledger mismatch.' };
    try {
      const staged = stagePending(storage, parsed.importHash, parsed.ledgerSha256, now);
      if (!staged.ok) return { ok: false, error: staged.error || 'Could not stage import.' };
      const saved = saveEnvelope(storage, newEnvelope);
      if (!saved.ok) { try { storage.removeItem(PENDING_KEY); } catch (e) {} return { ok: false, error: saved.error || 'Could not save import.' }; }
      storage.removeItem(PENDING_KEY);
      return { ok: true, envelope: newEnvelope };
    } catch (e) { try { storage.removeItem(PENDING_KEY); } catch (e2) {} return { ok: false, error: String(e && e.message || e) }; }
  }

  function loadLocal(storage, M, now) {
    const errors = [];
    let pending = null;
    try { const raw = storage.getItem(PENDING_KEY); if (raw) { pending = JSON.parse(raw); storage.removeItem(PENDING_KEY); } } catch (e) { errors.push('Pending import marker was unreadable; discarded.'); try { storage.removeItem(PENDING_KEY); } catch (e2) {} }
    let state = null, lastDecision = null, events = [], recoveries = [], source = 'fresh', savedAt = null, recovery = null;
    const read = key => {
      try {
        const raw = storage.getItem(key);
        if (!raw) return null;
        let env; try { env = JSON.parse(raw); } catch (e) { errors.push((key === STATE_KEY ? 'Saved local state' : 'Local backup') + ' is unreadable JSON.'); return null; }
        const v = validateEnvelope(env, M);
        if (!v.ok) { errors.push((key === STATE_KEY ? 'Saved local state' : 'Local backup') + ' failed validation: ' + v.errors.join(' ')); return null; }
        return v;
      } catch (e) { errors.push('Local storage read failed: ' + String(e && e.message || e)); return null; }
    };
    const main = read(STATE_KEY);
    if (main) { state = main.state; lastDecision = main.lastDecision; events = main.events; recoveries = main.recoveries; savedAt = main.savedAt; source = 'main'; }
    else {
      const backup = read(BACKUP_KEY);
      if (backup) { state = backup.state; lastDecision = backup.lastDecision; events = backup.events; recoveries = backup.recoveries; savedAt = backup.savedAt; source = 'backup'; recovery = { kind: 'backup_restore', at: now, note: 'Main saved state was unreadable; last valid backup restored.' }; }
    }
    if (!state) {
      state = M.initial(); lastDecision = null; events = []; recoveries = []; source = 'fresh';
      if (errors.length) { recovery = { kind: 'corrupt_state', at: now, note: 'No valid saved state; started a fresh local ledger.' }; }
    }
    if (pending) {
      let completed = false;
      if (source === 'main' && pending && typeof pending.ledgerSha256 === 'string') {
        try { completed = sha256Hex(stableStringify(encodeState(state))) === pending.ledgerSha256; } catch (e) { completed = false; }
      }
      recovery = completed ? { kind: 'import_completed', at: now, note: 'Staged import committed; imported ledger kept and pending marker cleared.' } : { kind: 'interrupted_import', at: now, note: 'Import was interrupted before commit; last committed ledger kept.' };
    }
    if (recovery) recoveries = recoveries.concat([recovery]).slice(-LIMITS.recoveries);
    return { ok: true, source, state, lastDecision, events, recoveries, savedAt, recovery, recovered: !!recovery, errors };
  }

  return { STATE_SCHEMA, EVIDENCE_SCHEMA, PENDING_SCHEMA, DECISION_SCHEMA, STATE_KEY, BACKUP_KEY, PENDING_KEY, RULE, LIMITS, stableStringify, sha256Hex, memoryStorage, encodeState, decodeState, validateDecision, validateEnvelope, buildStateEnvelope, buildEvidencePack, parseImport, saveEnvelope, clearLocal, stagePending, commitImport, loadLocal };
});
