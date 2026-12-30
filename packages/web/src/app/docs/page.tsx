import Link from "next/link";

export default function DocsPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-12">
      <header className="border-b border-border pb-6">
        <p className="font-mono text-[12px] text-emeraldPass">
          DEVELOPER &amp; AGENTIC WALLET RAIL
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
          Unlinked SDK, Agentic Adapters &amp; Forensic Notes
        </h1>
        <p className="mt-2 text-[15px] text-muted">
          The same Stealth Link, Return Envelope, and Zero-Doxx Relayer engine that powers{" "}
          <Link href="/pay" className="text-ink underline decoration-border hover:decoration-ink">
            Unlinked Pay
          </Link>{" "}
          for everyday users — packaged as drop-in TypeScript modules for BNB Chain developers and
          AI agents.
        </p>
      </header>

      {/* Section 1: Stealth Links & Blind Refunds */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-ink">
          1. Stealth Links &amp; Blind Refunds (@unlinked/core)
        </h2>
        <p className="text-[14px] leading-relaxed text-muted">
          Generate PayPal.me-style Stealth Links or fixed-amount Invoices using Hinkal&apos;s
          encrypted <code className="font-mono text-[12px] text-ink">recipientInfo</code> handle
          (<code className="font-mono text-[12px]">0 bps</code> protocol fee via{" "}
          <code className="font-mono text-[12px]">POST /deposit-for-other</code>), and verify
          tamper-evident Return Envelopes before issuing Blind Refunds.
        </p>
        <pre className="overflow-x-auto rounded-lg bg-[#111214] p-4 font-mono text-[12px] leading-relaxed text-[#E7E5DE]">
{`import {
  encodeStealthLink,
  createReturnEnvelope,
  verifyReturnEnvelopeBinding,
  parseReturnEnvelope,
} from "@unlinked/core";

// 1. Receiver creates a 0 bps Stealth Invoice (no 0x address exposed)
const { url, payload } = encodeStealthLink({
  mode: "invoice",
  recipientInfo: merchantHandle,
  label: "Sari Studio",
  token: "FDUSD",
  amount: "25",
  memo: "Design milestone #1",
});

// 2. Buyer attaches an Encrypted Return Envelope to their payment
const { tokenString } = createReturnEnvelope({
  invoiceId: payload.invoiceId,
  buyerRecipientInfo: buyerHandle,
  token: "FDUSD",
  maxRefundAmount: "25",
});

// 3. Merchant verifies binding before executing 0 bps Blind Refund
const env = parseReturnEnvelope(tokenString);
const check = env && verifyReturnEnvelopeBinding(env, { refundAmount: "10" });`}
        </pre>
      </section>

      {/* Section 2: Permanent-Identity & AI Agents */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-ink">
          2. Permanent-Identity &amp; AI Agents (bnbagent-sdk + Binance Agentic Wallet)
        </h2>
        <div className="rounded-lg border border-border bg-surface p-4 text-[14px] leading-relaxed text-muted">
          <strong className="font-semibold text-ink">The Soulbound Privacy Paradox:</strong> On BNB
          Chain, Binance Agentic Wallets (<code className="font-mono text-[12px]">name.ai</code> —
          1 KYC = 1 non-transferable Agent ID) and{" "}
          <code className="font-mono text-[12px]">bnb-chain/bnbagent-sdk</code> (ERC-8004 identity +
          ERC-8183 agentic commerce) intentionally stop Sybil farming — which means agents{" "}
          <strong>cannot rotate wallets</strong> to stay private. One public payment or refund links
          their entire treasury and counterparty graph forever on BscScan.
        </div>
        <pre className="overflow-x-auto rounded-lg bg-[#111214] p-4 font-mono text-[12px] leading-relaxed text-[#E7E5DE]">
{`import {
  attachPrivateSettlementMetadata,
  evaluatePrivateJobSettlement,
} from "@unlinked/core";

// Strips permanentWallet; embeds Stealth Handle + Return Envelope into ERC-8183 metadata
const jobMeta = attachPrivateSettlementMetadata(
  { jobId: "job_42", budget: "5.00" },
  { agentId: "erc8004:42", handle: "quant.name.ai", chainId: 56, permanentWallet, hinkalRecipientInfo }
);

// Runs HTTP 5xx/503, schema, freshness & prompt-injection checks before release
const decision = evaluatePrivateJobSettlement({ deliverableBody, httpStatus, spec });
// -> SETTLE_TO_PROVIDER (providerRecipientInfo)
// -> or BLIND_REFUND_TO_BUYER (buyerReturnEnvelope.buyerRecipientInfo, feeBps: 0)`}
        </pre>
      </section>

      {/* Section 3: x402 Paywall Middleware & Safe MCP */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-ink">
          3. x402 Paywall Middleware &amp; Safe MCP (@unlinked/middleware, @unlinked/mcp)
        </h2>
        <p className="text-[14px] leading-relaxed text-muted">
          Drop-in 5-line paywall adapters supporting BSC Mainnet <code className="font-mono text-[12px]">FDUSD</code>{" "}
          (the only 1/50 Hinkal BSC token with EIP-3009) and fixed-bucket shielded tabs for{" "}
          <code className="font-mono text-[12px]">USDT</code>/<code className="font-mono text-[12px]">USDC</code>/
          <code className="font-mono text-[12px]">BNB</code>.
        </p>
        <pre className="overflow-x-auto rounded-lg bg-[#111214] p-4 font-mono text-[12px] leading-relaxed text-[#E7E5DE]">
{`// Next.js App Router
import { createNextPaywall } from "@unlinked/middleware";
export const GET = createNextPaywall(
  { payTo: process.env.MERCHANT_ADDRESS!, priceUsd: "0.05" },
  async () => Response.json({ ok: true })
);

// Hono & Express
import { createHonoPaywall, createExpressPaywall } from "@unlinked/middleware";
app.use("/api/paid/*", createHonoPaywall({ payTo: MERCHANT, priceUsd: "0.05" }));
app.get("/api/paid/feed", createExpressPaywall({ payTo: MERCHANT, priceUsd: "0.05" }), handler);`}
        </pre>

        <div className="space-y-2 rounded-lg border border-vermilion/30 bg-vermilion/5 p-5 text-[14px] leading-relaxed text-muted">
          <h3 className="font-semibold text-vermilion">
            Engineering Moat: Audited @hinkal/mcp@0.0.8 Defects Fixed
          </h3>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-ink">1/50 BSC EIP-3009 Wall:</strong> Live RPC audit confirms
              only <code className="font-mono text-[12px]">FDUSD</code> implements EIP-3009 on BSC
              Mainnet (see{" "}
              <Link href="/scanner" className="text-ink underline">
                /scanner
              </Link>
              ). Vanilla <code className="font-mono text-[12px]">@hinkal/mcp@0.0.8</code> unshields
              USDT/USDC to 0-gas temp wallets where both pay and recovery revert permanently.
            </li>
            <li>
              <strong className="text-ink">HTTP 503 Honeytrap Doxxing:</strong> Vanilla{" "}
              <code className="font-mono text-[12px]">recover_x402_temp_wallets</code> submits from{" "}
              <code className="font-mono text-[12px]">MainWallet</code> and stores plaintext keys in{" "}
              <code className="font-mono text-[12px]">x402-temp-wallets.jsonl</code> (reproduce live
              in{" "}
              <Link href="/lab" className="text-ink underline">
                /lab
              </Link>
              ). <code className="font-mono text-[12px]">@unlinked/mcp</code> replaces this with
              in-memory keys and Neutral Relayer <code className="font-mono text-[12px]">deposit-for-other</code>{" "}
              (<code className="font-mono text-[12px]">0 bps</code>).
            </li>
          </ul>
        </div>
      </section>
    </article>
  );
}
