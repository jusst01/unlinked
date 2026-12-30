# Judge Verification Map (`JUDGES.md`)

Quickest path to verify every claim made by **Unlinked** (zero wallet or API key required):

```bash
pnpm install && pnpm build && pnpm test && pnpm verify:mainnet
```

| Claim | How to Verify | Expected Proof |
|---|---|---|
| Only **1 / 50** Hinkal BSC Mainnet tokens implements EIP-3009 (`FDUSD`) | Inspect `evidence/bsc-50-eip3009-audit.json` or open `/scanner` and click **Run live eth_call proof** | `FDUSD` `value=0` `staticCall` **PASS** (`version="1"` matches `DOMAIN_SEPARATOR`); `USDT`/`USDC` **REVERT**; `WBNB` fallback rejected |
| Hinkal production contracts & enclave are live on BSC Mainnet (56) | Run `pnpm verify:mainnet` or check top telemetry bar | `Hinkal.sol` `0x7cb6…Cfa4`, `HinkalHelper` `0x22EC…1fD95`, GCP AMD SEV-SNP JWT nonce echo verified |
| Vanilla `@hinkal/mcp@0.0.8` 503 recovery doxxes `MainWallet` | Open `/lab` → **Trigger 503 honeytrap** | Control report: `DOXXED_LINK_FOUND` (`mainWalletAppearances=1+`); Unlinked report: `UNLINKED_VERIFIED` (`mainWalletAppearances=0`, `reenteredHinkalPool=true`) |
| Fixed-bucket tabs eliminate exact-amount leaks & rollback on 503/500/injection | Open `/lab` → **Run 5-call tab** across all 4 scenarios | 5 Ed25519 calls in `<50ms` total; `503`/`500`/injection rolled back (`0.0 USDT` spent); change split flagged for `0 bps` `deposit-for-other` |
| Drop-in server middleware & safe MCP server | `pnpm test` (`@unlinked/middleware` + `@unlinked/mcp`) | Dual-scheme `HTTP 402` (`exact` FDUSD + `unlinked-tab`), replay rejected, 6 MCP tools green |
| Real-money BSC Mainnet TX proofs (Scenarios 2–6) | Check `/verify` or `evidence/mainnet-proofs.json` | Honestly marked `AWAITING_FUNDED_EXECUTION` until operator funds 3 isolated EOAs & approves `pnpm prove:mainnet` |
