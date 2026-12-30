import { SigningKey, getBytes, hexlify, sha256, toUtf8Bytes } from "ethers";
import { HINKAL_API_BASE } from "./constants.js";
import { decodeBase64Json } from "./x402.js";

export interface HinkalSession {
  sessionId: string;
  address: string;
  clientPrivateKey: string;
  clientPublicKey: string;
  useEIP712: boolean;
  expiresAt?: string;
}

export interface HinkalAttestationResult {
  verified: boolean;
  nonceMatches: boolean;
  issuer: string | null;
  imageDigest: string | null;
  verificationPublicKey: string | null;
  exp: number | null;
  rawError: string | null;
}

export interface HinkalSupportedToken {
  chainId: number;
  erc20TokenAddress: string;
  wrappedErc20TokenAddress?: string;
  name: string;
  symbol: string;
  decimals: number;
  logoURI?: string;
}

/**
 * Computes Hinkal API compact secp256k1 request signature.
 * - For POST /create-session (no session yet): signs SHA256(payload) with NO route binding.
 * - For ALL other routes: signs SHA256("<METHOD> <routePath>\n" + payload).
 */
export function signHinkalRequest(
  clientPrivateKeyHex: string,
  method: "GET" | "POST",
  routePath: string,
  payload: string,
  options?: { unbound?: boolean }
): string {
  const normalizedPath = routePath.startsWith("/") ? routePath : `/${routePath}`;
  const message = options?.unbound
    ? payload
    : `${method.toUpperCase()} ${normalizedPath}\n${payload}`;
  const digest = sha256(toUtf8Bytes(message));
  const key = new SigningKey(clientPrivateKeyHex);
  const sig = key.sign(digest);
  // 64-byte compact (r || s) hex without 0x prefix
  return sig.r.slice(2) + sig.s.slice(2);
}

export function sanitizeEthersTxData(txData: Record<string, unknown>): {
  to: string;
  data: string;
  value?: bigint;
} {
  const out: { to: string; data: string; value?: bigint } = {
    to: String(txData.to),
    data: String(txData.data),
  };
  if (txData.value !== undefined && txData.value !== null && String(txData.value) !== "0") {
    out.value = BigInt(String(txData.value));
  }
  return out;
}

export function buildHinkalSessionMessage(
  sessionId: string,
  clientPublicKey: string,
  useEIP712 = false
): string {
  const base = `Authorize Hinkal session\nSession ID: ${sessionId}\nPublic Key: ${clientPublicKey}`;
  return useEIP712 ? base : `${base}\nThis signature can also be used to submit transactions.`;
}

export function generateHinkalSessionKeypair(): {
  clientPrivateKey: string;
  clientPublicKey: string;
} {
  const rand = crypto.getRandomValues(new Uint8Array(32));
  const priv = hexlify(rand);
  const key = new SigningKey(priv);
  return {
    clientPrivateKey: priv,
    clientPublicKey: key.compressedPublicKey.slice(2), // 66 hex chars (33-byte compressed)
  };
}

export async function openHinkalSessionWithWallet(
  client: HinkalApiClient,
  signer: { address: string; signMessage(msg: string): Promise<string> },
  options?: { useEIP712?: boolean; expiresAt?: string }
): Promise<HinkalSession> {
  const { clientPrivateKey, clientPublicKey } = generateHinkalSessionKeypair();
  const sessionId = crypto.randomUUID();
  const useEIP712 = options?.useEIP712 ?? false;
  const message = buildHinkalSessionMessage(sessionId, clientPublicKey, useEIP712);
  const walletSignature = await signer.signMessage(message);
  return client.createSession({
    sessionId,
    address: signer.address,
    walletSignature,
    clientPrivateKey,
    clientPublicKey,
    useEIP712,
    expiresAt: options?.expiresAt,
  });
}

function decodeJwtSegment<T = Record<string, unknown>>(seg: string): T | null {
  try {
    const b64 = seg.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(seg.length / 4) * 4, "=");
    return decodeBase64Json<T>(b64);
  } catch {
    return null;
  }
}

