# Unlinked — Design Specification

**Track:** BNB Privacy Hackathon — Hinkal (Private Transactions on BNB Chain, Chain ID `56`)  
**Date:** 2026-12-30  
**Status:** Approved & In Build  

---

## 1. Thesis & Verified Root Causes

**One-liner:**  
> *Pay any `x402` API on BNB Chain. Stay **Unlinked** — even on `HTTP 503`.*

`Unlinked` is a focused **Private `x402` API Payment & Zero-Doxx Recovery Rail** built natively on **Hinkal Protocol** production contracts on **BNB Smart Chain Mainnet (`chainId: 56`)** — zero custom smart contracts required:
- `Hinkal.sol` Shielded Pool: `0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4`
- `HinkalHelper`: `0x22EC8949E47795E01A8e42D60f7681075071fD95`
- Hinkal Enclave API (GCP Confidential Space AMD SEV-SNP): `https://api.hinkal.io`

### Empirically Verified Defects Addressed
1. **The 1-of-50 BSC EIP-3009 Wall (`evidence/bsc-50-eip3009-audit.json`):**  
   Live RPC probing of all 50 tokens returned by `GET https://api.hinkal.io/supported-tokens?chainId=56` (`authorizationState`, `DOMAIN_SEPARATOR`, `nonces`, proxy implementation bytecode selectors `e3ee160e`/`cf092995`/`ef55bec6`, and live `eth_call` `transferWithAuthorization` simulation) shows:
   - **Only 1/50 tokens implements EIP-3009:** **`FDUSD`** (`0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409`, impl `0x7378124a4977a16ecd0fba4631ad0feb7a1926b9`, `name="First Digital USD"`, `version()` reverts yet on-chain `DOMAIN_SEPARATOR()` `0xac2ff863e00ee93e90d01514d46b9b8179ca650e856138a6d8aea00702ca62a0` matches EIP-712 `version="1"`).
   - **49/50 tokens (`USDT`, `USDC`, `BNB`, `WBNB`, `DAI`, `BUSD`, `TUSD`, `axlUSDC`, `EURA`, etc.) lack EIP-3009.**
   - **Silent Unshield-and-Trap in `@hinkal/mcp@0.0.8`:** `pd()` only checks whether a token is listed in Hinkal's registry (`Iu`), not whether it implements EIP-3009. `xd()` unshields real funds onto a fresh 0-gas `tempWallet` and stores its private key unencrypted in `x402-temp-wallets.jsonl`. Recovery (`wd()` / `recover_x402_temp_wallets`) also only encodes `transferWithAuthorization`, permanently stranding `USDT`/`USDC` on 0-gas wallets.

2. **The HTTP 503 Honeytrap (Temp-Wallet Doxxing in `@hinkal/mcp@0.0.8`):**  
   Even on EIP-3009 tokens (`FDUSD` on BSC or `USDC` on Base), if a paid API returns `HTTP 503` after receiving the `PAYMENT-SIGNATURE` header, `recover_x402_temp_wallets` submits `transferWithAuthorization(from=TempWallet, to=MainWallet)` from `fromAddress: MainWallet`, creating a permanent on-chain edge `TempWallet ↔ MainWallet` on BscScan/BaseScan.

3. **Exact-Amount Correlation, ~10s Per-Call Wait, & Blind Pay-Before-Verify:**  
   Individual unshields leak non-round amounts and timestamps at `Hinkal.sol` (`0x7cb6…Cfa4`), wait ~8–10s per call, and cannot refuse settlement when an API returns `500`, malformed JSON, stale data, rogue price jumps, or prompt injections.

---

## 2. Three-Layer Architecture (All 50 BSC Tokens Supported)

| Layer | Purpose | Official Hinkal Features Used (`0/26` Competitors Live) |
|---|---|---|
| **Layer 1: Standard `x402` EIP-3009 Interop** | Pre-flight on-chain EIP-3009 guard prevents unshield-and-trap; auto-swaps shielded `USDT`/`USDC`/`BNB` → `FDUSD` inside Hinkal (~8s) or bridges BSC → Base `USDC`. | `GET /get-swap-data` + `POST /swap` (`/waas/private-swap`), `POST /private-send-bridge` |
| **Layer 2: BNB-Native Shielded Tabs** | Supports all 50 BSC tokens (`USDT`, `USDC`, `BNB`, etc.) without EIP-3009; fixed-bucket (`$0.50`, `$1.00`, `$2.00`, `$5.00`) enclave sub-wallet + monotonic-nonce Ed25519 vouchers (`<50ms`/call) + Delivery/Anti-500/Anti-Injection Guard. Settles ONLY after `HTTP 200` verification (`0 wei` leaves pool on `503`). | **Hinkal WaaS** (`/waas/*` Ed25519 `X-Stamp`), `POST /private-send` |
| **Layer 3: Zero-Doxx Recovery & Change Re-Shield** | **Neutral Relayer** (strictly isolated EOA `!== MainWallet`) sweeps stranded `FDUSD` via EIP-3009 (0 gas drip) OR rescues already-trapped `USDT`/`USDC` via micro gas drip (`~0.00015 BNB`), then re-shields straight into buyer's `recipientInfo` at `0 bps` Hinkal fee. | `POST /deposit-for-other` (`0 bps`), `GET /recipient-info`, `POST /receive-address` |

