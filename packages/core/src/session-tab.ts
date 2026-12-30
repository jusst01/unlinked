import nacl from "tweetnacl";
import { parseUnits, sha256, toUtf8Bytes } from "ethers";
import { FIXED_BUCKET_USD_TIERS, type FixedBucketTier } from "./constants.js";

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export interface SessionTabState {
  tabId: string;
  chainId: number;
  tokenSymbol: string;
  tokenAddress: string;
  decimals: number;
  bucketTier: FixedBucketTier;
  bucketAtomic: string;
  spentAtomic: string;
  lastSeq: number;
  merchantAddress: string;
  sessionPubKeyHex: string;
  createdAt: number;
  expiresAt: number;
  closed: boolean;
}

export interface TabVoucher {
  tabId: string;
  seq: number;
  callCostAtomic: string;
  cumulativeSpentAtomic: string;
  resourceHash: string;
  expiresAt: number;
  sessionPubKeyHex: string;
  signatureHex: string;
}

export interface TabSettlementSplit {
  tabId: string;
  bucketAtomic: string;
  merchantDueAtomic: string;
  buyerChangeAtomic: string;
  totalCalls: number;
  requiresZeroDoxxReshield: boolean;
}

export class SessionTabError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SessionTabError";
    this.code = code;
  }
}

export function selectNearestFixedBucket(minNeededUsd: number): FixedBucketTier {
  for (const tier of FIXED_BUCKET_USD_TIERS) {
    if (Number(tier) >= minNeededUsd) return tier;
  }
  return FIXED_BUCKET_USD_TIERS[FIXED_BUCKET_USD_TIERS.length - 1]!;
}

export function canonicalVoucherMessage(v: Omit<TabVoucher, "signatureHex">): string {
  return [
    "UNLINKED_TAB_V1",
    v.tabId,
    String(v.seq),
    v.callCostAtomic,
    v.cumulativeSpentAtomic,
    v.resourceHash,
    String(v.expiresAt),
    v.sessionPubKeyHex,
  ].join("|");
}

/**
 * In-memory ephemeral session tab (NEVER writes unencrypted private keys to disk,
 * fixing @hinkal/mcp@0.0.8's plaintext x402-temp-wallets.jsonl exposure).
 */
export class SessionTabClient {
  readonly state: SessionTabState;
  private readonly keypair: nacl.SignKeyPair;

