/* SwapProof Lab 0.2 local first-user case form, persistence, proof pack export/import. No network. */
(function () {
"use strict";
const LS = window.SwapProofLocalStore || globalThis.SwapProofLocalStore;
const engine = window.SwapProof;
const $ = id => document.getElementById(id);
if (!LS || !engine || !$("localEvaluate")) return;
const now = () => new Date().toISOString();
const storage = (() => {
  try { if (typeof globalThis.localStorage === "object" && globalThis.localStorage && typeof globalThis.localStorage.getItem === "function") return globalThis.localStorage; } catch (e) {}
  return LS.memoryStorage();
})();
let current = null;

const FIELDS = {
  localCaseName: "caseName",
  localNetwork: "network",
  localIntentId: "intentId",
  localRecipient: "recipient",
  localAssetIn: "assetIn",
  localAssetOut: "assetOut",
  localAmountIn: "amountIn",
  localMinOut: "minOut",
  localPlatform: "platform",
  localFeeRevision: "feeRevision",
  localEvidenceStage: "evidenceStage",
  localObservedOutput: "observedOutput"
};
function readInputs() {
  const out = { schema: LS.CASE_SCHEMA, localOnly: true, synthetic: true };
  for (const id of Object.keys(FIELDS)) {
    const el = $(id);
    out[FIELDS[id]] = el && el.value != null ? String(el.value).trim() : "";
  }
  return out;
}
function writeInputs(input) {
  for (const id of Object.keys(FIELDS)) {
    const el = $(id);
    if (el) el.value = input[FIELDS[id]] == null ? "" : String(input[FIELDS[id]]);
  }
}
function setMessage(text) { const el = $("localMessage"); if (el) el.textContent = text; }
function setError(text) { const el = $("localCaseError"); if (el) el.textContent = text; }
function renderState(state) {
  current = state;
  const d = state.lastDecision;
  const verdict = $("localVerdict");
  if (verdict) verdict.className = "verdict" + (d.reconciled ? " good" : (["BLOCKED", "FAILED", "EXPIRED", "INPUT_ERROR", "UNSIMULATED", "CONFIRMED_UNRECONCILED"].includes(d.verdict) ? " bad" : ""));
  $("localVerdictLabel").textContent = d.reconciled ? "SYNTHETIC RECONCILED (not real funds)" : d.verdict === "READY_TO_SIGN" ? "MANUAL REVIEW ONLY" : "NOT RECONCILED";
  $("localVerdictTitle").textContent = d.title;
  $("localReason").textContent = "Reason: " + d.reason;
  $("localNext").textContent = d.next;
  $("localRevision").textContent = String(state.revision);
  const timeline = $("localTimeline");
  timeline.replaceChildren();
  for (const r of d.checks) {
    const li = document.createElement("li");
    const strong = document.createElement("strong");
    strong.textContent = "t+" + r.at + " s · " + r.type + " → " + r.state;
    const span = document.createElement("span");
    span.textContent = r.detail;
    li.append(strong, span);
    timeline.append(li);
  }
  $("localEvidenceJson").textContent = JSON.stringify(LS.evidencePack(state, now()), null, 2);
  $("localStatus").textContent = "Saved locally at " + now() + " · revision " + state.revision + " · last verdict " + d.verdict + " · source synthetic local case · keys " + LS.STATE_KEY + " + .backup";
}
function recoveryText(recovery, loaded) {
  if (recovery) {
    if (recovery.kind === "backup_restore") return "Recovered the last valid local backup. The saved case, decision, revision and last verdict were repaired.";
    if (recovery.kind === "interrupted_import") return "Recovered an interrupted import. Kept the last committed local case and cleared the pending marker.";
    if (recovery.kind === "import_completed") return "Recovered a completed import. Kept the imported local case and cleared the pending marker.";
    if (recovery.kind === "corrupt_reset") return "Saved state and backup were invalid. Started from the fresh synthetic baseline.";
  }
  if (loaded.errors && loaded.errors.length) return "Recovered with note: " + loaded.errors.join(" ");
  return null;
}
function boot() {
  const loaded = LS.loadLocal(storage, engine, now());
  writeInputs(loaded.state.caseInput);
  renderState(loaded.state);
  setError("");
  const note = recoveryText(loaded.recovery, loaded);
  if (note) setMessage(note);
  else if (loaded.source === "main") setMessage("Restored local case from this browser. Inputs, decision, revision and last verdict survived reload.");
  else setMessage("Started a fresh synthetic local case baseline and saved it in this browser.");
}
function evaluate() {
  const result = LS.evaluateLocal(storage, readInputs(), engine, now());
  if (!result.ok) {
    setError("Case refused: " + result.errors.join(" ") + " Saved case, revision and last verdict are unchanged.");
    setMessage("Evaluation refused. Inputs, stored case, revision and last verdict did not change.");
    return false;
  }
  setError("");
  writeInputs(result.state.caseInput);
  renderState(result.state);
  setMessage("Evaluated local synthetic case. Verdict " + result.decision.verdict + "; revision " + result.state.revision + " saved locally.");
  return true;
}
function reset() {
  const state = LS.resetLocal(storage, engine, now());
  writeInputs(state.caseInput);
  renderState(state);
  setError("");
  setMessage("Reset local case to the fresh synthetic baseline. Revision 0 is saved locally.");
  return true;
}
function exportText() {
  return JSON.stringify(LS.evidencePack(current, now()), null, 2);
}
function exportPack() {
  const text = exportText();
  const pack = JSON.parse(text);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "swapproof-local-proof-pack.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
  setMessage("Exported local proof pack. Schema " + pack.schema + "; revision " + pack.revision + "; export hash " + pack.hashes.exportSha256 + ".");
  return text;
}
function importText(text, sourceLabel) {
  const at = now();
  const parsed = LS.parseImport(text, engine, at);
  if (!parsed.ok) {
    setMessage("Import refused: " + parsed.error + " Saved local case, decision and revision are unchanged.");
    return false;
  }
  const committed = LS.commitImport(storage, parsed, engine, at);
  if (!committed.ok) {
    setMessage("Import failed: " + committed.error + " Saved local case, decision and revision are unchanged.");
    return false;
  }
  current = committed.state;
  writeInputs(current.caseInput);
  renderState(current);
  setError("");
  setMessage("Imported validated local proof pack" + (sourceLabel ? " from " + sourceLabel : "") + ". Inputs, checks, verdict, revision and hashes restored. Export hash " + parsed.pack.hashes.exportSha256 + ".");
  return true;
}
$("localEvaluate").addEventListener("click", evaluate);
$("localReset").addEventListener("click", reset);
$("localExport").addEventListener("click", exportPack);
$("localImportPaste").addEventListener("click", () => importText((($("localImportText") || {}).value || ""), "pasted text"));
$("localImportFile").addEventListener("change", event => {
  const files = event && event.target && event.target.files;
  const file = files && files[0];
  if (!file) return;
  try {
    const reader = new FileReader();
    reader.onload = () => importText(String(reader.result == null ? "" : reader.result), file.name || "selected file");
    reader.readAsText(file);
  } catch (e) { setMessage("Import refused: could not read the selected file. Saved local case, decision and revision are unchanged."); }
});
globalThis.SwapProofLocalPage = {
  getState: () => JSON.parse(JSON.stringify(current)),
  getLastDecision: () => JSON.parse(JSON.stringify(current.lastDecision)),
  getRecovery: () => JSON.parse(JSON.stringify(current.recoveries || [])),
  exportText,
  exportPack,
  importText,
  evaluate: () => evaluate(),
  reset: () => reset()
};
boot();
})();
