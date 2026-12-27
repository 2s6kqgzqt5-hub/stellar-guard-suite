# RunwayGuard · The bill is due.

**Private testnet-candidate release / 22 December 2026.** The same guard that reviews a dated cash reserve now has real DeFindex method calls in its compiled contract, a payout to a named payee, and an independently testable failure path. No integrated transaction from this release has been signed or submitted. Do not put real assets in this prototype.

## See the decision (no wallet, account, SDK or internet required)

Open **WALKTHROUGH.html** locally, or run **`node demo.mjs`** (Node 22+). The HTML presents the same 13 steps as the CLI. Download/extract this ZIP first. Commands from this directory:

```sh
node --test test/*.test.mjs
node demo.mjs --json
node scripts/walkthrough.mjs
```

A treasury holds 1,000 test XLM. Tomorrow's payroll is 600 and its cash buffer is 50. An allocation of 350 looks fine, until a 300 vendor obligation lands before execution. The old approval now fails without moving cash. Only 50 is surplus. The demo takes a 5 XLM pilot; it deliberately does not extrapolate yesterday's position quote to 50 or 350. When payday actually comes, a funded payroll beats a new deposit. Later the treasury has 95 in cash and owes 99. A positive vault quote is **not** permission to mark the bill paid. The local action only settles it after the exit succeeds, shares decrease and cash actually arrives. Paying the new bill still leaves a buffer shortfall; the right next decision is to hold.

## What is proven

| Layer | Evidence | What it does not prove |
|---|---|---|
| Earlier testnet transactions, 21 Dec | `evidence/archive.json`: a guard-to-fixture transfer and a **separate** account's actual XLM DeFindex deposit and withdrawal. The unsigned inner call bytes here are extracted from the committed envelopes. | Not the new guard owning that historic position. Not a live current quote. |
| New guard candidate | `contracts/src/lib.rs`, locked dependencies, compiled WASM and receipt in `artifacts/` and `evidence/wasm-build.log`; explicit minimum share/output, dated reserve, revision/deadline, exact action ID, one recipient per bill; exact underlying and share deltas checked. | Not an audit or a live deployment. |
| Soroban host | Official SDK uses the real host-side Stellar asset contract plus a small strict DeFindex-shaped fixture: guard-owned deposit and redemption, positive quote but failed/short movement guards, rollback, due payment from cash without querying the vault, no receipt on failed action. See host logs for exact test coverage. | Fixture is not the deployed DeFindex protocol or an actual market; no claim it can always redeem, and host tests cannot guarantee current vault auth/fees. |
| Portable reference | CLI and 13 dependency-free acceptance tests, including both archived call encodings reproduced byte-for-byte, late bill, stale/duplicate rejection, bounds, position/exit failures, payout priority and reconciliation. | The reference is an in-memory ledger. Not a broadcaster or crash-safe transaction service. |
| Cash available vs. committed | A test models 600 outstanding commitments plus 300 other payroll from 1,000: when 200 settles, cash falls to 800 and remaining obligations to 700; surplus is still 100. | No live Stellar Disbursement Platform integration. Actual liability cannot be canceled just by canceling an upstream instruction. |

**Distinct evidence:** A successful simulation is not a final transaction. Even a committed transaction needs application receipt and independent balance readbacks. The classifier keeps a timeout, `NOT_FOUND` and `PENDING` unresolved and never authorizes resubmission. A matching final `FAILED` is terminal failure, not a successful payment.

## Exact vault boundary

`get_assets` must return a single asset matching the configured underlying. `deposit([amount], [amount], guard, true)` grants only the exact nested SAC transfer from the guard to the pinned vault. Deposit requires enough unencumbered liquid cash and positive share/valuation checks. The vault is never counted as cash for liabilities. `withdraw(shares, [minOut], guard)` requires actual shares burned and the reported assets to match credited cash. If a real exit isn't available, it cannot settle a bill. The complete original interface is `evidence/defindex-vault-abi.txt`.

`payout` settles the earliest matured open bill (ties: ascending ID) to its stored recipient, even if the vault is down. It never spends on a new investment first. Payout checks recipient increase and cash decrease before marking the bill paid. It can discharge today's obligation while leaving future obligations underfunded; the guard then blocks surplus allocation. It cannot guarantee funding for an insolvent treasury.

`node demo.mjs --preview NEW_TESTNET_GUARD_CONTRACT_ID` constructs unsigned **inner InvokeContractArgs**, not an executable envelope. No signer, sequence, account, network submission or credentials in this release. Preview parameters use only archive-sized examples and are not safe amounts to use blindly. The old guard ID is rejected.

## Reproduce the chain of evidence

With Node 22+ the CLI is offline. For rebuilding the fresh contract use Cargo/Rust 1.100.1 with `wasm32v1-none` and official Stellar CLI 30.0.1 on PATH. The compiler/toolchain setup and pinned crate cache are not bundled.

```sh
cd contracts
cargo test --locked
stellar contract build --locked
```

If you possess the earlier ZIP, reproduce the sanitized historical projection (Python 3; no network) and compare its bytes with this package's `evidence/archive.json`:

```sh
python scripts/import-proof.py PATH_TO_ORIGINAL.zip /tmp/reference.json
cmp /tmp/reference.json evidence/archive.json
```

**Next proof:** [fresh faucet-only acceptance checklist](docs/NEXT_FRESH_TESTNET.md). A new testnet deployment and independent cash/share/payee readback are still required. No contest submission, public repository, mainnet action, client data or revenue claim.

