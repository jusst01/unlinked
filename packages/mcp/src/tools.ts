import { z } from "zod";
import { parseUnits } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  SessionTabClient,
  createBscProvider,
  createSelectiveReceipt,
  evaluateDeliveryGuard,
  parsePaymentRequired,
  planPaymentRoute,
  scanAllHinkalBscTokens,
  selectNearestFixedBucket,
  type FixedBucketTier,
} from "@unlinked/core";
import { prepareTrappedTokenRescuePlan } from "@unlinked/relayer";

const openTabs = new Map<string, SessionTabClient>();

export const UNLINKED_MCP_TOOL_NAMES = [
  "unlinked_scan_bsc50",
  "unlinked_quote_x402",
  "unlinked_pay_x402",
  "unlinked_open_tab",
  "unlinked_call_tab",
  "unlinked_recover_zero_doxx",
] as const;

export const McpSchemas = {
  scanBsc50: z.object({ rpcUrl: z.string().url().optional() }),
  quoteX402: z.object({
    url: z.string().url(),
    method: z.enum(["GET", "POST"]).default("GET"),
    buyerTokenAddress: z.string().default(BSC_TOKENS.USDT),
    maxAmountAtomic: z.string().regex(/^\d+$/).default(parseUnits("1.00", 18).toString()),
  }),
  openTab: z.object({
    tokenSymbol: z.enum(["FDUSD", "USDT", "USDC", "WBNB"]).default("USDT"),
    minNeededUsd: z.number().positive().max(100),
    merchantAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  }),
  callTab: z.object({
    tabId: z.string().min(1),
    resource: z.string().min(1),
    callCost: z.string().regex(/^\d+(\.\d+)?$/),
    simulatedStatus: z.number().int().optional(),
    simulatedBody: z.unknown().optional(),
  }),
  recoverZeroDoxx: z.object({
    tempWallet: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
    neutralRelayerAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
    buyerMainWalletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
    tokenAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
    amountAtomic: z.string().regex(/^\d+$/),
  }),
};

export async function handleScanBsc50(args: z.infer<typeof McpSchemas.scanBsc50>) {
  const provider = createBscProvider(args.rpcUrl);
  return scanAllHinkalBscTokens(provider);
}

export async function handleQuoteX402(args: z.infer<typeof McpSchemas.quoteX402>) {
  const res = await fetch(args.url, { method: args.method });
  const headers: Record<string, string | undefined> = {};
  res.headers.forEach((v, k) => {
    headers[k] = v;
  });
  const body = await res.json().catch(() => null);
  const pr = parsePaymentRequired(res.status, headers, body);
  if (!pr) {
    return { paymentRequired: false, status: res.status, body };
  }
  const plan = planPaymentRoute({
    paymentRequired: pr,
    buyerChainId: BSC_MAINNET_CHAIN_ID,
    buyerTokenAddress: args.buyerTokenAddress,
    maxAmountAtomic: BigInt(args.maxAmountAtomic),
  });
  return { paymentRequired: true, paymentRequiredPayload: pr, plan };
}

export function handleOpenTab(args: z.infer<typeof McpSchemas.openTab>) {
  const bucketTier: FixedBucketTier = selectNearestFixedBucket(args.minNeededUsd);
  const tokenAddress = BSC_TOKENS[args.tokenSymbol];
  const tab = new SessionTabClient({
    chainId: BSC_MAINNET_CHAIN_ID,
    tokenSymbol: args.tokenSymbol,
    tokenAddress,
    decimals: 18,
    bucketTier,
    merchantAddress: args.merchantAddress,
  });
  openTabs.set(tab.state.tabId, tab);
  return {
    tabId: tab.state.tabId,
    bucketTier,
    tokenSymbol: args.tokenSymbol,
    sessionPubKeyHex: tab.state.sessionPubKeyHex,
    expiresAt: tab.state.expiresAt,
    note: "Ephemeral Ed25519 key lives in memory only (0 plaintext JSONL keys on disk).",
  };
}

export function handleCallTab(args: z.infer<typeof McpSchemas.callTab>) {
  const tab = openTabs.get(args.tabId);
  if (!tab) throw new Error(`Tab ${args.tabId} not found`);
  const voucher = tab.signNextVoucher({
    callCostAtomic: parseUnits(args.callCost, tab.state.decimals),
    resource: args.resource,
  });
  const status = args.simulatedStatus ?? 200;
  const body = args.simulatedBody ?? { ok: true, resource: args.resource };
  const guard = evaluateDeliveryGuard(status, body);
  if (!guard.passed) {
    tab.rollbackLastVoucher(voucher);
    return {
      settled: false,
      rolledBack: true,
      guard,
      remainingAtomic: (BigInt(tab.state.bucketAtomic) - BigInt(tab.state.spentAtomic)).toString(),
    };
  }
  const receipt = createSelectiveReceipt({
    tabId: tab.state.tabId,
    resourceUrl: args.resource,
    chainId: BSC_MAINNET_CHAIN_ID,
    tokenSymbol: tab.state.tokenSymbol,
    tokenAddress: tab.state.tokenAddress,
    amountAtomic: voucher.callCostAtomic,
    amountFormatted: args.callCost,
    merchantAddress: tab.state.merchantAddress,
    routeUsed: "bnb-native-shielded-tab",
    status: "SETTLED",
    txHashes: [],
    zeroLinkVerified: true,
  });
  return {
    settled: true,
    voucher,
    guard,
    receipt,
    remainingAtomic: (BigInt(tab.state.bucketAtomic) - BigInt(tab.state.spentAtomic)).toString(),
  };
}

export function handleRecoverZeroDoxx(args: z.infer<typeof McpSchemas.recoverZeroDoxx>) {
  return prepareTrappedTokenRescuePlan({
    tempWallet: args.tempWallet,
    neutralRelayerAddress: args.neutralRelayerAddress,
    buyerMainWalletAddress: args.buyerMainWalletAddress,
    tokenAddress: args.tokenAddress,
    amountAtomic: BigInt(args.amountAtomic),
    chainId: BSC_MAINNET_CHAIN_ID,
  });
}
