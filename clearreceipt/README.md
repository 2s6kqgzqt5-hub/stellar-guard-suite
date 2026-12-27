# ClearReceipt — v1.2 public testnet source proof
**Creative Build Team 2 | 26 Dec 2026 | read-only integration candidate**

## Try it in 30 seconds

1. Extract the ZIP. Double-click **ClearReceipt.html** (Chrome, Edge or Firefox).
2. The top integration panel starts with a genuinely observed **public Stellar testnet transfer**. It says **AWAIT BOOKED CREDIT**.
3. Click **Add fictional booked credit**. Only the fictional example becomes **DEMO-ONLY PAID**; actual independently verified external credits remain **0**.
4. Click **Replay late duplicate**. The same origin record arrives after the simulated booking, and the reducer counts one retry without attributing a second payment. The ordinary synthetic scenario library from v1.1 remains available below.

No installation, wallet, login, credentials, live funds or internet access is required to open the HTML. Its CSP blocks network connections. The optional source links are ordinary public testnet links, and the optional verifier/collector perform only bounded public HTTPS GETs when explicitly run.

## What is new and what it means

The previous v1.1 proved a reconciliation policy only on synthetic fixtures. This version keeps that exact reducer and adds the **real source-to-reducer origin seam**. On 26 December at 06:20:19 UTC we captured four mutually consistent reads from Stellar's public testnet Horizon, and re-read them at 06:24:10 UTC. All four raw response SHA-256 hashes matched the originals, and every retained projection field matched:

- Plain distinct-account operation **27695959169351681**, transaction **37a919e219fe03ada260a13511803b23f4d137f0928b9b62fc4ac29d4748b2a4**.
- Successful transaction, closed ledger **6448468**, occurrence **2026-12-26 06:20:00 UTC**.
- **120.0000000** units of the testnet credit asset whose code is USDC, with exact issuer identity preserved in the public capture. This is not proof of real USDC, a real-money payout, an actual SDP transaction, or any particular recipient's bank booking.

The synthetic SEP-31-style obligation (€100.00, fictional external reference and alias) was authored **after observing** this public source record, solely to exercise the adapter. It is not a real payment instruction, quote, previous customer commitment, or a demonstration that a real order was correctly matched. The EUR net amount is unrelated to the 120 testnet units. The captured origin passes exact transaction/operation/account/asset-code+issuer/amount/ledger/time checks. Only the fixed bundled observation may be admitted as a demo origin, and only the visibly fictional receiving credit can close the fictional example.

An ordinary Stellar Disbursement Platform (SDP) payment credited to the intended Stellar wallet may be final on the ledger. This workbench addresses a different job: an **external beneficiary/off-chain receipt obligation**, for example SEP-31. It intentionally requires independently attributed booked receiving-side evidence rather than treating an anchor's delivery report as an independent credit record. This is not a claim that every SDP transaction requires a bank receipt.

## Reusable import or recheck

- In the top panel, expand **Review your own public testnet packet** and click **Load example JSON**, then **Validate pasted packet**. Even the exact bundled record pasted back through this path remains unauthenticated and **AWAIT AUTHENTICATED ORIGIN**. A copied JSON Boolean cannot confer trust.
- `example-review-packet.json` is the minimal integration input, schema `clearreceipt.horizon_origin_review.v1`. `expected-origin-demo.json` contains the synthetic order and exact expected transfer, without source captures.
- To re-read the exact captured fixture with built-in Python (no dependencies):
    `python verify-public-capture.py`
- To generate an importable packet against an explicitly supplied expected **public testnet** operation, there is a fixed-host, read-only helper:
    `python capture-public-testnet-review.py --expectation expected-origin-demo.json`
  Copy its JSON stdout into the offline import panel. It never fetches arbitrary URLs, reads accounts, uses credentials, posts transactions or submits a payment. It does not replace independent origin authentication or bank evidence. Use fictional aliases only, never personal bank or customer data. A sample actual repeat result is included as `rechecked-review-packet.json`.

