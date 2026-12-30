# Judge Verification Map (`JUDGES.md`)

Verify **Unlinked v0.2.0** in under 60 seconds with zero wallet or API key required:

- **Live App:** https://unlinked-eta.vercel.app
- **Unlinked Pay (Product):** https://unlinked-eta.vercel.app/pay
- **Proof Ledger & Threat Model:** https://unlinked-eta.vercel.app/verify
- **Developer & Agentic Docs:** https://unlinked-eta.vercel.app/docs
- **GitHub:** https://github.com/jusst01/unlinked

```bash
pnpm install && pnpm build && pnpm typecheck && pnpm test && pnpm verify:mainnet
```

## Mapping to Hinkal's 4 Judging Criteria

| Criterion | How to Verify | Expected Result |
|---|---|---|
| **1. Real-world usefulness** | Open `/pay` (`Send`, `Request & Refund`, `Vault & Leak Check`) | PayPal.me-style Stealth Links, fixed-amount Stealth Invoices, multi-recipient splits, 1-click Blind Refunds (`0 bps`), selective SHA-256 receipts (JSON/CSV), plus `bnbagent-sdk` / Binance Agentic Wallet adapter in `/docs` |
| **2. End-to-end integration** | Run `pnpm verify:mainnet` & `pnpm prove:mainnet` (dry-run) | Live BSC Mainnet RPC, `Hinkal.sol` `0x7cb6…Cfa4`, `HinkalHelper` `0x22EC…1fD95`, live GCP AMD SEV-SNP `/attestation` nonce echo, live `/create-session` + `/recipient-info` + `/balance` + `/get-fee` HTTP 200 |
| **3. Privacy design (with limits)** | Check `/verify` threat-model table + test `POST /api/leak-check` | Clear statement of what is protected (`MainWallet ↔ Counterparty`, receiver treasury, refund return path, 503 sweep) AND honest residual limits (amount/timing correlation, enclave/relayer liveness, KYT screening) |
| **4. Usability** | Navigate top bar (`Pay \| Verify \| Docs`) | Calm 3-tab `/pay` workspace; Active Anti-Leak Guard warns on unique decimals (e.g. `147.83`) with 1-click round bucket chips; deep evidence kept tidy under `/lab` & `/scanner` |

## Engineering Proof & Ecosystem Moat (Deep Technical Evidence)

| Evidence | Location | Verification |
|---|---|---|
| Only **1 / 50** Hinkal BSC Mainnet tokens implements EIP-3009 (`FDUSD`) | `/scanner` & `evidence/bsc-50-eip3009-audit.json` | `FDUSD` `value=0` `staticCall` **PASS** (`version="1"` matches `DOMAIN_SEPARATOR`); `USDT`/`USDC` **REVERT**; `WBNB` fallback rejected |
| Vanilla `@hinkal/mcp@0.0.8` 503 recovery doxxes `MainWallet` | `/lab` (**Trigger 503 honeytrap**) | Control: `DOXXED_LINK_FOUND` vs Unlinked: `UNLINKED_VERIFIED` (`mainWalletAppearances=0`, `0 bps deposit-for-other`) |
| Live BSC TX Leak Checker API | `/pay` (Tab 3) & `POST /api/leak-check` | Rejects malformed hash/address (`400`); inspects real `tx.from/to` + ERC-20 `Transfer` logs via BSC RPC |
| Real-money BSC Mainnet TX proofs | `/verify` & `evidence/mainnet-proofs.json` | Honestly marked `AWAITING_FUNDED_EXECUTION` until operator funds 4 isolated EOAs & approves `pnpm prove:mainnet --execute-mainnet --confirm-spend` |
