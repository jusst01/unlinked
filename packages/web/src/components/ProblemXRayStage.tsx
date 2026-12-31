"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, ShieldCheck } from "lucide-react";

interface ProblemCase {
  id: "receive" | "refund-503" | "soulbound-50";
  tabLabel: string;
  headline: string;
  summary: string;
  exposedTitle: string;
  exposedEdges: Array<{ from: string; to: string; note: string }>;
  exposedImpact: string;
  unlinkedTitle: string;
  unlinkedEdges: Array<{ from: string; to: string; note: string }>;
  unlinkedOutcome: string;
}

const PROBLEMS: ProblemCase[] = [
  {
    id: "receive",
    tabLabel: "Receiving payments",
    headline: "Publishing a 0x address turns every invoice into a public balance sheet",
    summary:
      "When a freelancer, merchant, or treasury pastes their 0x wallet on an invoice or bio, every client can inspect their net worth, payroll schedule, and past customers on BscScan.",
    exposedTitle: "Standard public BNB transfer",
    exposedEdges: [
      { from: "Client 0x8A1…", to: "Merchant 0xB02…", note: "Direct Transfer event logged" },
      { from: "Merchant 0xB02…", to: "Treasury / CEX", note: "Entire balance history exposed" },
    ],
    exposedImpact: "Every customer learns how much you hold and who else pays you.",
    unlinkedTitle: "Unlinked Stealth Link or Invoice (0 bps)",
    unlinkedEdges: [
      { from: "Client Wallet", to: "Hinkal Core 0x7cb6…", note: "deposit-for-other (0 bps fee)" },
      { from: "Hinkal Pool", to: "Encrypted recipientInfo", note: "Receiver 0x never appears" },
    ],
    unlinkedOutcome: "0 public edges to receiver 0x wallet. Balance and client list stay private.",
  },
  {
    id: "refund-503",
    tabLabel: "Refunds & 503 trap",
    headline: "Refunds and failed API calls silently link your main wallet",
    summary:
      "Most private-send wrappers only hide outbound payments. When an order cancels or an API returns HTTP 503, vanilla @hinkal/mcp@0.0.8 recovers funds directly from MainWallet and writes plaintext keys to x402-temp-wallets.jsonl.",
    exposedTitle: "Vanilla @hinkal/mcp@0.0.8 recovery",
    exposedEdges: [
      { from: "Hostile API (503)", to: "TempWallet", note: "Payment intent aborted after unshield" },
      { from: "MainWallet (tx.from)", to: "TempWallet", note: "DOXXED: direct gas/sweep edge" },
    ],
    exposedImpact: "1 failed request links MainWallet to the API endpoint permanently on BscScan.",
    unlinkedTitle: "Encrypted Return Envelope + Neutral Relayer (0 bps)",
    unlinkedEdges: [
      { from: "Merchant / Relayer", to: "Hinkal Core 0x7cb6…", note: "deposit-for-other (0 bps)" },
      { from: "Hinkal Pool", to: "Buyer recipientInfo", note: "SHA-256 bound Return Envelope" },
    ],
    unlinkedOutcome: "0 MainWallet edges on BscScan. Keys stay in memory, never in plaintext JSONL.",
  },
  {
    id: "soulbound-50",
    tabLabel: "Soulbound agents & 49/50 tokens",
    headline: "Permanent-identity wallets cannot rotate, and 49/50 BSC tokens lack EIP-3009",
    summary:
      "Binance Agentic Wallets (name.ai) and bnbagent-sdk (ERC-8004/ERC-8183) bind 1 KYC identity to 1 permanent wallet. Meanwhile, our live BSC RPC audit shows only 1 of 50 Hinkal tokens (FDUSD) supports EIP-3009.",
    exposedTitle: "Unprotected permanent wallet & non-FDUSD token",
    exposedEdges: [
      { from: "Soulbound Agent 0x…", to: "Public job escrow", note: "Cannot rotate away from leaked graph" },
      { from: "USDT / USDC (49/50)", to: "0-gas temp wallet", note: "Reverts: no transferWithAuthorization" },
    ],
    exposedImpact: "Counterparties map an agent's full history forever, and non-FDUSD x402 calls trap funds.",
    unlinkedTitle: "Unlinked Adapter + Live 50-Token Guard",
    unlinkedEdges: [
      { from: "ERC-8183 Job Meta", to: "Stealth Handle + Envelope", note: "permanentWallet stripped" },
      { from: "Pre-flight Guard", to: "FDUSD (1/50) or Shielded Tab", note: "Prompt-injection → 0 bps refund" },
    ],
    unlinkedOutcome: "Protects permanent-identity agents and eliminates silent 49/50 BSC token traps.",
  },
];

