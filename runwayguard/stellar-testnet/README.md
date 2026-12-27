# RunwayGuard · The bill is due
**Stellar TESTNET · faucet XLM only · no real money, mainnet, contest submission or client funds.**

A treasury intended to deploy 350 of its 1,000 test XLM. A second bill changed the reserve from 650 to 950 before execution. The old approval was rejected in simulation, with unchanged actual cash and shares. The **new guard itself** then placed a much smaller 5-XLM pilot with the pinned XLM DeFindex vault. It received **29981 share units**. No independent signer deposited as a substitute for the guard.

The two dated bills matured. An attempted new allocation was refused in simulation. The guard paid 600 and 300 in separate finalized transactions from its liquid balance. When a third 99-XLM bill arrived there was only 95 XLM in cash, so the payment was correctly refused despite a positive vault position. The guard redeemed all its shares for **4.9998492 test XLM**, then paid the 99. Independent reads found **999 credited to the disposable recipient, 0 residual vault shares, 0.9998492 in guard cash**, and all three obligations settled. The 50-XLM buffer is now underfunded, so a final allocation preview refused. Recovery wasn't atomic with the subsequent payment; both have separate final receipts.

Open **LIVE_RESULT.html** for the compact, mobile-friendly ledger walkthrough.

### What happened on the ledger

| Step | Final ledger | Testnet transaction |
|---|---:|---|
| Upload candidate WASM | 6380275 | [2fefa7cdae3f2e5e07cc1e044dffee63ea8449c0db4d42d79ddb4139b587acb8](https://stellar.expert/explorer/testnet/tx/2fefa7cdae3f2e5e07cc1e044dffee63ea8449c0db4d42d79ddb4139b587acb8) |
| Deploy new guard | 6380288 | [8b3643eb36e1d4aace8c9d83b0388551707a8ff7c8b5f12695a15bc96ed2c9ac](https://stellar.expert/explorer/testnet/tx/8b3643eb36e1d4aace8c9d83b0388551707a8ff7c8b5f12695a15bc96ed2c9ac) |
| Fund guard with 1,000 test XLM | 6380305 | [eabaabbd843f35e63b2e226e9538a1543cdcdd6c6234aa4616f6bdd7159b9dbf](https://stellar.expert/explorer/testnet/tx/eabaabbd843f35e63b2e226e9538a1543cdcdd6c6234aa4616f6bdd7159b9dbf) |
| Register 600 payroll | 6380323 | [efd087fd45b75c6b69459608f0a16c79e43f345f94997a5f19c265106b9e4d8f](https://stellar.expert/explorer/testnet/tx/efd087fd45b75c6b69459608f0a16c79e43f345f94997a5f19c265106b9e4d8f) |
| Register 300 vendor bill | 6380339 | [3f5bd8957bc4a634ffa7cf42cf4eedaf62465c1317b5937c2d12842486d75be8](https://stellar.expert/explorer/testnet/tx/3f5bd8957bc4a634ffa7cf42cf4eedaf62465c1317b5937c2d12842486d75be8) |
| Guard deposits 5 test XLM | 6380367 | [56719a15ec6cf7445ca437b9ccbc8ed2146e0e229dfc52d95f7714a856c1f9f4](https://stellar.expert/explorer/testnet/tx/56719a15ec6cf7445ca437b9ccbc8ed2146e0e229dfc52d95f7714a856c1f9f4) |
| Pay payroll 600 | 6380443 | [b62510da895554aee98fb54553cc3c8d32c6a5a66db20135bd908bbc777b1777](https://stellar.expert/explorer/testnet/tx/b62510da895554aee98fb54553cc3c8d32c6a5a66db20135bd908bbc777b1777) |
| Pay vendor 300 | 6380458 | [3e858e708762e5a6c5787b6826afafb915571bf5006f6d906e54d2eb34eb326c](https://stellar.expert/explorer/testnet/tx/3e858e708762e5a6c5787b6826afafb915571bf5006f6d906e54d2eb34eb326c) |
| Register urgent 99 | 6380484 | [ea1e3579d7a5a072bee6f1fa62e0a858fe9cc19a7d6e8b31295f7f6addb29d33](https://stellar.expert/explorer/testnet/tx/ea1e3579d7a5a072bee6f1fa62e0a858fe9cc19a7d6e8b31295f7f6addb29d33) |
| Guard redeems all its shares | 6380505 | [6feb52619259287ab11cc75bf0e2ce4413d3c424d74fc0175c04ba34fc554409](https://stellar.expert/explorer/testnet/tx/6feb52619259287ab11cc75bf0e2ce4413d3c424d74fc0175c04ba34fc554409) |
| Pay urgent 99 | 6380523 | [ed082934491b014e07e85ec292b0dd177cb80969e86f5d47ff549e76d7904e22](https://stellar.expert/explorer/testnet/tx/ed082934491b014e07e85ec292b0dd177cb80969e86f5d47ff549e76d7904e22) |

**Owner test account:** `GA4YYUXETZ6SUB4NHUPZL6VQKUGDV73YQ42RRZGF2FETSEGFZYAPN7OS`  
**Disposable payee:** `GA62W2A4S5ES5G2BG6RGZNMK5QCVZ7ZBRZGRLB3PTKEWMYECPYZ6QHRB`  
**New guard:** `CDAJNVIY4LEHUOU24VT6IAA5X2HWCTKSDVUKWX5BECBRJ7ENXEE7BFFP`  
**Vault:** `CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`  
**Underlying:** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`  
**New guard WASM SHA-256:** `4f56567fb1477ea9d3cf68793c0836170c2408b84c18cb2210784747a3453839`  
**Observed vault code hash:** `f345228dca59c6605789620e9ec62ff4847a0927c33dac7581a955fe746016be`

### Try it and audit it

- Open **WALKTHROUGH.html** for a 13-step **local, illustrative replay**; it is not a live dashboard. Its exit amount uses the older historical quote, not the new actual return above.
- Run `node scripts/verify-live.mjs` to cross-check the archived current hashes, ledger floors and cash/share/payee readbacks. No internet or keys needed. `node demo.mjs` and `node --test test/*.test.mjs` are also offline.
- Use `evidence/live/SUMMARY.json` for current results. `evidence/archive.json` is the **older, separate-account proof**, not the source for the above live results.
- Each *refusal* is an unsigned simulation, not a committed failed transaction. Only the successful actions in the table were submitted. All independent final-state reads include their observed ledger. The test uses one synthetic recipient for three separately identified bills; this is not a real payroll company or a buyer pilot.
- `reference/live-runner.mjs` is the version that produced the archived run. It uses the pinned SDK and testnet, writes an intent before submit, caps fees, checks exact auth, and only uses disposable test identities. Shipped for review, not as a command to resume this account. No seeds, wallet files or signed envelopes are included. `docs/NEXT_FRESH_TESTNET.md` records the **pre-run** acceptance checklist, not missing work on this completed proof.
- Pre-deployment scope, implementation limits and earlier local evidence are in `LOCAL-README.md`. These test results do not make the code audited, profitable, production-ready or safe to custody real money. No venue exit or yield is guaranteed.

**Package integrity:** `SHA256SUMS.txt` covers all other packaged files. Previous source ZIP and immutable local-only ZIP were not modified.