The adapter validates decimal amounts with exact integer arithmetic (seven decimal places, signed int64 range), asset code **and** issuer, network, successful operation + transaction, unique operation ID, timestamps, declared source/destination, ledger sequence/hash, and four source records. Unsupported muxed accounts, path payments, contract invocations, self-payments, malformed or mismatched evidence are refused in this version. The source proof captures only public testnet fields; memo text, XDR, signatures, private customer data and unrelated operations are not retained. Import JSON is an untrusted review source and cannot mark a genuine payment paid. Account string shape is checked; no cryptographic address checksum or independent validator-quorum verification is claimed.

## Build and QA

Node.js 22+ is needed only for development, not the HTML.

    node build.js
    node --test test.js ui-dom-test.js integration-test.js integration-ui-test.js

**79/79 passing**: 51 prior policy/embedded UI checks + 23 new adapter checks + five new embedded HTML integration UI checks. These cover real testnet snapshot validation, amount/asset/destination/ledger/timing/malformed data, late retry, source metadata, exact decimal boundaries, refusal of self-declared trust, export boundary and actual HTML button behavior. The exact original engine and fixtures are preserved. Actual graphical browser rendering was not rerun: prior isolated headless attempt on this Dell hit the GPU sandbox, and no browser/security bypass was attempted. The real entrypoint's inline scripts were executed in the independent DOM harness; those tests do not prove screenshots or accessibility in a real browser.

- `public-testnet-capture.json`: minimal recorded public projection. Four original raw-body SHA-256 values retained, full raw response bodies intentionally not stored.
- `SOURCE-REVERIFY-RESULT.json`: actual independent repeat HTTPS response verification.
- `rechecked-review-packet.json`: generated by reusable capture CLI, verified importing remains untrusted.
- `integration-adapter.js`, `integration-ui.js`, `integration-test.js`, `integration-ui-test.js`: exact embedded adapter/UI and tests.
- `SOURCE-EVIDENCE.md`: source boundaries and prior research evidence, supplemented with v1.2 sources.
- `TEST-RESULTS.txt`, `INTEGRATION-PROOF.json`, `SHA256SUMS.txt`: actual QA and exact custody manifest.
- `V1.1-INDEPENDENT-QA.md`: historical prior offline QA, not independent v1.2 graphical QA.

## Remaining proof

A real workflow still needs authorization and authenticated independent sources: expected order-to-origin crosswalk created before payment or verified from authoritative resource, authenticated anchor/distributor records (e.g. SEP-31 resource or SDP export), an independently authenticated booked credit with stable reference, fee/FX policy and precise final net amount, tenant/event namespaces, revocation/refund treatment, durable import history and retention rules. Compare one authorized anonymized origin+receiver pair against the existing partner process, plus negative cases; do not claim real false-closure rates, time savings, paid demand, product integration to Spiko/SDP or production readiness based on this demo.

No live account, wallet, recipient outreach, payments, refunds, submission, deployment or external sharing occurred. Public TESTNET reads and synthetic simulations only.



## v1.2 integration seam hardening (working copy)

This working copy is at `v1.2-hardening/`. The original public-testnet workspace, the original browser QA copy and the review zip are preserved unchanged.

Hardened files:
- `integration-adapter.js`: strict local packet shape (rejects unknown top-level, obligation and expected-origin fields), no whitespace-only/control strings, strict replay controls, and an explicit single-obligation invariant for the fictional credit.
- `integration-ui.js`: guards null/error results, blocks trust-asserting import results, enforces and displays the one-booked-credit-one-obligation rule, and adds the rule and closed-obligation list to the exported review JSON.
- `capture-public-testnet-review.py`: validates all expectation fields, accounts, asset identity, amounts, timestamps and extra fields before any network read; verifies the fetched source against the expectation before printing a packet.
- `verify-public-capture.py`: pins the recorded capture JSON hash, validates response metadata, requires all four fresh raw response hashes to match the recorded originals, and fails closed on any mismatch.
- `build.js`: pins unchanged `engine.js`, `fixtures.js` and `public-testnet-capture.json`, rejects unsafe/invalid source text, missing offline CSP, external script tags and network APIs, and prints the built HTML SHA-256.

