#!/usr/bin/env node
/**
 * Safe reclaim/sweep script for Unlinked isolated BSC Mainnet test wallets
 * AND any ephemeral wallets recorded in .unlinked-ephemeral-recovery.json.
 *
 * - Default mode (--dry-run): prints live shielded (Hinkal) and public balances. Sends 0 TXs.
 * - Live sweep requires: --execute --confirm-sweep --to=0x<TargetAddress>
 * - Private keys are loaded from disk and NEVER printed.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Contract,
  Interface,
  Wallet,
  formatEther,
  formatUnits,
  isAddress,
  parseUnits,
} from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  EIP3009_ABI,
  FDUSD_EIP3009_VERIFIED,
  HinkalApiClient,
  NEUTRAL_RELAYER_MICRO_GAS_DRIP_WEI,
  buildTransferWithAuthorization,
  createBscProvider,
  openHinkalSessionWithWallet,
  signTransferWithAuthorization,
} from "../packages/core/dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const envPath = path.join(repoRoot, ".env.local");
const recoveryPath = path.join(repoRoot, ".unlinked-ephemeral-recovery.json");

const ERC20_IFACE = new Interface([
  "function balanceOf(address owner) view returns (uint256)",
  "function transfer(address to, uint256 value) external returns (bool)",
]);
const EIP3009_IFACE = new Interface(EIP3009_ABI);

const TOKENS = [
  { symbol: "FDUSD", address: BSC_TOKENS.FDUSD },
  { symbol: "USDT", address: BSC_TOKENS.USDT },
  { symbol: "USDC", address: BSC_TOKENS.USDC },
];

const args = process.argv.slice(2);
const executeLive = args.includes("--execute");
const confirmSweep = args.includes("--confirm-sweep");
const toArg = args.find((a) => a.startsWith("--to="));
const targetAddress = toArg ? toArg.slice("--to=".length).trim() : "";

function loadEnvLocal() {
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, "utf8");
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
    if (!process.env[k]) {
      process.env[k] = v;
    }
  }
}

function loadEphemeralWallets(provider, seenAddresses) {
  if (!existsSync(recoveryPath)) return [];
  try {
    const list = JSON.parse(readFileSync(recoveryPath, "utf8"));
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      if (!item?.privateKey) continue;
      const w = new Wallet(String(item.privateKey), provider);
      if (seenAddresses.has(w.address.toLowerCase())) continue;
      seenAddresses.add(w.address.toLowerCase());
      out.push([`Ephemeral:${item.label || "temp"}`, w]);
    }
    return out;
  } catch {
    return [];
  }
}

function extractShieldedBalance(balanceRes, tokenAddress) {
  const list = balanceRes?.balances ?? [];
  const hit = list.find(
    (b) =>
      Number(b.chainId) === BSC_MAINNET_CHAIN_ID &&
      String(b.tokenAddress ?? "").toLowerCase() === tokenAddress.toLowerCase()
  );
  return hit ? BigInt(String(hit.balance ?? "0")) : 0n;
}

async function main() {
  loadEnvLocal();
  const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
  const buyerKey = process.env.UNLINKED_BUYER_MAIN_KEY;
  const relayerKey = process.env.UNLINKED_RELAYER_KEY;
  const victimKey = process.env.UNLINKED_VICTIM_CONTROL_KEY;
  const merchantKey = process.env.UNLINKED_MERCHANT_KEY;

  console.log("=== Unlinked BSC Mainnet Sweep-Back Utility ===");
  console.log("Mode:", executeLive ? "LIVE_SWEEP (--execute)" : "DRY_RUN (0 transactions sent)");

  if (!buyerKey || !relayerKey || !victimKey) {
    console.error("Missing test wallet keys in .env.local. Run: pnpm init:wallets");
    process.exit(1);
  }

  if (targetAddress && !isAddress(targetAddress)) {
    console.error(`Invalid --to address: ${targetAddress}`);
    process.exit(1);
  }

  const buyer = new Wallet(buyerKey, provider);
  const relayer = new Wallet(relayerKey, provider);
  const victim = new Wallet(victimKey, provider);
  const merchant = merchantKey ? new Wallet(merchantKey, provider) : null;

  const coreWallets = [
    ["BuyerMain", buyer],
    ["NeutralRelayer", relayer],
    ["VictimControl", victim],
    ...(merchant ? [["MerchantReceiver", merchant]] : []),
  ];
  const seen = new Set(coreWallets.map(([, w]) => w.address.toLowerCase()));
  const ephemeralWallets = loadEphemeralWallets(provider, seen);
  const allWallets = [...coreWallets, ...ephemeralWallets];

  const tokenContracts = Object.fromEntries(
    TOKENS.map((t) => [t.symbol, new Contract(t.address, ERC20_IFACE, provider)])
  );

  // Check shielded balances inside BuyerMain Hinkal account
  const api = new HinkalApiClient();
  let buyerSession = null;
  let shielded = { FDUSD: 0n, USDT: 0n };
  try {
    buyerSession = await openHinkalSessionWithWallet(api, buyer);
    const balRes = await api.getBalance(buyerSession, BSC_MAINNET_CHAIN_ID);
    shielded = {
      FDUSD: extractShieldedBalance(balRes, BSC_TOKENS.FDUSD),
      USDT: extractShieldedBalance(balRes, BSC_TOKENS.USDT),
    };
  } catch (err) {
    console.log("  Note: could not read Hinkal shielded balance:", err instanceof Error ? err.message : err);
  }

  console.log("\n--- Shielded Balances (Hinkal Pool, BuyerMain) ---");
  console.log(`  FDUSD=${formatUnits(shielded.FDUSD, 18)} | USDT=${formatUnits(shielded.USDT, 18)}`);

  console.log("\n--- Public Balances (Isolated + Ephemeral Recovery Wallets) ---");
  let totalBnb = 0n;
  const totals = { FDUSD: 0n, USDT: 0n, USDC: 0n };
  const snapshots = [];

  for (const [label, w] of allWallets) {
    const [bnb, f, u, c] = await Promise.all([
      provider.getBalance(w.address),
      tokenContracts.FDUSD.getFunction("balanceOf")(w.address),
      tokenContracts.USDT.getFunction("balanceOf")(w.address),
      tokenContracts.USDC.getFunction("balanceOf")(w.address),
    ]);
    const isEphemeral = label.startsWith("Ephemeral:");
    if (isEphemeral && bnb === 0n && f === 0n && u === 0n && c === 0n) {
      continue;
    }
    totalBnb += bnb;
    totals.FDUSD += f;
    totals.USDT += u;
    totals.USDC += c;
    snapshots.push({ label, wallet: w, bnb, FDUSD: f, USDT: u, USDC: c });
    console.log(
      `  ${label.padEnd(22)} ${w.address} | BNB=${formatEther(bnb)} | FDUSD=${formatUnits(f, 18)} | USDT=${formatUnits(u, 18)} | USDC=${formatUnits(c, 18)}`
    );
  }

  console.log("\n--- Total Reclaimable (Public + Shielded) ---");
  console.log(
    `  BNB=${formatEther(totalBnb)} | FDUSD=${formatUnits(totals.FDUSD + shielded.FDUSD, 18)} | USDT=${formatUnits(totals.USDT + shielded.USDT, 18)} | USDC=${formatUnits(totals.USDC, 18)}`
  );

  if (!executeLive) {
    console.log(
      "\nDry-run complete (0 TXs). To reclaim funds:\n  pnpm sweep:back --execute --confirm-sweep --to=0xYOUR_PERSONAL_BSC_WALLET"
    );
    return;
  }

  if (!confirmSweep || !targetAddress) {
    console.error("Refusing to sweep: pass --execute --confirm-sweep --to=0x<TargetAddress>.");
    process.exit(1);
  }

  const fdusdDomain = {
    name: FDUSD_EIP3009_VERIFIED.name,
    version: FDUSD_EIP3009_VERIFIED.version,
    chainId: BSC_MAINNET_CHAIN_ID,
    verifyingContract: BSC_TOKENS.FDUSD,
  };
  const recoveredTxs = [];

  // 1. Unshield any shielded FDUSD/USDT > 0.05 directly to --to (verified array schema + fee retry)
  const minShielded = parseUnits("0.05", 18);
  if (buyerSession) {
    for (const [sym, addr, bal] of [
      ["FDUSD", BSC_TOKENS.FDUSD, shielded.FDUSD],
      ["USDT", BSC_TOKENS.USDT, shielded.USDT],
    ]) {
      if (bal <= minShielded) continue;

      let feeWei = 0n;
      try {
        const feeRes = await api.getFee(buyerSession, {
          chainId: BSC_MAINNET_CHAIN_ID,
          feeToken: addr,
          tokenAddresses: [addr],
          externalActionId: "Transact",
        });
        if (feeRes?.feeAmount) feeWei = BigInt(String(feeRes.feeAmount));
      } catch {
        feeWei = 0n;
      }

      const attemptWithdraw = async (amountAtomic) => {
        console.log(`\nUnshielding ${formatUnits(amountAtomic, 18)} ${sym} from Hinkal -> ${targetAddress}...`);
        const wd = await api.executeWithdraw(buyerSession, {
          chainId: BSC_MAINNET_CHAIN_ID,
          tokenAddresses: [addr],
          amounts: [amountAtomic.toString()],
          recipientAddress: targetAddress,
          feeToken: addr,
        });
        if (wd.txHash) {
          recoveredTxs.push({ label: `unshield_${sym.toLowerCase()}`, hash: String(wd.txHash) });
          console.log(`  https://bscscan.com/tx/${wd.txHash}`);
        }
      };

      try {
        await attemptWithdraw(bal);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const retryAmt = feeWei > 0n ? bal - (feeWei * 14n) / 10n : 0n;
        if (msg.toLowerCase().includes("insufficient") && retryAmt > 0n) {
          console.log(`  Full withdraw hit fee reserve (${msg}); retrying net amount ${formatUnits(retryAmt, 18)} ${sym}...`);
          await attemptWithdraw(retryAmt);
        } else {
          console.error(`  Could not unshield ${sym}: ${msg}`);
        }
      }
    }
  }

  // 2. Sweep 100% of public FDUSD, USDT, USDC back to --to
  const lowGasThreshold = parseUnits("0.00008", 18);
  const feeData = await provider.getFeeData();
  const gasPrice = feeData.gasPrice ?? parseUnits("1", "gwei");

  for (const snap of snapshots) {
    if (snap.wallet.address.toLowerCase() === targetAddress.toLowerCase()) continue;
    let currentBnb = await provider.getBalance(snap.wallet.address);

    for (const tok of TOKENS) {
      const bal = snap[tok.symbol];
      if (bal === 0n) continue;

      if (tok.symbol === "FDUSD" && currentBnb < parseUnits("0.0001", 18)) {
        // Zero-gas EIP-3009 sweep submitted by NeutralRelayer (ideal for MerchantReceiver & ephemeral!)
        console.log(`\nSweeping ${formatUnits(bal, 18)} FDUSD from ${snap.label} via EIP-3009 (0 gas on source)...`);
        const auth = buildTransferWithAuthorization({
          from: snap.wallet.address,
          to: targetAddress,
          valueAtomic: bal,
          maxTimeoutSeconds: 600,
        });
        const signed = await signTransferWithAuthorization(snap.wallet, fdusdDomain, auth);
        const calldata = EIP3009_IFACE.encodeFunctionData(
          "transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)",
          [auth.from, auth.to, auth.value, auth.validAfter, auth.validBefore, auth.nonce, signed.v, signed.r, signed.s]
        );
        const tx = await relayer.sendTransaction({ to: BSC_TOKENS.FDUSD, data: calldata });
        await tx.wait();
        recoveredTxs.push({ label: `${snap.label}_FDUSD_eip3009`, hash: tx.hash });
        console.log(`  https://bscscan.com/tx/${tx.hash}`);
      } else {
        // Micro-gas drip fallback if wallet holds non-EIP-3009 USDT/USDC with near-zero BNB
        if (currentBnb < lowGasThreshold) {
          const dripSender =
            (await provider.getBalance(relayer.address)) > NEUTRAL_RELAYER_MICRO_GAS_DRIP_WEI * 2n
              ? relayer
              : buyer;
          if (dripSender.address.toLowerCase() !== snap.wallet.address.toLowerCase()) {
            console.log(`\nDripping micro-gas (${formatEther(NEUTRAL_RELAYER_MICRO_GAS_DRIP_WEI)} BNB) to ${snap.label} for ${tok.symbol} rescue...`);
            const dripTx = await dripSender.sendTransaction({
              to: snap.wallet.address,
              value: NEUTRAL_RELAYER_MICRO_GAS_DRIP_WEI,
              gasLimit: 21000n,
              gasPrice,
            });
            await dripTx.wait();
            recoveredTxs.push({ label: `${snap.label}_gas_drip`, hash: dripTx.hash });
            currentBnb = await provider.getBalance(snap.wallet.address);
          }
        }
        console.log(`\nTransferring ${formatUnits(bal, 18)} ${tok.symbol} from ${snap.label} -> ${targetAddress}...`);
        const c = new Contract(tok.address, ERC20_IFACE, snap.wallet);
        const tx = await c.getFunction("transfer")(targetAddress, bal);
        await tx.wait();
        recoveredTxs.push({ label: `${snap.label}_${tok.symbol}`, hash: tx.hash });
        console.log(`  https://bscscan.com/tx/${tx.hash}`);
        currentBnb = await provider.getBalance(snap.wallet.address);
      }
    }
  }

  // 3. Sweep remaining native BNB (keeping gas buffer for the tx itself)
  const freshFee = await provider.getFeeData();
  const sweepGasPrice = freshFee.gasPrice ?? gasPrice;
  const bufferWei = (21000n * sweepGasPrice * 15n) / 10n;

  for (const [label, w] of allWallets) {
    if (w.address.toLowerCase() === targetAddress.toLowerCase()) continue;
    const bnb = await provider.getBalance(w.address);
    if (bnb <= bufferWei) continue;
    const sendWei = bnb - bufferWei;
    console.log(`\nSweeping ${formatEther(sendWei)} BNB from ${label} -> ${targetAddress}...`);
    const tx = await w.sendTransaction({
      to: targetAddress,
      value: sendWei,
      gasLimit: 21000n,
      gasPrice: sweepGasPrice,
    });
    await tx.wait();
    recoveredTxs.push({ label: `${label}_BNB`, hash: tx.hash });
    console.log(`  https://bscscan.com/tx/${tx.hash}`);
  }

  console.log(`\nSweep complete. ${recoveredTxs.length} TX(s) broadcast.`);
  for (const t of recoveredTxs) {
    console.log(`  ${t.label}: https://bscscan.com/tx/${t.hash}`);
  }
}

main().catch((err) => {
  console.error("sweep:back error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
