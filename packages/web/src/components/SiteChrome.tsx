"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/pay", label: "Pay" },
  { href: "/verify", label: "Verify" },
  { href: "/docs", label: "Docs" },
];

interface LiveHealth {
  hinkalPing?: { status?: string };
  attestation?: { verified?: boolean };
  bscMainnet?: { blockNumber?: number; gasPriceGwei?: string };
}

export function SiteHeader() {
  const pathname = usePathname();
  const isHome = pathname === "/";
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
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-200 ${
        isHome
          ? "border-navyBorder bg-navy/90 text-white"
          : "border-border bg-surface/95 text-ink"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
            className={isHome ? "text-white" : "text-ink"}
          >
            <path d="M9 17H7A5 5 0 0 1 7 7h2" />
            <path d="M15 7h2a5 5 0 0 1 0 10h-2" />
            <line x1="4" y1="20" x2="20" y2="4" stroke="#2557D6" strokeWidth="2.4" />
          </svg>
          <span className="text-[17px] font-bold tracking-[-0.03em]">Unlinked</span>
          <span
            className={`hidden rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium sm:inline-block ${
              isHome
                ? "border-navyBorder bg-navySurface text-slate-300"
                : "border-border bg-paper text-muted"
            }`}
          >
            BSC 56
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-1.5" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`pressable whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium ${
                  active
                    ? isHome
                      ? "bg-cobalt text-white"
                      : "bg-navy text-white"
                    : isHome
                      ? "text-slate-300 hover:bg-navySurface hover:text-white"
                      : "text-muted hover:bg-subtle hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div
        className={`border-t ${
          isHome
            ? "border-navyBorder/80 bg-[#050C1C] text-slate-400"
            : "border-border bg-paper text-muted"
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-1.5 font-mono text-[11px] tabular-nums sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>
              Hinkal Core:{" "}
              <a
                href="https://bscscan.com/address/0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4"
                target="_blank"
                rel="noreferrer"
                className={`underline underline-offset-2 ${
                  isHome
                    ? "text-slate-200 decoration-navyBorder hover:decoration-cobalt"
                    : "text-ink decoration-border hover:decoration-cobalt"
                }`}
              >
                0x7cb6…Cfa4
              </a>
            </span>
            <span>
              Stealth &amp; Blind Refund:{" "}
              <strong className="font-semibold text-emeraldPass">0 bps</strong>
            </span>
            <span className="hidden md:inline">
              Private clearing layer on BNB Chain
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span>
              Block:{" "}
              <strong className={isHome ? "text-slate-100" : "text-ink"}>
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
    <footer className="border-t border-navyBorder bg-navy py-10 text-slate-300">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 text-[13px] sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-white">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path d="M9 17H7A5 5 0 0 1 7 7h2" />
              <path d="M15 7h2a5 5 0 0 1 0 10h-2" />
              <line x1="4" y1="20" x2="20" y2="4" stroke="#2557D6" strokeWidth="2.4" />
            </svg>
            <span className="text-[15px] font-bold tracking-[-0.02em]">Unlinked</span>
          </div>
          <p className="text-slate-400">
            Private Payments, Stealth Invoices &amp; Blind Refunds on BNB Chain (Hinkal BSC Mainnet).
          </p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-[12px] text-slate-400">
          <Link href="/pay" className="pressable hover:text-white">
            Pay
          </Link>
          <Link href="/verify" className="pressable hover:text-white">
            Verify
          </Link>
          <Link href="/docs" className="pressable hover:text-white">
            Docs
          </Link>
          <Link href="/scanner" className="pressable hover:text-white">
            50-Token Audit
          </Link>
          <Link href="/lab" className="pressable hover:text-white">
            503 Honeytrap Lab
          </Link>
          <a
            href="https://github.com/jusst01/unlinked"
            target="_blank"
            rel="noreferrer"
            className="pressable hover:text-white"
          >
            GitHub
          </a>
          <a
            href="https://bscscan.com/address/0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4"
            target="_blank"
            rel="noreferrer"
            className="pressable hover:text-white"
          >
            0x7cb6…Cfa4
          </a>
        </div>
      </div>
    </footer>
  );
}