export function ProblemXRayStage() {
  const [selectedId, setSelectedId] = useState<ProblemCase["id"]>("receive");
  const current = PROBLEMS.find((p) => p.id === selectedId) ?? PROBLEMS[0]!;

  return (
    <div className="space-y-6">
      {/* Connected Segmented Switch */}
      <div
        className="inline-flex w-full flex-col gap-1 rounded-lg border border-border bg-subtle p-1 sm:w-auto sm:flex-row"
        role="tablist"
        aria-label="Real BNB Chain privacy failures"
      >
        {PROBLEMS.map((p) => {
          const active = p.id === current.id;
          return (
            <button
              key={p.id}
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(p.id)}
              className={`pressable rounded-md px-4 py-2 text-[13px] font-medium ${
                active
                  ? "bg-cobalt text-white shadow-sm"
                  : "text-muted hover:bg-surface/70 hover:text-ink"
              }`}
            >
              {p.tabLabel}
            </button>
          );
        })}
      </div>

      {/* Active Case Panel */}
      <div key={current.id} className="panel-enter space-y-5">
        <div className="max-w-3xl">
          <h3 className="text-xl font-semibold tracking-tight text-ink">{current.headline}</h3>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{current.summary}</p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {/* Exposed Public Graph */}
          <div className="hover-card flex flex-col justify-between rounded-xl border border-vermilion/30 bg-surface p-5 shadow-panel">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-vermilion">
                  <AlertTriangle className="h-4 w-4" />
                  {current.exposedTitle}
                </span>
                <span className="rounded bg-vermilion/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-vermilion">
                  EXPOSED
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {current.exposedEdges.map((edge) => (
                  <div
                    key={`${edge.from}-${edge.to}`}
                    className="rounded-lg border border-vermilion/25 bg-vermilion/5 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[12px] font-medium text-ink">
                      <span>{edge.from}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-vermilion" />
                      <span>{edge.to}</span>
                    </div>
                    <div className="mt-1 text-[12px] text-vermilion">{edge.note}</div>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-4 border-t border-border pt-3 text-[13px] text-muted">
              <strong className="font-medium text-ink">Result:</strong> {current.exposedImpact}
            </p>
          </div>

          {/* Unlinked Shielded Graph */}
          <div className="hover-card flex flex-col justify-between rounded-xl border border-emeraldPass/35 bg-surface p-5 shadow-panel">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-emeraldPass">
                  <ShieldCheck className="h-4 w-4" />
                  {current.unlinkedTitle}
                </span>
                <span className="rounded bg-emeraldPass/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emeraldPass">
                  0 EDGES
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {current.unlinkedEdges.map((edge) => (
                  <div
                    key={`${edge.from}-${edge.to}`}
                    className="rounded-lg border border-emeraldPass/25 bg-emeraldPass/5 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[12px] font-medium text-ink">
                      <span>{edge.from}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-emeraldPass" />
                      <span>{edge.to}</span>
                    </div>
                    <div className="mt-1 text-[12px] text-emeraldPass">{edge.note}</div>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-4 border-t border-border pt-3 text-[13px] text-muted">
              <strong className="font-medium text-ink">Result:</strong> {current.unlinkedOutcome}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
