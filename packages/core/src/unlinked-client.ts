import { BSC_MAINNET_CHAIN_ID, BSC_TOKENS, HINKAL_FEES_BPS } from "./constants.js";
import type { TokenEip3009ProbeResult } from "./eip3009.js";
import {
  enforcePriceCeiling,
  getOfferAmountAtomic,
  parseX402ChainId,
  type X402Offer,
  type X402PaymentRequired,
} from "./x402.js";

export type PlannedRouteKind =
  | "direct-eip3009-fdusd"
  | "auto-swap-in-pool-to-fdusd"
  | "bnb-native-shielded-tab"
  | "cross-chain-private-send-bridge"
  | "blocked-unsafe-non-eip3009";

export interface PaymentRoutePlan {
  kind: PlannedRouteKind;
  offer: X402Offer;
  offerChainId: number;
  requiredAtomic: bigint;
  buyerAssetAddress: string;
  hinkalFeaturesUsed: string[];
  estimatedFeeBps: number;
  mainWalletTouchRisk: "NONE";
  rationale: string;
  recoveryPath:
    | "zero-gas-drip-eip3009-deposit-for-other"
    | "no-unshield-on-failure"
    | "neutral-bridge-refund";
}

export function planPaymentRoute(params: {
  paymentRequired: X402PaymentRequired;
  buyerChainId: number;
  buyerTokenAddress: string;
  maxAmountAtomic: bigint;
  tokenProbe?: Pick<TokenEip3009ProbeResult, "supportsEip3009" | "symbol">;
}): PaymentRoutePlan {
  const { paymentRequired, buyerChainId, buyerTokenAddress, maxAmountAtomic, tokenProbe } = params;

  // Prefer unlinked-tab if offered and buyer holds non-EIP-3009 token on BSC (0 wei unshield on 503!)
  const bscTabOffer = paymentRequired.accepts.find(
    (o) =>
      o.scheme === "unlinked-tab" &&
      parseX402ChainId(o.network) === BSC_MAINNET_CHAIN_ID
  );
  const bscFdusdExact = paymentRequired.accepts.find(
    (o) =>
      o.scheme === "exact" &&
      parseX402ChainId(o.network) === BSC_MAINNET_CHAIN_ID &&
      o.asset.toLowerCase() === BSC_TOKENS.FDUSD.toLowerCase()
  );
  const crossChainExact = paymentRequired.accepts.find((o) => {
    const cid = parseX402ChainId(o.network);
    return o.scheme === "exact" && cid !== null && cid !== buyerChainId;
  });
  const firstOffer = paymentRequired.accepts[0]!;
  const buyerHoldsFdusd =
    buyerChainId === BSC_MAINNET_CHAIN_ID &&
    buyerTokenAddress.toLowerCase() === BSC_TOKENS.FDUSD.toLowerCase();

  // Case 1: Standard exact FDUSD on BSC + buyer already holds shielded FDUSD
  if (bscFdusdExact && buyerHoldsFdusd) {
    const requiredAtomic = enforcePriceCeiling(bscFdusdExact, maxAmountAtomic);
    return {
      kind: "direct-eip3009-fdusd",
      offer: bscFdusdExact,
      offerChainId: BSC_MAINNET_CHAIN_ID,
      requiredAtomic,
      buyerAssetAddress: buyerTokenAddress,
      hinkalFeaturesUsed: ["deposit", "withdraw (enclave temp)", "deposit-for-other (0 bps)"],
      estimatedFeeBps: HINKAL_FEES_BPS.withdraw,
      mainWalletTouchRisk: "NONE",
      rationale:
        "FDUSD is the only 1/50 Hinkal BSC token supporting EIP-3009. Settling via isolated enclave sub-wallet with zero-fee deposit-for-other recovery on 503.",
      recoveryPath: "zero-gas-drip-eip3009-deposit-for-other",
    };
  }

  // Case 2: Standard exact FDUSD on BSC + buyer holds USDT/USDC/BNB -> Hinkal In-Pool Private Swap!
  if (bscFdusdExact && !buyerHoldsFdusd) {
    const requiredAtomic = enforcePriceCeiling(bscFdusdExact, maxAmountAtomic);
    return {
      kind: "auto-swap-in-pool-to-fdusd",
      offer: bscFdusdExact,
      offerChainId: BSC_MAINNET_CHAIN_ID,
      requiredAtomic,
      buyerAssetAddress: buyerTokenAddress,
      hinkalFeaturesUsed: ["GET /get-swap-data", "POST /swap (in-pool)", "deposit-for-other (0 bps)"],
      estimatedFeeBps: HINKAL_FEES_BPS.privateSwap + HINKAL_FEES_BPS.withdraw,
      mainWalletTouchRisk: "NONE",
      rationale:
        "Buyer holds a non-EIP-3009 BSC token. Swapping privately inside Hinkal pool to FDUSD (~8s) bypasses the 1/50 EIP-3009 wall with zero public DEX footprint.",
      recoveryPath: "zero-gas-drip-eip3009-deposit-for-other",
    };
  }

  // Case 3: BNB-native Shielded Tab for ALL 50 BSC tokens (zero unshield on 503!)
  if (bscTabOffer) {
    const requiredAtomic = enforcePriceCeiling(bscTabOffer, maxAmountAtomic);
    return {
      kind: "bnb-native-shielded-tab",
      offer: bscTabOffer,
      offerChainId: BSC_MAINNET_CHAIN_ID,
      requiredAtomic,
      buyerAssetAddress: buyerTokenAddress,
      hinkalFeaturesUsed: ["Hinkal WaaS (X-Stamp)", "POST /private-send", "deposit-for-other (0 bps)"],
      estimatedFeeBps: HINKAL_FEES_BPS.privateSend,
      mainWalletTouchRisk: "NONE",
      rationale:
        "Endpoint accepts Unlinked Shielded Tabs. Sub-50ms Ed25519 vouchers verify delivery before settlement — 0 wei leaves Hinkal on HTTP 503 or prompt injection.",
      recoveryPath: "no-unshield-on-failure",
    };
  }

  // Case 4: Cross-chain exact x402 (e.g., Base USDC) from shielded BSC balance via Private Send Bridge
  if (crossChainExact) {
    const requiredAtomic = enforcePriceCeiling(crossChainExact, maxAmountAtomic);
    return {
      kind: "cross-chain-private-send-bridge",
      offer: crossChainExact,
      offerChainId: parseX402ChainId(crossChainExact.network)!,
      requiredAtomic,
      buyerAssetAddress: buyerTokenAddress,
      hinkalFeaturesUsed: [
        "GET /get-private-send-bridge-quote",
        "POST /private-send-bridge (LI.FI enclave)",
      ],
      estimatedFeeBps: HINKAL_FEES_BPS.privateSendBridge,
      mainWalletTouchRisk: "NONE",
      rationale:
        "Offer settles on another chain. Routing via Hinkal Private Send Bridge executes LI.FI from an enclave temporary wallet with zero BSC-to-Base link.",
      recoveryPath: "neutral-bridge-refund",
    };
  }

  // Case 5: Broken same-chain exact offer on a non-EIP-3009 BSC token (e.g. USDT/USDC!)
  const firstChainId = parseX402ChainId(firstOffer.network) ?? BSC_MAINNET_CHAIN_ID;
  const requiredAtomic = getOfferAmountAtomic(firstOffer);
  const supports3009 =
    tokenProbe?.supportsEip3009 ??
    (firstChainId === BSC_MAINNET_CHAIN_ID &&
      firstOffer.asset.toLowerCase() === BSC_TOKENS.FDUSD.toLowerCase());

  if (!supports3009) {
    return {
      kind: "blocked-unsafe-non-eip3009",
      offer: firstOffer,
      offerChainId: firstChainId,
      requiredAtomic,
      buyerAssetAddress: buyerTokenAddress,
      hinkalFeaturesUsed: ["Pre-Flight EIP-3009 Guard"],
      estimatedFeeBps: 0,
      mainWalletTouchRisk: "NONE",
      rationale: `Blocked BEFORE unshield: ${tokenProbe?.symbol ?? firstOffer.asset} on chain ${firstChainId} lacks EIP-3009 transferWithAuthorization. Vanilla @hinkal/mcp would unshield and permanently trap funds on a 0-gas temp wallet.`,
      recoveryPath: "no-unshield-on-failure",
    };
  }

  enforcePriceCeiling(firstOffer, maxAmountAtomic);
  return {
    kind: "direct-eip3009-fdusd",
    offer: firstOffer,
    offerChainId: firstChainId,
    requiredAtomic,
    buyerAssetAddress: buyerTokenAddress,
    hinkalFeaturesUsed: ["deposit", "withdraw (enclave temp)", "deposit-for-other (0 bps)"],
    estimatedFeeBps: HINKAL_FEES_BPS.withdraw,
    mainWalletTouchRisk: "NONE",
    rationale: "Token passed EIP-3009 verification and price ceiling check.",
    recoveryPath: "zero-gas-drip-eip3009-deposit-for-other",
  };
}
