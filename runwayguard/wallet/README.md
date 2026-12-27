# RunwayGuard — Testnet Treasury
This is the wallet-enabled RunwayGuard application. It is a research/testnet prototype, not a production wallet or audited custody product. It talks only to published Stellar testnet endpoints.

## Test the actual app
Open `runwayguard/wallet/index.html` through the published site or any local HTTP server serving the repository root. No build is needed to use the committed browser bundle.

1. **Load public guard:** inspect its real testnet state, exact owner, three paid bills, cash, reserve and raw share count. The public guard is an independent historical test account, not your wallet. Its owner actions are locked out unless the connected account actually owns that guard.
2. Install the official Varial (formerly Freighter) desktop browser extension if needed, switch it to **TESTNET**, and connect your funded testnet account. The app requests only the public account address before any signing.
3. **Review guard deployment:** the wizard uses a live RPC preflight with on-chain pinned WASM and fixed XLM DeFindex vault with constructor arguments you review. An unsigned envelope and predicted contract address are shown only after successful RPC simulation and exact authorization checks.
4. Optional: inspect the unsigned envelope, request a signature in Varial, then separately check the confirmation box and submit the exact signed transaction to the fixed testnet RPC. There is no automatic signing, submission, retry, account funding or mainnet action. Alternatively download the unsigned XDR and manually use official Stellar Lab.
5. Click Verify receipt. Check the exact receipt hash; only an independent `SUCCESS` with a ledger number is called successful. A confirmed deployment prepared in this session reveals an Open confirmed deployed guard button; otherwise enter your deployed guard C-address and refresh. The funding, bill registration, vault allocation, redemption and matured payout buttons are enabled only for the verified owner. Every action rechecks the wallet, network, contract code, sequence, revision and live RPC preflight result. Preflight is the safety and fee estimation step of an actual transaction workflow, not a local simulation-only product. A prepared or signed transaction isn't a final receipt.
6. To allocate to the vault, choose a test XLM amount, minimum raw vault share units and minimum redeemable XLM value; the guard enforces reserve, overdue bill, cap and actual minimums. To redeem, specify raw vault share units and minimum cash received. This UI deliberately does not invent a share conversion estimate. The historical guard cannot allocate or redeem its current position because cash is below reserve and shares are zero.

If the guard's on-chain WASM, the pinned vault code, RPC state or wallet network changes, the app refuses rather than guessing. No keys or signed envelopes are stored. The app does not obtain testnet faucet funds itself. Use an account you own; transaction submission remains a deliberate user choice. A fresh guard deployment may be unavailable if the archived WASM expires from the testnet; no restore/auto-upload is attempted.

## Reproduce
Node 22+, npm 10+. In this directory:
```
npm ci
npm run build
npm test
npm audit --omit=dev
npm run live-smoke
npm run live-refusals
```
The last two commands are **read-only** public testnet calls, no signing or submission. The live smoke uses the already public historical test account as the source of unsigned simulations. If the RPC changes or testnet resets, it fails closed. The deterministic bundle pins Stellar SDK 17.5.0, Varial SDK 7.0.0 and esbuild 0.27.3. Runtime audit was zero known vulnerabilities on 27 December 2026 on the installed dependency graph; no security audit is claimed. See `third-party-licenses/` for upstream dependency notices and licenses. The project package is private/UNLICENSED; publication of this code does not itself grant a new source-code license.

The optional `browser-smoke.mjs` uses Playwright already installed in the development environment. Set WALLET_PLAYWRIGHT_PATH to the local Playwright module path and WALLET_CHROME_PATH to a local Chrome executable if needed. It runs the actual checked-in bundle without an extension, clicks Load public guard and Connect, verifies live data/no-extension response, checks mobile overflow, and ensures there were no submission calls. Screenshot output is local-only and not shipped.

## Verification, 27 December 2026
- Actual testnet guard state observed ledger 6474418–6474419: revision 9, cash 0.9998492 test XLM, reserve 50.0000000 test XLM, three paid bills, zero vault shares.
- Actual unsigned simulations: deploy (ledger 6474421, estimate 0.0068042 XLM), fund 10 test XLM (ledger 6474421, estimate 0.0033264), register #42 for 12.5 test XLM (ledger 6474425, estimate 0.0013330). They were **never signed or submitted**.
- Direct unsigned contract simulations on the archived state correctly refused reserve violation (allocate Error #5) and unavailable shares (redeem Error #7) at ledger 6474463. UI additionally checks these conditions locally before creating an envelope.
- Unit tests exercise mock wallet responses, altered hash/source, wrong-network barriers, exact signature validation using an ephemeral offline test keypair, testnet-only mock submission, no duplicate attempt and exact receipt verification. Real extension approval and newly submitted browser transactions were not independently tested, because they require a real testnet wallet owner's action. This is not an end-to-end real signing receipt.

Official sources:
- https://docs.varialwallet.com/extension-varial-sdk/connecting.md
- https://developers.stellar.org/docs/build/guides/freighter/integrate-freighter-react
- https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/simulateTransaction

The workspace uses a four-step action rail: review (required live RPC preflight), sign with Varial, separately authorize sending to Stellar testnet, then verify the exact ledger receipt. Sign and Send remain disabled until their preceding checks pass. Historical evidence is explicitly separate from new user-authorized transactions.
