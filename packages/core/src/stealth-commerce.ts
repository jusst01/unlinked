import { sha256, toUtf8Bytes } from "ethers";
import { z } from "zod";

export const STEALTH_TOKENS = ["FDUSD", "USDT", "USDC", "BNB"] as const;
export type StealthTokenSymbol = (typeof STEALTH_TOKENS)[number];

export const RETURN_ENVELOPE_PREFIX = "unlinked_ret_v1_";
export const STANDARD_ROUND_BUCKETS = [0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000] as const;

const POSITIVE_DECIMAL_RE = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let b64: string;
  if (typeof Buffer !== "undefined") {
    b64 = Buffer.from(bytes).toString("base64");
  } else {
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    b64 = btoa(bin);
  }
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(b64url: string): string | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(b64url)) return null;
    const padded = b64url
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(b64url.length / 4) * 4, "=");
    if (typeof Buffer !== "undefined") {
      return Buffer.from(padded, "base64").toString("utf8");
    }
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function randomId(prefix: string): string {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : Math.random().toString(36).slice(2, 18);
  return `${prefix}_${id}`;
}

export const StealthRequestPayloadSchema = z
  .object({
    version: z.literal("1"),
    mode: z.enum(["link", "invoice"]),
    recipientInfo: z.string().min(16).max(2048),
    label: z.string().max(80).optional(),
    token: z.enum(STEALTH_TOKENS),
    amount: z
      .string()
      .refine((v) => POSITIVE_DECIMAL_RE.test(v) && Number(v) > 0, {
        message: "Amount must be a positive decimal string",
      })
      .optional(),
    memo: z.string().max(160).optional(),
    invoiceId: z.string().min(3).max(80),
    expiresAt: z.number().int().positive().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.mode === "invoice" && !val.amount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amount"],
        message: "Invoice mode requires a fixed positive amount",
      });
    }
  });

export type StealthRequestPayload = z.infer<typeof StealthRequestPayloadSchema>;

export function encodeStealthLink(
  input: Omit<StealthRequestPayload, "version" | "invoiceId"> & { invoiceId?: string },
  baseUrl = "https://unlinked-eta.vercel.app"
): { payload: StealthRequestPayload; encoded: string; url: string } {
  const payload = StealthRequestPayloadSchema.parse({
    version: "1",
    mode: input.mode,
    recipientInfo: input.recipientInfo.trim(),
    ...(input.label?.trim() ? { label: input.label.trim() } : {}),
    token: input.token,
    ...(input.amount?.trim() ? { amount: input.amount.trim() } : {}),
    ...(input.memo?.trim() ? { memo: input.memo.trim() } : {}),
    invoiceId: input.invoiceId?.trim() || randomId(input.mode === "invoice" ? "inv" : "lnk"),
    ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
  });

  const encoded = toBase64Url(JSON.stringify(payload));
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    payload,
    encoded,
    url: `${cleanBase}/pay?req=${encoded}`,
  };
}

export function decodeStealthLink(
  input: string,
  options?: { checkExpiry?: boolean; nowSeconds?: number }
): StealthRequestPayload | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let rawToken = trimmed;
  if (trimmed.includes("req=")) {
    try {
      const url = trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? new URL(trimmed)
        : new URL(`https://unlinked.local/${trimmed.startsWith("?") ? "" : "?"}${trimmed}`);
      const q = url.searchParams.get("req");
      if (!q) return null;
      rawToken = q;
    } catch {
      const match = /[?&]req=([A-Za-z0-9_-]+)/.exec(trimmed);
      if (!match?.[1]) return null;
      rawToken = match[1];
    }
  }

  const jsonStr = fromBase64Url(rawToken);
  if (!jsonStr) return null;

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(jsonStr);
  } catch {
    return null;
  }

  const parsed = StealthRequestPayloadSchema.safeParse(parsedRaw);
  if (!parsed.success) return null;

  if (options?.checkExpiry !== false && parsed.data.expiresAt !== undefined) {
    const now = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    if (parsed.data.expiresAt <= now) return null;
  }
  return parsed.data;
}

