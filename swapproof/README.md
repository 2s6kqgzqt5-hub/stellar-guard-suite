# SwapProof Lab — Creative Build Team 3

## Open a useful test in 30 seconds

1. Open **SwapProof-Lab.html** in Chrome, Edge or another modern browser. It is the single usable entrypoint and runs offline from `file://`. No setup, server, wallet, API key, sign-in, funds or internet is needed for the HTML. Source links open only when you choose them. The HTML embeds local JavaScript and a content-security policy that disables programmatic network connections. Keep it offline if using private test data. Never paste secrets, API keys, raw signed XDR, personal wallet addresses or other private information; use aliases.
2. Use the **Your local swap case** panel (clearly marked synthetic, no network). Enter your own swap or proof case and click **Evaluate local case**. The panel checks a locally generated normalized trace and shows a verdict, reason, next step, revision, check timeline and proof pack JSON.
3. Reload the page or close and reopen the browser. Case inputs, decision, revision and last verdict restore from localStorage. A backup copies the previous valid state. If the current state is corrupt, the last valid backup is restored. If an import is interrupted, the last committed state is kept and the pending marker is cleared.
4. Click **Export proof pack** to download one JSON pack with inputs, trace, checks/calculation, verdict, reason, timestamp, revision and SHA-256 hashes. Import it with **Choose proof pack file** or the paste box. Import validates schema, inputs, trace, decision, revision and all hashes before a transactional commit. A bad or tampered import leaves the saved case, decision, revision and storage unchanged.
5. **Reset local case** returns to the fresh synthetic quote-only baseline (revision 0).
6. The existing public Horizon observation and 41 synthetic acceptance cases remain separate below the local panel. Click **Run all acceptance cases** to reproduce the 41 outcomes; use the public buttons to replay or check the dated public capture.

### Local case schema: swapproof.case.v1

```json
{"schema":"swapproof.case.v1","localOnly":true,"synthetic":true,"caseName":"my-swap","network":"testnet","intentId":"my-case-01","recipient":"my-alias","assetIn":"local-XLM","assetOut":"local-USDC","amountIn":"100000000","minOut":"5000000","platform":"aggregator","feeRevision":"fee-local-v1","evidenceStage":"confirmed-output","observedOutput":"5200000"}
```

- `network`: `testnet` or `mainnet`; `platform`: `aggregator`, `router` or `sdex`.
- `intentId`, `recipient`, `assetIn`, `assetOut` and `feeRevision` are aliases: 1–100 letters, numbers, underscore, dot, colon or dash. `assetIn` and `assetOut` must differ.
- `amountIn`, `minOut` and confirmed `observedOutput` are positive integer strings in smallest units. No floats or JSON numbers.
- `evidenceStage`: `quote-only` (observed quote), `build-ready` (quote + matching simulated build), `signed-only` (quote + build + signed, not submitted), or `confirmed-output` (adds a pending receipt and a confirmed synthetic receipt with the observed output).
- Use case name example: `My hosting swap` / `testnet` / `my-swap-01` / `my-alias` / `synthetic-XLM` → `synthetic-USDC` / `250000000` / minimum `12000000` / `aggregator` / `fee-my-v2` / `confirmed-output` with observed `12500000` gives **RECONCILED** (synthetic, not real funds). Observed `11000000` gives **CONFIRMED_UNRECONCILED**. `quote-only` gives **QUOTED**, `build-ready` gives **READY_TO_SIGN**, `signed-only` gives **SIGNED**.
- The trace is generated locally from these inputs. The synthetic transaction hash in a confirmed local case is a SHA-256 of local inputs, not an on-chain transaction hash. No wallet, signing, chain call or network request is used.

### Local storage and proof pack schema: swapproof.local.evidence.v1

- Storage keys (browser profile localStorage for this file): `swapproof.local.state.v1` current state, `swapproof.local.state.v1.backup` previous valid state, `swapproof.local.pending.v1` in-flight import marker. No server is used. Clearing this file's browser data removes local state; export the proof pack to keep a backup outside the browser.
- Saved state schema `swapproof.local.state.v1` holds `caseInput`, `trace`, `revision`, `lastDecision` and `recoveries`.
- Exported pack schema `swapproof.local.evidence.v1` holds `schema, product, exportedAt, localOnly, readOnly, synthetic, rule, inputs, trace, decision, verdict, reason, timestamp, revision, hashes`. `decision` holds the verdict, title, reason, next step, `checks` timeline, `calculation`, inputs, revision, state key and timestamp. `hashes` holds `inputsSha256`, `traceSha256`, `decisionSha256` and `exportSha256`. SHA-256 checks detect inconsistent bytes; they are not a trusted signature, TLS proof or cryptographic on-chain attestation.

