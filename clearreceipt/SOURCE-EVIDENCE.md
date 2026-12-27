# Primary-source evidence (read 23 Dec 2026)

1. **Spiko Distributor API: Webhooks** — https://docs.spiko.io/developers/distributor_api/technical_guides/webhooks/
   - Withdrawal execution notification denotes burned shares.
   - Notification has resource type/id, topic and transport delivery time; full record is obtained from Distributor API.
   - Webhook-ID denotes a unique event. Delivery timestamp changes on retry. Documentation recommends handling duplicated and delayed or missed deliveries.
   - Implication: treat webhook as origin progress; normalize stable event identity and authoritative occurrence separately from delivery attempt. Authenticate actual messages before production use. 
   - Limits: no real Spiko customer or bank evidence available; no claim that Spiko lacks reconciliation, delayed actual customer withdrawals or a security defect.
2. **Spiko Withdrawal recipe** — https://docs.spiko.io/embedded/distributor_api_recipes/withdrawal/
   - Withdrawal state can be pending, executed (funds sent to bank account), or canceled.
   - A total withdrawal may differ from initial estimate due to accrued yield. Thus this prototype deliberately assumes a documented immutable expected *net* amount, not an initial share valuation.
   - Implication: sent status is useful origin/provider evidence but cannot independently prove receiver booking.
3. **Spiko onchain transfer documentation** — https://docs.spiko.io/documentation/tokenization/transfers/
   - Redemption execution is the token burn event. It is not a receiving-bank receipt.
4. **Spiko Stellar contract repository** — https://github.com/spiko-tech/stellar-contracts
   - Source tree and build/test/deploy instructions show regulated token contract and redemption deployment on Stellar.
   - The prototype does not claim it queried or deployed these contracts.
5. **Stellar SEP-31 cross-border payments** — https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0031.md
   - Receiving anchor receives and matches the Stellar payment, then attempts the off-chain asset delivery. When recipient delivery succeeds, status becomes completed. External pending applies while delivery is unconfirmed; refunded denotes return to sending anchor.
   - Implication: distinct origin-chain and recipient-side settlement evidence and an external transaction ID. Our support policy requires separately authenticated booked final credit in addition to origin execution; this is stricter than merely relaying SEP status.
   - No assertion that SDP directly uses this SEP for its ordinary Stellar wallet disbursements. The demo models the cross-border anchor workflow only.

## Market validation boundary

These are public evidence-backed integration hypotheses, not verified paid demand. Existing accounting software and providers may solve these cases. Compare receipts in an authorized distributor/anchor's actual workflow before positioning this prototype as an unmet market need.


6. **Modern Treasury Stablecoin Payments** — https://www.moderntreasury.com/payments/rails/stablecoins; receiving-payment detail spec https://docs.moderntreasury.com/platform/reference/incoming-payment-detail-object. These describe multi-rail on-chain/internal ledger reconciliation and incoming-payment details matched to arrival in a bank. This is strong competition against any generic reconciliation pitch. ClearReceipt's narrow candidate is an independent, read-only closure audit for a target distributor/anchor's actual receiver-side evidence; differentiation and willingness to pay are not proven. Before competition submission, compare one authorized anonymized pair and the same negative cases against the partner's current process for false closure and exception handling time.


## v1.2 public source integration (26 Dec 2026)

- [Horizon retrieve operation](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-an-operation), [transaction object](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/transactions/object), [transaction payments](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-transactions-payments), [ledger](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-ledger): separate read surfaces for operation identity, transaction success, inclusion and closed ledger. A transaction may have multiple operations; exact operation ID is mandatory.
- [Stellar asset identity](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/assets) and [asset issuance](https://developers.stellar.org/docs/tokens/how-to-issue-an-asset): credit code and issuer jointly identify the asset; classic payment amounts are integer stroops with seven decimal places. A testnet code of USDC does not establish real USD value or official issuer identity.
- [SDP admin workflow](https://developers.stellar.org/docs/platforms/stellar-disbursement-platform/admin-guide/overview) and [export payments](https://developers.stellar.org/docs/platforms/stellar-disbursement-platform/api-reference/export-payments-csv): the platform sends assets to registered Stellar wallets; an authenticated export is a possible later source, not accessed here. An ordinary onchain wallet payment may be final onchain. Our stricter external-beneficiary settlement job is separate.
- Actual public proof: [operation](https://horizon-testnet.stellar.org/operations/27695959169351681), [transaction](https://horizon-testnet.stellar.org/transactions/37a919e219fe03ada260a13511803b23f4d137f0928b9b62fc4ac29d4748b2a4), [transaction payments](https://horizon-testnet.stellar.org/transactions/37a919e219fe03ada260a13511803b23f4d137f0928b9b62fc4ac29d4748b2a4/payments?limit=200), [closed ledger](https://horizon-testnet.stellar.org/ledgers/6448468). Exact fields and SHA-256 response digests captured 06:20:19 UTC and all four raw responses exactly matched 06:24:10 UTC. A separate optional collector produced the importable packet from the same fixed public identifiers. These are four read surfaces of the same official indexer, not independent validator or bank authentication. The synthetic external order was authored after observation; no actual partner workflow or recipient credit is evidenced. Testnet may reset or prune historical reads; offline snapshot and stored hashes are the historical record.

