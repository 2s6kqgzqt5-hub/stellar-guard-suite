RUNWAYGUARD v2 | Creative Build Team 1 | 26 December 2026
=========================================================

START HERE (single usable entrypoint)
Double-click START-RUNWAYGUARD.html in a desktop browser.
No installation, wallet, account, API key, or network connection required.

FIRST USE
1. Open START-RUNWAYGUARD.html. The ledger starts with 1,000 liquid,
   900 known obligations, no reserve floor and revision 0.
2. In "Use your own bill or obligation", enter a bill name, amount,
   due date and optional reserve floor, then select "Add bill to ledger".
   Example: Server hosting / 75 / 2027-02-01 / floor 10. The ledger
   becomes 975 owed, 15 deployable and revision 2. Try proposing 100:
   RunwayGuard shows BLOCKED, Shortfall: 85, and nothing moves.
3. You can also paste CSV rows (label,amount,due; header optional) and
   select "Import CSV bills". All rows are checked before any ledger
   change, and an invalid row leaves the ledger unchanged.
4. Reload the page or close and reopen the browser. The ledger, bills,
   reserve floor, revision and last decision restore automatically.
5. Select "Export ledger + decision evidence". One JSON file downloads
   with your ledger, decision inputs, calculation, verdict, reason,
   timestamp, revision and SHA-256 hashes.
6. To restore, select the exported JSON with the import file control.
   Import validates the evidence schema, ledger/decision/export hashes,
   revision and state binding before changing anything. A bad or
   tampered import is refused and leaves the saved ledger unchanged.
   Reset returns to the fresh baseline; re-import restores your data.

LOCAL DATA STORAGE (no server)
All state stays in this browser profile's localStorage for this file:
- runwayguard.local.state.v1         current saved ledger + last decision
- runwayguard.local.state.v1.backup  previous valid saved ledger
- runwayguard.local.pending.v1       in-flight import transaction marker
If the current saved value is corrupt, the last valid backup is restored
and the main value is repaired. If an import is interrupted, the last
committed ledger is kept, the pending marker is cleared, and the recovery
is recorded. Clearing this site/file data in the browser removes it.
Export the evidence JSON to keep your own backup outside the browser.
No data is sent over the network, and no wallet or chain signing occurs.

OPERATOR INPUT AND GUARD RULES (local, no network)
Refused allocations leave cash, bills, reserve floor and vault unchanged.
The stale-plan rule remains: a changed ledger invalidates an earlier
decision snapshot, even if the revision is unchanged or reused.
The guided top test ("Try the 50 XLM bill") shows why a fixed cap can
say yes while RunwayGuard refuses the same 100 request. Change amount,
due date and reserve floor to see what remains deployable. A date is
recorded, not used to discount known future commitments. The reserve
floor is extra cash beyond known commitments; forecast income is never
treated as liquid cash.

HISTORICAL PROOF (separate from your local ledger)
Scroll to historical proof and select the three replay buttons. Refusal
preserves 95 liquid while 99 is due, then the archived redemption adds
exactly 4.9998492, consumes 29,981 raw shares, and permits payout.
Final cash is 0.9998492, shares 0. The original 50 buffer target is
still short by 49.0001508: not an unqualified success.
The first 900 paid plus this 99 = 999 test XLM across three bills.
Try the existing safe-100 allocation, duplicate-settlement, and ordinary
synthetic exit examples too. The older synthetic exit ends at 1 because
it assumes an exact 5 redemption; the historical replay uses the actual
4.9998492 and keeps the source separate.

WHY THIS EXISTS / BUYER JOB
A payment operator, grant distributor, or small treasury manager with
known obligations wants to allocate spare cash without discovering at
payout time that funds are locked. The guard makes the currently
deployable amount explicit; new obligations invalidate the old plan.
The next product proof is a first-time operator independently entering
a bill, predicting/refusing an unsafe allocation, and explaining the
difference between vault book value and liquid cash. Learn time to
first correct decision, comprehension of reserve floor, and whether
real cash/obligation data can be connected. Buyer demand and production
integration are not established. The fixed cap is an illustrative
baseline, not a claim about any competing product.

