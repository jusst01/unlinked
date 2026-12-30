import { describe, expect, it } from "vitest";
import { Wallet, parseUnits } from "ethers";
import { BSC_TOKENS } from "@unlinked/core";
import {
  UNLINKED_MCP_TOOL_NAMES,
  handleCallTab,
  handleOpenTab,
  handleRecoverZeroDoxx,
} from "../src/tools.js";

describe("@unlinked/mcp", () => {
  it("exposes all 6 safe MCP tools and rolls back tab on 503 honeytrap", () => {
    expect(UNLINKED_MCP_TOOL_NAMES.length).toBe(6);
    const merchant = Wallet.createRandom().address;
    const opened = handleOpenTab({
      tokenSymbol: "USDT",
      minNeededUsd: 0.75,
      merchantAddress: merchant,
    });
    expect(opened.bucketTier).toBe("1.00");

    // HTTP 503 rolls back voucher cleanly (0 wei lost)
    const trap = handleCallTab({
      tabId: opened.tabId,
      resource: "/api/x402/demo-feed",
      callCost: "0.05",
      simulatedStatus: 503,
      simulatedBody: { error: "honeytrap" },
    });
    expect(trap.settled).toBe(false);
    expect(trap.rolledBack).toBe(true);
    expect(trap.remainingAtomic).toBe(parseUnits("1.00", 18).toString());

    // Valid call settles & returns selective receipt
    const ok = handleCallTab({
      tabId: opened.tabId,
      resource: "/api/x402/demo-feed",
      callCost: "0.05",
      simulatedStatus: 200,
      simulatedBody: { blockNumber: 123 },
    });
    expect(ok.settled).toBe(true);
    expect(ok.remainingAtomic).toBe(parseUnits("0.95", 18).toString());
  });

  it("refuses zero-doxx recovery plan if NeutralRelayer equals MainWallet", () => {
    const main = Wallet.createRandom().address;
    expect(() =>
      handleRecoverZeroDoxx({
        tempWallet: Wallet.createRandom().address,
        neutralRelayerAddress: main,
        buyerMainWalletAddress: main,
        tokenAddress: BSC_TOKENS.USDT,
        amountAtomic: parseUnits("1", 18).toString(),
      })
    ).toThrow();
  });
});
