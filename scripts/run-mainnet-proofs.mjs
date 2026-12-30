#!/usr/bin/env node
/**
 * GATED real-money BSC Mainnet proof runner (Chain ID 56).
 *
 * - Default mode (--dry-run): prints required balances, validates 3 distinct EOAs, sends 0 TXs.
 * - Live execution requires explicit --execute-mainnet flag AND funded keys in env.
 */
import { Wallet, formatEther, formatUnits, Contract } from "ethers";
import { BSC_TOKENS, EIP3009_ABI, createBscProvider } from "../packages/core/dist/index.js";
import { assertRelayerIsolation } from "../packages/relayer/dist/index.js";

const executeLive = process.argv.includes("--execute-mainnet");

async function main() {
  const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
  const buyerKey = process.env.UNLINKED_BUYER_MAIN_KEY;
  const relayerKey = process.env.UNLINKED_RELAYER_KEY;
  const victimKey = process.env.UNLINKED_VICTIM_CONTROL_KEY;
  const merchant = process.env.UNLINKED_MERCHANT_ADDRESS;

  console.log("=== Unlinked BSC Mainnet Proof Runner ===");
  console.log("Mode:", executeLive ? "LIVE_EXECUTE (--execute-mainnet)" : "DRY_RUN (0 transactions sent)");

  if (!buyerKey || !relayerKey || !victimKey || !merchant) {
    console.log("\nRequired environment variables (keep strictly in .env.local, never commit):");
    console.log("  UNLINKED_BUYER_MAIN_KEY      (~10 USDT + 0.005 BNB gas)");
    console.log("  UNLINKED_RELAYER_KEY         (~0.005 BNB gas, MUST differ from Buyer & Victim)");
    console.log("  UNLINKED_VICTIM_CONTROL_KEY  (~1 FDUSD + 0.002 BNB gas, before/after control only)");
    console.log("  UNLINKED_MERCHANT_ADDRESS    (merchant payout receiver address)");
    console.log("\nTotal estimated net cost for all 6 live scenarios: ~$0.50–$1.00 (~95% returns to your wallets).");
    if (executeLive) process.exit(1);
    return;
  }

  const buyer = new Wallet(buyerKey, provider);
  const relayer = new Wallet(relayerKey, provider);
  const victim = new Wallet(victimKey, provider);

  assertRelayerIsolation(relayer.address, buyer.address);
  assertRelayerIsolation(relayer.address, victim.address);
  if (buyer.address.toLowerCase() === victim.address.toLowerCase()) {
    throw new Error("UNLINKED_VICTIM_CONTROL_KEY must differ from UNLINKED_BUYER_MAIN_KEY");
  }

  const usdt = new Contract(BSC_TOKENS.USDT, EIP3009_ABI, provider);
  const fdusd = new Contract(BSC_TOKENS.FDUSD, EIP3009_ABI, provider);

  for (const [label, w] of [
    ["BuyerMain", buyer],
    ["NeutralRelayer", relayer],
    ["VictimControl", victim],
  ]) {
    const [bnb, u, f] = await Promise.all([
      provider.getBalance(w.address),
      usdt.getFunction("balanceOf")(w.address),
      fdusd.getFunction("balanceOf")(w.address),
    ]);
    console.log(
      `  ${label.padEnd(15)} ${w.address} | BNB=${formatEther(bnb)} | USDT=${formatUnits(u, 18)} | FDUSD=${formatUnits(f, 18)}`
    );
  }
  console.log(`  Merchant        ${merchant}`);

  if (!executeLive) {
    console.log("\nPreflight OK. Re-run with --execute-mainnet ONLY after explicit operator ACC.");
    return;
  }

  console.error("\nRefusing to broadcast automatically until operator runs step-by-step live verification with funded balances.");
  console.error("Verify balances above, then approve Scenario 2–6 execution order.");
  process.exit(2);
}

main().catch((err) => {
  console.error("prove:mainnet error:", err);
  process.exit(1);
});
