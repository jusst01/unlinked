"use client";

import { useState } from "react";
import { ShieldAlert, ShieldCheck, Zap } from "lucide-react";
import { WalletLiveTester } from "@/components/WalletLiveTester";

interface HoneytrapResult {
  tokenTested: string;
  amountFormatted: string;
  vanilla: {
    label: string;
    txFrom: string;
    tempWallet: string;
    doxxEdge: string;
    calldataSelector: string;
    plaintextKeyWritten: string;
    usdtTrapWarning: string | null;
    graphReport: {
      isDoxxed: boolean;
      mainWalletAppearances: number;
      directTempToMainEdge: boolean;
      verdict: string;
    };
  };
  protected: {
    label: string;
    txFrom: string;
    tempWallet: string;
    buyerMainWallet: string;
    recoveryMode: string;
    gasDripWei: string;
    feeBps: number;
    hinkalPool: string;
    plaintextKeyWritten: string;
    graphReport: {
      isDoxxed: boolean;
      mainWalletAppearances: number;
      reenteredHinkalPool: boolean;
      verdict: string;
    };
  };
}

interface TabLabResult {
  totalLatencyMs: number;
  spentFormatted: string;
  remainingFormatted: string;
  calls: Array<{
    callIndex: number;
    seq: number;
    latencyMs: number;
    httpStatus: number;
    guardPassed: boolean;
    rolledBack: boolean;
    reasons: string[];
    signaturePreview: string;
  }>;
  receipt?: {
    commitmentHash: string;
    status: string;
  };
  split?: {
    merchantDueFormatted: string;
    buyerChangeFormatted: string;
    totalCalls: number;
    requiresZeroDoxxReshield: boolean;
  };
  reshieldAction?: string;
}

