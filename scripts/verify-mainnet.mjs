#!/usr/bin/env node
/**
 * Zero-key judge verifier for Unlinked on live BSC Mainnet (Chain ID 56) + Hinkal Enclave.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Wallet } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  HINKAL_BSC_CONTRACTS,
  HinkalApiClient,
  buildTransferWithAuthorization,
  createBscProvider,
  probeTokenEip3009,
  resolveEip3009Domain,
  signTransferWithAuthorization,
  simulateTransferWithAuthorization,
} from "../packages/core/dist/index.js";
import { verifyZeroLinkOnChain } from "../packages/relayer/dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;
const check = (label, ok, detail = "") => {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
};

async function main() {
  const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
  const hinkal = new HinkalApiClient({ baseUrl: process.env.HINKAL_API_URL });

  const block = await provider.getBlockNumber();
  check("BSC Mainnet RPC reachable", block > 0, `block #${block}`);

  const [coreCode, helperCode] = await Promise.all([
    provider.getCode(HINKAL_BSC_CONTRACTS.hinkalCore),
    provider.getCode(HINKAL_BSC_CONTRACTS.hinkalHelper),
  ]);
  check("Hinkal Core bytecode live", coreCode.length > 10, HINKAL_BSC_CONTRACTS.hinkalCore);
  check("Hinkal Helper bytecode live", helperCode.length > 10, HINKAL_BSC_CONTRACTS.hinkalHelper);

  const ping = await hinkal.ping();
  check("Hinkal API enclave ping", ping.status === "success", ping.message);

  const nonce = crypto.randomUUID();
  const att = await hinkal.fetchAndVerifyAttestation(nonce);
  check("GCP AMD SEV-SNP attestation nonce echo", att.verified, `digest=${att.imageDigest?.slice(0, 22)}...`);

  const [fdusd, usdt, usdc, wbnb] = await Promise.all([
    probeTokenEip3009(provider, BSC_TOKENS.FDUSD, { symbol: "FDUSD" }),
    probeTokenEip3009(provider, BSC_TOKENS.USDT, { symbol: "USDT" }),
    probeTokenEip3009(provider, BSC_TOKENS.USDC, { symbol: "USDC" }),
    probeTokenEip3009(provider, BSC_TOKENS.WBNB, { symbol: "WBNB" }),
  ]);
  check("FDUSD supports EIP-3009", fdusd.supportsEip3009 && fdusd.matchedVersion === "1", `version=${fdusd.matchedVersion}`);
  check("USDT lacks EIP-3009", !usdt.supportsEip3009);
  check("USDC lacks EIP-3009", !usdc.supportsEip3009);
  check("WBNB not misclassified (fallback guard)", !wbnb.supportsEip3009);

  const signer = Wallet.createRandom();
  const domain = await resolveEip3009Domain(provider, BSC_TOKENS.FDUSD, BSC_MAINNET_CHAIN_ID);
  const auth0 = buildTransferWithAuthorization({
    from: signer.address,
    to: "0x000000000000000000000000000000000000dEaD",
    valueAtomic: 0n,
  });
  const sig0 = await signTransferWithAuthorization(signer, domain, auth0);
  const sim0 = await simulateTransferWithAuthorization(provider, BSC_TOKENS.FDUSD, auth0, sig0.signature);
  check("FDUSD EIP-3009 staticCall(value=0)", sim0.passed);

  // Verify evidence/mainnet-proofs.json if real TXs have been populated
  try {
    const raw = await readFile(path.join(rootDir, "evidence", "mainnet-proofs.json"), "utf8");
    const proofs = JSON.parse(raw);
    if (proofs.status === "VERIFIED_MAINNET" && proofs.honeytrapGraphCheck) {
      const { tempWallet, mainWallet, txHashes } = proofs.honeytrapGraphCheck;
      const graph = await verifyZeroLinkOnChain({ provider, tempWallet, mainWallet, txHashes });
      check("Mainnet zero-link graph proof", !graph.isDoxxed && graph.reenteredHinkalPool, graph.verdict);
    } else {
      console.log(`INFO  Real-money TX proofs status: ${proofs.status} (run gated pnpm prove:mainnet after funding)`);
    }
  } catch {
    console.log("INFO  evidence/mainnet-proofs.json not found yet");
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("verify:mainnet error:", err);
  process.exit(1);
});
