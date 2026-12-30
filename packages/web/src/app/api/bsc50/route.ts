import { NextResponse } from "next/server";
import { createBscProvider, scanAllHinkalBscTokens } from "@unlinked/core";
import { readEvidenceJson } from "@/lib/evidence-loader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const refresh = url.searchParams.get("refresh") === "1";

  if (!refresh) {
    const cached = await readEvidenceJson("bsc-50-eip3009-audit.json");
    if (cached) {
      return NextResponse.json({ source: "evidence-cache", ...cached });
    }
  }

  try {
    const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
    const live = await scanAllHinkalBscTokens(provider, { batchSize: 8 });
    return NextResponse.json({ source: "live-bsc-mainnet-rpc", ...live });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to scan BSC tokens" },
      { status: 502 }
    );
  }
}