## New in v0.2: real, read-only public observation (separate from synthetic fixtures)

On 26 Dec 2026 at 06:21:02 UTC a public Stellar Horizon GET path request returned a direct classic path for **10.0000000 XLM to 1.1527220 USDC**. The two public root observations returned the mainnet network passphrase and surrounding ingested ledgers 66,194,920–66,194,921. The path response has no exact ledger field: the bracket is contextual, not a ledger pin. The public fee_stats response reported base fee 100 and recent p95 charged 6991 stroops; actual fee and balance/trustline/recipient checks are unknown. The demo budget of 10,000 stroops and floor of 1 USDC are local test policies, not a user order or a published fee estimate.

Soroswap's documented mainnet protocols GET request returned HTTP 401 MISSING_CREDENTIAL on the same pass. No credential was requested, created or supplied. Soroswap's quote endpoint requires bearer authentication; the Stellar path response is a different route, only classic Horizon pathfinding, not a Soroban or Soroswap quote. It is not evidence about Soroswap routing or fees. No transaction was prepared, simulated, signed, submitted, confirmed or reconciled. No wallets, balances, personal account addresses or funds were used.

Open the HTML, check the dated public observation, click **Replay at capture time**, inspect the raw and normalized results. **Check expiry now** only rechecks the saved response against your local clock; it does not refresh a quote. The local 60-second observation horizon is deliberately conservative, not a network TTL. A fresh replay can only report OBSERVED_PATH_ONLY; an aged receipt reports STALE_CAPTURE. No path or incomplete evidence is never treated as successful. The verifier checks pinned request identity, response digests, exact amount/issuer, mainnet passphrase, timestamp and contextual ledger consistency, explicit minimum and observed fee budget, and retains actual fee/execution unknown. SHA-256 checks detect inconsistent captured bytes; they are not a trusted signature, TLS proof, or cryptographic on-chain attestation. The entire HTML remains offline and the original 41 synthetic cases remain separate.

