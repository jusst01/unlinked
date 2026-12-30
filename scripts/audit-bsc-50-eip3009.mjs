#!/usr/bin/env node
/**
 * Live read-only BSC Mainnet audit of ALL 50 Hinkal-supported tokens.
 * Writes evidence/bsc-50-eip3009-audit.json.
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Wallet, parseUnits } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  buildTransferWithAuthorization,
  createBscProvider,
  resolveEip3009Domain,
  scanAllHinkalBscTokens,
  signTransferWithAuthorization,
  simulateTransferWithAuthorization,
} from "../packages/core/dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

async function main() {
  const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
  console.log("Scanning all Hinkal BSC Mainnet (56) tokens...");
  const scan = await scanAllHinkalBscTokens(provider, { batchSize: 6 });

  const signer = Wallet.createRandom();
  const to = "0x000000000000000000000000000000000000dEaD";
  const fdusdDomain = await resolveEip3009Domain(provider, BSC_TOKENS.FDUSD, BSC_MAINNET_CHAIN_ID);
  const fdusdAuth0 = buildTransferWithAuthorization({ from: signer.address, to, valueAtomic: 0n });
  const fdusdSig0 = await signTransferWithAuthorization(signer, fdusdDomain, fdusdAuth0);
  const fdusdSim0 = await simulateTransferWithAuthorization(provider, BSC_TOKENS.FDUSD, fdusdAuth0, fdusdSig0.signature);

  const fdusdAuthNZ = buildTransferWithAuthorization({ from: signer.address, to, valueAtomic: parseUnits("0.01", 18) });
  const fdusdSigNZ = await signTransferWithAuthorization(signer, fdusdDomain, fdusdAuthNZ);
  const fdusdSimNZ = await simulateTransferWithAuthorization(provider, BSC_TOKENS.FDUSD, fdusdAuthNZ, fdusdSigNZ.signature);

  const testUnsupported = async (symbol, address, name) => {
    const auth = buildTransferWithAuthorization({ from: signer.address, to, valueAtomic: parseUnits("0.01", 18) });
    const sig = await signTransferWithAuthorization(
      signer,
      { name, version: "1", chainId: BSC_MAINNET_CHAIN_ID, verifyingContract: address },
      auth
    );
    const sim = await simulateTransferWithAuthorization(provider, address, auth, sig.signature);
    return { symbol, address, ...sim };
  };

  const [usdtSim, usdcSim] = await Promise.all([
    testUnsupported("USDT", BSC_TOKENS.USDT, "Tether USD"),
    testUnsupported("USDC", BSC_TOKENS.USDC, "USD Coin"),
  ]);

  const artifact = {
    ...scan,
    liveStaticCallProofs: {
      ephemeralSigner: signer.address,
      fdusd: {
        address: BSC_TOKENS.FDUSD,
        resolvedDomain: fdusdDomain,
        value0StaticCall: fdusdSim0,
        value001StaticCall: fdusdSimNZ,
      },
      usdt: usdtSim,
      usdc: usdcSim,
    },
  };

  await mkdir(path.join(rootDir, "evidence"), { recursive: true });
  const outPath = path.join(rootDir, "evidence", "bsc-50-eip3009-audit.json");
  await writeFile(outPath, JSON.stringify(artifact, null, 2) + "\n", "utf8");

  console.log(`Done! Block #${scan.blockNumber}`);
  console.log(`  Total tokens:      ${scan.totalTokens}`);
  console.log(`  EIP-3009 PASS:     ${scan.eip3009Count}/${scan.totalTokens} -> ${scan.tokens.filter((t) => t.supportsEip3009).map((t) => t.symbol).join(", ")}`);
  console.log(`  EIP-2612 nonces(): ${scan.eip2612Count}/${scan.totalTokens}`);
  console.log(`  FDUSD value=0:     ${fdusdSim0.passed ? "PASS" : fdusdSim0.revertReason}`);
  console.log(`  FDUSD value=0.01:  ${fdusdSimNZ.revertReason}`);
  console.log(`  USDT value=0.01:   ${usdtSim.revertReason}`);
  console.log(`  USDC value=0.01:   ${usdcSim.revertReason}`);
  console.log(`  Saved -> ${outPath}`);
}

main().catch((err) => {
  console.error("audit:bsc50 failed:", err);
  process.exit(1);
});
