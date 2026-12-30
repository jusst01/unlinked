import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileCheck2,
  Globe,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

const HINKAL_PATTERNS = [
  {
    pattern: "public-to-private",
    label: "Vault Shield & Stealth Receive",
    fee: "0 bps",
    detail: "Deposit into Hinkal Core or receive via Stealth Link / Invoice using deposit-for-other without exposing your 0x address.",
  },
  {
    pattern: "private-to-private",
    label: "Shielded Balance Routing",
    fee: "0–10 bps",
    detail: "Keep treasury, freelancer, and recurring payments shielded inside Hinkal's AMD SEV-SNP enclave before exit.",
  },
  {
    pattern: "private-to-public",
    label: "Unlinked Exit & Withdraw",
    fee: "25 bps",
    detail: "Withdraw privately to any fresh BSC wallet when moving funds back to public rails or cold storage.",
  },
  {
    pattern: "public-to-public (private)",
    label: "Private Send & Blind Refund",
    fee: "0–25 bps",
    detail: "Route 1-to-1 or multi-recipient splits through /private-send, and return refunds at 0 bps via Return Envelopes.",
  },
];

export default function HomePage() {
  return (
    <div className="space-y-16">
      {/* Hero */}
      <section className="grid gap-10 border-b border-border pb-14 pt-4 lg:grid-cols-12 lg:items-end">
        <div className="space-y-6 lg:col-span-8">
          <p className="font-mono text-[12px] tracking-wide text-emeraldPass">
            Unlinked v0.2 · Hinkal BSC Mainnet (Chain 56)
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.07] tracking-[-0.03em] text-ink sm:text-[54px]">
            Bank-grade payment privacy for BNB Chain.
          </h1>
          <p className="max-w-2xl text-[17px] leading-relaxed text-muted">
            Send privately, receive via <strong className="font-medium text-ink">Stealth Links</strong>{" "}
            without exposing your <code className="font-mono text-[14px] text-ink">0x</code> address,
            and issue <strong className="font-medium text-ink">0% fee Blind Refunds</strong> — built
            on Hinkal BSC Mainnet for everyday users, freelancers, treasuries, and permanent-identity
            AI agents.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/pay"
              className="inline-flex items-center gap-2 rounded-md bg-ink px-5 py-2.5 text-[14px] font-medium text-surface transition-opacity hover:opacity-90"
            >
              Open Unlinked Pay
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/verify"
              className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-subtle"
            >
              Verify Live Mainnet Proof
            </Link>
          </div>
        </div>

        {/* Key metrics */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:col-span-4">
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-emeraldPass">0 bps</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              Hinkal fee for Stealth Receive &amp; Blind Refund
            </div>
          </div>
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-ink">4 / 4</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              Hinkal transaction patterns unified in one app
            </div>
          </div>
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-ink">50</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              BSC Mainnet tokens audited via live RPC
            </div>
          </div>
          <div className="bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-emeraldPass">0</div>
            <div className="mt-1 text-[12px] leading-snug text-muted">
              MainWallet edges on BscScan after Blind Refund
            </div>
          </div>
        </div>
      </section>

      {/* Problem / Solution Strip */}
      <section className="space-y-5">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Send, Receive &amp; Refund Privately — Without Exposing Either Wallet
          </h2>
          <p className="mt-1.5 text-[15px] text-muted">
            When you pay for coffee or freelance work at a bank, the recipient never sees your
            savings balance. On public blockchains, every wallet is a glass bank account. Standard
            private-send tools only cover one-way transfers — Unlinked closes the full payment loop.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-lg border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <Globe className="h-5 w-5 text-emeraldPass" />
              <span className="rounded bg-emeraldPass/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emeraldPass">
                0 bps
              </span>
            </div>
            <h3 className="mt-4 text-[16px] font-semibold text-ink">Receive Without Doxxing</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Share a PayPal.me-style Stealth Link or fixed-amount Invoice built from your Hinkal{" "}
              <code className="font-mono text-[12px] text-ink">recipientInfo</code> handle. Never
              publish your <code className="font-mono text-[12px] text-ink">0x...</code> treasury
              wallet to get paid.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <RefreshCcw className="h-5 w-5 text-emeraldPass" />
              <span className="rounded bg-emeraldPass/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emeraldPass">
                0 bps
              </span>
            </div>
            <h3 className="mt-4 text-[16px] font-semibold text-ink">Two-Way Blind Refunds</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Every payment attaches an Encrypted Return Envelope. On cancellations, overpayments,
              disputes, or API <code className="font-mono text-[12px] text-vermilion">503</code>{" "}
              errors, refund straight back to the buyer&apos;s shielded balance with zero on-chain
              link.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <FileCheck2 className="h-5 w-5 text-emeraldPass" />
              <span className="rounded bg-subtle px-2 py-0.5 font-mono text-[11px] font-medium text-muted">
                SHA-256
              </span>
            </div>
            <h3 className="mt-4 text-[16px] font-semibold text-ink">
              Selective Receipts &amp; Live Proof
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Export verifiable JSON/CSV receipts for tax, accounting, or dispute resolution without
              exposing wallet history — and check any BSC TX hash live for on-chain privacy leaks.
            </p>
          </div>
        </div>
      </section>

      {/* 4 Hinkal Patterns Strip */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-xl font-semibold tracking-tight text-ink">
            All 4 Hinkal BSC Mainnet patterns in one cohesive flow
          </h2>
          <Link
            href="/verify"
            className="font-mono text-[12px] text-muted underline decoration-border hover:text-ink"
          >
            Inspect live proofs →
          </Link>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-subtle/70 font-mono text-[11px] text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Hinkal Pattern</th>
                <th className="px-4 py-3 font-medium">Unlinked Flow</th>
                <th className="px-4 py-3 font-medium">Protocol Fee</th>
                <th className="px-4 py-3 font-medium">What Happens On-Chain</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {HINKAL_PATTERNS.map((row) => (
                <tr key={row.pattern}>
                  <td className="px-4 py-3 font-mono text-[12px] text-ink">{row.pattern}</td>
                  <td className="px-4 py-3 font-medium text-ink">{row.label}</td>
                  <td className="px-4 py-3 font-mono text-[12px] text-emeraldPass">{row.fee}</td>
                  <td className="px-4 py-3 text-muted">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two Entry Points */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-lg border border-border bg-surface p-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded bg-emeraldPass/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emeraldPass">
              <Globe className="h-3 w-3" />
              Unlinked App · Web
            </span>
            <h3 className="text-xl font-semibold text-ink">For People &amp; Businesses</h3>
            <p className="text-[14px] leading-relaxed text-muted">
              Familiar PayPal.me-style experience with zero smart contract risk — powered directly
              by Hinkal&apos;s audited BSC Mainnet pool (<code className="font-mono text-[12px]">0x7cb6…Cfa4</code>).
            </p>
            <ul className="space-y-2 pt-1 text-[14px] text-ink">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                Stealth Payment Links &amp; Freelancer Invoices (<code className="font-mono text-[12px]">0 bps</code>)
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                Multi-Recipient Private Payroll / Vendor Splits (up to 5)
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                1-Click Blind Refund + Live BSC TX Leak Checker
              </li>
            </ul>
          </div>
          <div className="pt-6">
            <Link
              href="/pay"
              className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-surface hover:opacity-90"
            >
              Open Unlinked Pay
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-border bg-surface p-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded bg-subtle px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink">
              <Bot className="h-3 w-3" />
              Unlinked SDK &amp; MCP
            </span>
            <h3 className="text-xl font-semibold text-ink">
              For Permanent-Identity &amp; AI Agents
            </h3>
            <p className="text-[14px] leading-relaxed text-muted">
              Solves the <em>Soulbound Privacy Paradox</em>: KYC-bound wallets cannot rotate
              addresses to stay private. One thin adapter protects payouts, refunds, and API calls.
            </p>
            <ul className="space-y-2 pt-1 text-[14px] text-ink">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                Binance Agentic Wallet (<code className="font-mono text-[12px]">name.ai</code>) Return Envelopes
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                <code className="font-mono text-[12px]">bnbagent-sdk</code> (ERC-8004 / ERC-8183) settlement adapter
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emeraldPass" />
                <code className="font-mono text-[12px]">x402</code> paywall middleware + safe{" "}
                <code className="font-mono text-[12px]">@unlinked/mcp</code> 503-doxx fix
              </li>
            </ul>
          </div>
          <div className="pt-6">
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-md border border-border bg-paper px-4 py-2 text-[13px] font-medium text-ink hover:bg-subtle"
            >
              Read SDK &amp; Agent Docs
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Honest Privacy Design & Limits */}
      <section className="rounded-lg border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <h2 className="text-lg font-semibold text-ink">Honest Privacy Design &amp; Limits</h2>
          <span className="font-mono text-[11px] text-muted">
            Transparency over security-by-obscurity
          </span>
        </div>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-emeraldPass">
              <ShieldCheck className="h-4 w-4" />
              What Is Protected
            </div>
            <ul className="space-y-2 text-[14px] leading-relaxed text-muted">
              <li>
                <strong className="font-medium text-ink">MainWallet ↔ Counterparty link:</strong>{" "}
                Hidden via Hinkal shielded pool and private enclave routing.
              </li>
              <li>
                <strong className="font-medium text-ink">Receiver treasury balance:</strong>{" "}
                Stealth Links &amp; Invoices expose only an encrypted{" "}
                <code className="font-mono text-[12px]">recipientInfo</code> handle, never a{" "}
                <code className="font-mono text-[12px]">0x...</code> address.
              </li>
              <li>
                <strong className="font-medium text-ink">Refund return path:</strong> Blind Refunds
                re-enter Hinkal via <code className="font-mono text-[12px]">deposit-for-other</code>{" "}
                (<code className="font-mono text-[12px]">0 bps</code>) without linking buyer&apos;s
                main wallet.
              </li>
              <li>
                <strong className="font-medium text-ink">Temp-wallet sweep doxxing:</strong> Fixes
                the <code className="font-mono text-[12px]">@hinkal/mcp@0.0.8</code>{" "}
                <code className="font-mono text-[12px]">HTTP 503</code> recovery leak via Neutral
                Relayer + in-memory keys.
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-amberBnb">
              <ShieldAlert className="h-4 w-4" />
              Known Limits (Documented Explicitly)
            </div>
            <ul className="space-y-2 text-[14px] leading-relaxed text-muted">
              <li>
                <strong className="font-medium text-ink">Amount &amp; timing correlation:</strong>{" "}
                Moving an exact unique decimal (e.g. <code className="font-mono text-[12px]">147.83</code>)
                immediately after deposit can weaken privacy. Our Active Anti-Leak Guard warns users
                to pick standard round buckets.
              </li>
              <li>
                <strong className="font-medium text-ink">Enclave &amp; relayer trust:</strong>{" "}
                Private routing relies on Hinkal&apos;s attested GCP AMD SEV-SNP enclave and neutral
                relayer liveness (neither can spend from <code className="font-mono text-[12px]">MainWallet</code>).
              </li>
              <li>
                <strong className="font-medium text-ink">Compliance screening:</strong> Hinkal
                applies KYT screening at deposit time; Unlinked is built for lawful commercial
                privacy, not illicit laundering.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
