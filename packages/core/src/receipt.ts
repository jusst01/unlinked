import { hexlify, randomBytes, sha256, toUtf8Bytes } from "ethers";

export interface SelectiveReceiptFull {
  receiptVersion: "unlinked-receipt-v1";
  tabId: string;
  resourceUrl: string;
  chainId: number;
  tokenSymbol: string;
  tokenAddress: string;
  amountAtomic: string;
  amountFormatted: string;
  merchantAddress: string;
  routeUsed: string;
  status: "SETTLED" | "RESHIELDED_ZERO_DOXX" | "BLOCKED_PREFLIGHT";
  txHashes: string[];
  zeroLinkVerified: boolean;
  timestamp: string;
  salt: string;
  commitmentHash: string;
}

export interface SelectiveReceiptPublic {
  receiptVersion: "unlinked-receipt-v1";
  chainId: number;
  tokenSymbol: string;
  status: SelectiveReceiptFull["status"];
  zeroLinkVerified: boolean;
  commitmentHash: string;
  timestamp: string;
  // Redacted: tabId, resourceUrl, exact amount, merchantAddress, and salt stay hidden.
}

function canonicalPayload(r: Omit<SelectiveReceiptFull, "commitmentHash">): string {
  return JSON.stringify([
    r.receiptVersion,
    r.tabId,
    r.resourceUrl,
    r.chainId,
    r.tokenSymbol,
    r.tokenAddress.toLowerCase(),
    r.amountAtomic,
    r.amountFormatted,
    r.merchantAddress.toLowerCase(),
    r.routeUsed,
    r.status,
    r.txHashes,
    r.zeroLinkVerified,
    r.timestamp,
    r.salt,
  ]);
}

export function createSelectiveReceipt(
  input: Omit<SelectiveReceiptFull, "receiptVersion" | "commitmentHash" | "salt" | "timestamp"> & {
    salt?: string;
    timestamp?: string;
  }
): SelectiveReceiptFull {
  const base: Omit<SelectiveReceiptFull, "commitmentHash"> = {
    receiptVersion: "unlinked-receipt-v1",
    tabId: input.tabId,
    resourceUrl: input.resourceUrl,
    chainId: input.chainId,
    tokenSymbol: input.tokenSymbol,
    tokenAddress: input.tokenAddress,
    amountAtomic: input.amountAtomic,
    amountFormatted: input.amountFormatted,
    merchantAddress: input.merchantAddress,
    routeUsed: input.routeUsed,
    status: input.status,
    txHashes: input.txHashes,
    zeroLinkVerified: input.zeroLinkVerified,
    timestamp: input.timestamp ?? new Date().toISOString(),
    salt: input.salt ?? hexlify(randomBytes(16)),
  };
  const commitmentHash = sha256(toUtf8Bytes(canonicalPayload(base)));
  return { ...base, commitmentHash };
}

export function verifySelectiveReceipt(receipt: SelectiveReceiptFull): boolean {
  const { commitmentHash, ...rest } = receipt;
  const recomputed = sha256(toUtf8Bytes(canonicalPayload(rest)));
  return recomputed.toLowerCase() === commitmentHash.toLowerCase();
}

export function redactReceiptForPublic(receipt: SelectiveReceiptFull): SelectiveReceiptPublic {
  return {
    receiptVersion: receipt.receiptVersion,
    chainId: receipt.chainId,
    tokenSymbol: receipt.tokenSymbol,
    status: receipt.status,
    zeroLinkVerified: receipt.zeroLinkVerified,
    commitmentHash: receipt.commitmentHash,
    timestamp: receipt.timestamp,
  };
}

export function exportReceiptsToCsv(receipts: SelectiveReceiptFull[]): string {
  const header = [
    "timestamp",
    "status",
    "chainId",
    "tokenSymbol",
    "amountFormatted",
    "routeUsed",
    "zeroLinkVerified",
    "merchantAddress",
    "resourceUrl",
    "txHashes",
    "commitmentHash",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = receipts.map((r) =>
    [
      esc(r.timestamp),
      esc(r.status),
      String(r.chainId),
      esc(r.tokenSymbol),
      esc(r.amountFormatted),
      esc(r.routeUsed),
      String(r.zeroLinkVerified),
      esc(r.merchantAddress),
      esc(r.resourceUrl),
      esc(r.txHashes.join(";")),
      esc(r.commitmentHash),
    ].join(",")
  );
  return [header, ...rows].join("\n");
}
