# RunwayGuard — reserve-aware treasury on Stellar

## The problem
A treasury should not invest cash earmarked for near-term obligations. RunwayGuard is intended for treasury operators and agents that want to allocate idle testnet XLM to a yield vault while maintaining a cash reserve for registered bills. Its Soroban guard computes reserve needs on-chain, binds each action to a revision and deadline, and validates the intended vault, minimum redemption value and share amount. It stops a stale or underfunded action rather than trusting a front-end balance.

## Run the actual app
**Live Stellar TESTNET application:** https://2s6kqgzqt5-hub.github.io/stellar-guard-suite/runwayguard/wallet/index.html

1. Open the site in a desktop browser. Choose the public guard first to inspect the historical account state. This is a genuine testnet contract, not an account controlled by each visitor.
2. For your own guard, install the official Varial (formerly Freighter) extension, select **Stellar TESTNET**, and connect your own funded testnet account. Use test assets only. Never send a secret key to this app.
3. Prepare deployment, review its predicted contract ID and fee, then authorize the transaction in your wallet; a separate confirmation sends the exact signed envelope to the testnet RPC. A preview alone is not a transaction.
4. Check the transaction hash and final ledger. Load the deployed guard address. The owner can then fund it, register a bill, allocate eligible excess cash to the DeFindex XLM vault, redeem or pay a recorded matured bill. Each action includes preflight and separate review/sign/submit/receipt steps.
5. Verify the reserve behavior: a reduction in available cash below reserve blocks allocation, and a payout cannot succeed without enough liquid cash. The contract already demonstrated these conditions on testnet in its own December 22 run. A fresh six-transaction application-core lifecycle was successfully executed on December 27 and independently verified on Stellar testnet through a disposable in-memory signing adapter; the installed Varial extension approval UI remains separately unverified.

## Reproduce
Clone this repository and run `python -m http.server 8000` at its root. Open `http://localhost:8000/runwayguard/wallet/index.html`. No server account, API key, private backend or paid plan is required. A committed browser bundle is included. To reproduce the bundle and tests:
```
cd runwayguard/wallet
npm ci
npm run build
npm test
npm run live-smoke
npm run live-refusals
cd ../stellar-testnet
node --test test/workflow.test.mjs
node scripts/verify-live.mjs
cd contracts
cargo test --locked
```
The live smoke scripts are unsigned, read-only network checks. See [wallet guide](wallet/README.md) and [source contract](stellar-testnet/contracts/src/lib.rs). Node 22+ / npm, Python, and Rust are required for the corresponding build/test commands. No environment files or secrets are required. The network is fixed to TESTNET; no mainnet transaction is supported.

## Project-owned on-chain evidence
Independent prior execution performed during the official competition submission window, December 22, 2026. Contract `CDAJNVIY4LEHUOU24VT6IAA5X2HWCTKSDVUKWX5BECBRJ7ENXEE7BFFP`; pinned DeFindex XLM vault `CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`; compiled WASM SHA-256 `4f56567fb1477ea9d3cf68793c0836170c2408b84c18cb2210784747a3453839`.

| Operation | Ledger | Exact transaction |
|---|---:|---|
| Deploy guard | 6380288 | [8b3643eb…9ac](https://stellar.expert/explorer/testnet/tx/8b3643eb36e1d4aace8c9d83b0388551707a8ff7c8b5f12695a15bc96ed2c9ac) |
| Fund 1,000 test XLM | 6380305 | [eabaabbd…bdbf](https://stellar.expert/explorer/testnet/tx/eabaabbd843f35e63b2e226e9538a1543cdcdd6c6234aa4616f6bdd7159b9dbf) |
| Guard deposits 5 test XLM | 6380367 | [56719a15…f9f4](https://stellar.expert/explorer/testnet/tx/56719a15ec6cf7445ca437b9ccbc8ed2146e0e229dfc52d95f7714a856c1f9f4) |
| Redeem all guard shares | 6380505 | [6feb5261…4409](https://stellar.expert/explorer/testnet/tx/6feb52619259287ab11cc75bf0e2ce4413d3c424d74fc0175c04ba34fc554409) |
| Pay 99 test XLM bill | 6380523 | [ed082934…4e22](https://stellar.expert/explorer/testnet/tx/ed082934491b014e07e85ec292b0dd177cb80969e86f5d47ff549e76d7904e22) |

The archived run registered three bills and ultimately credited the disposable payee 999 test XLM, after a guard-owned vault deposit and redemption. Read the [full historical report and more receipts](stellar-testnet/README.md), or [live re-read of two exact effects](stellar-testnet/verify-public.html). The guard is below its reserve today; the public UI therefore exposes it as inspection-only unless the connected account is its owner.

## Full Orbit readiness
[Official event](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail), [rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules), [ideas](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas), [resources](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/resources). Reviewed December 27. Submission cutoff December 29, 20:00 UTC. The event is open theme; DeFindex, Soroswap, anchors, cross-chain and other listed components are **optional**, not mandatory requirements. The actual implementation uses Soroban, official Stellar SDK/Varial, native XLM and the DeFindex XLM vault; no false claims of other protocol integrations.

| Criterion | Evidence and remaining gap |
|---|---|
| Working product (30; tie-break) | Live testnet contract and prior own transactions, browser public state and receipt verification, unsigned live preflight; six fresh app-core signed/submitted testnet transactions independently verified; actual installed Varial extension approval UI remains unverified. |
| Innovation (25) | Reserve-aware contract-owned allocation, revision and exact authorization checks, refused insufficient-reserve operations; not an automatic multi-vault yield router. |
| Market fit (25) | A concrete treasury cash-management problem; genuine paying users/customer adoption not established. |
| Code quality (20) | Public source, contract and UI tests, reproducible bundle, dependency notices and independently verified previous [CI run](https://github.com/2s6kqgzqt5-hub/stellar-guard-suite/actions/runs/52152745307). Production audit not claimed. |

Submission is not yet authorized. Entrant eligibility, rights to all project-owned code and the project's own open-source license must be confirmed by the rights holders. Public visibility is not itself a license. No third-party example transactions from the other two workbenches may be represented as RunwayGuard/project-owned execution. No fabricated proof, borrowing another project's transaction, or claiming testnet as real user revenue. Fresh project-owned acceptance test: [live six-transaction verification](https://2s6kqgzqt5-hub.github.io/stellar-guard-suite/runwayguard/stellar-testnet/verify-acceptance.html), [public receipt](stellar-testnet/evidence/2026-12-27-wallet-acceptance.json), [full step-by-step user guide](USER-GUIDE.md). No contest-entry agreement or submission is executed by this README.
