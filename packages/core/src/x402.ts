import { z } from "zod";
import { BSC_MAINNET_CHAIN_ID, BASE_MAINNET_CHAIN_ID } from "./constants.js";
import type { TransferWithAuthorizationPayload } from "./eip3009.js";

export const X402_HEADERS = {
  paymentRequired: "payment-required",
  paymentSignatureV2: "PAYMENT-SIGNATURE",
  paymentSignatureV1: "X-PAYMENT",
  paymentResponseV2: "payment-response",
  paymentResponseV1: "x-payment-response",
} as const;

export const X402OfferSchema = z.object({
  scheme: z.enum(["exact", "unlinked-tab"]),
  network: z.string().min(1),
  asset: z.string().min(1),
  payTo: z.string().min(1),
  amount: z.string().regex(/^\d+$/).optional(),
  maxAmountRequired: z.string().regex(/^\d+$/).optional(),
  resource: z.string().optional(),
  description: z.string().optional(),
  maxTimeoutSeconds: z.number().int().positive().optional(),
  extra: z.record(z.unknown()).optional(),
});

export type X402Offer = z.infer<typeof X402OfferSchema>;

export const X402PaymentRequiredSchema = z.object({
  x402Version: z.number().int().min(1).max(2),
  resource: z
    .object({
      url: z.string(),
      description: z.string().optional(),
    })
    .optional(),
  error: z.string().optional(),
  accepts: z.array(X402OfferSchema).min(1),
  extensions: z.record(z.unknown()).optional(),
});

export type X402PaymentRequired = z.infer<typeof X402PaymentRequiredSchema>;

export const X402PaymentResponseSchema = z.object({
  success: z.boolean(),
  transaction: z.string().optional(),
  network: z.string().optional(),
  payer: z.string().optional(),
  errorReason: z.string().optional(),
  tabId: z.string().optional(),
  seq: z.number().int().optional(),
  remainingAtomic: z.string().optional(),
});

export type X402PaymentResponse = z.infer<typeof X402PaymentResponseSchema>;

export class PriceCeilingExceededError extends Error {
  readonly code = "PRICE_CEILING_EXCEEDED";
  readonly requiredAtomic: bigint;
  readonly maxAtomic: bigint;
  constructor(requiredAtomic: bigint, maxAtomic: bigint) {
    super(
      `Rogue price-jump guard blocked payment: required ${requiredAtomic.toString()} exceeds approved ceiling ${maxAtomic.toString()}. Zero wei unshielded or signed.`
    );
    this.name = "PriceCeilingExceededError";
    this.requiredAtomic = requiredAtomic;
    this.maxAtomic = maxAtomic;
  }
}

