# Unlinked v0.2.0 — 2m30s Demo Video Storyboard

1. **0:00–0:25 · The Glass-Bank-Account Problem on BNB Chain:** Open `/` (`https://unlinked-eta.vercel.app`). Explain why everyday users, freelancers, treasuries, and soulbound **Binance Agentic Wallets (`name.ai` / ERC-8004)** cannot afford public `0x...` payment links or one-way-only private sends that break on refunds.
2. **0:25–1:25 · Live Demo on `/pay` (Full Two-Way Loop):**
   - Connect MetaMask (BSC Mainnet `56`) & click **Unlock Hinkal Enclave (0 gas)** to reveal Stealth Handle (`recipientInfo`).
   - Tab **Request & Refund**: create a `0 bps` **Stealth Invoice** (show receiver `0x` address is hidden in `?req=...`).
   - Tab **Send**: open/paste the Stealth Invoice, show the **Active Anti-Leak Guard** warning on `147.83` and clicking a round bucket (`10`), keep **Attach Encrypted Return Envelope** checked, and show post-payment **Return Envelope (`unlinked_ret_v1_...`)**.
   - Tab **Request & Refund**: paste the Return Envelope into **1-Click Blind Refund (`0 bps`)** and download the **Selective Disclosure Receipt (JSON / CSV)**.
3. **1:25–2:05 · Live BscScan & `/verify` Leak Checker:** Open `/verify` (and Tab 3 **Vault & Leak Check** on `/pay`). Verify `0 MainWallet edges` vs Control `DOXXED_LINK_FOUND`, walk through the **Honest Privacy Threat Model & Limits** table, and flash `/lab` (503 Honeytrap) + `/scanner` (1/50 BSC EIP-3009).
4. **2:05–2:30 · Developer & Agentic Wallet Rail (`/docs`):** Show `attachPrivateSettlementMetadata` + `evaluatePrivateJobSettlement` (`bnbagent-sdk` ERC-8004/ERC-8183 → `0 bps` Blind Refund on prompt injection), 5-line `x402` middleware, and safe `@unlinked/mcp`. Close on the core line: *"Send, Receive & Refund Privately on BNB Chain — Without Exposing Either Wallet."*