export function verifyConfidentialSpaceJwt(
  jwt: string,
  expectedNonce: string,
  verificationPublicKey?: string
): HinkalAttestationResult {
  const parts = jwt.split(".");
  if (parts.length !== 3 || !parts[1]) {
    return {
      verified: false,
      nonceMatches: false,
      issuer: null,
      imageDigest: null,
      verificationPublicKey: verificationPublicKey ?? null,
      exp: null,
      rawError: "Malformed JWT returned by /attestation",
    };
  }
  const payload = decodeJwtSegment<{
    iss?: string;
    exp?: number;
    eat_nonce?: string | string[];
    aud?: string | string[];
    submods?: { container?: { image_digest?: string } };
  }>(parts[1]);

  if (!payload) {
    return {
      verified: false,
      nonceMatches: false,
      issuer: null,
      imageDigest: null,
      verificationPublicKey: verificationPublicKey ?? null,
      exp: null,
      rawError: "Unable to decode JWT payload",
    };
  }

  const nonces = Array.isArray(payload.eat_nonce)
    ? payload.eat_nonce
    : payload.eat_nonce
      ? [payload.eat_nonce]
      : [];
  const nonceMatches = nonces.includes(expectedNonce);
  const issuer = payload.iss ?? null;
  const issuerOk = issuer === "https://confidentialcomputing.googleapis.com";
  const imageDigest = payload.submods?.container?.image_digest ?? null;
  const nowSec = Math.floor(Date.now() / 1000);
  const notExpired = typeof payload.exp === "number" ? payload.exp > nowSec : true;

  return {
    verified: nonceMatches && issuerOk && notExpired,
    nonceMatches,
    issuer,
    imageDigest,
    verificationPublicKey: verificationPublicKey ?? null,
    exp: payload.exp ?? null,
    rawError:
      nonceMatches && issuerOk && notExpired
        ? null
        : `Checks failed: nonceMatches=${nonceMatches}, issuerOk=${issuerOk}, notExpired=${notExpired}`,
  };
}

export class HinkalApiClient {
  readonly baseUrl: string;
  readonly partnerApiKey?: string;

  constructor(options?: { baseUrl?: string; partnerApiKey?: string }) {
    this.baseUrl = (options?.baseUrl ?? HINKAL_API_BASE).replace(/\/+$/, "");
    this.partnerApiKey = options?.partnerApiKey;
  }

