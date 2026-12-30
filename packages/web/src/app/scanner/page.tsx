"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, RefreshCw } from "lucide-react";

interface ScannedToken {
  symbol: string;
  name?: string;
  address: string;
  decimals: number;
  isNative: boolean;
  implementation: string | null;
  hasAuthorizationState: boolean;
  hasBytecodeSelectors: boolean;
  supportsEip3009: boolean;
  supportsEip2612: boolean;
  hasDomainSeparator: boolean;
  domainSeparator: string | null;
  matchedVersion: string | null;
  versionMethodReverts: boolean;
  recommendedRoute: string;
}

interface AuditResponse {
  source?: string;
  chainId: number;
  blockNumber: number;
  auditedAt: string;
  totalTokens: number;
  eip3009Count: number;
  eip2612Count: number;
  domainSeparatorCount: number;
  tokens: ScannedToken[];
}

interface SimResponse {
  blockNumber: number;
  simulatedAt: string;
  ephemeralSigner: string;
  results: Array<{
    symbol: string;
    address: string;
    domainVersionResolved: string | null;
    eip3009Verified: boolean;
    value0StaticCall?: { passed: boolean; revertReason: string | null };
    value001StaticCall: { passed: boolean; revertReason: string | null };
  }>;
}

export default function ScannerPage() {
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "3009" | "2612" | "broken">("all");
  const [query, setQuery] = useState("");
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<SimResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (refresh = false) => {
    setError(null);
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const r = await fetch(refresh ? "/api/bsc50?refresh=1" : "/api/bsc50");
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Failed to load audit");
      setAudit(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load BSC audit");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const runLiveSim = async () => {
    setSimulating(true);
    setError(null);
    try {
      const r = await fetch("/api/bsc50/simulate", { method: "POST" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Simulation failed");
      setSimResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Live RPC simulation failed");
    } finally {
      setSimulating(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, []);

  const filtered = useMemo(() => {
    if (!audit?.tokens) return [];
    return audit.tokens.filter((t) => {
      if (filter === "3009" && !t.supportsEip3009) return false;
      if (filter === "2612" && !t.supportsEip2612) return false;
      if (filter === "broken" && t.supportsEip3009) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return t.symbol.toLowerCase().includes(q) || t.address.toLowerCase().includes(q);
      }
      return true;
    });
  }, [audit, filter, query]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[12px] text-emeraldPass">LIVE BSC MAINNET RPC AUDIT</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
            50-Token Hinkal EIP-3009 Scanner
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-muted">
            Every token from <code className="font-mono text-[13px] text-ink">api.hinkal.io/supported-tokens?chainId=56</code>{" "}
            checked against live BSC Mainnet bytecode and <code className="font-mono text-[13px] text-ink">authorizationState</code>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={runLiveSim}
            disabled={simulating}
            className="inline-flex items-center gap-2 rounded-md bg-ink px-3.5 py-2 text-[13px] font-medium text-surface disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {simulating ? "Calling BSC RPC…" : "Run live eth_call proof"}
          </button>
          <button
            onClick={() => void load(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3.5 py-2 text-[13px] font-medium text-ink hover:bg-subtle disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Rescan all 50
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-vermilion/40 bg-vermilion/5 px-4 py-3 text-[13px] text-vermilion">
          {error}
        </div>
      )}

      {/* Live eth_call simulation result */}
      {simResult && (
        <div className="rounded-lg border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <h2 className="text-[15px] font-semibold text-ink">
              Live BSC Mainnet EIP-712 <code className="font-mono text-[13px]">transferWithAuthorization</code> staticCall Proof
            </h2>
            <span className="font-mono text-[12px] text-muted tabular-nums">
              Block #{simResult.blockNumber.toLocaleString()} · Signer {simResult.ephemeralSigner.slice(0, 10)}…
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {simResult.results.map((r) => (
              <div
                key={r.symbol}
                className={`rounded-md border p-4 ${
                  r.eip3009Verified ? "border-emeraldPass/40 bg-emeraldPass/5" : "border-vermilion/35 bg-vermilion/5"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">{r.symbol}</span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      r.eip3009Verified ? "text-emeraldPass" : "text-vermilion"
                    }`}
                  >
                    {r.eip3009Verified ? "EIP-3009 PASS" : "REVERTS"}
                  </span>
                </div>
                <div className="mt-2 space-y-1 font-mono text-[11px] text-muted">
                  {r.value0StaticCall && (
                    <div>
                      value=0:{" "}
                      <strong className="text-emeraldPass">
                        {r.value0StaticCall.passed ? "PASS" : r.value0StaticCall.revertReason}
                      </strong>
                    </div>
                  )}
                  <div className="break-words">
                    value=0.01:{" "}
                    <span className="text-ink">
                      {r.value001StaticCall.passed ? "PASS" : r.value001StaticCall.revertReason}
                    </span>
                  </div>
                  {r.domainVersionResolved && (
                    <div>
                      DOMAIN_SEPARATOR match: <strong className="text-ink">version=&quot;{r.domainVersionResolved}&quot;</strong>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary metrics */}
      {audit && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-ink">
              {audit.totalTokens}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">Tokens audited (Block #{audit.blockNumber.toLocaleString()})</div>
          </div>
          <div className="rounded-lg border border-emeraldPass/35 bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-emeraldPass">
              {audit.eip3009Count} / {audit.totalTokens}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">EIP-3009 compatible (FDUSD)</div>
          </div>
          <div className="rounded-lg border border-border bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-amberBnb">
              {audit.eip2612Count} / {audit.totalTokens}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">EIP-2612 nonces() only</div>
          </div>
          <div className="rounded-lg border border-vermilion/35 bg-surface p-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-vermilion">
              {audit.totalTokens - audit.eip3009Count}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">Silent trap in vanilla @hinkal/mcp</div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "All tokens" },
            { id: "3009", label: "EIP-3009 PASS" },
            { id: "2612", label: "EIP-2612" },
            { id: "broken", label: "Trap in vanilla (49)" },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id as typeof filter)}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                filter === f.id
                  ? "bg-ink text-surface"
                  : "border border-border bg-surface text-muted hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter symbol or 0x address…"
          className="w-full rounded-md border border-border bg-surface px-3 py-1.5 text-[13px] text-ink outline-none focus:border-ink sm:w-64"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-border bg-subtle/70 font-mono text-[11px] text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Token</th>
              <th className="px-4 py-2.5 font-medium">Contract (BSC 56)</th>
              <th className="px-4 py-2.5 font-medium">EIP-3009</th>
              <th className="px-4 py-2.5 font-medium">EIP-2612</th>
              <th className="px-4 py-2.5 font-medium">DOMAIN_SEP</th>
              <th className="px-4 py-2.5 font-medium">Unlinked Safe Route</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono text-[12px]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center font-sans text-muted">
                  Loading live BSC Mainnet audit…
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.address} className={t.supportsEip3009 ? "bg-emeraldPass/5" : "hover:bg-subtle/40"}>
                  <td className="px-4 py-2.5 font-sans font-semibold text-ink">{t.symbol}</td>
                  <td className="px-4 py-2.5 text-muted">
                    {t.isNative ? (
                      <span>native gas</span>
                    ) : (
                      <a
                        href={`https://bscscan.com/token/${t.address}`}
                        target="_blank"
                        rel="noreferrer"
                        className="underline decoration-border underline-offset-2 hover:text-ink"
                      >
                        {t.address.slice(0, 8)}…{t.address.slice(-6)}
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    {t.supportsEip3009 ? (
                      <span className="font-semibold text-emeraldPass">PASS (v{t.matchedVersion})</span>
                    ) : (
                      <span className="text-vermilion">NO</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-muted">{t.supportsEip2612 ? "YES" : "—"}</td>
                  <td className="px-4 py-2.5 text-muted">{t.hasDomainSeparator ? "YES" : "—"}</td>
                  <td className="px-4 py-2.5 font-sans text-[12px] text-ink">
                    {t.supportsEip3009 ? "Direct EIP-3009 + 0 bps re-shield" : "In-pool swap → FDUSD or Shielded Tab"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
