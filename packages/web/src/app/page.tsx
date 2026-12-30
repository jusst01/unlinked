import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileCheck2,
  Globe,
  Link2,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { HinkalFlowWorkbench } from "@/components/HinkalFlowWorkbench";
import { ProblemXRayStage } from "@/components/ProblemXRayStage";

const SDK_SNIPPET = `import {
  encodeStealthLink,
  createReturnEnvelope,
  evaluatePrivateJobSettlement,
} from "@unlinked/core";

const { url } = encodeStealthLink({
  mode: "invoice",
  recipientInfo: merchantHandle,
  token: "FDUSD",
  amount: "25",
});

// Auto-refund at 0 bps on HTTP 503 or prompt injection
const decision = evaluatePrivateJobSettlement({
  deliverableBody,
  httpStatus,
  spec,
});`;

export default function HomePage() {
  return (
    <div className="w-full">
      {/* Band 1: Midnight Marine Hero + Live 4-Pattern Hinkal Workbench */}
      <section className="w-full border-b border-navyBorder bg-navy text-white clearinghouse-grid">
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-4xl font-bold leading-[1.06] tracking-[-0.035em] text-white sm:text-[56px]">
              Bank-grade payment privacy for BNB Chain.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-slate-300">
              Send privately, receive via Stealth Links without exposing your{" "}
              <code className="font-mono text-[15px] text-slate-100">0x</code> address, and issue 0%
              fee Blind Refunds on Hinkal BSC Mainnet.
            </p>
            <div className="mt-8 flex justify-center">
              <Link
                href="/pay"
                className="pressable inline-flex items-center gap-2 rounded-lg bg-cobalt px-6 py-3 text-[15px] font-semibold text-white hover:bg-cobaltHover"
              >
                Open Unlinked Pay
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-12 sm:mt-14">
            <HinkalFlowWorkbench />
          </div>

          {/* Grounded Clearinghouse Metrics Strip */}
          <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-navyBorder bg-navyBorder sm:grid-cols-4">
            <div className="bg-navySurface/90 px-5 py-4">
              <div className="font-mono text-2xl font-semibold tabular-nums text-teal-300">
                0 bps
              </div>
              <div className="mt-0.5 text-[12px] text-slate-400">
                Stealth Receive &amp; Blind Refund fee
              </div>
            </div>
            <div className="bg-navySurface/90 px-5 py-4">
              <div className="font-mono text-2xl font-semibold tabular-nums text-white">4 / 4</div>
              <div className="mt-0.5 text-[12px] text-slate-400">
                Hinkal BSC patterns in one workspace
              </div>
            </div>
            <div className="bg-navySurface/90 px-5 py-4">
              <div className="font-mono text-2xl font-semibold tabular-nums text-white">1 / 50</div>
              <div className="mt-0.5 text-[12px] text-slate-400">
                BSC tokens with EIP-3009 (FDUSD only)
              </div>
            </div>
            <div className="bg-navySurface/90 px-5 py-4">
              <div className="font-mono text-2xl font-semibold tabular-nums text-teal-300">0</div>
              <div className="mt-0.5 text-[12px] text-slate-400">
                MainWallet edges after Blind Refund
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Optical Glacier Problem Band */}
      <section className="w-full bg-paper py-16 sm:py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold tracking-[-0.025em] text-ink sm:text-[34px]">
              Why public BNB wallets break real-world commerce
            </h2>
            <p className="mt-2.5 text-[16px] leading-relaxed text-muted">
              A normal bank transfer hides your savings balance from the coffee shop. Public
              blockchains expose both sides, and basic private-send tools break on invoices,
              refunds, failed APIs, and soulbound agent wallets.
            </p>
          </div>

          <ProblemXRayStage />
        </div>
      </section>

      {/* Band 3: White Lifecycle Walkthrough Band */}
      <section className="w-full border-y border-border bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-6xl space-y-10 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-bold tracking-[-0.025em] text-ink sm:text-[34px]">
                How a complete two-way private payment flows
              </h2>
              <p className="mt-2 text-[16px] leading-relaxed text-muted">
                Every step runs directly in your browser against Hinkal&apos;s live BSC Mainnet
                pool with zero custom Solidity contracts.
              </p>
            </div>
            <Link
              href="/pay"
              className="pressable inline-flex items-center gap-1.5 text-[14px] font-semibold text-cobalt hover:text-cobaltHover"
            >
              Try the live workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Step 1 preview */}
            <div className="flex flex-col justify-between rounded-xl border border-border bg-paper p-5 shadow-panel">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-cobalt">Step 1</span>
                  <Link2 className="h-4 w-4 text-cobalt" />
                </div>
                <h3 className="mt-2.5 text-[18px] font-semibold text-ink">
                  Share a Stealth Invoice
                </h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
                  Generate a PayPal.me-style link or fixed invoice carrying only your encrypted
                  Hinkal <code className="font-mono text-[12px] text-ink">recipientInfo</code>.
                </p>

                <div className="mt-4 space-y-2 rounded-lg border border-border bg-surface p-3.5 font-mono text-[11px]">
                  <div className="flex items-center justify-between text-muted">
                    <span>Sari Studio · Invoice</span>
                    <span className="font-semibold text-emeraldPass">0 bps</span>
                  </div>
                  <div className="truncate rounded bg-paper px-2.5 py-1.5 text-ink">
                    /pay?req=eyJ2IjoiMSIsIm1vZGUiOiJpbnZvaWNl…
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <span className="text-muted">Receiver 0x hidden</span>
                    <span className="font-semibold text-emeraldPass">YES</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2 preview */}
            <div className="flex flex-col justify-between rounded-xl border border-border bg-paper p-5 shadow-panel">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-cobalt">Step 2</span>
                  <Lock className="h-4 w-4 text-cobalt" />
                </div>
                <h3 className="mt-2.5 text-[18px] font-semibold text-ink">
                  Pay with Anti-Leak Guard
                </h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
                  Payers get real-time warnings for unique decimals and attach a SHA-256 bound
                  Return Envelope for future refunds.
                </p>

                <div className="mt-4 space-y-2 rounded-lg border border-border bg-surface p-3.5 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Amount check</span>
                    <span className="font-semibold text-amberBnb">147.83 → pick 100 / 50</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Recommended buckets</span>
                    <span className="text-ink">1 · 5 · 10 · 25 · 50</span>
                  </div>
                  <div className="rounded border border-emeraldPass/30 bg-emeraldPass/5 px-2.5 py-1.5 text-emeraldPass">
                    Return Envelope attached: unlinked_ret_v1_…
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3 preview */}
            <div className="flex flex-col justify-between rounded-xl border border-border bg-paper p-5 shadow-panel">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-emeraldPass">
                    Step 3
                  </span>
                  <RotateCcw className="h-4 w-4 text-emeraldPass" />
                </div>
                <h3 className="mt-2.5 text-[18px] font-semibold text-ink">
                  Blind Refund &amp; Receipt
                </h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
                  Refund at 0 bps into the buyer&apos;s shielded vault, export JSON/CSV receipts, and
                  audit any BSC TX hash live.
                </p>

                <div className="mt-4 space-y-2 rounded-lg border border-border bg-surface p-3.5 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Refund path</span>
                    <span className="font-semibold text-emeraldPass">deposit-for-other</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Leak check verdict</span>
                    <span className="font-semibold text-emeraldPass">UNLINKED_VERIFIED</span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-1 text-ink">
                    <FileCheck2 className="h-3.5 w-3.5 text-cobalt" />
                    <span>Selective receipt ready (JSON / CSV)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 4: Two Entry Points Split */}
      <section className="w-full bg-paper py-16 sm:py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold tracking-[-0.025em] text-ink sm:text-[34px]">
              One clearing engine, two entry points
            </h2>
            <p className="mt-2 text-[16px] text-muted">
              Same Return Envelope, Stealth Handle, and Neutral Relayer core underneath both the
              consumer web app and the developer agentic rail.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left: Web App Card (White with cobalt top rule) */}
            <div className="flex flex-col justify-between rounded-xl border border-border border-t-4 border-t-cobalt bg-surface p-7 shadow-panel">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-cobalt">
                  <Globe className="h-4 w-4" />
                  Unlinked Web App
                </div>
                <h3 className="text-2xl font-semibold tracking-tight text-ink">
                  For people, freelancers &amp; treasuries
                </h3>
                <p className="text-[15px] leading-relaxed text-muted">
                  No CLI or SDK required. Connect MetaMask or Rabby on BSC Mainnet and manage
                  private payments directly through Hinkal&apos;s audited pool.
                </p>
                <ul className="space-y-2.5 pt-1 text-[14px] text-ink">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                    Stealth Payment Links &amp; Freelancer Invoices (0 bps)
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                    Multi-recipient payroll and vendor splits (up to 5)
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                    1-Click Blind Refund, Selective Receipts &amp; BSC Leak Checker
                  </li>
                </ul>
              </div>
              <div className="pt-7">
                <Link
                  href="/pay"
                  className="pressable inline-flex items-center gap-2 rounded-lg bg-cobalt px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-cobaltHover"
                >
                  Open Unlinked Pay
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Right: SDK & MCP Panel (Midnight Marine with TypeScript snippet) */}
            <div className="flex flex-col justify-between rounded-xl border border-navyBorder bg-navy p-7 text-slate-100 shadow-panelDark">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-blue-300">
                  <Bot className="h-4 w-4" />
                  Unlinked SDK &amp; MCP
                </div>
                <h3 className="text-2xl font-semibold tracking-tight text-white">
                  For permanent-identity &amp; AI agents
                </h3>
                <p className="text-[14px] leading-relaxed text-slate-300">
                  Drop-in adapters for Binance Agentic Wallets (
                  <code className="font-mono text-[12px] text-slate-100">name.ai</code>),{" "}
                  <code className="font-mono text-[12px] text-slate-100">bnbagent-sdk</code>{" "}
                  (ERC-8004 / ERC-8183), and <code className="font-mono text-[12px] text-slate-100">x402</code>{" "}
                  APIs with the 503-doxx fix built in.
                </p>
                <pre className="overflow-x-auto rounded-lg border border-navyBorder bg-[#040B1A] p-4 font-mono text-[11.5px] leading-relaxed text-slate-200">
                  {SDK_SNIPPET}
                </pre>
              </div>
              <div className="pt-6">
                <Link
                  href="/docs"
                  className="pressable inline-flex items-center gap-2 rounded-lg border border-navyBorder bg-navySurface px-5 py-2.5 text-[14px] font-semibold text-white hover:border-cobalt hover:bg-[#142750]"
                >
                  Read SDK &amp; Agent Docs
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 5: Honest Privacy Design & Limits */}
      <section className="w-full border-t border-border bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[30px]">
                Honest privacy design and known limits
              </h2>
              <p className="mt-1.5 text-[15px] text-muted">
                Every claim is backed by reproducible live RPC checks and explicit trust boundaries.
              </p>
            </div>
            <Link
              href="/verify"
              className="pressable inline-flex items-center gap-1.5 rounded-lg border border-border bg-paper px-4 py-2 text-[13px] font-semibold text-ink hover:bg-subtle"
            >
              Inspect Proof Ledger
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-paper p-6">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-emeraldPass">
                <ShieldCheck className="h-4 w-4" />
                What is protected
              </div>
              <ul className="mt-4 space-y-3 text-[14px] leading-relaxed text-muted">
                <li>
                  <strong className="font-medium text-ink">MainWallet to counterparty link:</strong>{" "}
                  Hidden via Hinkal shielded pool and private enclave routing.
                </li>
                <li>
                  <strong className="font-medium text-ink">Receiver treasury balance:</strong>{" "}
                  Stealth Links embed only encrypted{" "}
                  <code className="font-mono text-[12px] text-ink">recipientInfo</code> handles, never
                  a public <code className="font-mono text-[12px] text-ink">0x</code> address.
                </li>
                <li>
                  <strong className="font-medium text-ink">Refund return path:</strong> Blind Refunds
                  re-enter Hinkal via <code className="font-mono text-[12px] text-ink">deposit-for-other</code>{" "}
                  (0 bps) with zero edges to the buyer&apos;s main wallet.
                </li>
                <li>
                  <strong className="font-medium text-ink">Temp-wallet 503 sweep leaks:</strong>{" "}
                  Replaces <code className="font-mono text-[12px] text-ink">@hinkal/mcp@0.0.8</code>{" "}
                  plaintext recovery with in-memory keys and a Neutral Relayer.
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-paper p-6">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-amberBnb">
                <ShieldAlert className="h-4 w-4" />
                Known residual limits
              </div>
              <ul className="mt-4 space-y-3 text-[14px] leading-relaxed text-muted">
                <li>
                  <strong className="font-medium text-ink">Amount and timing correlation:</strong>{" "}
                  Sending a unique decimal (like 147.83) right after deposit weakens privacy. Follow
                  the Active Anti-Leak Guard round-bucket suggestions.
                </li>
                <li>
                  <strong className="font-medium text-ink">Enclave and relayer trust:</strong>{" "}
                  Private routing relies on Hinkal&apos;s attested GCP AMD SEV-SNP enclave and
                  neutral relayer liveness. Neither can spend directly from{" "}
                  <code className="font-mono text-[12px] text-ink">MainWallet</code>.
                </li>
                <li>
                  <strong className="font-medium text-ink">Swap route availability on BSC:</strong>{" "}
                  During live probes, Hinkal&apos;s{" "}
                  <code className="font-mono text-[12px] text-ink">/get-swap-data</code> returned
                  HTTP 500 via Li-Fi on BSC. Direct FDUSD flows and shielded deposits work live.
                </li>
                <li>
                  <strong className="font-medium text-ink">Compliance screening:</strong> Hinkal
                  runs KYT checks at deposit time; Unlinked is designed for lawful commercial privacy.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