Local decision record demo (deterministic, local only):
- Fixture: `local-decision-demo.fixture.json` (one expected order, one capture-origin packet reference, one fictional booking, one late duplicate).
- Builder: `node local-decision-record.js` writes `local-decision-record.json`.
- Rule recorded: **one booked credit closes exactly one obligation**.
- Result: one order `DEMO-SEP31-001` closes as simulated `PAID`; one origin proof; one fictional booking; one late duplicate gives `duplicateCount` 1 (one retry); `realPaidCount` 0 and `actualExternalCreditVerified` false.
- Deterministic test: in `integration-test.js` (rebuilds the record from the local JSON fixture twice and compares it with the committed `local-decision-record.json`).

Hardened QA results:
- `node build.js` -> `ClearReceipt.html` 64,963 bytes, SHA-256 `09e42308c1498f2fa38885c78a8f9012bcd4a36a02d91c16807837d156ba6549`.
- `node --test test.js ui-dom-test.js integration-test.js integration-ui-test.js` -> 83/83 pass, 0 fail (all 79 original checks plus 4 new checks). Output: `TEST-OUTPUT-HARDENING.txt`.
- `python verify-public-capture.py` -> `EXACT_PUBLIC_TESTNET_PROJECTION_MATCH`, all four raw response hashes match the recorded capture. Output: `VERIFY-PUBLIC-CAPTURE-RESULT.json`.
- `node browser-qa.js` (adapted working-copy QA script, original QA copy untouched) -> PASS 16/16 in Chrome 159.0.8154.113 at desktop 1440x900 and mobile 390x844. Output: `BROWSER-QA-RESULT.json`, screenshots alongside.

Boundary: local fictional simulation and archived public TESTNET observation only. No real USDC, SDP or SEP-31 settlement, no wallet, signing, submission or new chain call. No package was sent or shared.

## v1.2 local persistent read-only workflow (fifth round)

Entrypoint: **`ClearReceipt.html`** in this folder. Open it directly in Chrome, Edge or Firefox as a local file. No server, build, install, account, wallet, login or network is needed.

First use (local workflow panel at the top):
1. Click **Run synthetic local demo**. This loads the clearly marked synthetic fixture `fixtures/local-demo-synthetic.json`: one fictional order, one origin record and one fictional booked credit. The order closes as local simulated `PAID`; **Real verified credits stays 0**. The panel message states the demo is synthetic.
2. Optional real-input path: choose **Data class for CSV or unmarked import** (`Synthetic demo` or `Authorized / redacted buyer record`), choose a local `.json` or `.csv` file under **Import local JSON or CSV file**, or paste JSON/CSV under **Or paste local JSON / CSV text** and click **Import pasted JSON/CSV**. Nothing is uploaded; the file is read in the browser. Schema is documented in `LOCAL-WORKFLOW-SCHEMA.md` and the fixtures are in `fixtures/` (`local-orders-synthetic.json`, `local-orders-synthetic.csv`).
3. Check the order cards, **Closed obligations** list, import history and recovery log. Click **Add late duplicate** to send one late duplicate retry: duplicate retries becomes 1, closed obligations stay unchanged, no second settlement is created. Click **Replay last import**: the replay is idempotent and state stays unchanged.
4. Reload the page or close and reopen the browser with the same profile. The panel restores the saved state from this browser's `localStorage` key `clearreceipt.local.workflow.v1` and reconciles it on load. A corrupt main state restores the last valid local backup. An interrupted staged import recovers to the last committed state and logs `interrupted_import`.
5. Click **Export evidence JSON** to download `clearreceipt-local-evidence.json`. It contains `inputs`, `decisions`, `reasons`, `timestamps`, `hashes` (`inputsSha256`, `decisionsSha256`, `stateSha256`, `exportSha256`) and the `closedObligations` list. The local demo shows `realPaidCount: 0` and `actualExternalCreditVerified: false`.
6. Click **Clear local state** to remove the saved local state and start fresh.

Local persistence: the workflow stores its state in the browser's `localStorage` key `clearreceipt.local.workflow.v1` plus `.backup`. It survives page reload and browser restart. There is no server and no external service. If browser storage is unavailable, the panel says state is memory-only and the evidence export is still available.

