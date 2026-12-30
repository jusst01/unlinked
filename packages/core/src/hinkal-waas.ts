import nacl from "tweetnacl";
import { HINKAL_API_BASE } from "./constants.js";
import { encodeBase64Json } from "./x402.js";

export interface WaasKeypair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface WaasAccount {
  organizationId: string;
  userId: string;
  keypair: WaasKeypair;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function generateWaasKeypair(): WaasKeypair {
  return nacl.sign.keyPair();
}

export function exportWaasKeypairHex(kp: WaasKeypair): { publicKey: string; secretKey: string } {
  return { publicKey: bytesToHex(kp.publicKey), secretKey: bytesToHex(kp.secretKey) };
}

export function importWaasKeypairHex(secretKeyHex: string): WaasKeypair {
  return nacl.sign.keyPair.fromSecretKey(hexToBytes(secretKeyHex));
}

function normalizeRoutePath(routePath: string): string {
  const withSlash = routePath.startsWith("/") ? routePath : `/${routePath}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
}

/**
 * Computes the exact Ed25519 X-Stamp header used by Hinkal WaaS (verified against
 * hinkal.io/docs/hinkal-waas-quick-start and @hinkal/mcp@0.0.8).
 */
export function buildXStamp(
  method: "GET" | "POST",
  routePath: string,
  params: Record<string, unknown>,
  keypair: WaasKeypair
): string {
  const binding = `${method.toUpperCase()} ${normalizeRoutePath(routePath)}`;
  const canonical = JSON.stringify([binding, Object.entries(params)]);
  const msgBytes = new TextEncoder().encode(canonical);
  const sigBytes = nacl.sign.detached(msgBytes, keypair.secretKey);
  const stamp = {
    publicKey: bytesToHex(keypair.publicKey),
    signature: bytesToHex(sigBytes),
  };
  return encodeBase64Json(stamp)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function verifyXStamp(
  method: "GET" | "POST",
  routePath: string,
  params: Record<string, unknown>,
  xStamp: string
): { valid: boolean; publicKeyHex: string | null } {
  try {
    const padded = xStamp
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(xStamp.length / 4) * 4, "=");
    const raw =
      typeof Buffer !== "undefined"
        ? Buffer.from(padded, "base64").toString("utf8")
        : atob(padded);
    const parsed = JSON.parse(raw) as { publicKey?: string; signature?: string };
    if (!parsed.publicKey || !parsed.signature) return { valid: false, publicKeyHex: null };
    const binding = `${method.toUpperCase()} ${normalizeRoutePath(routePath)}`;
    const canonical = JSON.stringify([binding, Object.entries(params)]);
    const valid = nacl.sign.detached.verify(
      new TextEncoder().encode(canonical),
      hexToBytes(parsed.signature),
      hexToBytes(parsed.publicKey)
    );
    return { valid, publicKeyHex: parsed.publicKey };
  } catch {
    return { valid: false, publicKeyHex: null };
  }
}

export class HinkalWaasClient {
  readonly baseUrl: string;

  constructor(baseUrl = HINKAL_API_BASE) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async post<T>(
    routePath: string,
    body: Record<string, unknown>,
    keypair: WaasKeypair
  ): Promise<T> {
    const withNonce = { ...body, nonce: crypto.randomUUID() };
    const stamp = buildXStamp("POST", routePath, withNonce, keypair);
    const res = await fetch(`${this.baseUrl}${routePath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Stamp": stamp,
      },
      body: JSON.stringify(withNonce),
    });
    const json = (await res.json()) as T & { success?: boolean; error?: string };
    if (!res.ok || json.success === false) {
      throw new Error(`Hinkal WaaS POST ${routePath} failed (HTTP ${res.status}): ${JSON.stringify(json)}`);
    }
    return json;
  }

  private async get<T>(
    routePath: string,
    query: Record<string, string>,
    keypair: WaasKeypair,
    bindingRoutePath?: string
  ): Promise<T> {
    const withNonce = { ...query, nonce: crypto.randomUUID() };
    const stamp = buildXStamp("GET", bindingRoutePath ?? routePath, withNonce, keypair);
    const qs = new URLSearchParams(withNonce).toString();
    const res = await fetch(`${this.baseUrl}${routePath}?${qs}`, {
      method: "GET",
      headers: {
        "X-Stamp": stamp,
      },
    });
    const json = (await res.json()) as T & { success?: boolean; error?: string };
    if (!res.ok || json.success === false) {
      throw new Error(`Hinkal WaaS GET ${routePath} failed (HTTP ${res.status}): ${JSON.stringify(json)}`);
    }
    return json;
  }

  async createOrganization(organizationName: string, rootKeypair: WaasKeypair) {
    return this.post<{ data?: { organizationId: string; userId: string }; organizationId?: string; userId?: string }>(
      "/waas/create-organization",
      { organizationName },
      rootKeypair
    );
  }

  async createUser(organizationId: string, userPublicKeyHex: string, rootKeypair: WaasKeypair) {
    return this.post<{ data?: { userId: string }; userId?: string }>(
      "/waas/create-user",
      { organizationId, publicKey: userPublicKeyHex },
      rootKeypair
    );
  }

  async addPolicy(
    organizationId: string,
    userIds: string[],
    actionType: "CREATE_WALLET" | "SIGN_TRANSACTION",
    rootKeypair: WaasKeypair
  ) {
    return this.post(
      "/waas/add-policy",
      { organizationId, policy: { userIds, actionType } },
      rootKeypair
    );
  }

  async createWallet(account: WaasAccount) {
    return this.post<{ addresses: { evm?: string; tron?: string; solana?: string } }>(
      "/waas/create-wallet",
      { organizationId: account.organizationId, userId: account.userId },
      account.keypair
    );
  }

  async getWallets(account: WaasAccount) {
    return this.get<{ wallets: Array<{ evm?: string; tron?: string; solana?: string }> }>(
      "/waas/get-wallets",
      { organizationId: account.organizationId, userId: account.userId },
      account.keypair
    );
  }

  async getPrivateBalance(account: WaasAccount, walletAddress: string, chainId: number) {
    return this.get(
      "/waas/private-balance",
      {
        organizationId: account.organizationId,
        userId: account.userId,
        walletAddress,
        chainId: String(chainId),
      },
      account.keypair
    );
  }

  async publicToPrivate(account: WaasAccount, params: Record<string, unknown>) {
    return this.post<{ txHash: string }>(
      "/waas/public-to-private",
      { organizationId: account.organizationId, userId: account.userId, ...params },
      account.keypair
    );
  }

  async privateToPublic(account: WaasAccount, params: Record<string, unknown>) {
    return this.post<{ txHash: string }>(
      "/waas/private-to-public",
      { organizationId: account.organizationId, userId: account.userId, ...params },
      account.keypair
    );
  }

  async privateToPrivate(account: WaasAccount, params: Record<string, unknown>) {
    return this.post<{ txHash: string }>(
      "/waas/private-to-private",
      { organizationId: account.organizationId, userId: account.userId, ...params },
      account.keypair
    );
  }

  async publicToPublic(account: WaasAccount, params: Record<string, unknown>) {
    return this.post<{ txHash?: string; scheduleId?: string }>(
      "/waas/public-to-public",
      { organizationId: account.organizationId, userId: account.userId, ...params },
      account.keypair
    );
  }

  async privateSwap(account: WaasAccount, params: Record<string, unknown>) {
    return this.post<{ txHash?: string }>(
      "/waas/private-swap",
      { organizationId: account.organizationId, userId: account.userId, ...params },
      account.keypair
    );
  }

  async walletSignTypedData(account: WaasAccount, params: Record<string, unknown>) {
    return this.post<{ signature: string }>(
      "/waas/wallet/sign-typed-data",
      { organizationId: account.organizationId, userId: account.userId, ...params },
      account.keypair
    );
  }

  async walletExecute(account: WaasAccount, params: Record<string, unknown>) {
    return this.post<{ txHash: string }>(
      "/waas/wallet/contract/execute",
      { organizationId: account.organizationId, userId: account.userId, ...params },
      account.keypair
    );
  }
}
