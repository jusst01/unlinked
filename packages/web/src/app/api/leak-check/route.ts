import { NextResponse } from "next/server";
import { isAddress } from "ethers";
import { createBscProvider } from "@unlinked/core";
import { verifyZeroLinkOnChain } from "@unlinked/relayer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;

interface LeakCheckRequest {
  txHash?: string;
  mainWallet?: string;
  counterparty?: string;
}

export async function POST(req: Request) {
  let body: LeakCheckRequest;
  try {
    body = (await req.json()) as LeakCheckRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const txHash = (body.txHash ?? "").trim();
  const mainWallet = (body.mainWallet ?? "").trim();
  const counterparty = (body.counterparty ?? "").trim();

  if (!TX_HASH_RE.test(txHash)) {
    return NextResponse.json(
      { error: "Invalid BSC transaction hash (expected 0x + 64 hex chars)." },
      { status: 400 }
    );
  }
  if (!isAddress(mainWallet)) {
    return NextResponse.json(
      { error: "Invalid mainWallet address (expected valid 0x address)." },
      { status: 400 }
    );
  }
  if (counterparty && !isAddress(counterparty)) {
    return NextResponse.json(
      { error: "Invalid counterparty address (expected valid 0x address)." },
      { status: 400 }
    );
  }

  try {
    const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
    const [tx, receipt] = await Promise.all([
      provider.getTransaction(txHash),
      provider.getTransactionReceipt(txHash),
    ]);

    if (!tx) {
      return NextResponse.json({
        status: "TX_NOT_FOUND",
        txHash,
        blockNumber: null,
        mainWalletEdges: 0,
        hinkalPoolTouched: false,
        directTempToMainEdge: false,
        edges: [],
        summary: "Transaction was not found on BSC Mainnet (chainId 56).",
        checkedAt: new Date().toISOString(),
      });
    }

    const report = await verifyZeroLinkOnChain({
      provider,
      tempWallet: counterparty || tx.from,
      mainWallet,
      txHashes: [txHash],
    });

    const hinkalPoolTouched =
      report.reenteredHinkalPool || report.edges.some((e) => e.touchesHinkalPool);

    const status = report.isDoxxed ? "LINK_DETECTED" : "UNLINKED_VERIFIED";
    const summary = report.isDoxxed
      ? `Leak detected: main wallet appears in ${report.mainWalletAppearances} on-chain edge(s)${report.directTempToMainEdge ? " including a direct link with the counterparty/temp wallet" : ""}.`
      : hinkalPoolTouched
        ? "Zero direct edges to main wallet found. Transaction routed through Hinkal Core (0x7cb6…Cfa4)."
        : "Zero edges to main wallet detected in transaction header or ERC-20 Transfer logs.";

    return NextResponse.json({
      status,
      txHash,
      blockNumber: receipt?.blockNumber ?? tx.blockNumber ?? null,
      mainWalletEdges: report.mainWalletAppearances,
      hinkalPoolTouched,
      directTempToMainEdge: report.directTempToMainEdge,
      edges: report.edges,
      summary,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to inspect BSC Mainnet transaction." },
      { status: 502 }
    );
  }
}
