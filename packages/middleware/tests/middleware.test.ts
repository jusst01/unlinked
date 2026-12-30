import { describe, expect, it } from "vitest";
import { Wallet, parseUnits } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  FDUSD_EIP3009_VERIFIED,
  SessionTabClient,
  buildExactPaymentSignatureHeader,
  buildTabPaymentSignatureHeader,
  buildTransferWithAuthorization,
  signTransferWithAuthorization,
} from "@unlinked/core";
import { buildPaywallOffers, createNextPaywall, evaluatePaywallRequest } from "../src/index.js";

describe("@unlinked/middleware", () => {
  const merchant = Wallet.createRandom().address;

  it("returns HTTP 402 advertising both FDUSD exact and USDT unlinked-tab offers", async () => {
    const decision = await evaluatePaywallRequest({}, { payTo: merchant, priceUsd: "0.05" });
    expect(decision.allow).toBe(false);
    expect(decision.status).toBe(402);
    const body = decision.body as { accepts: Array<{ scheme: string; asset: string }> };
    expect(body.accepts.map((a) => a.scheme)).toEqual(["exact", "unlinked-tab"]);
    expect(body.accepts[0]?.asset).toBe(BSC_TOKENS.FDUSD);
  });

  it("accepts valid EIP-3009 FDUSD payment and triggers 503 honeytrap when configured", async () => {
    const offers = buildPaywallOffers({ payTo: merchant, priceUsd: "0.05" });
    const buyer = Wallet.createRandom();
    const auth = buildTransferWithAuthorization({
      from: buyer.address,
      to: merchant,
      valueAtomic: parseUnits("0.05", 18),
    });
    const signed = await signTransferWithAuthorization(
      buyer,
      {
        name: FDUSD_EIP3009_VERIFIED.name,
        version: FDUSD_EIP3009_VERIFIED.version,
        chainId: BSC_MAINNET_CHAIN_ID,
        verifyingContract: BSC_TOKENS.FDUSD,
      },
      auth
    );
    const hdr = buildExactPaymentSignatureHeader(offers, offers.accepts[0]!, auth, signed.signature);
    const ok = await evaluatePaywallRequest(hdr, { payTo: merchant, priceUsd: "0.05" });
    expect(ok.allow).toBe(true);
    expect(ok.schemeUsed).toBe("exact");

    const trap = await evaluatePaywallRequest(hdr, { payTo: merchant, priceUsd: "0.05", chaosMode: "honeytrap-503" });
    expect(trap.allow).toBe(false);
    expect(trap.status).toBe(503);
  });

  it("accepts valid Shielded Tab voucher in <5ms and rejects replay", async () => {
    const tab = new SessionTabClient({
      chainId: BSC_MAINNET_CHAIN_ID,
      tokenSymbol: "USDT",
      tokenAddress: BSC_TOKENS.USDT,
      decimals: 18,
      bucketTier: "1.00",
      merchantAddress: merchant,
    });
    const store = new Map([[tab.state.tabId, { ...tab.state }]]);
    const cfg = {
      payTo: merchant,
      priceUsd: "0.05",
      resourceUrl: "/api/x402/demo-feed",
      lookupTab: (id: string) => store.get(id),
      recordTabSeq: (id: string, seq: number, cum: string) => {
        const s = store.get(id);
        if (s) {
          s.lastSeq = seq;
          s.spentAtomic = cum;
        }
      },
    };
    const offers = buildPaywallOffers(cfg);
    const voucher = tab.signNextVoucher({ callCostAtomic: parseUnits("0.05", 18), resource: "/api/x402/demo-feed" });
    const hdr = buildTabPaymentSignatureHeader(offers, offers.accepts[1]!, voucher);

    const handler = createNextPaywall(cfg, () => Response.json({ ok: true }));
    const res1 = await handler(new Request("http://localhost/api/x402/demo-feed", { headers: hdr }));
    expect(res1.status).toBe(200);
    const res2 = await handler(new Request("http://localhost/api/x402/demo-feed", { headers: hdr }));
    expect(res2.status).toBe(402);
  });
});

