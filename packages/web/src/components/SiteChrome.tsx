"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/scanner", label: "50-Token Scanner" },
  { href: "/lab", label: "503 Attack Lab" },
  { href: "/verify", label: "Proof Ledger" },
  { href: "/docs", label: "Docs" },
];

interface LiveHealth {
  hinkalPing?: { status?: string };
  attestation?: { verified?: boolean };
  bscMainnet?: { blockNumber?: number; gasPriceGwei?: string };
}

export function SiteHeader() {
  const pathname = usePathname();
  const [health, setHealth] = useState<LiveHealth | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/hinkal/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setHealth(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-ink">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
            className="text-ink"
          >
            <path d="M9 17H7A5 5 0 0 1 7 7h2" />
            <path d="M15 7h2a5 5 0 0 1 0 10h-2" />
            <line x1="4" y1="20" x2="20" y2="4" stroke="#0E7C5B" strokeWidth="2.2" />
          </svg>
          <span className="text-[15px] font-semibold tracking-tight">Unlinked</span>
          <span className="hidden rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted sm:inline-block">
            BSC 56
          </span>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto sm:gap-2" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-ink text-surface"
                    : "text-muted hover:bg-subtle hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-border bg-subtle/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-1.5 font-mono text-[11px] text-muted sm:px-6 lg:px-8 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>
              Hinkal Core:{" "}
              <a
                href="https://bscscan.com/address/0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4"
                target="_blank"
                rel="noreferrer"
                className="text-ink underline decoration-border underline-offset-2 hover:decoration-ink"
              >
                0x7cb6…Cfa4
              </a>
            </span>
            <span>
              EIP-3009 BSC:{" "}
              <strong className="font-semibold text-vermilion">1 / 50 (FDUSD only)</strong>
            </span>
            <span>
              deposit-for-other:{" "}
              <strong className="font-semibold text-emeraldPass">0 bps</strong>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span>
              Block:{" "}
              <strong className="text-ink">
                {health?.bscMainnet?.blockNumber
                  ? `#${health.bscMainnet.blockNumber.toLocaleString()}`
                  : "loading…"}
              </strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  health?.attestation?.verified ? "bg-emeraldPass" : "bg-amberBnb"
                }`}
              />
              {health?.attestation?.verified ? "AMD SEV verified" : "Checking enclave…"}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-paper py-8">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 text-[13px] text-muted sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div>
          <span className="font-medium text-ink">Unlinked</span> — Private x402 API payment &amp;
          zero-doxx recovery rail built on Hinkal Protocol (BSC Mainnet, Chain 56).
        </div>
        <div className="flex flex-wrap gap-5 font-mono text-[12px]">
          <Link href="/scanner" className="hover:text-ink">
            50-Token Audit
          </Link>
          <Link href="/verify" className="hover:text-ink">
            Proof Ledger
          </Link>
          <Link href="/docs" className="hover:text-ink">
            Docs &amp; Whitepaper
          </Link>
        </div>
      </div>
    </footer>
  );
}
