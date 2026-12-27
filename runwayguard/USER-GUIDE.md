# Use RunwayGuard — a complete step-by-step TESTNET walkthrough

**Live app:** https://2s6kqgzqt5-hub.github.io/stellar-guard-suite/runwayguard/wallet/index.html  
**Fresh project-owned execution:** [Six actual transactions and live receipt recheck](https://2s6kqgzqt5-hub.github.io/stellar-guard-suite/runwayguard/stellar-testnet/verify-acceptance.html).

RunwayGuard is a testnet treasury contract for reserving near-term bills before investing excess cash in DeFindex. This walkthrough mirrors our completed disposable-wallet integration test on December 27, 2026. We signed and sent six real Stellar TESTNET transactions with the actual application core and an in-memory test signer. The deployed browser's Varial extension permission/signature popup has not yet been independently exercised by a real extension user. Use testnet only; never use real funds, an existing mainnet account, a recovery phrase, or a private key in this app.

## A. Explore the completed run without a wallet (about 1 minute)

1. Open the live app and choose **Load latest verified testnet guard** under **Open an existing guard**. Alternatively paste guard `CDR2UC6PACS3Z3E5OVTLYUGJZTP6FKFX3JTBP4BYFU5BFLSFHBP72OWG` and click **Open & refresh live guard**.
2. The verified testnet state should show cash 1.9998520 XLM, reserve 1 XLM, zero vault shares, one paid bill and revision 5 (unless testnet resets or its state changes). It must say **Inspection only**; you do not own this test guard.
3. Open [the actual acceptance run](https://2s6kqgzqt5-hub.github.io/stellar-guard-suite/runwayguard/stellar-testnet/verify-acceptance.html), click **Re-read six actual ledger transactions**, and expect 6/6 transaction matches and a 28 XLM payout debit and credit. You can also open individual explorers.
4. No wallet connection or transaction is needed for this view.

## B. Connect a fresh testnet wallet

1. Install or open the official [Varial browser extension](https://docs.varialwallet.com/extension-varial-sdk/installation) (formerly Freighter).
2. Select **Stellar TESTNET** in the extension. Use a new test-only account you control. If it is unfunded, use the official [Stellar Laboratory testnet account funding](https://lab.stellar.org/account/fund) or official Friendbot. These are free test assets, not real XLM. The app never funds your wallet itself.
3. Open the RunwayGuard live app, click **Connect Varial wallet**, and approve access to the public account. It should display your G-address and testnet XLM balance. Wrong network, declined permission, unsupported account or unavailable RPC gets blocked. No secret keys are requested.

## C. Repeat this transaction process for every allowed action

Whenever you click a **Review** action, Stellar RPC preflight checks the transaction and returns its current fee, account, action and expected parameters. This is required Soroban preparation, not a finished transaction. Review every field. Then:

1. Click **Sign with Varial wallet** and check the TESTNET transaction in your wallet popup. Decline if the account/action/amount does not match.
2. Check **I reviewed the exact signed testnet action and want to send it**, then click **Send signed testnet transaction** once.
3. Copy or retain the transaction hash in the receipt section. Click **Verify receipt** until the testnet gives an independent **SUCCESS on ledger …**. A pending/not-found receipt is not final. Do not re-submit if status is uncertain. Wait and re-check the same hash.
4. For deployment, after success click **Open confirmed deployed guard**. For the other actions click **Open & refresh live guard** and read the actual new state. If the review expires, refresh and prepare again only if no transaction was sent.

## D. Run a complete treasury example

Values below refer to test XLM; they reproduce the scientific test scenario, not financial advice.

| Step | In the app | Inputs and expected result |
|---|---|---|
| 1 | **Create a guard → Review guard deployment** | Reserve horizon **1** hour; cash buffer **1** XLM; vault cap **10** XLM. Review/sign/send/verify, then **Open confirmed deployed guard**. Fresh owner guard, reserve 1, no cash or shares. |
| 2 | **Fund guard → Review funding** | Amount **30**. Complete transaction cycle. Refresh: cash 30 XLM, reserve 1, zero shares. |
| 3 | **Allocate excess cash → Review vault allocation** (refusal check) | Try amount **30**; min raw shares 1, minimum redeemable value 4.95. Should refuse before signature because 30 exceeds the 29 XLM above the reserve. Do not sign/send a refused review. |
| 4 | **Allocate excess cash → Review vault allocation** | Amount **5**, minimum redeemable value **4.95**, minimum raw shares **1** for this controlled test only. Our actual mint was **29,981** raw shares; share amounts are raw units and can change. A real value-protecting share minimum should reflect a current quote; don't treat the test-only floor as a real-money strategy. Complete transaction and refresh: liquid cash 25, positive shares. |
| 5 | **Record a bill → Review bill registration** | Bill ID **1**, amount **28 XLM**, recipient **your own fresh testnet G-address**, due time a minute or two **in the past** using the app's local time field, so it is matured. Complete transaction and refresh: 28 bill + 1 cash buffer = reserve 29, liquid cash 25. |
| 6 | **Pay a due bill → Review bill payment** | Existing bill ID **1**. Preflight should refuse due to insufficient liquid cash (contract error #9 in our confirmed run). No signature or send. Bill remains unpaid, shares unchanged. |
| 7 | **Recover liquidity → Review vault redemption** | Enter the displayed raw share count (our run: **29,981**). Choose a minimum amount from a fresh vault quote; our actual live quote was 4.9998520 and we used **4.9498534** as 99% floor. For the same 5-XLM test size, 4.95 is an approximate test-only floor, not a guaranteed rate. If preflight refuses, stop rather than lowering the minimum blindly. Review/sign/send/verify. Refresh: approximately 30 liquid XLM, no shares. |
| 8 | **Pay a due bill → Review bill payment** | Bill ID **1**. Complete transaction cycle. The on-chain guard pays the exact recorded recipient/amount. Refresh: the bill is paid, shares are zero and cash remains approximately 2 XLM. |

Exact results from our own run: 5 XLM deposited, 4.9998520 XLM redeemed, 28.0000000 XLM paid. The wallet's payout-only increase was 27.9961430 test XLM plus 0.0038570 transaction fee = 28.0000000. Final guard cash 1.9998520 and reserve 1. Complete source and all six transaction IDs are in [Full Orbit evidence](CONTEST-README.md).

**If any step fails:** do not use mainnet, change the contract/vault ID, paste a private key, disable security, assume a failed preflight is a completed transaction, or blindly retry sends. Check the network/account, existing guard, displayed exact state and last known hash. Testnet can reset; a missing pinned WASM or changed vault causes a safe refusal. 
