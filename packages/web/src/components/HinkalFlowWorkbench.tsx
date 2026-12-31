"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Lock, RotateCcw, ShieldCheck } from "lucide-react";

interface HinkalFlowSpec {
  id: "pub-priv" | "priv-priv" | "priv-pub" | "pub-pub";
  tabLabel: string;
  title: string;
  endpoint: string;
  feeLabel: string;
  feeHighlight: boolean;
  senderTitle: string;
  senderMeta: string;
  senderBadge: "Public 0x" | "Shielded";
  middleTitle: string;
  middleMeta: string;
  recipientTitle: string;
  recipientMeta: string;
  recipientBadge: "Shielded" | "Fresh 0x" | "Counterparty";
  showRefundArc: boolean;
  refundLabel: string;
  publicView: string[];
  privateView: string[];
  useCase: string;
}

const FLOWS: HinkalFlowSpec[] = [
  {
    id: "pub-priv",
    tabLabel: "Public → Private",
    title: "Vault Shield & Stealth Receive",
    endpoint: "POST /deposit · POST /deposit-for-other",
    feeLabel: "0 bps protocol fee",
    feeHighlight: true,
    senderTitle: "Sender Wallet",
    senderMeta: "0xE209…E213",
    senderBadge: "Public 0x",
    middleTitle: "Hinkal Core Pool",
    middleMeta: "0x7cb6…Cfa4 · AMD SEV Enclave",
    recipientTitle: "Recipient Vault",
    recipientMeta: "Encrypted recipientInfo",
    recipientBadge: "Shielded",
    showRefundArc: false,
    refundLabel: "",
    publicView: [
      "Sender approves token allowance to Hinkal Core (0x7cb6…Cfa4).",
      "Funds enter the shared Hinkal shielded pool contract.",
      "Recipient 0x address and treasury balance never appear on BscScan.",
    ],
    privateView: [
      "Stealth Link (?req=...) embeds only Hinkal recipientInfo, never a 0x address.",
      "POST /deposit-for-other credits the receiver's shielded balance at 0 bps.",
      "Receiver can unlock with a 0-gas signature and view incoming funds privately.",
    ],
    useCase: "Freelancer invoices, PayPal.me-style Stealth Links, and personal vault shielding.",
  },
  {
    id: "priv-priv",
    tabLabel: "Private → Private",
    title: "Shielded Internal Settlement",
    endpoint: "Shielded balance · Enclave routing",
    feeLabel: "0–10 bps",
    feeHighlight: true,
    senderTitle: "Shielded Balance",
    senderMeta: "Inside Hinkal Pool",
    senderBadge: "Shielded",
    middleTitle: "AMD SEV-SNP Enclave",
    middleMeta: "api.hinkal.io (attested)",
    recipientTitle: "Recipient Vault",
    recipientMeta: "Encrypted recipientInfo",
    recipientBadge: "Shielded",
    showRefundArc: true,
    refundLabel: "0 bps Return Envelope",
    publicView: [
      "Zero direct token Transfer edge between sender and receiver on BscScan.",
      "External observers cannot link payer identity, invoice memo, or total balance.",
      "Only aggregate pool state changes are observable at contract level.",
    ],
    privateView: [
      "Balances move between shielded commitments inside Hinkal's attested enclave.",
      "SHA-256 Selective Receipts document payments locally for tax or disputes.",
      "Best privacy when combined with round amount buckets suggested by Anti-Leak Guard.",
    ],
    useCase: "Recurring vendor payouts, DAO treasury ops, and private AI agent-to-agent settlement.",
  },
  {
    id: "priv-pub",
    tabLabel: "Private → Public",
    title: "Unlinked Exit & Withdraw",
    endpoint: "POST /withdraw (array payloads)",
    feeLabel: "~10–25 bps relayer",
    feeHighlight: false,
    senderTitle: "Shielded Balance",
    senderMeta: "Inside Hinkal Pool",
    senderBadge: "Shielded",
    middleTitle: "Hinkal Relayer & Core",
    middleMeta: "Unshields with fee reserve",
    recipientTitle: "Destination Wallet",
    recipientMeta: "Fresh 0x or exchange",
    recipientBadge: "Fresh 0x",
    showRefundArc: false,
    refundLabel: "",
    publicView: [
      "BscScan shows funds exiting from Hinkal Core (0x7cb6…Cfa4) to destination 0x.",
      "Original deposit wallet is absent from tx.from and ERC-20 Transfer logs.",
      "Avoid withdrawing the exact unique deposit decimal within seconds to limit timing correlation.",
    ],
    privateView: [
      "POST /withdraw sends verified array fields (tokenAddresses, amounts, feeToken).",
      "Relayer covers BSC gas and deducts fee cleanly inside the shielded balance.",
      "Unlinked records tx hash so you can verify 0 MainWallet edges in the Leak Checker.",
    ],
    useCase: "Cashing out freelance income to a fresh cold wallet or public exchange rail.",
  },
  {
    id: "pub-pub",
    tabLabel: "Public → Public (Private)",
    title: "Private Send & Blind Refund",
    endpoint: "POST /private-send · POST /deposit-for-other",
    feeLabel: "0 bps refund · 25 bps split",
    feeHighlight: true,
    senderTitle: "Payer Wallet",
    senderMeta: "0xE209…E213",
    senderBadge: "Public 0x",
    middleTitle: "Hinkal Core & Enclave",
    middleMeta: "Multi-split + Return Envelope",
    recipientTitle: "Merchant / Split (1–5)",
    recipientMeta: "0xB02C…b904 or team",
    recipientBadge: "Counterparty",
    showRefundArc: true,
    refundLabel: "Blind Refund (deposit-for-other, 0 bps)",
    publicView: [
      "One transaction funds Hinkal Core; recipients receive decoupled payouts from the pool.",
      "On refund, funds re-enter Hinkal Core via deposit-for-other with 0 edges to MainWallet.",
      "Multi-recipient payroll hides payer wallet balances from every contractor.",
    ],
    privateView: [
      "POST /private-send uses millisecond timestamps (Date.now()) verified against live BSC API.",
      "Buyer attaches an encrypted Return Envelope (unlinked_ret_v1_...) bound by SHA-256.",
      "On cancel, dispute, or HTTP 503 failure, merchant triggers a 1-click 0 bps Blind Refund.",
    ],
    useCase: "E-commerce checkout with refunds, 1-to-5 private payroll, and safe x402 API recovery.",
  },
];

