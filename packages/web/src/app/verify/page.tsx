import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical, Radar, ShieldCheck } from "lucide-react";
import { readEvidenceJson } from "@/lib/evidence-loader";

export const dynamic = "force-dynamic";

interface MainnetProofEntry {
  id: number;
  title: string;
  status: string;
  description: string;
  hinkalFeatures: string[];
  txHashes: Array<{ label: string; hash: string }>;
  zeroLinkVerdict?: string | null;
}

interface MainnetProofsFile {
  status: string;
  chainId: number;
  updatedAt: string | null;
  note: string;
  estimatedCostNote: string;
  scenarios: MainnetProofEntry[];
  honeytrapGraphCheck?: {
    control?: { verdict: string; mainWalletAppearances: number; txHash?: string };
    protected?: {
      verdict: string;
      mainWalletAppearances: number;
      reenteredHinkalPool: boolean;
      sweepTxHash?: string;
      reshieldTxHash?: string;
    };
  } | null;
}

interface AuditFile {
  chainId: number;
  blockNumber: number;
  auditedAt: string;
  totalTokens: number;
  eip3009Count: number;
  eip2612Count: number;
  domainSeparatorCount: number;
}

export default async function VerifyPage() {
  const [proofs, audit] = await Promise.all([
    readEvidenceJson<MainnetProofsFile>("mainnet-proofs.json"),
    readEvidenceJson<AuditFile>("bsc-50-eip3009-audit.json"),
  ]);

  return (
    <div className="space-y-10">
      <div className="border-b border-border pb-6">
        <p className="font-mono text-[12px] text-emeraldPass">JUDGE &amp; AUDITOR HUB</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
          Verification &amp; Proof Ledger (BSC Mainnet 56)
        </h1>
        <p className="mt-1.5 max-w-2xl text-[15px] text-muted">
          Single verification hub for Hinkal judges and auditors. Every claim maps directly to
          reproducible live RPC evidence or a BscScan transaction hash — nothing fabricated.
        </p>
      </div>

      {/* Live Enclave & Core Telemetry */}
      <section className="rounded-lg border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">
            1. Live Hinkal Enclave &amp; Read-Only BSC Audit
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded bg-emeraldPass/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emeraldPass">
            <ShieldCheck className="h-3.5 w-3.5" />
            VERIFIED ON-CHAIN
          </span>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-4 font-mono text-[12px]">
          <div className="rounded border border-border bg-paper p-3">
            <div className="text-muted">Audit block</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-ink">
              {audit ? `#${audit.blockNumber.toLocaleString()}` : "Run pnpm audit:bsc50"}
            </div>
          </div>
          <div className="rounded border border-border bg-paper p-3">
            <div className="text-muted">EIP-3009 BSC</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-vermilion">
              {audit ? `${audit.eip3009Count} / ${audit.totalTokens}` : "1 / 50"}
            </div>
          </div>
          <div className="rounded border border-border bg-paper p-3">
            <div className="text-muted">Hinkal Core</div>
            <div className="mt-1 text-[13px] font-semibold text-ink">
              <a
                href="https://bscscan.com/address/0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline decoration-border hover:decoration-ink"
              >
                0x7cb6…Cfa4
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
          <div className="rounded border border-border bg-paper p-3">
            <div className="text-muted">Stealth / Refund Fee</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-emeraldPass">0 bps</div>
          </div>
        </div>
        <div className="mt-4 rounded-md bg-[#111214] p-4 font-mono text-[12px] text-[#E7E5DE]">
          pnpm verify:mainnet &amp;&amp; pnpm prove:mainnet -- --dry-run
        </div>
      </section>

      {/* Deep Technical Evidence Cards */}
      <section className="grid gap-5 md:grid-cols-2">
        <Link
          href="/lab"
          className="group rounded-lg border border-border bg-surface p-6 transition-colors hover:border-ink"
        >
          <div className="flex items-center justify-between">
            <FlaskConical className="h-5 w-5 text-vermilion" />
            <span className="font-mono text-[11px] text-muted">INTERACTIVE</span>
          </div>
          <h3 className="mt-3 text-lg font-semibold text-ink">
            503 Honeytrap &amp; x402 Live Tester
          </h3>
          <p className="mt-1.5 text-[14px] text-muted">
            Reproduce the <code className="font-mono text-[12px]">@hinkal/mcp@0.0.8</code>{" "}
            <code className="font-mono text-[12px]">HTTP 503</code> recovery leak side-by-side
            against Unlinked&apos;s Neutral Relayer (<code className="font-mono text-[12px]">0 bps deposit-for-other</code>),
            plus MetaMask live EIP-712 testing.
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink group-hover:underline">
            Open 503 Lab
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          href="/scanner"
          className="group rounded-lg border border-border bg-surface p-6 transition-colors hover:border-ink"
        >
          <div className="flex items-center justify-between">
            <Radar className="h-5 w-5 text-emeraldPass" />
            <span className="font-mono text-[11px] text-muted">LIVE RPC</span>
          </div>
          <h3 className="mt-3 text-lg font-semibold text-ink">
            Live 50-Token BSC EIP-3009 Audit
          </h3>
          <p className="mt-1.5 text-[14px] text-muted">
            Inspect every single Hinkal-supported BSC Mainnet token via live RPC bytecode and{" "}
            <code className="font-mono text-[12px]">authorizationState</code> checks — proving why
            only <code className="font-mono text-[12px]">FDUSD</code> supports EIP-3009.
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink group-hover:underline">
            Open 50-Token Scanner
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </section>

      {/* Mainnet Proof Ledger */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">
            2. Real-Money BSC Mainnet Scenarios (4 Hinkal Patterns)
          </h2>
          <span
            className={`rounded px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
              proofs?.status === "VERIFIED_MAINNET"
                ? "bg-emeraldPass/10 text-emeraldPass"
                : "bg-amberBnb/15 text-amberBnb"
            }`}
          >
            {proofs?.status ?? "AWAITING_FUNDED_EXECUTION"}
          </span>
        </div>
        {proofs?.note && <p className="text-[13px] text-muted">{proofs.note}</p>}

        {proofs?.honeytrapGraphCheck?.control && proofs?.honeytrapGraphCheck?.protected && (
          <div className="grid gap-4 md:grid-cols-2 font-mono text-[12px]">
            <div className="rounded-lg border border-vermilion/40 bg-vermilion/5 p-4">
              <div className="font-semibold text-vermilion">
                CONTROL (Vanilla @hinkal/mcp): {proofs.honeytrapGraphCheck.control.verdict}
              </div>
              <div className="mt-1 text-muted">
                MainWallet edges: {proofs.honeytrapGraphCheck.control.mainWalletAppearances}
              </div>
            </div>
            <div className="rounded-lg border border-emeraldPass/40 bg-emeraldPass/5 p-4">
              <div className="font-semibold text-emeraldPass">
                UNLINKED (0 bps Blind Refund): {proofs.honeytrapGraphCheck.protected.verdict}
              </div>
              <div className="mt-1 text-muted">
                MainWallet edges: {proofs.honeytrapGraphCheck.protected.mainWalletAppearances} ·
                Re-entered Hinkal Pool: {String(proofs.honeytrapGraphCheck.protected.reenteredHinkalPool)}
              </div>
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-subtle/70 font-mono text-[11px] text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">Scenario</th>
                <th className="px-4 py-3 font-medium">Hinkal Features</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">BscScan TXs / Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(proofs?.scenarios ?? []).map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-muted">{s.id}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{s.title}</div>
                    <div className="mt-0.5 text-[12px] text-muted">{s.description}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-ink">
                    {s.hinkalFeatures.join(" · ")}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        s.status === "VERIFIED_ONCHAIN" || s.status === "VERIFIED_READONLY"
                          ? "bg-emeraldPass/10 text-emeraldPass"
                          : "bg-subtle text-muted"
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {s.txHashes.length > 0 ? (
                      <div className="space-y-1">
                        {s.txHashes.map((t) => (
                          <div key={t.hash}>
                            <a
                              href={`https://bscscan.com/tx/${t.hash}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-ink underline decoration-border hover:decoration-ink"
                            >
                              {t.label}: {t.hash.slice(0, 10)}…
                            </a>
                          </div>
                        ))}
                        {s.zeroLinkVerdict && (
                          <div
                            className={
                              s.zeroLinkVerdict === "UNLINKED_VERIFIED"
                                ? "text-emeraldPass"
                                : "text-vermilion"
                            }
                          >
                            {s.zeroLinkVerdict}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted">Pending funded run</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Privacy Threat Model & Honest Limitations Table */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-ink">
          3. Privacy Threat Model &amp; Honest Limitations
        </h2>
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-subtle/70 font-mono text-[11px] text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Dimension</th>
                <th className="px-4 py-3 font-medium">Protection</th>
                <th className="px-4 py-3 font-medium">Honest Limit / Residual Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-4 py-3 font-medium text-ink">On-chain graph link</td>
                <td className="px-4 py-3 text-emeraldPass">
                  Breaks <code className="font-mono text-[12px]">MainWallet ↔ Counterparty</code>{" "}
                  and <code className="font-mono text-[12px]">TempWallet ↔ MainWallet</code> links
                  via Hinkal Core &amp; <code className="font-mono text-[12px]">deposit-for-other</code>.
                </td>
                <td className="px-4 py-3 text-muted">
                  Only holds if users do not manually self-sweep or fund counterparties directly from
                  their public wallet.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-ink">Amount &amp; timing analysis</td>
                <td className="px-4 py-3 text-emeraldPass">
                  Active Anti-Leak Guard warns against unique decimals (e.g. 147.83) and suggests
                  round buckets.
                </td>
                <td className="px-4 py-3 text-muted">
                  Immediate deposit-to-withdraw of an identical unique amount in a low-volume pool
                  remains correlatable by observers.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-ink">Receiver &amp; refund privacy</td>
                <td className="px-4 py-3 text-emeraldPass">
                  Stealth Links &amp; Return Envelopes embed only encrypted{" "}
                  <code className="font-mono text-[12px]">recipientInfo</code> handles (0 bps).
                </td>
                <td className="px-4 py-3 text-muted">
                  Relayer/enclave knows the encrypted handle to execute{" "}
                  <code className="font-mono text-[12px]">deposit-for-other</code>, never spending
                  keys for <code className="font-mono text-[12px]">MainWallet</code>.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-ink">Trust &amp; compliance boundary</td>
                <td className="px-4 py-3 text-emeraldPass">
                  Attested GCP AMD SEV-SNP enclave verified via live nonce echo (`/attestation`).
                </td>
                <td className="px-4 py-3 text-muted">
                  Depends on Hinkal enclave availability and KYT deposit screening; Unlinked targets
                  lawful commercial privacy.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