Public sources:
- [Stellar strict-send path](https://developers.stellar.org/docs/data/apis/horizon/api-reference/list-strict-send-payment-paths)
- [Stellar fee_stats](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-fee-stats)
- [Circle Stellar USDC issuer](https://www.circle.com/multi-chain-usdc/stellar)
- [Soroswap quickstart and auth](https://docs.soroswap.finance/api/quickstart)
- [Soroswap authenticated quote](https://docs.soroswap.finance/api-reference/quote/quote)

Developer only: **python capture_public_path.py --output new-capture.json** performs five fixed public HTTP GETs (no keys or wallet) and refuses to overwrite an observation. The bundled receipt is immutable evidence. The adapter's demo intent is fixed. To inspect a fresh separate receipt, adapt/import it deliberately; do not silently overwrite the embedded historical capture. **node --test test.js public-path.test.js ui-smoke.js local-workflow.test.js** exercises the original 80 tests plus the new local workflow tests. **python browser-smoke.py** uses the existing system Chrome in a new disposable headless profile, no owned browser, and requires existing websocket-client. It blocks HTTP/HTTPS in the page and verifies first-run stale state, replay, no execution, the 41-case suite, responsive widths, and zero external page requests. It is tied to the exact bundled capture and assumes the capture has aged.

This is a real public **path-observation pilot**, not a real swap, authenticated aggregator integration, contract simulation, proof of output transfer, or production deployment. The next distinct test is an approved integration with an authenticated Soroswap quote (if credentials ever become available), followed by separately verified unsigned-build and recipient/amount bindings. No action is authorized by this artifact.

## Problem this solves

A wallet or agent integration may accidentally report that an attempted trade completed when it has only received a quote, a prepared transaction, a wallet signature, an enqueued hash or an ambiguous error response. Soroswap already provides API/SDK operations for quote, build, signing through a user wallet, and sending. SwapProof Lab is **not another swap SDK, interface or API proxy**. It is a small release-acceptance harness for the integrating application's state messaging and evidence logic. It exposes misleading states and tells a tester how to handle them.

It compares a deliberately oversimplified demonstration baseline (any quote, pending hash or successful send flag = completed) with a stricter normalized-trace policy. That baseline is **NOT** a claim about Soroswap, any production wallet, or real-world defect rates. Fixtures are purposefully negative-heavy to test failure behavior, not a random production sample.

## Evidence and expected behavior

Reviewed official public documentation on 23 Dec 2026:
- https://docs.soroswap.finance/api/going-to-production — quote and build promptly; explicit network/platform; build is already prepared; retry 429/503 with backoff and avoid unchanged 400.
- https://docs.soroswap.finance/api/errors — 409 stale quote/fee, 428 CREATE_TRUSTLINE prerequisite, 429 rate limits, 503 routing failure, 400 definite rejection. A new quote and build are required after a stale or definitively rejected transaction.
- https://docs.soroswap.finance/api-reference/quote/swap — inline prerequisites can leave a Soroban swap unprepared, explicitly simulated:false; resolve prerequisites and simulate/assemble as documented.
- https://docs.soroswap.finance/api/stellar-gotchas — integer-string units, route-dependent built XDR time bounds (180s for Soroban, about an hour for SDEX), regular Soroban build already simulated by API. Do not re-simulate otherwise just because this harness requests positive normalized evidence.
- https://docs.soroswap.finance/api-reference/quote/send — a documented successful API response is network-confirmed, not merely a pending hash. Parsed result can be null; recipient/asset-level reconciliation still needs trustworthy independent data.
- https://docs.soroswap.finance/api-reference/quote/quote — platform-specific response semantics, post-fee route amount, minimum output. Do not copy raw quote and build fields into this normalized schema blindly.
- https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/sendTransaction and https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction — a queued submission differs from final SUCCESS/FAILED/NOT_FOUND. NOT_FOUND is ambiguous, particularly for bounded retained history.
- https://github.com/soroswap/sdk — official client handles HTTP API operations; this project complements it with test cases for integration behavior.

No authenticated request to Soroswap, signed transaction or live swap was executed. All original acceptance-case fixture evidence remains synthetic. The separate Exhibit added below is a genuinely observed public Horizon path response; it is not a Soroswap API quote or transaction. The documentation was checked via primary public sources. A build with a positive normalized simulation flag may be classified READY_TO_SIGN only, never as a completed swap. The **60-second quote-to-build** freshness bound and conservative SDEX bound (3600s max), receipt-required reconciliation, and exact matching policy are this prototype's own acceptance choices, not assertions of universal API TTLs or guarantees.

## Trace schema: swapproof.trace.v1

One trace = one EXACT_IN intent; this version does not support EXACT_OUT, bridge flows, multi-asset operations, fee-bump envelopes, or smart-wallet contract-specific signing. All identities are normalized aliases from your verified backend. Timestamps are **relative seconds on a single monotonic timeline**; quote/build age and time bound are checks against captured observations, not a clock/network attestation. Amounts use strings of integer smallest units (no floats, no JSON numbers). The adapter must normalize full intended debit consistently; raw aggregator route amount may exclude a partner fee. No fees are calculated by this classifier.

Root: {"schema":"swapproof.trace.v1","intent":{"intentId":"swap-demo-01","network":"testnet","recipient":"fixture-recipient","assetIn":"fixture-XLM","assetOut":"fixture-USDC","amountIn":"100000000","minOut":"5000000"},"events":[...]}

Every normalized event except clock requires the matching network and intentId. The engine enforces these on positive evidence. All recorded submission hashes must match the derived signed-envelope hash; untrusted normalized JSON is still not cryptographic evidence. Up to 100 events per trace and 300 KB custom textarea. Each event has type and at. See fixtures.js or in-app example for complete objects.

- quote: quoteId, network, intentId, assetIn, assetOut, platform aggregator/router/sdex, amountIn, minOut, feeRevision. Derive feeRevision from actually observed fee terms, not a fabricated ID. Require positive explicit amounts and floor at least the intent's.
- build: matching quoteId, buildId, network, intentId, assetIn, assetOut, recipient, platform, amountIn, minOut, feeRevision, validUntil, prerequisites integer, simulated boolean for Soroban. The integrator must decode/corroborate actual XDR to establish bindings; a build response alone is not proof. The recipient, assets and amount/floor must match the quote and intent.
- prerequisite_confirmed: network, intentId, assetOut, recipient, status SUCCESS, txHash, allPrerequisites true only after every required step actually confirmed. This local policy requires a fresh quote and build after trustline completion.
- signed: matching network, intentId, buildId, at and txHash derived independently from the signed envelope for this network. This is an observed wallet action, not a signature check. Do not sign via this lab.
- rpc_pending: matching network, intentId, buildId, txHash, submittedAt. A pending result is not success.
- send_result (normalized Soroswap /send): buildId, network, intentId, txHash, success:boolean, submittedAt, ledger, result. Actual API success is network confirmation; this lab still needs normalized evidence of the intended swap.
- rpc_result: buildId, network, intentId, txHash, submittedAt, status SUCCESS/FAILED/NOT_FOUND, ledger, result. Must match previously observed submission. For positive output reconciliation, result={type:"swap",amountIn,amountOut,assetIn,asset (output),recipient}. The fields assetIn, asset and recipient are integrator-attested from actual trusted evidence, not guaranteed raw /send response properties. The lab does not decode XDR or query the chain. It requires exact input/debit and at least both intent and quote minimums. Null or contradictory output means confirmed but unreconciled.
- error: stage quote/build/send/rpc, http, optional code and txHash. Positive send error binding also needs network, intentId and buildId. 409/428/429/503 preflight handled separately; unknown errors after send stay unknown because acceptance might have happened. Only exact normalized definitive send 400/TRANSACTION_FAILED can mark failure. Do not auto-retry sends.
- clock: at advances observed time; expiry before signing or while signed clears unsubmitted build readiness.

**Do not hand raw API key, XDR or arbitrary network response to this lab.** It checks consistency of the evidence YOU supplied. Fabricated normalized evidence could look consistent; no cryptographic verification, code audit, network trust, on-chain asset lookup, custody, routing, automated execution or production safety guarantee. Real deployment requires a trusted normalizer, explicit authorization, signed XDR/intent binding, exact receipt and amount decoding, safe retry/idempotence, authenticated current network, independent integration test, data retention and production review.

## Developer reproduction

Requires Node.js 18+ only for developer tests, not for user HTML.

- node build.js — regenerate standalone HTML from page-head.html, engine.js, fixtures.js, local-store.js, app.js, local-ui.js, public-path.js, public-path-receipt.json and public-path-ui.js. The build keeps six inline scripts.
- node --test test.js public-path.test.js ui-smoke.js local-workflow.test.js — original 80 tests plus 11 local workflow tests (first-user input, stages, reload/restart persistence, invalid case no state change, export/hashes, transactional re-import, bad/tampered import, interrupted import, commit failure, backup restore, baseline reset). 91 tests total.
- node report.js — machine-readable synthetic acceptance matrix.
- python local_workflow_browser_qa.py — isolated headless Chrome QA of the actual `SwapProof-Lab.html` at 1366x768 and 390x844. One first-user scenario enters an own synthetic swap case, reloads, restarts the browser, exports, refuses a bad import, resets, re-imports and reloads; it also checks no JS errors, no page HTTP(S) requests or page WebSocket, no horizontal overflow, and the existing public exhibit and 41-case suite. Results: LOCAL-WORKFLOW-BROWSER-QA.json; screenshots swapproof-round7-*.png.
- python clean_install_test.py — copy sources to a fresh temp folder, run `node build.js`, run all 91 tests, compare the built HTML SHA-256 with this working copy, write CLEAN-INSTALL-PROOF.json, and remove the temp folder.
- Open SwapProof-Lab.html in a browser; run all and download QA report. No npm install or network.

## What needs validation before a pilot?

A real Soroswap frontend/backend maintainer should run this matrix against their own recorded anonymized integration traces and add a normalization adapter. Confirm whether status uncertainty and missing trustline confuse actual users. A production adapter must not assert same-route recipient or amount unless independently verified. No customer demand, live integration coverage, fee accuracy or reimbursement is established by these tests.

## Files

SwapProof-Lab.html is the only file required for the novice. Source and fixtures are included to verify and extend behavior. The working copy preserves the original review artifacts and adds local-store.js, local-ui.js, local-workflow.test.js, local_workflow_browser_qa.py, clean_install_test.py, TEST-RESULTS.txt, LOCAL-WORKFLOW-BROWSER-QA.json, CLEAN-INSTALL-PROOF.json, ROUND7-PROOF.json, SHA256SUMS.txt, swapproof-local-proof-pack.json (QA export sample) and swapproof-round7-*.png. developer-test-output.txt, acceptance-report.json, browser-smoke-result.json and the original SwapProof-Lab-0.2.zip are preserved review artifacts, not new test receipts for this local layer.