export function HinkalFlowWorkbench() {
  const [selectedId, setSelectedId] = useState<HinkalFlowSpec["id"]>("pub-pub");
  const flow = FLOWS.find((f) => f.id === selectedId) ?? FLOWS[0]!;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface/95 text-ink shadow-panel backdrop-blur-sm">
      {/* Connected Segmented Selector */}
      <div className="border-b border-border bg-paper/80 grid-layer-subtle p-3">
        <div
          className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-subtle p-1 sm:grid-cols-4"
          role="tablist"
          aria-label="Hinkal transaction patterns"
        >
          {FLOWS.map((item) => {
            const active = item.id === flow.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(item.id)}
                className={`pressable rounded-md px-3 py-2 text-center text-[12px] font-medium sm:text-[13px] ${
                  active
                    ? "bg-cobalt text-white shadow-sm"
                    : "text-muted hover:bg-surface hover:text-ink"
                }`}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Header row for active flow */}
      <div key={flow.id} className="panel-enter space-y-6 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-semibold text-ink sm:text-xl">{flow.title}</h2>
            <p className="mt-0.5 font-mono text-[12px] text-muted">{flow.endpoint}</p>
          </div>
          <span
            className={`rounded-md border px-2.5 py-1 font-mono text-[12px] font-medium tabular-nums ${
              flow.feeHighlight
                ? "border-emeraldPass/35 bg-emeraldPass/10 text-emeraldPass"
                : "border-border bg-subtle text-ink"
            }`}
          >
            {flow.feeLabel}
          </span>
        </div>

        {/* Interactive 3-Node Routing Diagram */}
        <div className="relative rounded-lg border border-border bg-paper grid-layer p-4 sm:p-6">
          <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1.15fr_auto_1fr]">
            {/* Node 1: Sender */}
            <div className="hover-card rounded-lg border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted">Source</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                    flow.senderBadge === "Shielded"
                      ? "bg-emeraldPass/15 text-emeraldPass"
                      : "bg-subtle text-muted"
                  }`}
                >
                  {flow.senderBadge}
                </span>
              </div>
              <div className="mt-2 text-[14px] font-semibold text-ink">{flow.senderTitle}</div>
              <div className="mt-0.5 font-mono text-[11px] text-muted">{flow.senderMeta}</div>
            </div>

            {/* Connector 1 */}
            <div className="hidden items-center justify-center md:flex">
              <svg width="42" height="16" viewBox="0 0 42 16" fill="none" aria-hidden="true">
                <line
                  x1="0"
                  y1="8"
                  x2="34"
                  y2="8"
                  stroke="rgb(var(--cobalt))"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  className="flow-dash"
                />
                <path
                  d="M32 3L40 8L32 13"
                  stroke="rgb(var(--cobalt))"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="flex justify-center md:hidden">
              <ArrowRight className="h-4 w-4 rotate-90 text-cobalt" />
            </div>

            {/* Node 2: Hinkal Enclave */}
            <div className="hover-card relative rounded-lg border border-cobalt/50 bg-cobalt/10 p-4">
              <span
                className="enclave-glow pointer-events-none absolute -inset-px rounded-lg border border-cobalt/60"
                aria-hidden="true"
              />
              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cobalt">
                    <Lock className="h-3 w-3" />
                    Privacy boundary
                  </span>
                  <span className="rounded bg-emeraldPass/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emeraldPass">
                    Verified
                  </span>
                </div>
                <div className="mt-2 text-[14px] font-semibold text-ink">{flow.middleTitle}</div>
                <div className="mt-0.5 font-mono text-[11px] text-muted">{flow.middleMeta}</div>
              </div>
            </div>

            {/* Connector 2 */}
            <div className="hidden items-center justify-center md:flex">
              <svg width="42" height="16" viewBox="0 0 42 16" fill="none" aria-hidden="true">
                <line
                  x1="0"
                  y1="8"
                  x2="34"
                  y2="8"
                  stroke="rgb(var(--emerald-pass))"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  className="flow-dash"
                />
                <path
                  d="M32 3L40 8L32 13"
                  stroke="rgb(var(--emerald-pass))"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="flex justify-center md:hidden">
              <ArrowRight className="h-4 w-4 rotate-90 text-emeraldPass" />
            </div>

            {/* Node 3: Recipient */}
            <div className="hover-card rounded-lg border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted">Destination</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                    flow.recipientBadge === "Shielded"
                      ? "bg-emeraldPass/15 text-emeraldPass"
                      : "bg-subtle text-muted"
                  }`}
                >
                  {flow.recipientBadge}
                </span>
              </div>
              <div className="mt-2 text-[14px] font-semibold text-ink">{flow.recipientTitle}</div>
              <div className="mt-0.5 font-mono text-[11px] text-muted">{flow.recipientMeta}</div>
            </div>
          </div>

          {/* Optional Return Envelope Blind Refund Arc */}
          {flow.showRefundArc && (
            <div className="mt-4 flex flex-col items-center gap-1.5">
              <svg
                className="h-7 w-full max-w-2xl"
                viewBox="0 0 640 28"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M 560 4 C 560 22, 80 22, 80 4"
                  stroke="rgb(var(--emerald-pass))"
                  strokeWidth="1.75"
                  strokeDasharray="6 5"
                  className="flow-dash-reverse"
                />
                <path
                  d="M74 10L80 3L86 10"
                  stroke="rgb(var(--emerald-pass))"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emeraldPass">
                <RotateCcw className="h-3 w-3" />
                {flow.refundLabel} · 0 MainWallet edges
              </span>
            </div>
          )}
        </div>

        {/* Two Readout Panes */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-surface/90 p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <Eye className="h-4 w-4 text-cobalt" />
              What BscScan sees (public ledger)
            </div>
            <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-muted">
              {flow.publicView.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cobalt" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-emeraldPass/35 bg-emeraldPass/5 p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-emeraldPass">
              <EyeOff className="h-4 w-4 text-emeraldPass" />
              What happens privately (Hinkal API)
            </div>
            <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink">
              {flow.privateView.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emeraldPass" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Practical Use Case Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-subtle/70 px-4 py-3 text-[13px]">
          <span className="text-muted">
            <strong className="font-medium text-ink">Real-world use case:</strong> {flow.useCase}
          </span>
        </div>
      </div>
    </div>
  );
}
