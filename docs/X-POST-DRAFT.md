# X Post Draft — Unlinked (GATED — DO NOT POST WITHOUT JALLU ACC)

We audited all 50 Hinkal tokens on BNB Chain mainnet and read `@hinkal/mcp@0.0.8` line by line.

Two real bugs broke private `x402` on BSC:
1. Only **1 / 50 tokens** (`FDUSD`) supports EIP-3009. `USDT`, `USDC`, `BNB`, `DAI` all revert — yet vanilla `@hinkal/mcp` unshields them to 0-gas temp wallets where recovery also reverts.
2. Returning `HTTP 503` once forces `recover_x402_temp_wallets` to sweep `Temp → MainWallet` from your main wallet — doxxing you on BscScan while leaving plaintext keys in `x402-temp-wallets.jsonl`.

So we built **Unlinked**:
- Pre-flight EIP-3009 guard + in-pool Hinkal Swap (`USDT/BNB → FDUSD`)
- Fixed-bucket Ed25519 shielded tabs (`<50ms`/call, 0 wei unshielded on 503)
- Neutral Relayer + `0 bps` Hinkal `deposit-for-other` recovery (0 MainWallet edges)
- Drop-in 5-line Next.js/Express/Hono middleware + safe `@unlinked/mcp`

Live BSC 50-token scanner & 503 Honeytrap Attack Lab: `[LIVE_URL]`
Code: `[GITHUB_URL]`

Built for the @BNBCHAIN Privacy Hackathon (@HinkalProtocol track).