Local workflow checks (current working copy):
- Build: `node build.js` -> `ClearReceipt.html`, 109,724 bytes, SHA-256 `747dae40476f3a38db7751fecd468cbdf325f0612f0bf78b8d231ca86ca30b61`.
- Existing plus new Node tests: `node --test test.js ui-dom-test.js integration-test.js integration-ui-test.js workflow-test.js workflow-ui-test.js` -> **103/103 pass** (all 83 prior tests plus 11 workflow logic tests and 9 workflow DOM/UI tests). Covers JSON/CSV import, persistence, backup and corrupt-state recovery, interrupted import recovery, replay idempotency, duplicate no-second-settlement, restart consistency, evidence export fields/hashes/`realPaidCount: 0`, and the 36 adjudicated cases.
- Adjudicated cases: `node adjudicate-cases.js` -> `CASE-MATRIX.json`, **36/36 pass**, **zero false settlements**, 6 cases each for settle, refuse, hold, duplicate, replay and restart. Fixtures: `fixtures/adjudication-cases.json` (all clearly marked synthetic).
- Clean install: `node clean-install-test.js` copies the candidate source and tests to a fresh temporary folder, builds from scratch, runs 103 Node tests and all 36 adjudicated cases, then writes `CLEAN-INSTALL-PROOF.json` and removes the temporary folder.
- Real browser QA: `node browser-qa.js` -> 16/16 checks; `node workflow-browser-qa.js` -> 19/19 checks in isolated headless Chrome, including real local file input, `localStorage` persistence across reload and browser process restart, replay, late duplicate, interrupted-import recovery, evidence download and no page network requests. Results: `BROWSER-QA-RESULT.json`, `WORKFLOW-BROWSER-QA.json`.

Scope boundary: real USDC, SDP and SEP-31 settlement stay out. All workflow records and credits are local synthetic data; `realPaidCount` is 0 and `actualExternalCreditVerified` is false. Unproven buyer evidence and production provider integration are not claimed here. Config, auth, routes and Qwen pinning are not touched. No package was sent or shared.


## Wallet evidence desk (live read-only testnet workflow)
Open **wallet.html** on the hosted HTTPS site (or run the repository's local HTTP server). This is distinct from the offline reconciliation lab above.

1. Select TESTNET in Varial (formerly Freighter); click Connect and explicitly approve access to the public account address. The app uses the official @stellar/varial-sdk 7.0.0 UMD script from the documented CDN with pinned SHA-384 integrity, and, after the explicit local access request, verifies the exact testnet network passphrase and active account before any Horizon lookup and after network reads. No seed, sign or submit method is called. Real extension authorization has not been exercised on an existing user's wallet.
2. Without an extension, use the public-address reader or the explicitly labelled real public testnet example. Both read up to 25 recent Horizon payment records, excluding unsupported/ambiguous types and duplicate operation IDs. This is not a complete history.
3. Click one exact payment. Verify ledger evidence re-fetches the operation, successful transaction, its closed ledger, and distinct matching debit/credit effects. Amount, exact asset code and issuer (or native XLM), source, recipient, timestamps, transaction and operation IDs must agree. Wrong or missing evidence never produces a verified receipt.
4. Download JSON of the verified observed receipt. The recipient's Stellar testnet wallet credit is distinct from external booked credit (always false here). The page cannot establish actual invoice ownership or close a bank/anchor payout. Testnet assets are not real funds.

Browser QA (27 Dec 2026, Chrome 159 headless separate test profile, local HTTP): actual pinned SDK loaded, no-extension click displayed a clear error, sample returned 14 Horizon records / eight supported plain payments, selected operation 27695959169351681 verified a 120 test-USDC credit and debit at ledger 6448468, export button enabled, 390px mobile no horizontal overflow. The same live five-read workflow passed independently in Node. These are live public testnet source observations, not a new transfer; the wallet extension connection control is tested with mocks only. No user wallet was accessed or created.

Run new deterministic tests: node --test wallet.test.js (22 tests). Source links: https://github.com/stellar/freighter-developer-docs/blob/main/extension/installation.md and https://github.com/stellar/freighter-developer-docs/blob/main/extension/connecting.md and https://github.com/stellar/freighter-developer-docs/blob/main/extension/reading-data.md; https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/accounts and https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-an-operations-effects.
