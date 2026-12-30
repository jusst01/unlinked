# Unlinked — HackQuest Submission Draft (GATED — DO NOT SUBMIT WITHOUT JALLU ACC)

- **Project Name:** `Unlinked`
- **Track:** `Hinkal — Private Transactions on BNB Chain` (`$2,500`)
- **One-liner:** `Pay any x402 API on BNB Chain. Stay Unlinked — even on HTTP 503.`
- **GitHub Repo:** `[SLOT: fill after push]`
- **Live Demo URL:** `[SLOT: fill after Vercel deploy]`
- **Demo Video (1080p):** `[SLOT: fill after recording]`
- **X Post URL:** `[SLOT: fill after Jallu posts docs/X-POST-DRAFT.md]`

## Summary
Live RPC probing of all 50 Hinkal-supported BSC Mainnet tokens proves only **1/50 (`FDUSD`)** supports EIP-3009 `transferWithAuthorization`. Yet `@hinkal/mcp@0.0.8` unshields non-EIP-3009 tokens (`USDT`/`USDC`) to 0-gas temp wallets where both payment and recovery revert permanently. Worse, even on `FDUSD` or Base `USDC`, returning `HTTP 503` forces `recover_x402_temp_wallets` to submit from `MainWallet`, permanently doxxing the buyer on BscScan while storing unencrypted temp keys in `x402-temp-wallets.jsonl`.

**Unlinked** fixes both on BSC Mainnet (`chainId: 56`) using four underused official Hinkal capabilities:
1. Pre-flight EIP-3009 guard + in-pool **Hinkal `Private Swap`** (`USDT`/`USDC`/`BNB` → `FDUSD`, ~8s) & **`Private Send Bridge`** (BSC → Base `USDC`).
2. **Hinkal WaaS (`X-Stamp` Ed25519)** fixed-bucket session tabs (`$0.50–$5.00`, `<50ms`/call, 0 plaintext key files) + **Delivery Guard** (blocks 503/500, rogue price jumps, stale data, prompt injections) settling via **`POST /private-send`**.
3. **Neutral Relayer + `POST /deposit-for-other` (`0 bps` fee)** for zero-doxx recovery and change re-shielding, verified by our live BSC RPC Zero-Link Graph Verifier.

Ships as a full monorepo: `@unlinked/core`, `@unlinked/relayer`, `@unlinked/middleware` (5-line Next.js/Express/Hono), `@unlinked/mcp` (6 safe tools), and a Next.js 15 app (`/`, `/scanner`, `/lab`, `/verify`, `/docs`).

## Pre-Submission Gate Checklist
- [x] Full local build, typecheck, and automated test suite green
- [x] Live read-only 50-token BSC Mainnet audit (`evidence/bsc-50-eip3009-audit.json`)
- [x] Live Hinkal GCP AMD SEV-SNP attestation check (`pnpm verify:mainnet`)
- [ ] Gated real-money BSC Mainnet proof run (`evidence/mainnet-proofs.json` Scenarios 2–6)
- [ ] Public GitHub push + Vercel deploy + 1080p demo video + X post
- [ ] Explicit Jallu ACC before HackQuest submission
