# Stellar Guard Suite

Three browser products with actual Stellar TESTNET wallet integration and public network reads, plus the archived RunwayGuard smart contract. The public examples work without a wallet. To use your own testnet account, connect Varial (formerly Freighter). No real funds.

## Full Orbit submission evidence (not submitted)

[RunwayGuard acceptance and contest checklist](runwayguard/CONTEST-README.md): own testnet contract and transactions, run instructions, current gaps. The ClearReceipt and SwapProof public sample receipts are third-party examples, not project-owned testnet execution evidence.

## Primary wallet-connected entrypoints

- [RunwayGuard treasury desk](runwayguard/wallet/index.html): live contract inspection, owner-bound guard deployment and six real contract actions, with optional user-initiated testnet signature and separate confirmed submission. Historical guard is inspection-only for users who do not own it. See [setup, safety and test instructions](runwayguard/wallet/README.md).
- [ClearReceipt receipt desk](clearreceipt/wallet.html): select an exact successful payment from a connected testnet account or public-address view, re-read transaction/ledger/debit/credit, and export proof; no external bank settlement claim.
- [SwapProof execution desk](swapproof/wallet.html): account-aware current Horizon path quote, unsigned classic SDEX path-payment preparation and receipt check. No signing or submission; see [wallet instructions](swapproof/WALLET-README.md).

## Legacy offline products
Open the published site when available, or clone this repository and run `python -m http.server 8000` at its root, then open http://localhost:8000/ . Each product is independently accessible from the index. Files are self-contained. Use only synthetic data; evidence examples are archived public testnet or explicitly fictional.

- **RunwayGuard**: add a bill and reserve floor, try an allocation, save and restore evidence. Historical on-chain contract source in `runwayguard/stellar-testnet/contracts/src/lib.rs`, Cargo files, scoped authorization tests, WASM and public receipts; `LIVE_RESULT.html` shows historical testnet execution. The browser tool is not a wallet signer.
- **ClearReceipt**: load the example or your own workflow test data and distinguish origin proof from separately booked receiving-side credit. Public testnet origin is historical; fictional receiving-side credit remains synthetic.
- **SwapProof Lab**: inspect your own normalized trace and the archived public Horizon path; distinguish quote, preparation, final state and independent receipt. No live swap or authenticated Soroswap integration.

## Reproduce the legacy builds and tests
Requires Node 22+ and Python 3. Build commands use no external packages. From repository root:

    cd runwayguard
    python build.py
    node --test verify.test.js local-workflow.test.js
    cd stellar-testnet
    node --test test/workflow.test.mjs
    node scripts/verify-live.mjs
    cd ../../clearreceipt
    node build.js
    node --test test.js integration-test.js integration-ui-test.js ui-dom-test.js workflow-test.js workflow-ui-test.js
    cd ../swapproof
    node build.js
    node --test test.js public-path.test.js ui-smoke.js local-workflow.test.js

On December 27, 2026, all staged builds ran locally from their clean source directories: 39 RunwayGuard local tests, 13 historical reference tests, 103 ClearReceipt tests, 91 SwapProof tests = 246 passing, none skipped. The archive verifier also passed. The original reference test paths were corrected using fileURLToPath and the platform temporary directory, fixing Windows paths with spaces without changing the tested behavior.

Rust/Soroban source and its archived WASM are provided for inspection; a fresh Rust build was not run on this Windows machine because the Rust toolchain is absent. The historical testnet transaction receipts are separate from the current browser tests. No production security audit, new wallet action, contest entry or financial results are claimed. See individual product READMEs for mechanism, source evidence, limitations and examples. Reference runner is archived evidence only; do not run against old test identities.

## Release boundary
This repository provides actual working browser tools for review and reproducible tests, not proof that all requirements of a particular hackathon have been met. A separate acceptance round must verify any required live integration and the exact contest submission criteria. No private information, keys, real wallet funds or live transaction submission is included.


### Live testnet receipt verification
Open runwayguard/stellar-testnet/verify-public.html on the site and check the two fixed public testnet Horizon receipts. This verifies exact native asset, amount, sender, destination and operation ID against historical evidence; it never signs or submits. Missing or inconsistent records fail closed. Six additional tests: node --test runwayguard/stellar-testnet/live-proof.test.js.


### Wallet verification

The 27 December wallet implementation was independently tested with actual public testnet reads, headless desktop/mobile browser smoke, mock wallet authorization/signature behavior, and real unsigned Soroban simulations. A fresh December 27 app-core run signed and submitted six actual TESTNET transactions using one isolated disposable in-memory signing adapter; the actual installed wallet extension approval UI remains unverified. [Fresh acceptance proof and live verification](https://2s6kqgzqt5-hub.github.io/stellar-guard-suite/runwayguard/stellar-testnet/verify-acceptance.html), [user guide](runwayguard/USER-GUIDE.md). Public testnet proof is not mainnet readiness. Run additional tests:

    cd runwayguard/wallet
    npm ci
    npm run build
    npm test
    cd ../../clearreceipt
    node --test wallet.test.js
    cd ../swapproof
    node wallet-sdk-test.mjs

The RunwayGuard browser bundle is committed; clone and serve from the repository root with Python as above. Testnet can reset. Third-party dependency notices do not license this project; no new project license is granted by the public repository.
