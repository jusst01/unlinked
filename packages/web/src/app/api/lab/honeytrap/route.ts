import { NextResponse } from "next/server";
import { Wallet, parseUnits } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  FDUSD_EIP3009_VERIFIED,
  HINKAL_BSC_CONTRACTS,
  buildTransferWithAuthorization,
  signTransferWithAuthorization,
} from "@unlinked/core";
import {
  analyzeEdgesForLeakage,
  buildVanillaMcpVulnerableRecoveryCalldata,
  prepareTrappedTokenRescuePlan,
} from "@unlinked/relayer";
import { readEvidenceJson } from "@/lib/evidence-loader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { token?: "FDUSD" | "USDT" };
    const token = body.token === "USDT" ? "USDT" : "FDUSD";

    const buyerMain = Wallet.createRandom().address;
    const victimMain = Wallet.createRandom().address;
    const neutralRelayer = Wallet.createRandom().address;
    const tempVictim = Wallet.createRandom();
    const tempProtected = Wallet.createRandom();
    const amountAtomic = parseUnits("0.50", 18);

    // 1. Control: Exact vulnerable @hinkal/mcp@0.0.8 wd() recovery path
    const domain = {
      name: FDUSD_EIP3009_VERIFIED.name,
      version: FDUSD_EIP3009_VERIFIED.version,
      chainId: BSC_MAINNET_CHAIN_ID,
      verifyingContract: BSC_TOKENS.FDUSD,
    };
    const victimAuth = buildTransferWithAuthorization({
      from: tempVictim.address,
      to: victimMain,
      valueAtomic: amountAtomic,
    });
    const victimSig = await signTransferWithAuthorization(tempVictim, domain, victimAuth);
    const vanilla = buildVanillaMcpVulnerableRecoveryCalldata({
      tempWallet: tempVictim.address,
      victimMainWallet: victimMain,
      amountAtomic,
      authorization: victimAuth,
      signature: victimSig.signature,
    });

    const vanillaGraph = analyzeEdgesForLeakage({
      tempWallet: tempVictim.address,
      mainWallet: victimMain,
      txHashesChecked: ["simulated-control-tx"],
      edges: [
        { txHash: "simulated-control-tx", kind: "tx_from_to", from: victimMain, to: BSC_TOKENS.FDUSD },
        {
          txHash: "simulated-control-tx",
          kind: "erc20_transfer",
          from: tempVictim.address,
          to: victimMain,
          value: amountAtomic.toString(),
        },
      ],
    });

    // 2. Protected: Unlinked Neutral Relayer + Hinkal deposit-for-other (0 bps)
    const protectedPlan =
      token === "FDUSD"
        ? {
            mode: "eip3009-zero-gas-drip" as const,
            gasDripWei: "0",
            feeBps: 0 as const,
            tempWallet: tempProtected.address,
            neutralRelayer,
            hinkalPool: HINKAL_BSC_CONTRACTS.hinkalCore,
          }
        : prepareTrappedTokenRescuePlan({
            tempWallet: tempProtected.address,
            neutralRelayerAddress: neutralRelayer,
            buyerMainWalletAddress: buyerMain,
            tokenAddress: BSC_TOKENS.USDT,
            amountAtomic,
          });

    const protectedGraph = analyzeEdgesForLeakage({
      tempWallet: tempProtected.address,
      mainWallet: buyerMain,
      txHashesChecked: ["simulated-sweep-tx", "simulated-reshield-tx"],
      edges: [
        {
          txHash: "simulated-sweep-tx",
          kind: "tx_from_to",
          from: neutralRelayer,
          to: token === "FDUSD" ? BSC_TOKENS.FDUSD : BSC_TOKENS.USDT,
        },
        {
          txHash: "simulated-sweep-tx",
          kind: "erc20_transfer",
          from: tempProtected.address,
          to: neutralRelayer,
          value: amountAtomic.toString(),
        },
        {
          txHash: "simulated-reshield-tx",
          kind: "tx_from_to",
          from: neutralRelayer,
          to: HINKAL_BSC_CONTRACTS.hinkalCore,
        },
        {
          txHash: "simulated-reshield-tx",
          kind: "erc20_transfer",
          from: neutralRelayer,
          to: HINKAL_BSC_CONTRACTS.hinkalCore,
          value: amountAtomic.toString(),
        },
      ],
    });

    const mainnetProofs = await readEvidenceJson("mainnet-proofs.json");

    return NextResponse.json({
      mode: "CRYPTOGRAPHIC_SANDBOX_SIDE_BY_SIDE",
      tokenTested: token,
      amountFormatted: "0.50",
      vanilla: {
        label: "Vanilla @hinkal/mcp@0.0.8 recover_x402_temp_wallets (wd)",
        txFrom: vanilla.txFrom,
        tempWallet: tempVictim.address,
        doxxEdge: vanilla.doxxEdge,
        calldataSelector: vanilla.calldata.slice(0, 10),
        plaintextKeyWritten: "x402-temp-wallets.jsonl (unencrypted)",
        usdtTrapWarning:
          token === "USDT"
            ? "PERMANENT TRAP: wd() encodes transferWithAuthorization which reverts on USDT BSC!"
            : null,
        graphReport: vanillaGraph,
      },
      protected: {
        label: "Unlinked Neutral Relayer + Hinkal deposit-for-other (0 bps)",
        txFrom: neutralRelayer,
        tempWallet: tempProtected.address,
        buyerMainWallet: buyerMain,
        recoveryMode: protectedPlan.mode,
        gasDripWei: protectedPlan.gasDripWei,
        feeBps: 0,
        hinkalPool: HINKAL_BSC_CONTRACTS.hinkalCore,
        plaintextKeyWritten: "NONE (ephemeral in-memory / Hinkal WaaS enclave)",
        graphReport: protectedGraph,
      },
      mainnetProofStatus: (mainnetProofs as { status?: string } | null)?.status ?? "AWAITING_FUNDED_EXECUTION",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Honeytrap simulation failed" },
      { status: 500 }
    );
  }
}
