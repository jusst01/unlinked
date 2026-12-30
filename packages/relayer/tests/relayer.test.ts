import { describe, expect, it } from "vitest";
import { Wallet, parseUnits } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  HINKAL_BSC_CONTRACTS,
  buildTransferWithAuthorization,
  signTransferWithAuthorization,
} from "@unlinked/core";
import {
  RelayerIsolationViolationError,
  analyzeEdgesForLeakage,
  assertRelayerIsolation,
  buildVanillaMcpVulnerableRecoveryCalldata,
  prepareTrappedTokenRescuePlan,
} from "../src/index.js";

describe("@unlinked/relayer", () => {
  it("refuses misconfiguration where neutral relayer equals buyer MainWallet", () => {
    const main = Wallet.createRandom().address;
    expect(() => assertRelayerIsolation(main, main)).toThrow(RelayerIsolationViolationError);
    expect(() =>
      prepareTrappedTokenRescuePlan({
        tempWallet: Wallet.createRandom().address,
        neutralRelayerAddress: main,
        buyerMainWalletAddress: main,
        tokenAddress: BSC_TOKENS.USDT,
        amountAtomic: parseUnits("1", 18),
      })
    ).toThrow(RelayerIsolationViolationError);
  });

  it("prepares non-EIP-3009 neutral gas-drip rescue plan with zero MainWallet link", () => {
    const temp = Wallet.createRandom().address;
    const relayer = Wallet.createRandom().address;
    const main = Wallet.createRandom().address;
    const plan = prepareTrappedTokenRescuePlan({
      tempWallet: temp,
      neutralRelayerAddress: relayer,
      buyerMainWalletAddress: main,
      tokenAddress: BSC_TOKENS.USDT,
      amountAtomic: parseUnits("2.50", 18),
    });
    expect(plan.mode).toBe("neutral-gas-drip-rescue");
    expect(plan.feeBps).toBe(0);
    expect(plan.gasDripWei).toBe("150000000000000");
    expect(plan.hinkalPool).toBe(HINKAL_BSC_CONTRACTS.hinkalCore);
  });

  it("graph verifier catches vanilla @hinkal/mcp 503 honeytrap doxxing vs Unlinked zero-link recovery", async () => {
    const temp = Wallet.createRandom();
    const main = Wallet.createRandom().address;
    const relayer = Wallet.createRandom().address;

    const domain = {
      name: "First Digital USD",
      version: "1",
      chainId: BSC_MAINNET_CHAIN_ID,
      verifyingContract: BSC_TOKENS.FDUSD,
    };
    const auth = buildTransferWithAuthorization({
      from: temp.address,
      to: main,
      valueAtomic: parseUnits("0.50", 18),
    });
    const signed = await signTransferWithAuthorization(temp, domain, auth);
    const vanilla = buildVanillaMcpVulnerableRecoveryCalldata({
      tempWallet: temp.address,
      victimMainWallet: main,
      amountAtomic: parseUnits("0.50", 18),
      authorization: auth,
      signature: signed.signature,
    });
    expect(vanilla.txFrom).toBe(main);

    const doxxedReport = analyzeEdgesForLeakage({
      tempWallet: temp.address,
      mainWallet: main,
      txHashesChecked: ["0x001"],
      edges: [
        { txHash: "0x001", kind: "tx_from_to", from: main, to: BSC_TOKENS.FDUSD },
        { txHash: "0x001", kind: "erc20_transfer", from: temp.address, to: main, value: "500000000000000000" },
      ],
    });
    expect(doxxedReport.isDoxxed).toBe(true);
    expect(doxxedReport.directTempToMainEdge).toBe(true);
    expect(doxxedReport.verdict).toBe("DOXXED_LINK_FOUND");

    const cleanReport = analyzeEdgesForLeakage({
      tempWallet: temp.address,
      mainWallet: main,
      txHashesChecked: ["0x002", "0x003"],
      edges: [
        { txHash: "0x002", kind: "tx_from_to", from: relayer, to: BSC_TOKENS.FDUSD },
        { txHash: "0x002", kind: "erc20_transfer", from: temp.address, to: relayer, value: "500000000000000000" },
        { txHash: "0x003", kind: "tx_from_to", from: relayer, to: HINKAL_BSC_CONTRACTS.hinkalCore },
        { txHash: "0x003", kind: "erc20_transfer", from: relayer, to: HINKAL_BSC_CONTRACTS.hinkalCore, value: "500000000000000000" },
      ],
    });
    expect(cleanReport.isDoxxed).toBe(false);
    expect(cleanReport.mainWalletAppearances).toBe(0);
    expect(cleanReport.reenteredHinkalPool).toBe(true);
    expect(cleanReport.verdict).toBe("UNLINKED_VERIFIED");
  });
});
