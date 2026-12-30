#!/usr/bin/env node
/**
 * Safe isolated BSC Mainnet test-wallet initializer for Unlinked.
 *
 * - Never overwrites an existing .env.local that already defines the 4 keys.
 * - Writes newly generated private keys strictly to .env.local with chmod 0600.
 * - Prints ONLY the 4 public 0x... deposit addresses and live balances.
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Contract, Wallet, formatEther, formatUnits } from "ethers";
import { BSC_TOKENS, EIP3009_ABI, createBscProvider } from "../packages/core/dist/index.js";
import { assertRelayerIsolation } from "../packages/relayer/dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const envPath = path.join(repoRoot, ".env.local");

function parseEnvFile(content) {
  const out = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

async function main() {
  const existing = existsSync(envPath) ? parseEnvFile(readFileSync(envPath, "utf8")) : {};
  const hasAllKeys =
    Boolean(existing.UNLINKED_BUYER_MAIN_KEY) &&
    Boolean(existing.UNLINKED_RELAYER_KEY) &&
    Boolean(existing.UNLINKED_VICTIM_CONTROL_KEY) &&
    Boolean(existing.UNLINKED_MERCHANT_ADDRESS);

  let envObj = { ...existing };
  let created = false;

  if (!hasAllKeys) {
    const buyer = Wallet.createRandom();
    const relayer = Wallet.createRandom();
    const victim = Wallet.createRandom();
    const merchant = Wallet.createRandom();

    assertRelayerIsolation(relayer.address, buyer.address);
    assertRelayerIsolation(relayer.address, victim.address);
    assertRelayerIsolation(relayer.address, merchant.address);

    envObj = {
      ...existing,
      BSC_MAINNET_RPC_URL: existing.BSC_MAINNET_RPC_URL || "https://bsc-dataseed.binance.org/",
      UNLINKED_BUYER_MAIN_KEY: existing.UNLINKED_BUYER_MAIN_KEY || buyer.privateKey,
      UNLINKED_RELAYER_KEY: existing.UNLINKED_RELAYER_KEY || relayer.privateKey,
      UNLINKED_VICTIM_CONTROL_KEY: existing.UNLINKED_VICTIM_CONTROL_KEY || victim.privateKey,
      UNLINKED_MERCHANT_KEY: existing.UNLINKED_MERCHANT_KEY || merchant.privateKey,
      UNLINKED_MERCHANT_ADDRESS: existing.UNLINKED_MERCHANT_ADDRESS || merchant.address,
    };

    const lines = [
      "# Unlinked isolated BSC Mainnet test wallets (chmod 600, gitignored — NEVER COMMIT)",
      ...Object.entries(envObj).map(([k, v]) => `${k}=${v}`),
      "",
    ];
    writeFileSync(envPath, lines.join("\n"), { encoding: "utf8", mode: 0o600 });
    chmodSync(envPath, 0o600);
    created = true;
  } else {
    chmodSync(envPath, 0o600);
  }

  const buyerAddr = new Wallet(envObj.UNLINKED_BUYER_MAIN_KEY).address;
  const relayerAddr = new Wallet(envObj.UNLINKED_RELAYER_KEY).address;
  const victimAddr = new Wallet(envObj.UNLINKED_VICTIM_CONTROL_KEY).address;
  const merchantAddr = envObj.UNLINKED_MERCHANT_KEY
    ? new Wallet(envObj.UNLINKED_MERCHANT_KEY).address
    : envObj.UNLINKED_MERCHANT_ADDRESS;

  // Enforce 4-way isolation
  assertRelayerIsolation(relayerAddr, buyerAddr);
  assertRelayerIsolation(relayerAddr, victimAddr);
  assertRelayerIsolation(relayerAddr, merchantAddr);
  const uniqueCount = new Set([
    buyerAddr.toLowerCase(),
    relayerAddr.toLowerCase(),
    victimAddr.toLowerCase(),
    merchantAddr.toLowerCase(),
  ]).size;
  if (uniqueCount !== 4) {
    throw new Error("Expected 4 distinct EOA addresses for Unlinked mainnet proofs.");
  }

  const provider = createBscProvider(envObj.BSC_MAINNET_RPC_URL);
  const usdt = new Contract(BSC_TOKENS.USDT, EIP3009_ABI, provider);
  const fdusd = new Contract(BSC_TOKENS.FDUSD, EIP3009_ABI, provider);

  console.log("=== Unlinked BSC Mainnet Test Wallets ===");
  console.log(
    created
      ? `Created 4 fresh isolated EOAs -> ${envPath} (mode 0600, gitignored)`
      : `Loaded existing 4 isolated EOAs from ${envPath} (mode 0600, not overwritten)`
  );
  console.log("Private keys are NEVER printed.\n");

  const specs = [
    ["BuyerMain", buyerAddr, "2.00 FDUSD + 0.0015 BNB (~$2.70)"],
    ["NeutralRelayer", relayerAddr, "0.0015 BNB ONLY (~$0.70, must stay isolated)"],
    ["VictimControl", victimAddr, "0.25 FDUSD + 0.0006 BNB (~$0.52, 503 control)"],
    ["MerchantReceiver", merchantAddr, "0 upfront (receives test payouts, 100% sweepable back)"],
  ];

  for (const [label, addr, target] of specs) {
    const [bnb, u, f] = await Promise.all([
      provider.getBalance(addr).catch(() => null),
      usdt.getFunction("balanceOf")(addr).catch(() => null),
      fdusd.getFunction("balanceOf")(addr).catch(() => null),
    ]);
    const balStr =
      bnb === null
        ? "RPC unavailable"
        : `BNB=${formatEther(bnb)} | USDT=${formatUnits(u, 18)} | FDUSD=${formatUnits(f, 18)}`;
    console.log(`${label.padEnd(17)} ${addr}`);
    console.log(`  Target funding: ${target}`);
    console.log(`  Live balance  : ${balStr}\n`);
  }
}

main().catch((err) => {
  console.error("init:wallets error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
