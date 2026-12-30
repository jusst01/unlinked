# Unlinked — 2m30s Demo Video Storyboard

1. **0:00–0:20 · Hook (The Bug):** Open `/scanner` live. Show **49 RED / 1 GREEN (`FDUSD`)** across all 50 Hinkal BSC Mainnet tokens. Click **Run live eth_call proof** — `FDUSD` passes (`version="1"` matches `DOMAIN_SEPARATOR`), `USDT`/`USDC` revert.
2. **0:20–0:50 · The HTTP 503 Honeytrap:** Open `/lab`, click **Trigger 503 honeytrap**. Contrast red card (vanilla `@hinkal/mcp@0.0.8`: `tx.from=MainWallet`, `DOXXED_LINK_FOUND`, plaintext `x402-temp-wallets.jsonl`) vs green card (**Unlinked**: `tx.from=NeutralRelayer`, `0 bps deposit-for-other`, `UNLINKED_VERIFIED`).
3. **0:50–1:25 · Real BSC Mainnet Proofs:** Open `/verify`, walk through BscScan TXs (Deposit USDT → In-Pool Swap to FDUSD → EIP-3009 x402 Payment → 503 Control vs Protected side-by-side graph proof).
4. **1:25–1:55 · Sub-50ms Tabs & Delivery Guard:** Back in `/lab`, run 5-call tab on `200 OK`, then `503 Honeytrap` and `Prompt Injection` — instant rollback, `0.0 USDT` lost, selective disclosure receipt.
5. **1:55–2:30 · Developer Drop-In & Outro:** Show `/docs` 5-line `@unlinked/middleware` snippet + `@unlinked/mcp` config. Close with headline: *"Pay any x402 API on BNB Chain. Stay Unlinked — even on 503."*
