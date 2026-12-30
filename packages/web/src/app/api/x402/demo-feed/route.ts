import { createNextPaywall, type PaywallChaosMode } from "@unlinked/middleware";
import { createBscProvider } from "@unlinked/core";
import { DEMO_MERCHANT_ADDRESS } from "@/lib/evidence-loader";
import { getTabEntry } from "@/lib/tab-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set<PaywallChaosMode>([
  "normal",
  "honeytrap-503",
  "rogue-price-10x",
  "garbage-500",
  "prompt-injection",
  "broken-usdt-offer",
]);

function resolveMode(req: Request): PaywallChaosMode {
  const url = new URL(req.url);
  const raw = (url.searchParams.get("mode") ?? req.headers.get("x-unlinked-chaos-mode") ?? "normal") as PaywallChaosMode;
  return ALLOWED_MODES.has(raw) ? raw : "normal";
}

async function handle(req: Request): Promise<Response> {
  const mode = resolveMode(req);
  const paywall = createNextPaywall(
    {
      payTo: process.env.UNLINKED_MERCHANT_ADDRESS || DEMO_MERCHANT_ADDRESS,
      priceUsd: "0.05",
      description: "Live BSC Mainnet Gas, Block & Hinkal Enclave Telemetry Feed",
      resourceUrl: "/api/x402/demo-feed",
      chaosMode: mode,
      lookupTab: (id) => getTabEntry(id)?.client.state,
      recordTabSeq: () => {
        // State is managed synchronously by SessionTabClient in /api/tab
      },
    },
    async (_req, decision) => {
      const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
      const [blockNumber, feeData] = await Promise.all([
        provider.getBlockNumber().catch(() => null),
        provider.getFeeData().catch(() => null),
      ]);
      return Response.json({
        ok: true,
        feed: "bsc-mainnet-live-telemetry",
        chainId: 56,
        blockNumber,
        gasPriceGwei: feeData?.gasPrice ? (Number(feeData.gasPrice) / 1e9).toFixed(2) : null,
        timestamp: Math.floor(Date.now() / 1000),
        settledVia: decision.schemeUsed,
        payerSeenByMerchant: decision.payer ? `${decision.payer.slice(0, 10)}... (ephemeral, unlinked)` : "hidden",
      });
    }
  );
  return paywall(req);
}

export async function GET(req: Request) {
  return handle(req);
}

export async function POST(req: Request) {
  return handle(req);
}