export function encodeBase64Json(value: unknown): string {
  const json = JSON.stringify(value);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(json, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeBase64Json<T = unknown>(b64: string): T | null {
  try {
    const str =
      typeof Buffer !== "undefined"
        ? Buffer.from(b64, "base64").toString("utf8")
        : new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    return JSON.parse(str) as T;
  } catch {
    return null;
  }
}

const NETWORK_NAME_TO_CHAIN_ID: Record<string, number> = {
  bsc: BSC_MAINNET_CHAIN_ID,
  bnb: BSC_MAINNET_CHAIN_ID,
  ethereum: 1,
  base: BASE_MAINNET_CHAIN_ID,
  polygon: 137,
  arbitrum: 42161,
};

export function parseX402ChainId(network: string): number | null {
  const eip = /^eip155:(\d+)$/.exec(network.trim());
  if (eip?.[1]) return Number(eip[1]);
  return NETWORK_NAME_TO_CHAIN_ID[network.toLowerCase()] ?? null;
}

export function getOfferAmountAtomic(offer: X402Offer): bigint {
  const raw = offer.amount ?? offer.maxAmountRequired;
  if (!raw) throw new Error("x402 offer is missing amount / maxAmountRequired");
  const amt = BigInt(raw);
  if (amt <= 0n) throw new Error("x402 offer amount must be strictly positive");
  return amt;
}

export function enforcePriceCeiling(offer: X402Offer, maxAmountAtomic: bigint): bigint {
  const required = getOfferAmountAtomic(offer);
  if (required > maxAmountAtomic) {
    throw new PriceCeilingExceededError(required, maxAmountAtomic);
  }
  return required;
}

export function parsePaymentRequired(
  status: number,
  headers: Record<string, string | undefined>,
  body?: unknown
): X402PaymentRequired | null {
  if (status !== 402) return null;
  const normalized: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(headers)) {
    normalized[k.toLowerCase()] = v;
  }
  const headerVal = normalized[X402_HEADERS.paymentRequired];
  if (headerVal) {
    const decoded = decodeBase64Json(headerVal);
    const parsed = X402PaymentRequiredSchema.safeParse(decoded);
    if (parsed.success) return parsed.data;
  }
  const bodyObj = typeof body === "string" ? (() => { try { return JSON.parse(body); } catch { return null; } })() : body;
  const parsedBody = X402PaymentRequiredSchema.safeParse(bodyObj);
  return parsedBody.success ? parsedBody.data : null;
}

export function buildPaymentRequiredHeader(payload: X402PaymentRequired): Record<string, string> {
  return {
    [X402_HEADERS.paymentRequired]: encodeBase64Json(payload),
  };
}

export function buildExactPaymentSignatureHeader(
  paymentRequired: X402PaymentRequired,
  accepted: X402Offer,
  authorization: TransferWithAuthorizationPayload,
  signature: string
): Record<string, string> {
  const payload = { signature, authorization };
  if (paymentRequired.x402Version >= 2) {
    return {
      [X402_HEADERS.paymentSignatureV2]: encodeBase64Json({
        x402Version: paymentRequired.x402Version,
        ...(paymentRequired.resource ? { resource: paymentRequired.resource } : {}),
        accepted,
        payload,
      }),
    };
  }
  return {
    [X402_HEADERS.paymentSignatureV1]: encodeBase64Json({
      x402Version: 1,
      scheme: accepted.scheme,
      network: accepted.network,
      payload,
    }),
  };
}

export function buildTabPaymentSignatureHeader(
  paymentRequired: X402PaymentRequired,
  accepted: X402Offer,
  voucher: unknown
): Record<string, string> {
  return {
    [X402_HEADERS.paymentSignatureV2]: encodeBase64Json({
      x402Version: 2,
      ...(paymentRequired.resource ? { resource: paymentRequired.resource } : {}),
      accepted,
      payload: { voucher },
    }),
  };
}

export function decodePaymentSignatureHeader(
  headers: Record<string, string | undefined>
): {
  x402Version: number;
  accepted?: X402Offer;
  payload: Record<string, unknown>;
} | null {
  const normalized: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(headers)) normalized[k.toLowerCase()] = v;
  const raw =
    normalized[X402_HEADERS.paymentSignatureV2.toLowerCase()] ??
    normalized[X402_HEADERS.paymentSignatureV1.toLowerCase()];
  if (!raw) return null;
  const decoded = decodeBase64Json<{
    x402Version?: number;
    accepted?: unknown;
    payload?: Record<string, unknown>;
  }>(raw);
  if (!decoded || typeof decoded.x402Version !== "number" || !decoded.payload) return null;
  const acceptedParsed = decoded.accepted ? X402OfferSchema.safeParse(decoded.accepted) : null;
  return {
    x402Version: decoded.x402Version,
    accepted: acceptedParsed?.success ? acceptedParsed.data : undefined,
    payload: decoded.payload,
  };
}

export function buildPaymentResponseHeader(response: X402PaymentResponse): Record<string, string> {
  return {
    [X402_HEADERS.paymentResponseV2]: encodeBase64Json(response),
  };
}

export function parsePaymentResponse(
  headers: Record<string, string | undefined>
): X402PaymentResponse | null {
  const normalized: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(headers)) normalized[k.toLowerCase()] = v;
  const raw =
    normalized[X402_HEADERS.paymentResponseV2.toLowerCase()] ??
    normalized[X402_HEADERS.paymentResponseV1.toLowerCase()];
  if (!raw) return null;
  const decoded = decodeBase64Json(raw);
  const parsed = X402PaymentResponseSchema.safeParse(decoded);
  return parsed.success ? parsed.data : null;
}