export const ReturnEnvelopeSchema = z.object({
  version: z.literal("1"),
  envelopeId: z.string().min(3).max(80),
  invoiceId: z.string().min(3).max(80),
  buyerRecipientInfo: z.string().min(16).max(2048),
  token: z.enum(STEALTH_TOKENS),
  maxRefundAmount: z
    .string()
    .refine((v) => POSITIVE_DECIMAL_RE.test(v) && Number(v) > 0, {
      message: "maxRefundAmount must be a positive decimal string",
    }),
  paymentTxHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional(),
  createdAt: z.number().int().positive(),
  commitmentHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

export type ReturnEnvelope = z.infer<typeof ReturnEnvelopeSchema>;

function canonicalReturnEnvelopePayload(e: Omit<ReturnEnvelope, "commitmentHash">): string {
  return JSON.stringify([
    e.version,
    e.envelopeId,
    e.invoiceId,
    e.buyerRecipientInfo,
    e.token,
    e.maxRefundAmount,
    e.paymentTxHash?.toLowerCase() ?? "",
    e.createdAt,
  ]);
}

export function createReturnEnvelope(input: {
  envelopeId?: string;
  invoiceId: string;
  buyerRecipientInfo: string;
  token: StealthTokenSymbol;
  maxRefundAmount: string;
  paymentTxHash?: string;
  createdAt?: number;
}): { envelope: ReturnEnvelope; tokenString: string } {
  const base: Omit<ReturnEnvelope, "commitmentHash"> = {
    version: "1",
    envelopeId: input.envelopeId?.trim() || randomId("env"),
    invoiceId: input.invoiceId.trim(),
    buyerRecipientInfo: input.buyerRecipientInfo.trim(),
    token: input.token,
    maxRefundAmount: input.maxRefundAmount.trim(),
    ...(input.paymentTxHash ? { paymentTxHash: input.paymentTxHash.trim() } : {}),
    createdAt: input.createdAt ?? Math.floor(Date.now() / 1000),
  };
  const commitmentHash = sha256(toUtf8Bytes(canonicalReturnEnvelopePayload(base)));
  const envelope = ReturnEnvelopeSchema.parse({ ...base, commitmentHash });
  const tokenString = `${RETURN_ENVELOPE_PREFIX}${toBase64Url(JSON.stringify(envelope))}`;
  return { envelope, tokenString };
}

export function parseReturnEnvelope(tokenString: string): ReturnEnvelope | null {
  const trimmed = tokenString.trim();
  if (!trimmed.startsWith(RETURN_ENVELOPE_PREFIX)) return null;
  const encoded = trimmed.slice(RETURN_ENVELOPE_PREFIX.length);
  const jsonStr = fromBase64Url(encoded);
  if (!jsonStr) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(jsonStr);
  } catch {
    return null;
  }
  const parsed = ReturnEnvelopeSchema.safeParse(raw);
  if (!parsed.success) return null;

  const { commitmentHash, ...rest } = parsed.data;
  const expected = sha256(toUtf8Bytes(canonicalReturnEnvelopePayload(rest)));
  if (expected.toLowerCase() !== commitmentHash.toLowerCase()) return null;

  return parsed.data;
}

export function verifyReturnEnvelopeBinding(
  envelope: ReturnEnvelope,
  params: {
    refundAmount: string;
    expectedInvoiceId?: string;
    expectedToken?: StealthTokenSymbol;
  }
): { valid: boolean; reason?: string } {
  const parsed = ReturnEnvelopeSchema.safeParse(envelope);
  if (!parsed.success) {
    return { valid: false, reason: "INVALID_ENVELOPE_SCHEMA" };
  }
  const { commitmentHash, ...rest } = parsed.data;
  const recomputed = sha256(toUtf8Bytes(canonicalReturnEnvelopePayload(rest)));
  if (recomputed.toLowerCase() !== commitmentHash.toLowerCase()) {
    return { valid: false, reason: "COMMITMENT_HASH_MISMATCH" };
  }
  if (params.expectedInvoiceId && parsed.data.invoiceId !== params.expectedInvoiceId) {
    return { valid: false, reason: "INVOICE_ID_MISMATCH" };
  }
  if (params.expectedToken && parsed.data.token !== params.expectedToken) {
    return { valid: false, reason: "TOKEN_MISMATCH" };
  }
  if (!POSITIVE_DECIMAL_RE.test(params.refundAmount.trim())) {
    return { valid: false, reason: "INVALID_REFUND_AMOUNT" };
  }
  const reqAmt = Number(params.refundAmount);
  const maxAmt = Number(parsed.data.maxRefundAmount);
  if (!Number.isFinite(reqAmt) || reqAmt <= 0) {
    return { valid: false, reason: "REFUND_AMOUNT_NOT_POSITIVE" };
  }
  if (reqAmt > maxAmt + 1e-12) {
    return { valid: false, reason: `REFUND_EXCEEDS_MAX_${parsed.data.maxRefundAmount}` };
  }
  return { valid: true };
}

export interface PrivacyLeakWarning {
  code: "UNIQUE_AMOUNT_FINGERPRINT" | "FAST_MATCHING_WITHDRAW" | "SELF_SWEEP_MAIN_WALLET";
  severity: "warn" | "danger";
  message: string;
  recommendation: string;
}

export interface PrivacyLeakRiskReport {
  score: "LOW_RISK" | "MEDIUM_RISK" | "HIGH_RISK";
  warnings: PrivacyLeakWarning[];
  suggestedRoundBuckets: number[];
}

export function analyzePrivacyLeakRisk(input: {
  token: StealthTokenSymbol;
  amountDecimal: number;
  isUniqueDecimal?: boolean;
  recentDepositSecondsAgo?: number;
  sameAmountAsDeposit?: boolean;
  recipientIsMainWallet?: boolean;
}): PrivacyLeakRiskReport {
  const warnings: PrivacyLeakWarning[] = [];
  const amt = Number(input.amountDecimal);

  const isStandardBucket = STANDARD_ROUND_BUCKETS.some(
    (b) => Math.abs(b - amt) < 1e-9
  );
  const hasUniqueDecimals =
    Number.isFinite(amt) &&
    amt > 0 &&
    !isStandardBucket &&
    (Math.abs(Math.round(amt) - amt) > 1e-6 || amt % 5 !== 0);
  const flagUnique =
    input.isUniqueDecimal !== undefined ? input.isUniqueDecimal : hasUniqueDecimals;

  const nearestBuckets = [...STANDARD_ROUND_BUCKETS]
    .sort((a, b) => Math.abs(a - (amt || 1)) - Math.abs(b - (amt || 1)))
    .slice(0, 3)
    .sort((a, b) => a - b);

  if (flagUnique && Number.isFinite(amt) && amt > 0) {
    warnings.push({
      code: "UNIQUE_AMOUNT_FINGERPRINT",
      severity: "warn",
      message: `${amt} ${input.token} is a unique non-round amount that observers can correlate across pool entry and exit.`,
      recommendation: `Use a standard round bucket (${nearestBuckets.join(", ")} ${input.token}) or split into round chunks.`,
    });
  }

  if (
    input.recentDepositSecondsAgo !== undefined &&
    input.recentDepositSecondsAgo >= 0 &&
    input.recentDepositSecondsAgo < 300 &&
    input.sameAmountAsDeposit !== false
  ) {
    warnings.push({
      code: "FAST_MATCHING_WITHDRAW",
      severity: "danger",
      message: `Matching amount moved only ${Math.round(input.recentDepositSecondsAgo)}s after deposit (< 300s window). Timing analysis can link sender and receiver.`,
      recommendation: "Wait longer (> 5–30 min) or use a different fixed bucket denomination before exiting.",
    });
  }

  if (input.recipientIsMainWallet) {
    warnings.push({
      code: "SELF_SWEEP_MAIN_WALLET",
      severity: "danger",
      message: "Direct sweep or refund to your MainWallet creates a permanent BscScan link (the @hinkal/mcp@0.0.8 honeytrap defect).",
      recommendation: "Route refunds through an Encrypted Return Envelope (deposit-for-other, 0 bps) instead of your public 0x address.",
    });
  }

  const dangerCount = warnings.filter((w) => w.severity === "danger").length;
  const warnCount = warnings.filter((w) => w.severity === "warn").length;

  const score: PrivacyLeakRiskReport["score"] =
    dangerCount > 0 || warnCount >= 2
      ? "HIGH_RISK"
      : warnCount === 1
        ? "MEDIUM_RISK"
        : "LOW_RISK";

  return {
    score,
    warnings,
    suggestedRoundBuckets: nearestBuckets,
  };
}