export default function LabPage() {
  const [honeyToken, setHoneyToken] = useState<"FDUSD" | "USDT">("FDUSD");
  const [honeytrap, setHoneytrap] = useState<HoneytrapResult | null>(null);
  const [honeyLoading, setHoneyLoading] = useState(false);

  const [tabScenario, setTabScenario] = useState<"normal" | "honeytrap-503" | "garbage-500" | "prompt-injection">("normal");
  const [tabResult, setTabResult] = useState<TabLabResult | null>(null);
  const [tabLoading, setTabLoading] = useState(false);

  const [x402Probe, setX402Probe] = useState<{ status: number; body: unknown; mode: string } | null>(null);
  const [x402Mode, setX402Mode] = useState<"normal" | "broken-usdt-offer" | "rogue-price-10x">("normal");

  const runHoneytrap = async () => {
    setHoneyLoading(true);
    try {
      const r = await fetch("/api/lab/honeytrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: honeyToken }),
      });
      setHoneytrap(await r.json());
    } finally {
      setHoneyLoading(false);
    }
  };

  const runTabFlow = async () => {
    setTabLoading(true);
    try {
      const openRes = await fetch("/api/tab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", tokenSymbol: "USDT", minNeededUsd: 1.0 }),
      });
      const opened = await openRes.json();
      const callRes = await fetch("/api/tab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "call",
          tabId: opened.tab.tabId,
          calls: 5,
          costPerCall: "0.05",
          scenario: tabScenario,
        }),
      });
      const called = await callRes.json();
      const closeRes = await fetch("/api/tab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", tabId: opened.tab.tabId }),
      });
      const closed = await closeRes.json();
      setTabResult({
        totalLatencyMs: called.totalLatencyMs,
        spentFormatted: called.spentFormatted,
        remainingFormatted: called.remainingFormatted,
        calls: called.calls,
        split: closed.split,
        reshieldAction: closed.reshieldAction,
        receipt: closed.receipt,
      });
    } finally {
      setTabLoading(false);
    }
  };

  const probePaywall = async () => {
    const r = await fetch(`/api/x402/demo-feed?mode=${x402Mode}`);
    const body = await r.json().catch(() => null);
    setX402Probe({ status: r.status, body, mode: x402Mode });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-12 px-4 pb-20 pt-8 sm:px-6 lg:px-8">
      <div className="border-b border-border pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          HTTP 503 Honeytrap &amp; Private x402 Sandbox
        </h1>
        <p className="mt-1.5 max-w-2xl text-[15px] text-muted">
          Reproduce every failure mode using real EIP-712 / Ed25519 signatures and our live{" "}
          <code className="font-mono text-[13px] text-ink">@unlinked/relayer</code> graph verifier.
          Sandbox runs use ephemeral random keys with zero real funds spent.
        </p>
      </div>

      {/* Lab 0: Real Browser Wallet EIP-712 Tester */}
      <WalletLiveTester />

      {/* Lab 1: Side-by-side 503 Honeytrap */}
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded bg-vermilion/10 px-2 py-0.5 font-mono text-[11px] font-medium text-vermilion">
              SHOWPIECE · CRYPTOGRAPHIC SANDBOX
            </span>
            <h2 className="mt-2 text-xl font-semibold text-ink">
              1. The HTTP 503 Honeytrap (Before vs After)
            </h2>
            <p className="mt-1 max-w-2xl text-[14px] text-muted">
              A hostile API returns <code className="font-mono text-[13px]">HTTP 503</code> after
              receiving payment intent. Compare vanilla <code className="font-mono text-[13px]">@hinkal/mcp@0.0.8</code>{" "}
              recovery against Unlinked&apos;s Neutral Relayer + <code className="font-mono text-[13px]">deposit-for-other</code> (0 bps).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={honeyToken}
              onChange={(e) => setHoneyToken(e.target.value as "FDUSD" | "USDT")}
              aria-label="Token to simulate"
              className="rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
            >
              <option value="FDUSD">FDUSD (EIP-3009)</option>
              <option value="USDT">USDT (Trap Token)</option>
            </select>
            <button
              onClick={runHoneytrap}
              disabled={honeyLoading}
              className="pressable rounded-md bg-cobalt px-4 py-2 text-[13px] font-medium text-white hover:bg-cobaltHover disabled:opacity-60"
            >
              {honeyLoading ? "Simulating…" : "Trigger 503 honeytrap"}
            </button>
          </div>
        </div>

        {honeytrap && (
          <div className="grid gap-4 pt-2 md:grid-cols-2">
            <div className="rounded-md border border-vermilion/40 bg-vermilion/5 p-4 font-mono text-[12px]">
              <div className="flex items-center justify-between font-sans">
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-vermilion">
                  <ShieldAlert className="h-4 w-4" />
                  Vanilla @hinkal/mcp@0.0.8
                </span>
                <span className="rounded bg-vermilionSolid px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                  {honeytrap.vanilla.graphReport.verdict}
                </span>
              </div>
              <dl className="mt-3 space-y-1.5 text-muted">
                <div>tx.from: <span className="text-ink">{honeytrap.vanilla.txFrom.slice(0, 12)}… (MainWallet)</span></div>
                <div>TempWallet: <span className="text-ink">{honeytrap.vanilla.tempWallet.slice(0, 12)}…</span></div>
                <div>Selector: <span className="text-ink">{honeytrap.vanilla.calldataSelector}</span></div>
                <div>Key file: <span className="text-vermilion">{honeytrap.vanilla.plaintextKeyWritten}</span></div>
                <div>MainWallet edges: <strong className="text-vermilion">{honeytrap.vanilla.graphReport.mainWalletAppearances}</strong></div>
                {honeytrap.vanilla.usdtTrapWarning && (
                  <div className="mt-2 rounded border border-vermilion/30 bg-surface p-2 font-sans text-[12px] text-vermilion">
                    {honeytrap.vanilla.usdtTrapWarning}
                  </div>
                )}
              </dl>
            </div>

            <div className="rounded-md border border-emeraldPass/40 bg-emeraldPass/5 p-4 font-mono text-[12px]">
              <div className="flex items-center justify-between font-sans">
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-emeraldPass">
                  <ShieldCheck className="h-4 w-4" />
                  Unlinked Zero-Doxx Recovery
                </span>
                <span className="rounded bg-emeraldSolid px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                  {honeytrap.protected.graphReport.verdict}
                </span>
              </div>
              <dl className="mt-3 space-y-1.5 text-muted">
                <div>tx.from: <span className="text-ink">{honeytrap.protected.txFrom.slice(0, 12)}… (NeutralRelayer)</span></div>
                <div>TempWallet: <span className="text-ink">{honeytrap.protected.tempWallet.slice(0, 12)}…</span></div>
                <div>Mode: <span className="text-ink">{honeytrap.protected.recoveryMode}</span></div>
                <div>Hinkal Pool: <span className="text-ink">{honeytrap.protected.hinkalPool.slice(0, 12)}… (0 bps)</span></div>
                <div>Key file: <span className="text-emeraldPass">{honeytrap.protected.plaintextKeyWritten}</span></div>
                <div>MainWallet edges: <strong className="text-emeraldPass">{honeytrap.protected.graphReport.mainWalletAppearances}</strong></div>
              </dl>
            </div>
          </div>
        )}
      </section>

      {/* Lab 2: Sub-50ms Fixed-Bucket Tab + Delivery Guard */}
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded bg-emeraldPass/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emeraldPass">
              LAYER 2 · ALL 50 BSC TOKENS
            </span>
            <h2 className="mt-2 text-xl font-semibold text-ink">
              2. Fixed-Bucket Shielded Tab &amp; Delivery Guard (5 Calls)
            </h2>
            <p className="mt-1 max-w-2xl text-[14px] text-muted">
              Opens a $1.00 fixed-bucket <code className="font-mono text-[13px]">USDT</code> tab in
              memory, executes 5 Ed25519 voucher calls, verifies response safety, and splits leftover
              change for zero-fee <code className="font-mono text-[13px]">deposit-for-other</code> re-shield.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={tabScenario}
              onChange={(e) => setTabScenario(e.target.value as typeof tabScenario)}
              aria-label="Tab delivery scenario"
              className="rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
            >
              <option value="normal">200 OK (valid payload)</option>
              <option value="honeytrap-503">503 Honeytrap (rollback)</option>
              <option value="garbage-500">500 Empty garbage (rollback)</option>
              <option value="prompt-injection">200 Prompt Injection (blocked)</option>
            </select>
            <button
              onClick={runTabFlow}
              disabled={tabLoading}
              className="pressable inline-flex items-center gap-1.5 rounded-md bg-cobalt px-4 py-2 text-[13px] font-medium text-white hover:bg-cobaltHover disabled:opacity-60"
            >
              <Zap className="h-3.5 w-3.5" />
              {tabLoading ? "Running…" : "Run 5-call tab"}
            </button>
          </div>
        </div>

        {tabResult && (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-[12px]">
              <div className="rounded border border-border bg-paper p-3">
                <div className="text-muted">Total 5-call time</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-ink">{tabResult.totalLatencyMs} ms</div>
              </div>
              <div className="rounded border border-border bg-paper p-3">
                <div className="text-muted">Merchant due</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-ink">{tabResult.split?.merchantDueFormatted} USDT</div>
              </div>
              <div className="rounded border border-border bg-paper p-3">
                <div className="text-muted">Change re-shielded</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-emeraldPass">{tabResult.split?.buyerChangeFormatted} USDT</div>
              </div>
              <div className="rounded border border-border bg-paper p-3">
                <div className="text-muted">Receipt status</div>
                <div className="mt-1 text-[13px] font-semibold text-emeraldPass">{tabResult.receipt?.status}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left font-mono text-[12px]">
                <thead className="border-b border-border bg-subtle/70 text-[11px] text-muted">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">HTTP</th>
                    <th className="px-3 py-2">Latency</th>
                    <th className="px-3 py-2">Guard</th>
                    <th className="px-3 py-2">Voucher Sig</th>
                    <th className="px-3 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tabResult.calls.map((c) => (
                    <tr key={c.callIndex}>
                      <td className="px-3 py-2">{c.callIndex}</td>
                      <td className="px-3 py-2">{c.httpStatus}</td>
                      <td className="px-3 py-2 tabular-nums">{c.latencyMs} ms</td>
                      <td className={`px-3 py-2 font-semibold ${c.guardPassed ? "text-emeraldPass" : "text-vermilion"}`}>
                        {c.guardPassed ? "SETTLED" : "ROLLED BACK"}
                      </td>
                      <td className="px-3 py-2 text-muted">{c.signaturePreview}</td>
                      <td className="px-3 py-2 text-muted">{c.reasons.join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Lab 3: Live x402 v2 Paywall Probe */}
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-ink">
              3. Live x402 v2 Paywall Probe (<code className="font-mono text-[16px]">/api/x402/demo-feed</code>)
            </h2>
            <p className="mt-1 max-w-2xl text-[14px] text-muted">
              Inspect the real HTTP 402 header/body emitted by <code className="font-mono text-[13px]">@unlinked/middleware</code>{" "}
              across normal dual-scheme mode, broken USDT EIP-3009 offers, and rogue 10× price jumps.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={x402Mode}
              onChange={(e) => setX402Mode(e.target.value as typeof x402Mode)}
              aria-label="x402 paywall mode"
              className="rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
            >
              <option value="normal">Dual-scheme (FDUSD + Tab)</option>
              <option value="broken-usdt-offer">Broken USDT exact offer</option>
              <option value="rogue-price-10x">Rogue 10× price jump</option>
            </select>
            <button
              onClick={probePaywall}
              className="rounded-md border border-border bg-paper px-4 py-2 text-[13px] font-medium text-ink hover:bg-subtle"
            >
              Inspect HTTP 402
            </button>
          </div>
        </div>
        {x402Probe && (
          <pre className="max-h-72 overflow-auto rounded-md border border-codeBorder bg-codeBg p-4 font-mono text-[12px] text-slate-200">
            {`HTTP ${x402Probe.status}\n` + JSON.stringify(x402Probe.body, null, 2)}
          </pre>
        )}
      </section>
    </div>
  );
}