  constructor(params: {
    tabId?: string;
    chainId: number;
    tokenSymbol: string;
    tokenAddress: string;
    decimals: number;
    bucketTier: FixedBucketTier;
    merchantAddress: string;
    ttlSeconds?: number;
  }) {
    this.keypair = nacl.sign.keyPair();
    const nowSec = Math.floor(Date.now() / 1000);
    const bucketAtomic = parseUnits(params.bucketTier, params.decimals).toString();
    this.state = {
      tabId: params.tabId ?? `tab_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
      chainId: params.chainId,
      tokenSymbol: params.tokenSymbol,
      tokenAddress: params.tokenAddress,
      decimals: params.decimals,
      bucketTier: params.bucketTier,
      bucketAtomic,
      spentAtomic: "0",
      lastSeq: 0,
      merchantAddress: params.merchantAddress,
      sessionPubKeyHex: toHex(this.keypair.publicKey),
      createdAt: nowSec,
      expiresAt: nowSec + (params.ttlSeconds ?? 1800),
      closed: false,
    };
  }

  signNextVoucher(params: { callCostAtomic: bigint; resource: string }): TabVoucher {
    if (this.state.closed) {
      throw new SessionTabError("TAB_CLOSED", "Cannot sign voucher on a closed session tab.");
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec > this.state.expiresAt) {
      throw new SessionTabError("TAB_EXPIRED", "Session tab has expired.");
    }
    if (params.callCostAtomic <= 0n) {
      throw new SessionTabError("INVALID_COST", "Voucher call cost must be strictly positive.");
    }
    const nextSpent = BigInt(this.state.spentAtomic) + params.callCostAtomic;
    const bucket = BigInt(this.state.bucketAtomic);
    if (nextSpent > bucket) {
      throw new SessionTabError(
        "TAB_INSUFFICIENT_BUCKET",
        `Call cost ${params.callCostAtomic} exceeds remaining fixed bucket balance ${(bucket - BigInt(this.state.spentAtomic)).toString()}.`
      );
    }

    const seq = this.state.lastSeq + 1;
    const resourceHash = sha256(toUtf8Bytes(params.resource));
    const unsigned: Omit<TabVoucher, "signatureHex"> = {
      tabId: this.state.tabId,
      seq,
      callCostAtomic: params.callCostAtomic.toString(),
      cumulativeSpentAtomic: nextSpent.toString(),
      resourceHash,
      expiresAt: this.state.expiresAt,
      sessionPubKeyHex: this.state.sessionPubKeyHex,
    };
    const msg = new TextEncoder().encode(canonicalVoucherMessage(unsigned));
    const sig = nacl.sign.detached(msg, this.keypair.secretKey);

    this.state.lastSeq = seq;
    this.state.spentAtomic = nextSpent.toString();

    return {
      ...unsigned,
      signatureHex: toHex(sig),
    };
  }

  rollbackLastVoucher(voucher: TabVoucher): void {
    // Only safe when Delivery Guard blocks settlement BEFORE merchant receives value.
    if (voucher.tabId === this.state.tabId && voucher.seq === this.state.lastSeq) {
      const prev = BigInt(this.state.spentAtomic) - BigInt(voucher.callCostAtomic);
      this.state.spentAtomic = (prev >= 0n ? prev : 0n).toString();
      this.state.lastSeq = Math.max(0, this.state.lastSeq - 1);
    }
  }

  close(): TabSettlementSplit {
    this.state.closed = true;
    const bucket = BigInt(this.state.bucketAtomic);
    const spent = BigInt(this.state.spentAtomic);
    const change = bucket - spent;
    return {
      tabId: this.state.tabId,
      bucketAtomic: bucket.toString(),
      merchantDueAtomic: spent.toString(),
      buyerChangeAtomic: change.toString(),
      totalCalls: this.state.lastSeq,
      requiresZeroDoxxReshield: change > 0n,
    };
  }
}

export function verifyTabVoucher(
  state: Pick<SessionTabState, "tabId" | "bucketAtomic" | "lastSeq" | "sessionPubKeyHex" | "closed">,
  voucher: TabVoucher,
  options?: { expectedResource?: string; nowSeconds?: number; minCallCostAtomic?: bigint }
): { valid: boolean; reason: string | null; remainingAtomic: string } {
  const bucket = BigInt(state.bucketAtomic);
  const currentRemaining = (bucket - BigInt(voucher.cumulativeSpentAtomic)).toString();

  if (state.closed) {
    return { valid: false, reason: "TAB_CLOSED", remainingAtomic: "0" };
  }
  if (voucher.tabId !== state.tabId) {
    return { valid: false, reason: "TAB_ID_MISMATCH", remainingAtomic: "0" };
  }
  if (voucher.sessionPubKeyHex.toLowerCase() !== state.sessionPubKeyHex.toLowerCase()) {
    return { valid: false, reason: "SESSION_KEY_MISMATCH", remainingAtomic: "0" };
  }
  const now = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (voucher.expiresAt < now) {
    return { valid: false, reason: "VOUCHER_EXPIRED", remainingAtomic: "0" };
  }
  if (voucher.seq <= state.lastSeq) {
    return { valid: false, reason: "VOUCHER_REPLAY", remainingAtomic: "0" };
  }
  const cost = BigInt(voucher.callCostAtomic);
  const cum = BigInt(voucher.cumulativeSpentAtomic);
  if (cost <= 0n || cum <= 0n || cum > bucket) {
    return { valid: false, reason: "OVERSPEND_OR_INVALID_AMOUNT", remainingAtomic: "0" };
  }
  if (options?.minCallCostAtomic && cost < options.minCallCostAtomic) {
    return { valid: false, reason: "UNDERPAID_CALL_COST", remainingAtomic: "0" };
  }
  if (options?.expectedResource) {
    const expectedHash = sha256(toUtf8Bytes(options.expectedResource));
    if (voucher.resourceHash !== expectedHash) {
      return { valid: false, reason: "RESOURCE_HASH_MISMATCH", remainingAtomic: "0" };
    }
  }

  try {
    const { signatureHex, ...unsigned } = voucher;
    const msg = new TextEncoder().encode(canonicalVoucherMessage(unsigned));
    const ok = nacl.sign.detached.verify(msg, fromHex(signatureHex), fromHex(voucher.sessionPubKeyHex));
    if (!ok) return { valid: false, reason: "INVALID_ED25519_SIGNATURE", remainingAtomic: "0" };
  } catch {
    return { valid: false, reason: "MALFORMED_SIGNATURE", remainingAtomic: "0" };
  }

  return { valid: true, reason: null, remainingAtomic: currentRemaining };
}
