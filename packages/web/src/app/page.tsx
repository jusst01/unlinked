import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";

const MIDDLEWARE_SNIPPET = `import { createNextPaywall } from "@unlinked/middleware";

export const GET = createNextPaywall(
  { payTo: process.env.MERCHANT_ADDRESS!, priceUsd: "0.05" },
  async () => Response.json({ block: await getBscBlock() })
);`;

export default function HomePage() {
  return (
    <div className="space-y-16">
      {/* Hero */}
      <section className="grid gap-10 border-b border-border pb-14 pt-4 lg:grid-cols-12 lg:items-end">
        <div className="space-y-6 lg:col-span-8">
          <p className="font-mono text-[12px] tracking-wide text-emeraldPass">
            BNB Privacy Hackathon · Hinkal Track (Mainnet Chain 56)
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[52px]">
            Pay any x402 API on BNB Chain. Stay Unlinked — even on 503.
          </h1>
          <p className="max-w-2xl text-[17px] leading-relaxed text-muted">
            On BSC Mainnet, <strong className="font-medium text-ink">49 of 50 Hinkal tokens</strong>{" "}
            lack EIP-3009 and silently trap funds inside <code className="font-mono text-[14px] text-ink">@hinkal/mcp@0.0.8</code>.
            Even on FDUSD, a single <code className="font-mono text-[14px] text-vermilion">HTTP 503</code>{" "}
            forces recovery from your main wallet — doxxing you on BscScan. Unlinked fixes both with
            auto in-pool swap, sub-50ms shielded tabs, and zero-fee <code className="font-mono text-[14px] text-ink">deposit-for-other</code> recovery.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/lab"
              className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2.5 text-[14px] font-medium text-surface transition-opacity hover:opacity-90"
            >
              Open 503 Attack Lab
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/scanner"
              className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-subtle"
            >
              Run live 50-token BSC scan
            </Link>
            <Link
              href="/verify"
              className="inline-flex items-center gap-2 rounded-md px-3 py-2.5 text-[14px] font-medium text-muted transition-colors hover:text-ink"
            >
              Proof ledger
            </Link>
          </div>
        </div>

        {/* Measured facts column */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:col-span-4">
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-vermilion">1 / 50</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              Hinkal BSC tokens with EIP-3009 (only FDUSD)
            </div>
          </div>
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-emeraldPass">0 bps</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              Hinkal fee to re-shield via deposit-for-other
            </div>
          </div>
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-ink">&lt;50 ms</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              Repeat API calls over fixed-bucket Ed25519 tab
            </div>
          </div>
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-emeraldPass">0</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              MainWallet edges on BscScan after a 503 recovery
            </div>
          </div>
        </div>
      </section>

      {/* Before / After comparison */}
      <section className="space-y-5">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            What actually breaks on BSC Mainnet today
          </h2>
          <p className="mt-1.5 text-[15px] text-muted">
            Verified by auditing all 50 Hinkal BSC tokens via live RPC and inspecting the published{" "}
            <code className="font-mono text-[13px] text-ink">@hinkal/mcp@0.0.8</code> bundle.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-lg border border-vermilion/30 bg-surface p-6">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-vermilion">
              <ShieldAlert className="h-4 w-4" />
              Vanilla @hinkal/mcp@0.0.8
            </div>
            <ol className="mt-4 space-y-3 text-[14px] leading-relaxed text-ink">
              <li>
                <span className="font-mono text-[12px] text-muted">1.</span> Checks registry listing,
                never checks EIP-3009. Unshields real <code className="font-mono text-[12px]">USDT</code>/<code className="font-mono text-[12px]">USDC</code> to a 0-gas temp wallet.
              </li>
              <li>
                <span className="font-mono text-[12px] text-muted">2.</span> Writes unencrypted temp
                private keys to <code className="font-mono text-[12px]">x402-temp-wallets.jsonl</code>.
              </li>
              <li>
                <span className="font-mono text-[12px] text-muted">3.</span> On a single{" "}
                <code className="font-mono text-[12px] text-vermilion">HTTP 503</code>,{" "}
                <code className="font-mono text-[12px]">recover_x402_temp_wallets</code> broadcasts{" "}
                <code className="font-mono text-[12px]">transferWithAuthorization(Temp → Main)</code>{" "}
                from <strong className="font-medium">MainWallet</strong> — permanently linking buyer to API call on BscScan.
              </li>
              <li>
                <span className="font-mono text-[12px] text-muted">4.</span> On USDT/USDC, recovery
                calls the same missing EIP-3009 selector and reverts forever.
              </li>
            </ol>
          </div>

          <div className="rounded-lg border border-emeraldPass/35 bg-surface p-6">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-emeraldPass">
              <ShieldCheck className="h-4 w-4" />
              Unlinked Payment Rail
            </div>
            <ol className="mt-4 space-y-3 text-[14px] leading-relaxed text-ink">
              <li>
                <span className="font-mono text-[12px] text-muted">1.</span> Pre-flight on-chain
                EIP-3009 guard blocks unsafe unshields before 1 wei leaves Hinkal.
              </li>
              <li>
                <span className="font-mono text-[12px] text-muted">2.</span> Auto-swaps shielded{" "}
                <code className="font-mono text-[12px]">USDT/USDC/BNB → FDUSD</code> inside Hinkal
                pool (~8s), or opens a fixed-bucket Ed25519 tab in memory (0 plaintext files).
              </li>
              <li>
                <span className="font-mono text-[12px] text-muted">3.</span> Delivery Guard rejects{" "}
                <code className="font-mono text-[12px]">503/500</code>, rogue 10× price jumps, stale
                data, and prompt injections before settlement.
              </li>
              <li>
                <span className="font-mono text-[12px] text-muted">4.</span> Neutral Relayer sweeps
                unused or failed funds and re-shields directly via{" "}
                <code className="font-mono text-[12px]">POST /deposit-for-other</code> (0 bps).{" "}
                <strong className="font-medium">MainWallet never touches TempWallet.</strong>
              </li>
            </ol>
          </div>
        </div>
      </section>

      {/* 3-Layer All-50-Token Architecture */}
      <section className="space-y-5">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">
          Every Hinkal BSC token works — zero stranded funds
        </h2>
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-border bg-subtle/70 font-mono text-[12px] text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Layer</th>
                <th className="px-4 py-3 font-medium">Token / API Scenario</th>
                <th className="px-4 py-3 font-medium">Hinkal Feature Used</th>
                <th className="px-4 py-3 font-medium">On 503 Failure</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-4 py-3 font-medium text-ink">Layer 1 · Interop</td>
                <td className="px-4 py-3 text-muted">
                  Hold USDT/USDC/BNB, pay standard x402 FDUSD (BSC) or USDC (Base)
                </td>
                <td className="px-4 py-3 font-mono text-[12px] text-ink">
                  POST /swap · /private-send-bridge
                </td>
                <td className="px-4 py-3 text-emeraldPass">
                  Neutral Relayer → 0 bps deposit-for-other
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-ink">Layer 2 · Shielded Tab</td>
                <td className="px-4 py-3 text-muted">
                  All 50 BSC tokens without EIP-3009 (fixed $0.50–$5.00 buckets)
                </td>
                <td className="px-4 py-3 font-mono text-[12px] text-ink">
                  Hinkal WaaS (X-Stamp) · POST /private-send
                </td>
                <td className="px-4 py-3 text-emeraldPass">
                  0 wei leaves shielded pool (instant rollback)
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-ink">Layer 3 · Rescue</td>
                <td className="px-4 py-3 text-muted">
                  Funds already stranded by vanilla @hinkal/mcp@0.0.8
                </td>
                <td className="px-4 py-3 font-mono text-[12px] text-ink">
                  Neutral gas drip + /deposit-for-other
                </td>
                <td className="px-4 py-3 text-emeraldPass">
                  0% MainWallet edge on BscScan
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-sided value + 5-line middleware */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-5">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Built for silent buyers and BNB API builders
          </h2>
          <ul className="space-y-3 text-[14px] leading-relaxed text-muted">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emeraldPass" />
              <span>
                <strong className="font-medium text-ink">Buyers &amp; AI agents:</strong> Trading
                bots, quant desks, and audit teams pay sensitive data feeds without revealing which
                treasury is querying which token.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emeraldPass" />
              <span>
                <strong className="font-medium text-ink">BNB API builders:</strong> Accept pay-per-call
                payments in FDUSD (exact) and USDT/USDC/BNB (shielded tabs) with five lines of
                Next.js, Express, or Hono middleware.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emeraldPass" />
              <span>
                <strong className="font-medium text-ink">Zero custom contracts:</strong> Routes
                directly through Hinkal&apos;s audited BSC Mainnet pool (`0x7cb6…Cfa4`).
              </span>
            </li>
          </ul>
          <Link
            href="/docs"
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink underline decoration-border underline-offset-4 hover:decoration-ink"
          >
            Read forensic whitepaper &amp; MCP setup
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-hidden rounded-lg border border-border bg-[#111214] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 font-mono text-[12px] text-white/70">
            <span>app/api/feed/route.ts</span>
            <span>@unlinked/middleware</span>
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-[#E7E5DE]">
            <code>{MIDDLEWARE_SNIPPET}</code>
          </pre>
        </div>
      </section>
    </div>
  );
}