---

## 3. Monorepo Packages

```text
bnb-hackathon/
├── packages/
│   ├── core/        # @unlinked/core — EIP-3009 guard, x402 v1/v2 codec, Hinkal REST & WaaS clients, Session Tabs, Delivery Guard, Selective Disclosure Receipt
│   ├── relayer/     # @unlinked/relayer — Neutral Zero-Doxx Re-Shield Relayer + BscScan/RPC Zero-Link Graph Verifier
│   ├── middleware/  # @unlinked/middleware — 5-line Next.js / Express / Hono paywall adapters (exact FDUSD + unlinked-tab)
│   ├── mcp/         # @unlinked/mcp — Drop-in safe stdio MCP server replacing vulnerable @hinkal/mcp x402 tools
│   └── web/         # @unlinked/web — Next.js 15 app: /, /scanner, /lab, /verify, /docs
├── scripts/
│   ├── audit-bsc-50-eip3009.mjs   # Live read-only BSC Mainnet 50-token audit
│   ├── verify-mainnet.mjs         # Zero-key judge verifier (RPC + Hinkal enclave + TX graph)
│   └── run-mainnet-proofs.mjs     # GATED real-money BSC Mainnet runner (--execute-mainnet)
├── evidence/
│   ├── bsc-50-eip3009-audit.json  # Generated from live BSC Mainnet RPC
│   └── mainnet-proofs.json        # Honest AWAITING_FUNDED_EXECUTION until Jallu funds & approves
└── docs/
    ├── superpowers/specs/2026-12-30-unlinked-design.md
    ├── HACKQUEST-SUBMISSION.md
    ├── X-POST-DRAFT.md
    └── PITCH-STORYBOARD.md
```

---

## 4. Six Real-Money BSC Mainnet Verification Scenarios (Gated)

1. **The 1-of-50 BSC Wall & Trap Guard:** Live RPC scan (49 RED / 1 GREEN `FDUSD`) + real `staticCall` + pre-flight block on broken `USDT` `x402` offer (`0 wei` leaves Hinkal).
2. **In-Pool Private Auto-Swap (`USDT → FDUSD`):** Deposit `5.00 USDT` (`0 bps`) → Hinkal internal swap to `FDUSD` (~8s).
3. **Real Private `x402` Payment (`FDUSD` EIP-3009):** Unshield `1.00 FDUSD` to isolated temp wallet → settle live `FDUSD.transferWithAuthorization` (`200 OK`, `0%` link to `MainWallet`).
4. **Sub-50ms Fixed-Bucket Tab + Change Re-Shield:** 5 consecutive calls (`0.25 FDUSD`) in `<250ms` → settle merchant `0.25 FDUSD` + zero-doxx re-shield `0.75 FDUSD` back into Hinkal pool.
5. **Showpiece — HTTP 503 Honeytrap (Control vs Protected):**
   - Control (vanilla `@hinkal/mcp` pattern, `0.50 FDUSD`): `VictimControlWallet` sweeps `TempWallet_V` directly → Graph Verifier flags `isDoxxed: true`.
   - Protected (`Unlinked`, `0.50 FDUSD`): `TempWallet_P` → `NeutralRelayer` → `Hinkal deposit-for-other` (`0 bps`) → Graph Verifier proves `isDoxxed: false`, `mainWalletAppearances: 0`, `reenteredHinkalPool: true`.
6. **Cross-Chain `x402` (`Private Send Bridge` BSC → Base `USDC`) + Adversarial Guards:** Live quote/bridge integration plus automated rejection tests for rogue `10×` price jump, `HTTP 500`, and prompt injection.

---

## 5. Honest Threat Model & Limits
- **Neutral Relayer Trust:** A neutral relayer prevents on-chain linkage between `TempWallet` and `MainWallet` on BscScan, while knowing the caller's Hinkal `recipientInfo` handle to execute `deposit-for-other`. It never holds spending keys to `MainWallet` or the buyer's Hinkal shielded balance.
- **Timing & Pool Anonymity Set:** Re-shielding breaks direct address graph edges; timing analysis against low-volume pools remains a residual risk mitigated by fixed-bucket denominations and randomized delayed sweeps.
- **Zero Fake Mainnet Claims:** Read-only RPC audits and enclave attestations are live immediately; real-money TX slots stay explicitly labeled `AWAITING_FUNDED_EXECUTION` until executed with funded wallets.
