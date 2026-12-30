# Unlinked v0.2.0 — Global Private Payment Hub on BNB Chain

> **Send, Receive & Refund Privately on BNB Chain — Without Exposing Either Wallet.**

Built for **BNB Privacy Hackathon — Hinkal Track** (*Private Transactions on BNB Chain*, `chainId: 56`).  
- **Live App:** https://unlinked-eta.vercel.app (`/pay`, `/verify`, `/docs`, plus `/lab` & `/scanner`)  
- **GitHub:** https://github.com/jusst01/unlinked  
- **Hinkal Production Contracts (BSC 56):** `Hinkal.sol` `0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4` · `HinkalHelper` `0x22EC8949E47795E01A8e42D60f7681075071fD95` · GCP AMD SEV-SNP Enclave `https://api.hinkal.io`  
- **No custom smart contracts deployed.**

---

## Why Unlinked Exists (Beyond Basic Private Send)

Every standard blockchain wallet — MetaMask, Trust Wallet, Binance Web3 Wallet, and KYC-bound **Binance Agentic Wallets (`name.ai`)** — is a glass bank account. Basic private-send wrappers only solve one-way transfers (`Alice → Bob`), breaking down the moment real commerce happens:

1. **Stealth Payment Links & Invoices (`0 bps`):** Share a PayPal.me-style Stealth Link (blank amount) or fixed-amount Freelancer/Merchant Invoice built from Hinkal's encrypted `recipientInfo` + `POST /deposit-for-other` (`0 bps`). Receivers never publish their `0x...` treasury address.
2. **Two-Way Encrypted Return Envelope (`0 bps` Blind Refund):** Every payment can embed an encrypted buyer `recipientInfo` + SHA-256 commitment (`unlinked_ret_v1_...`). On cancellation, overpayment, dispute, or HTTP `503`, merchants/relayers execute a 1-click Blind Refund straight back into the buyer's shielded Hinkal balance (`0 bps`, `0` edges to `MainWallet`).
3. **Selective Disclosure Receipts:** Cryptographic SHA-256 receipts (JSON + CSV export) proving payment for tax, accounting, or dispute resolution without revealing wallet balance or history.
4. **Active Anti-Leak Guard & Live BSC TX Leak Checker:** Real-time heuristic advisor flagging unique fingerprint amounts (e.g. `147.83`) and rapid matching withdrawals (`<300s`), plus `POST /api/leak-check` calling `verifyZeroLinkOnChain` on any pasted BSC TX hash.
5. **Engineering Proof & Agentic Ecosystem Moat:** Thin `bnbagent-sdk` (ERC-8004/ERC-8183) & Binance Agentic Wallet adapter, `x402` paywall middleware, plus live audit fixes for `@hinkal/mcp@0.0.8` (**1/50** BSC EIP-3009 wall & **HTTP 503 Honeytrap** temp-wallet doxxing).

---

## All 4 Hinkal Flow Patterns Unified

| Hinkal Pattern | Unlinked Flow | Fee |
|---|---|---|
| `public-to-private` | Vault Shield (`POST /deposit`) & Stealth Receive (`POST /deposit-for-other`) | `0 bps` |
| `private-to-private` | Shielded Balance Routing inside AMD SEV-SNP enclave | `0–10 bps` |
| `private-to-public` | Unlinked Exit / Withdraw (`POST /withdraw`) | `25 bps` |
| `public-to-public` (private routing) | Address / Multi-Recipient Split (`POST /private-send`) & Blind Refund (`0 bps`) | `0–25 bps` |

---

## Hinkal Judging Criteria Alignment

- **Real-world usefulness:** One familiar payment hub for everyday buyers, freelancers, remote teams, treasuries, and permanent-identity AI agents (`name.ai` / ERC-8004).
- **End-to-end integration:** Uses Hinkal Core, `/create-session`, `/recipient-info`, `/balance`, `/get-fee`, `/deposit`, `/deposit-for-other`, `/private-send`, `/withdraw`, and `/attestation` directly on BSC Mainnet (`chainId: 56`).
- **Privacy design (explicit limits):** Protects `MainWallet ↔ Counterparty`, receiver treasury balances, refund return paths, and temp-wallet sweeps; openly documents residual amount/timing correlation risks (mitigated by Active Anti-Leak Guard round buckets), Hinkal enclave/relayer trust boundaries, and KYT deposit screening.
- **Usability:** Simplified 3-link top nav (`Pay | Verify | Docs`) and 3 focused tabs in `/pay` (`Send`, `Request & Refund`, `Vault & Leak Check`). Technical deep-dives remain live at `/lab` and `/scanner`.

---

## Packages & Verification

| Package | Purpose |
|---|---|
| `packages/core` (`@unlinked/core`) | `stealth-commerce.ts` (Stealth Links, Return Envelopes, Anti-Leak Guard), `bnbagent-adapter.ts` (ERC-8004/ERC-8183), Hinkal REST/WaaS clients, EIP-3009 guard, x402 codec, Delivery Guard, Selective Receipts |
| `packages/relayer` (`@unlinked/relayer`) | Neutral Zero-Doxx Re-Shield Relayer (`deposit-for-other`, `0 bps`) & live BSC RPC Zero-Link Graph Verifier |
| `packages/middleware` (`@unlinked/middleware`) | 5-line Next.js, Express, and Hono `x402` paywall adapters |
| `packages/mcp` (`@unlinked/mcp`) | Safe stdio MCP server fixing `@hinkal/mcp@0.0.8` 503 recovery & plaintext key leaks |
| `packages/web` (`@unlinked/web`) | Next.js 15 App Router web app (`/`, `/pay`, `/verify`, `/docs`, `/lab`, `/scanner`) |

```bash
pnpm install && pnpm build && pnpm typecheck && pnpm test
pnpm verify:mainnet       # Zero-key live BSC RPC + Hinkal Core/Helper + AMD SEV attestation check
pnpm prove:mainnet        # Dry-run only (0 TX broadcast); requires --execute-mainnet --confirm-spend
pnpm sweep:back           # Dry-run only; reclaims shielded + public + ephemeral balances
```
