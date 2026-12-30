export default function DocsPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-10">
      <header className="border-b border-border pb-6">
        <p className="font-mono text-[12px] text-emeraldPass">DOCUMENTATION &amp; FORENSIC WHITEPAPER</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
          Unlinked Architecture &amp; @hinkal/mcp@0.0.8 Forensic Notes
        </h1>
        <p className="mt-2 text-[15px] text-muted">
          Technical specification, integration snippets, threat model, and honest operational limits.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">1. Forensic Findings in @hinkal/mcp@0.0.8</h2>
        <p className="text-[15px] leading-relaxed text-muted">
          Static inspection of the published npm package <code className="font-mono text-[13px] text-ink">@hinkal/mcp@0.0.8</code>{" "}
          (<code className="font-mono text-[13px] text-ink">package/index.cjs</code>) combined with live
          BSC Mainnet RPC probes revealed two concrete production failure modes:
        </p>
        <ul className="list-disc space-y-2 pl-5 text-[14px] leading-relaxed text-muted">
          <li>
            <strong className="font-medium text-ink">Silent Unshield-and-Trap (49/50 BSC tokens):</strong>{" "}
            <code className="font-mono text-[12px]">pd()</code> only checks if a token appears in Hinkal&apos;s
            supported registry. <code className="font-mono text-[12px]">xd()</code> unshields funds to a
            0-gas temporary EOA and appends its unencrypted private key to{" "}
            <code className="font-mono text-[12px]">x402-temp-wallets.jsonl</code>. Because{" "}
            <code className="font-mono text-[12px]">wd()</code> (<code className="font-mono text-[12px]">recover_x402_temp_wallets</code>)
            also only encodes EIP-3009 <code className="font-mono text-[12px]">transferWithAuthorization</code>,
            USDT/USDC/DAI/BUSD on BSC revert permanently on both pay and recovery.
          </li>
          <li>
            <strong className="font-medium text-ink">HTTP 503 Honeytrap Doxxing:</strong> Even on{" "}
            <code className="font-mono text-[12px]">FDUSD</code> (BSC) or <code className="font-mono text-[12px]">USDC</code> (Base),{" "}
            <code className="font-mono text-[12px]">wd()</code> builds{" "}
            <code className="font-mono text-[12px]">transferWithAuthorization(from=TempWallet, to=MainWallet)</code>{" "}
            and submits it from <code className="font-mono text-[12px]">fromAddress: MainWallet</code>.
            Any malicious server can return <code className="font-mono text-[12px]">HTTP 503</code> once
            to force an on-chain edge linking the buyer&apos;s main wallet to the API call.
          </li>
          <li>
            <strong className="font-medium text-ink">FDUSD version() Revert Subtlety:</strong> On BSC
            Mainnet, <code className="font-mono text-[12px]">FDUSD</code> (<code className="font-mono text-[12px]">0xc5f0…16409</code>)
            reverts when calling <code className="font-mono text-[12px]">version()</code>, yet its on-chain{" "}
            <code className="font-mono text-[12px]">DOMAIN_SEPARATOR()</code>{" "}
            (<code className="font-mono text-[12px]">0xac2ff863…62a0</code>) matches EIP-712{" "}
            <code className="font-mono text-[12px]">version = &quot;1&quot;</code>. Unlinked always
            verifies the computed domain hash directly against on-chain state.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">2. Drop-in MCP Configuration (@unlinked/mcp)</h2>
        <pre className="overflow-x-auto rounded-lg bg-[#111214] p-4 font-mono text-[12px] leading-relaxed text-[#E7E5DE]">
{`{
  "mcpServers": {
    "unlinked": {
      "command": "node",
      "args": ["/path/to/packages/mcp/dist/index.js"]
    }
  }
}`}
        </pre>
        <p className="text-[14px] text-muted">
          Exposes 6 safe tools: <code className="font-mono text-[12px]">unlinked_scan_bsc50</code>,{" "}
          <code className="font-mono text-[12px]">unlinked_quote_x402</code>,{" "}
          <code className="font-mono text-[12px]">unlinked_pay_x402</code>,{" "}
          <code className="font-mono text-[12px]">unlinked_open_tab</code>,{" "}
          <code className="font-mono text-[12px]">unlinked_call_tab</code>, and{" "}
          <code className="font-mono text-[12px]">unlinked_recover_zero_doxx</code>.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">3. Express / Hono / Next.js Paywall</h2>
        <pre className="overflow-x-auto rounded-lg bg-[#111214] p-4 font-mono text-[12px] leading-relaxed text-[#E7E5DE]">
{`// Hono
import { createHonoPaywall } from "@unlinked/middleware";
app.use("/api/paid/*", createHonoPaywall({ payTo: MERCHANT, priceUsd: "0.05" }));

// Express
import { createExpressPaywall } from "@unlinked/middleware";
app.get("/api/paid/feed", createExpressPaywall({ payTo: MERCHANT, priceUsd: "0.05" }), handler);`}
        </pre>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-ink">4. Honest Threat Model &amp; Limits</h2>
        <ul className="list-disc space-y-2 pl-5 text-[14px] leading-relaxed text-muted">
          <li>
            <strong className="font-medium text-ink">Neutral Relayer Visibility:</strong> The Neutral
            Relayer breaks direct <code className="font-mono text-[12px]">TempWallet ↔ MainWallet</code>{" "}
            edges on BscScan while knowing the buyer&apos;s Hinkal{" "}
            <code className="font-mono text-[12px]">recipientInfo</code> handle in order to submit{" "}
            <code className="font-mono text-[12px]">deposit-for-other</code> (0 bps). It never holds
            spending authority over <code className="font-mono text-[12px]">MainWallet</code>.
          </li>
          <li>
            <strong className="font-medium text-ink">Timing Correlation:</strong> Re-shielding breaks
            address-graph links; temporal correlation against low-volume pools remains possible and
            is mitigated by fixed-bucket tab denominations ($0.50, $1.00, $2.00, $5.00).
          </li>
          <li>
            <strong className="font-medium text-ink">Mainnet TX Proof Gate:</strong> No real-money
            BSC Mainnet transactions are executed without explicit operator approval and funded test
            wallets. See <code className="font-mono text-[12px]">/verify</code> for live status.
          </li>
        </ul>
      </section>
    </article>
  );
}
