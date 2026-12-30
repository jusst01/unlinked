# Unlinked v0.2.0 — HackQuest Submission Draft (GATED — DO NOT SUBMIT WITHOUT JALLU ACC)

- **Project Name:** `Unlinked`
- **Track:** `Hinkal — Private Transactions on BNB Chain` (`$2,500`)
- **One-liner:** `Send, Receive & Refund Privately on BNB Chain — Without Exposing Either Wallet.`
- **GitHub Repo:** https://github.com/jusst01/unlinked
- **Live Demo URL:** https://unlinked-eta.vercel.app
- **Demo Video (1080p, 2m30s):** `[SLOT: fill after recording]`
- **X Post URL:** `[SLOT: fill after Jallu posts docs/X-POST-DRAFT.md]`

## Summary
Standard wallets on BNB Chain — from MetaMask to KYC-bound **Binance Agentic Wallets (`name.ai`)** — expose every balance and counterparty on BscScan. Generic private-send wrappers only solve one-way transfers (`Alice → Bob`), breaking down the moment real commerce requires **receiving without publishing a `0x...` address**, **refunding without doxxing the buyer**, or **proving payment for accounting**.

**Unlinked v0.2.0** is a focused, non-custodial **Global Private Payment Hub on BNB Chain** built directly on Hinkal's audited BSC Mainnet contracts (`0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4`) covering all 4 Hinkal flow patterns:
1. **Stealth Payment Links & Invoices (`0 bps`):** PayPal.me-style open links or fixed-amount freelancer/merchant invoices using encrypted Hinkal `recipientInfo` + `POST /deposit-for-other` (`0 bps`).
2. **Two-Way Encrypted Return Envelopes (`0 bps` Blind Refund):** Every payment can embed `unlinked_ret_v1_...` (SHA-256 bound). Cancellations, disputes, or failed calls refund straight to the buyer's shielded balance with `0` on-chain edges to `MainWallet`.
3. **Selective Disclosure Receipts & Active Anti-Leak Guard:** JSON/CSV SHA-256 payment receipts for tax/disputes, heuristic warnings for unique amounts/rapid timing correlation, and a live BSC RPC Leak Checker (`POST /api/leak-check`).
4. **Developer & Agentic Wallet Rail (Engineering Moat):** Thin `bnbagent-sdk` (ERC-8004/ERC-8183) + Binance Agentic Wallet adapter, 5-line `x402` middleware, and `@unlinked/mcp` — backed by our empirical audit proving only **1/50** Hinkal BSC tokens (`FDUSD`) implements EIP-3009 and fixing the `@hinkal/mcp@0.0.8` HTTP `503` recovery doxxing bug.

## Pre-Submission Gate Checklist
- [x] Full build, typecheck, and automated test suite green (`@unlinked/core`, `relayer`, `middleware`, `mcp`, `web`)
- [x] Public GitHub push (`https://github.com/jusst01/unlinked`) + Live Vercel deployment (`https://unlinked-eta.vercel.app`)
- [x] Live read-only 50-token BSC Mainnet audit (`evidence/bsc-50-eip3009-audit.json`) + AMD SEV-SNP `/attestation` check
- [ ] Gated real-money BSC Mainnet proof run (`evidence/mainnet-proofs.json` Scenarios 2–6)
- [ ] 1080p demo video (2m30s) + X post
- [ ] Explicit Jallu ACC before HackQuest submission
