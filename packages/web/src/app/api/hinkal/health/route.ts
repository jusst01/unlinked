import { NextResponse } from "next/server";
import { BSC_MAINNET_CHAIN_ID, HinkalApiClient, createBscProvider } from "@unlinked/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const client = new HinkalApiClient({ baseUrl: process.env.HINKAL_API_URL });
    const nonce = crypto.randomUUID();
    const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);

    const [ping, addresses, attestation, blockNumber, feeData] = await Promise.all([
      client.ping(),
      client.getContractAddresses(),
      client.fetchAndVerifyAttestation(nonce),
      provider.getBlockNumber(),
      provider.getFeeData(),
    ]);

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      hinkalPing: ping,
      bscContracts: addresses[String(BSC_MAINNET_CHAIN_ID)] ?? null,
      attestation: {
        nonceSent: nonce,
        ...attestation,
      },
      bscMainnet: {
        chainId: BSC_MAINNET_CHAIN_ID,
        blockNumber,
        gasPriceGwei: feeData.gasPrice ? (Number(feeData.gasPrice) / 1e9).toFixed(2) : null,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Health check failed" },
      { status: 502 }
    );
  }
}
