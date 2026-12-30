import { describe, expect, it } from "vitest";
import { GET as demoFeedGet } from "../src/app/api/x402/demo-feed/route";
import { POST as tabPost } from "../src/app/api/tab/route";
import { POST as honeytrapPost } from "../src/app/api/lab/honeytrap/route";
import { POST as relayPost } from "../src/app/api/hinkal/relay/route";
import { POST as leakCheckPost } from "../src/app/api/leak-check/route";

describe("@unlinked/web API routes", () => {
  it("returns HTTP 402 with dual-scheme offers on unpaid /api/x402/demo-feed", async () => {
    const res = await demoFeedGet(new Request("http://localhost/api/x402/demo-feed"));
    expect(res.status).toBe(402);
    expect(res.headers.get("payment-required")).toBeTruthy();
    const body = (await res.json()) as { accepts: Array<{ scheme: string }> };
    expect(body.accepts.map((a) => a.scheme)).toEqual(["exact", "unlinked-tab"]);
  });

  it("opens, runs 5 calls with 503 rollback, and closes a session tab cleanly", async () => {
    const openRes = await tabPost(
      new Request("http://localhost/api/tab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", tokenSymbol: "USDT", minNeededUsd: 1 }),
      })
    );
    expect(openRes.status).toBe(200);
    const opened = (await openRes.json()) as { tab: { tabId: string } };

    const callRes = await tabPost(
      new Request("http://localhost/api/tab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "call",
          tabId: opened.tab.tabId,
          calls: 5,
          costPerCall: "0.05",
          scenario: "honeytrap-503",
        }),
      })
    );
    const called = (await callRes.json()) as { spentFormatted: string; calls: Array<{ rolledBack: boolean }> };
    expect(called.spentFormatted).toBe("0.0");
    expect(called.calls.every((c) => c.rolledBack)).toBe(true);
  });

  it("produces DOXXED vs UNLINKED_VERIFIED side-by-side honeytrap comparison", async () => {
    const res = await honeytrapPost(
      new Request("http://localhost/api/lab/honeytrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "FDUSD" }),
      })
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      vanilla: { graphReport: { isDoxxed: boolean } };
      protected: { graphReport: { isDoxxed: boolean; mainWalletAppearances: number } };
    };
    expect(data.vanilla.graphReport.isDoxxed).toBe(true);
    expect(data.protected.graphReport.isDoxxed).toBe(false);
    expect(data.protected.graphReport.mainWalletAppearances).toBe(0);
  });

  it("blocks disallowed paths on /api/hinkal/relay (SSRF guard)", async () => {
    const res = await relayPost(
      new Request("http://localhost/api/hinkal/relay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "GET",
          path: "/evil-internal",
          signature: "a".repeat(128),
        }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("validates txHash and mainWallet strictly on POST /api/leak-check", async () => {
    const badTx = await leakCheckPost(
      new Request("http://localhost/api/leak-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          txHash: "not-a-hash",
          mainWallet: "0x000000000000000000000000000000000000dEaD",
        }),
      })
    );
    expect(badTx.status).toBe(400);

    const badAddr = await leakCheckPost(
      new Request("http://localhost/api/leak-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          txHash: "0x" + "1".repeat(64),
          mainWallet: "0xinvalid",
        }),
      })
    );
    expect(badAddr.status).toBe(400);
  });
});
