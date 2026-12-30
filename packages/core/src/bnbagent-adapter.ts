import { evaluateDeliveryGuard, type DeliveryGuardOptions, type DeliveryGuardResult } from "./delivery-guard.js";
import {
  createReturnEnvelope,
  verifyReturnEnvelopeBinding,
  type ReturnEnvelope,
  type StealthTokenSymbol,
} from "./stealth-commerce.js";

/**
 * Thin zero-dependency adapter for permanent-identity & soulbound wallets on BNB Chain:
 * - Binance Agentic Wallet (name.ai, 1 KYC = 1 permanent wallet)
 * - bnb-chain/bnbagent-sdk (ERC-8004 identity & ERC-8183 agentic commerce)
 */
export interface AgenticIdentityRef {
  agentId?: string;
  handle?: string; // e.g. "alice.name.ai"
  chainId: 56;
  permanentWallet: string;
  hinkalRecipientInfo: string;
}

export interface PrivateJobSettlementSpec {
  jobId: string;
  evaluator: string;
  providerRecipientInfo: string;
  buyerReturnEnvelope: ReturnEnvelope;
  amount: string;
  token: StealthTokenSymbol;
}

export interface AttachedPrivateSettlementMetadata extends Record<string, unknown> {
  unlinkedVersion: "1";
  agentHandle?: string;
  unlinkedPayoutHandle: string;
  unlinkedRefundEnvelope: string;
  privacyNote: string;
}

export type PrivateJobSettlementDecision =
  | {
      action: "SETTLE_TO_PROVIDER";
      targetRecipientInfo: string;
      feeBps: 0;
      reason: string;
      guard: DeliveryGuardResult;
    }
  | {
      action: "BLIND_REFUND_TO_BUYER";
      targetRecipientInfo: string;
      feeBps: 0;
      reason: string;
      guard: DeliveryGuardResult;
    };

/**
 * Enriches ERC-8183 job metadata with Unlinked Stealth Payout + Encrypted Return Envelope,
 * explicitly stripping permanentWallet so the soulbound/KYC address never leaks into job metadata.
 */
export function attachPrivateSettlementMetadata(
  jobMeta: Record<string, unknown>,
  identity: AgenticIdentityRef,
  options?: { invoiceId?: string; maxRefundAmount?: string; token?: StealthTokenSymbol }
): AttachedPrivateSettlementMetadata {
  const sanitized: Record<string, unknown> = { ...jobMeta };
  delete sanitized.permanentWallet;
  delete sanitized.walletAddress;

  const { tokenString } = createReturnEnvelope({
    invoiceId: options?.invoiceId ?? String(jobMeta.jobId ?? "erc8183_job"),
    buyerRecipientInfo: identity.hinkalRecipientInfo,
    token: options?.token ?? "FDUSD",
    maxRefundAmount: options?.maxRefundAmount ?? String(jobMeta.budget ?? "1.00"),
  });

  return {
    ...sanitized,
    unlinkedVersion: "1",
    ...(identity.handle || identity.agentId
      ? { agentHandle: identity.handle ?? identity.agentId }
      : {}),
    unlinkedPayoutHandle: identity.hinkalRecipientInfo,
    unlinkedRefundEnvelope: tokenString,
    privacyNote:
      "Permanent wallet intentionally omitted. Settle and refund privately via Hinkal deposit-for-other (0 bps).",
  };
}

/**
 * Evaluates an ERC-8183 / agentic job deliverable using Unlinked's deterministic Delivery &
 * Prompt-Injection Guard before releasing funds.
 * Failed, stale, HTTP 5xx/503, or prompt-injected outputs automatically route to
 * BLIND_REFUND_TO_BUYER via Hinkal deposit-for-other (0 bps).
 */
export function evaluatePrivateJobSettlement(params: {
  deliverableBody: unknown;
  httpStatus: number;
  spec: PrivateJobSettlementSpec;
  deliveryGuardOptions?: DeliveryGuardOptions;
}): PrivateJobSettlementDecision {
  const envelopeCheck = verifyReturnEnvelopeBinding(params.spec.buyerReturnEnvelope, {
    refundAmount: params.spec.amount,
    expectedToken: params.spec.token,
  });

  const guard = evaluateDeliveryGuard(
    params.httpStatus,
    params.deliverableBody,
    params.deliveryGuardOptions
  );

  if (!guard.passed) {
    return {
      action: "BLIND_REFUND_TO_BUYER",
      targetRecipientInfo: params.spec.buyerReturnEnvelope.buyerRecipientInfo,
      feeBps: 0,
      reason: envelopeCheck.valid
        ? guard.reasons.join(" | ") || "DELIVERY_GUARD_REJECTED"
        : `${guard.reasons.join(" | ")} (ENVELOPE_WARN:${envelopeCheck.reason})`,
      guard,
    };
  }

  return {
    action: "SETTLE_TO_PROVIDER",
    targetRecipientInfo: params.spec.providerRecipientInfo,
    feeBps: 0,
    reason: "DELIVERABLE_VERIFIED",
    guard,
  };
}