NEW IN V2
- Above-fold first interaction on desktop/mobile; custom bill/date/floor.
- Local persistence with backup, corrupt-state recovery and interrupted
  import recovery; no server.
- Export one ledger + decision evidence pack and transactional validated
  re-import into a fresh ledger; bad import changes nothing.
- Logical snapshot binding catches changed ledger even at same revision.
- Cash shortfall includes preexisting shortage, separately from bill vs floor.
- Reserve floor is extra cash beyond known commitments; payment itself
  can consume the floor if necessary. Never treat forecast income as cash.
- Historical final-leg replay consumes raw shares, not an assumed 5 XLM
  book principal; actual proceeds and 0.0001508 XLM difference separate.
- 39 Node tests (existing 29 + 10 local persistence/export/import tests);
  real offline file acceptance in isolated Chrome 159 at 1366x768 and
  390x844 with the same first-user scenario: enter own bill, reload,
  browser restart, export, bad import refused, reset, re-import, reload.
  Results: 32/32 browser checks passed, no JS errors, no page HTTP(S)
  requests or page WebSocket, no horizontal overflow at either viewport.
  See LOCAL-WORKFLOW-BROWSER-QA.json and round6-*.png.
- Historical original package unchanged: nested Team1 ZIP SHA256
  ae2c7b216ad12433d2838b15122221bbcd79984725884813f762fd7e1c722b0c
  Original combined ZIP SHA256:
  46286ec78d4f8e52aaa4e2edfed4efa9c4788bfbac6f4062e54203c622161367

HISTORICAL TESTNET, NOT NEW TRANSACTIONS
Archived 22 Dec 2026 faucet-only run: 11 unique committed, 8 expected
unsigned refusals, 999 test XLM paid. Original acceptance receipt is
preserved in historical-receipt.json; its 29,981 raw shares and ending
state are archived, not independently re-read live by today's UI.
Fresh read-only public Horizon checks on 26 Dec:
- final payout transaction successful, ledger 6380523,
  created 2026-12-22T07:57:52Z.
- redemption effects verify exactly 4.9998492 native XLM credited to
  guard contract from vault. Final payout effects verify 99 native XLM
  debited from the same guard and credited to an account.
- exact final payout operation successful. Allocation and standalone
  redemption transaction reads encountered URL errors, not an assertion
  of missing history. See historical-readback.json for exact references.
  No new RPC signing, requests to submit transactions, wallets or funds.
  Only optional proof links can open external websites.

VERIFY / REBUILD (optional, no dependencies for HTML)
  sha256sum -c SHA256SUMS.txt       # or equivalent platform hash tool
  node --test verify.test.js local-workflow.test.js
                                   # 29 existing + 10 new tests = 39
  python build.py                 # builds exact standalone from source
  python local_workflow_browser_qa.py
                                   # isolated Chrome local QA, no network
  python clean_install_test.py    # fresh temp build + test + hash match
The existing verify.test.js holds the original 29 tests; the new
local-workflow.test.js adds 10 persistence, reload/restart, export,
re-import, interrupted import, corrupt-backup recovery, transactional
failure, refused-allocation no-state-change and CSV no-partial-state
tests. build.py embeds local-store.js before engine.js and ui.js.
CLEAN-INSTALL-PROOF.json records the fresh-folder build, 39/39 test pass,
HTML hash match and temp-folder removal. No browser automation is needed
to use this local product.

LIMITS
This is a local teaching/acceptance lab, not the deployed Soroban
contract or a new mainnet integration. Exact on-chain auth, balances,
withdrawal limits, timestamps, settlement idempotency, asset/floor
semantics and a contract/security review remain necessary before funds
or a production operator are involved. No economic return, opportunity
cost, actual redemption availability or general outperformance proven.
The benchmark is a same-obligation synthetic two-day comparison only.