  private baseHeaders(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      ...(this.partnerApiKey ? { "x-api-key": this.partnerApiKey } : {}),
    };
  }

  private async getJson<T>(routePath: string, query?: Record<string, string>, sig?: string): Promise<T> {
    const qs = query ? new URLSearchParams(query).toString() : "";
    const url = `${this.baseUrl}${routePath}${qs ? `?${qs}` : ""}`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        ...this.baseHeaders(),
        ...(sig ? { "x-hinkal-request-signature": sig } : {}),
      },
    });
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new Error(`Hinkal GET ${routePath} failed (HTTP ${res.status}): ${JSON.stringify(data)}`);
    }
    return data;
  }

  private async postJson<T>(routePath: string, body: Record<string, unknown>, sig?: string): Promise<T> {
    const rawBody = JSON.stringify(body);
    const res = await fetch(`${this.baseUrl}${routePath}`, {
      method: "POST",
      headers: {
        ...this.baseHeaders(),
        ...(sig ? { "x-hinkal-request-signature": sig } : {}),
      },
      body: rawBody,
    });
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new Error(`Hinkal POST ${routePath} failed (HTTP ${res.status}): ${JSON.stringify(data)}`);
    }
    return data;
  }

  async ping(): Promise<{ status: string; message: string }> {
    return this.getJson("/ping");
  }

  async getSupportedChains(): Promise<{ success: boolean; chains: Array<{ chainId: number; name: string }> }> {
    return this.getJson("/supported-chains");
  }

  async getSupportedTokens(chainId: number): Promise<HinkalSupportedToken[]> {
    const res = await this.getJson<{
      success: boolean;
      tokens: Record<string, HinkalSupportedToken[]>;
    }>("/supported-tokens", { chainId: String(chainId) });
    return res.tokens[String(chainId)] ?? [];
  }

  async getContractAddresses(): Promise<
    Record<string, { hinkalAddress: string; hinkalHelperAddress?: string }>
  > {
    const res = await this.getJson<{
      success: boolean;
      addresses: Record<string, { hinkalAddress: string; hinkalHelperAddress?: string }>;
    }>("/all-contract-addresses");
    return res.addresses;
  }

  async fetchAndVerifyAttestation(nonce?: string): Promise<HinkalAttestationResult> {
    const reqNonce = nonce ?? crypto.randomUUID();
    const res = await this.getJson<{
      jwt: string;
      verificationPublicKey?: string;
    }>("/attestation", { nonce: reqNonce });
    return verifyConfidentialSpaceJwt(res.jwt, reqNonce, res.verificationPublicKey);
  }

  async createSession(params: {
    sessionId?: string;
    nonce?: string;
    address: string;
    chainId?: number;
    walletSignature: string;
    clientPrivateKey: string;
    clientPublicKey: string;
    useEIP712?: boolean;
    expiresAt?: string;
  }): Promise<HinkalSession> {
    const sessionId = params.sessionId ?? crypto.randomUUID();
    const nonce = params.nonce ?? crypto.randomUUID();
    const body: Record<string, unknown> = {
      signature: params.walletSignature,
      address: params.address,
      sessionId,
      clientPublicKey: params.clientPublicKey,
      nonce,
      useEIP712: params.useEIP712 ?? false,
      ...(params.expiresAt ? { expiresAt: params.expiresAt } : {}),
    };
    const sig = signHinkalRequest(
      params.clientPrivateKey,
      "POST",
      "/create-session",
      JSON.stringify(body),
      { unbound: true }
    );
    const res = await this.postJson<{ sessionId?: string; expiresAt?: string }>(
      "/create-session",
      body,
      sig
    );
    return {
      sessionId: res.sessionId ?? sessionId,
      address: params.address,
      clientPrivateKey: params.clientPrivateKey,
      clientPublicKey: params.clientPublicKey,
      useEIP712: params.useEIP712 ?? false,
      expiresAt: res.expiresAt ?? params.expiresAt,
    };
  }

  async getBalance(session: HinkalSession, chainId: number): Promise<unknown> {
    const query = {
      sessionId: session.sessionId,
      nonce: crypto.randomUUID(),
      chainId: String(chainId),
    };
    const qs = new URLSearchParams(query).toString();
    const sig = signHinkalRequest(session.clientPrivateKey, "GET", "/balance", qs);
    return this.getJson("/balance", query, sig);
  }

  async getRecipientInfo(
    session: HinkalSession,
    chainId: number
  ): Promise<{ success: boolean; recipientInfo: string; nonce: string }> {
    const query = {
      sessionId: session.sessionId,
      nonce: crypto.randomUUID(),
      chainId: String(chainId),
    };
    const qs = new URLSearchParams(query).toString();
    const sig = signHinkalRequest(session.clientPrivateKey, "GET", "/recipient-info", qs);
    return this.getJson("/recipient-info", query, sig);
  }

  async getFee(
    session: HinkalSession,
    params: {
      chainId: number;
      feeToken: string;
      tokenAddresses: string[];
      externalActionId: "Transact" | "Okx" | "Lifi";
    }
  ): Promise<unknown> {
    const query: Record<string, string> = {
      sessionId: session.sessionId,
      nonce: crypto.randomUUID(),
      chainId: String(params.chainId),
      feeToken: params.feeToken,
      externalActionId: params.externalActionId,
      tokenAddresses: params.tokenAddresses.join(","),
    };
    const qs = new URLSearchParams(query).toString();
    const sig = signHinkalRequest(session.clientPrivateKey, "GET", "/get-fee", qs);
    return this.getJson("/get-fee", query, sig);
  }

  async buildDeposit(
    session: HinkalSession,
    body: Record<string, unknown>
  ): Promise<{ txData: Record<string, unknown>; approvalAddress?: string }> {
    const payload = { sessionId: session.sessionId, nonce: crypto.randomUUID(), ...body };
    const sig = session.useEIP712
      ? undefined
      : signHinkalRequest(session.clientPrivateKey, "POST", "/deposit", JSON.stringify(payload));
    return this.postJson("/deposit", payload, sig);
  }

  /**
   * Builds an unsigned deposit-for-other transaction (0 bps Hinkal fee!).
   * Used by Unlinked's Neutral Relayer to re-shield recovered/change tokens back into
   * the buyer's shielded balance without linking TempWallet -> MainWallet on BscScan.
   */
  async buildDepositForOther(
    session: HinkalSession,
    params: {
      chainId: number;
      tokenAddresses: string[];
      amounts: string[];
      recipientInfo: string;
      signature?: string;
    }
  ): Promise<{ txData: Record<string, unknown>; approvalAddress?: string }> {
    const payload: Record<string, unknown> = {
      sessionId: session.sessionId,
      nonce: crypto.randomUUID(),
      chainId: params.chainId,
      tokenAddresses: params.tokenAddresses,
      amounts: params.amounts,
      recipientInfo: params.recipientInfo,
      ...(params.signature ? { signature: params.signature } : {}),
    };
    const sig = session.useEIP712
      ? undefined
      : signHinkalRequest(
          session.clientPrivateKey,
          "POST",
          "/deposit-for-other",
          JSON.stringify(payload)
        );
    return this.postJson("/deposit-for-other", payload, sig);
  }

  async getSwapData(
    session: HinkalSession,
    params: {
      chainId: number;
      inputTokenAddress: string;
      outputTokenAddress: string;
      amount: string;
      slippagePercentage?: number;
    }
  ): Promise<Record<string, unknown>> {
    const query: Record<string, string> = {
      sessionId: session.sessionId,
      nonce: crypto.randomUUID(),
      chainId: String(params.chainId),
      inputTokenAddress: params.inputTokenAddress,
      outputTokenAddress: params.outputTokenAddress,
      amount: params.amount,
      ...(params.slippagePercentage !== undefined
        ? { slippagePercentage: String(params.slippagePercentage) }
        : {}),
    };
    const qs = new URLSearchParams(query).toString();
    const sig = signHinkalRequest(session.clientPrivateKey, "GET", "/get-swap-data", qs);
    return this.getJson("/get-swap-data", query, sig);
  }

  async executeSwap(
    session: HinkalSession,
    body: Record<string, unknown>
  ): Promise<{ txHash?: string; [k: string]: unknown }> {
    const payload = { sessionId: session.sessionId, nonce: crypto.randomUUID(), ...body };
    const sig = session.useEIP712
      ? undefined
      : signHinkalRequest(session.clientPrivateKey, "POST", "/swap", JSON.stringify(payload));
    return this.postJson("/swap", payload, sig);
  }

  async executeWithdraw(
    session: HinkalSession,
    params: {
      chainId: number;
      tokenAddresses: string[];
      amounts: string[];
      recipientAddress: string;
      feeToken?: string;
      signature?: string;
      [k: string]: unknown;
    }
  ): Promise<{ txHash?: string; [k: string]: unknown }> {
    const payload = { sessionId: session.sessionId, nonce: crypto.randomUUID(), ...params };
    const sig = session.useEIP712
      ? undefined
      : signHinkalRequest(session.clientPrivateKey, "POST", "/withdraw", JSON.stringify(payload));
    return this.postJson("/withdraw", payload, sig);
  }

  async executePrivateSend(
    session: HinkalSession,
    body: Record<string, unknown>
  ): Promise<{
    success?: boolean;
    orderId?: string;
    approvalAddress?: string;
    amountIn?: string;
    amountOut?: string;
    fee?: string;
    txData?: Record<string, unknown>;
    [k: string]: unknown;
  }> {
    const payload = {
      sessionId: session.sessionId,
      nonce: crypto.randomUUID(),
      timestamp: Date.now(),
      ...body,
    };
    const sig = session.useEIP712
      ? undefined
      : signHinkalRequest(
          session.clientPrivateKey,
          "POST",
          "/private-send",
          JSON.stringify(payload)
        );
    return this.postJson("/private-send", payload, sig);
  }

  async getPrivateSendBridgeQuote(
    session: HinkalSession,
    queryParams: Record<string, string>
  ): Promise<Record<string, unknown>> {
    const query: Record<string, string> = {
      sessionId: session.sessionId,
      nonce: crypto.randomUUID(),
      ...queryParams,
    };
    const qs = new URLSearchParams(query).toString();
    const sig = signHinkalRequest(
      session.clientPrivateKey,
      "GET",
      "/get-private-send-bridge-quote",
      qs
    );
    return this.getJson("/get-private-send-bridge-quote", query, sig);
  }

  async executePrivateSendBridge(
    session: HinkalSession,
    body: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const payload = { sessionId: session.sessionId, nonce: crypto.randomUUID(), ...body };
    const sig = session.useEIP712
      ? undefined
      : signHinkalRequest(
          session.clientPrivateKey,
          "POST",
          "/private-send-bridge",
          JSON.stringify(payload)
        );
    return this.postJson("/private-send-bridge", payload, sig);
  }

  async createReceiveAddress(
    session: HinkalSession,
    body: { chainId?: number; recipientAddress?: string; forceFresh?: boolean }
  ): Promise<{ address?: string; [k: string]: unknown }> {
    const payload = { sessionId: session.sessionId, nonce: crypto.randomUUID(), ...body };
    const sig = session.useEIP712
      ? undefined
      : signHinkalRequest(
          session.clientPrivateKey,
          "POST",
          "/receive-address",
          JSON.stringify(payload)
        );
    return this.postJson("/receive-address", payload, sig);
  }

  // Ensure helper export isn't tree-shaken unexpectedly for byte verification
  static hexToBytes(hex: string): Uint8Array {
    return getBytes(hex);
  }
}
