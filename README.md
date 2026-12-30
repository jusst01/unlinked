# Unlinked

> **Pay any `x402` API on BNB Chain. Stay Unlinked — even on `HTTP 503`.**

Built for **BNB Privacy Hackathon — Hinkal Track** (*Private Transactions on BNB Chain*, `chainId: 56`).  
Routes natively through Hinkal Protocol production contracts (`Hinkal.sol` `0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4`, `HinkalHelper` `0x22EC8949E47795E01A8e42D60f7681075071fD95`, GCP Confidential Space enclave `https://api.hinkal.io`). **Zero custom Solidity contracts required.**

---

## Verified Problems Found & Fixed

1. **The 1-of-50 BSC EIP-3009 Wall (`evidence/bsc-50-eip3009-audit.json`):**  
   Live RPC auditing of all 50 Hinkal-supported BSC Mainnet tokens proves **only `FDUSD` (`0xc5f0…16409`) implements EIP-3009 `transferWithAuthorization`** (`version()` reverts, yet `DOMAIN_SEPARATOR()` matches EIP-712 `version="1"`). All other 49 tokens (`USDT`, `USDC`, `BNB`, `WBNB`, `DAI`, `BUSD`, etc.) revert.
   In `@hinkal/mcp@0.0.8`, `pd()` never checks EIP-3009 before unshielding funds to a 0-gas temporary wallet, and `recover_x402_temp_wallets` (`wd()`) only encodes `transferWithAuthorization` — stranding non-EIP-3009 funds permanently.
2. **The HTTP 503 Honeytrap Doxxing Bug (`@hinkal/mcp@0.0.8`):**  
   Even on `FDUSD` (BSC) or `USDC` (Base), `recover_x402_temp_wallets` submits `transferWithAuthorization(from=TempWallet, to=MainWallet)` from `fromAddress: MainWallet`. Returning `HTTP 503` once lets any paid API link a buyer's main wallet on BscScan. Unencrypted temp keys are also written to `x402-temp-wallets.jsonl`.
3. **Exact-Amount Correlation & Blind Pay-Before-Verify:**  
   Unlinked replaces single-call unshields with fixed-bucket (`$0.50–$5.00`) in-memory Ed25519 session tabs (`<50ms`/call), deterministic Delivery Guards (HTTP 503/500, schema, freshness, prompt-injection firewall), and **zero-fee (`0 bps`) Hinkal `deposit-for-other` recovery** via an isolated **Neutral Relayer**.

---

## Packages

| Package | Purpose |
|---|---|
| `packages/core` (`@unlinked/core`) | EIP-3009 pre-flight guard, `x402` v1/v2 codec, Hinkal REST & WaaS (`X-Stamp`) clients, fixed-bucket tabs, Delivery Guard, selective disclosure receipts, route planner |
| `packages/relayer` (`@unlinked/relayer`) | Neutral Zero-Doxx Re-Shield Relayer (EIP-3009 zero-gas-drip + trapped-token rescue) & live BSC RPC Zero-Link Graph Verifier |
| `packages/middleware` (`@unlinked/middleware`) | 5-line Next.js, Express, and Hono paywall adapters advertising both `exact` (`FDUSD`) and `unlinked-tab` (`USDT`/`USDC`/`BNB`) |
| `packages/mcp` (`@unlinked/mcp`) | Drop-in safe stdio MCP server (`unlinked_scan_bsc50`, `unlinked_quote_x402`, `unlinked_pay_x402`, `unlinked_open_tab`, `unlinked_call_tab`, `unlinked_recover_zero_doxx`) |
| `packages/web` (`@unlinked/web`) | Next.js 15 app: `/` overview, `/scanner` live 50-token BSC audit, `/lab` 503 Honeytrap & Tab sandbox, `/verify` proof ledger, `/docs` forensic whitepaper |

---

## Quickstart & Zero-Key Verification

Requires Node.js `>=22` and `pnpm@10`.

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
pnpm audit:bsc50        # Re-runs live read-only 50-token BSC Mainnet EIP-3009 audit
pnpm verify:mainnet     # Zero-key check: BSC RPC, Hinkal Core/Helper, AMD SEV attestation, FDUSD staticCall
pnpm dev:web            # Opens http://localhost:3000
```

Gated real-money BSC Mainnet execution (refuses to run without funded keys + explicit `--execute-mainnet`):

```bash
pnpm prove:mainnet -- --dry-run
```

## Honest Status & Limits

- **Live read-only proofs:** All 50 Hinkal BSC tokens audited on-chain, `FDUSD` EIP-3009 `staticCall(value=0)` passed, `USDT`/`USDC` reverted, and Hinkal GCP AMD SEV-SNP `/attestation` nonce echo verified.
- **Real-money TX proofs:** Marked honestly as `AWAITING_FUNDED_EXECUTION` in `evidence/mainnet-proofs.json` until executed with funded test wallets (`~$12–$15 USDT + ~0.01 BNB`, ~95% returned).
- **Relayer trust:** Neutral Relayer prevents direct `TempWallet ↔ MainWallet` links on BscScan while knowing `recipientInfo` to submit `deposit-for-other`. It never holds spending keys to `MainWallet`.
