"use client";

import {
  BrowserProvider,
  Contract,
  Interface,
  JsonRpcProvider,
  SigningKey,
  formatEther,
  formatUnits,
  hexlify,
  sha256,
  toUtf8Bytes,
} from "ethers";

export const BSC_CHAIN_ID_DEC = 56;
export const BSC_CHAIN_ID_HEX = "0x38";
export const BSC_PUBLIC_RPC = "https://bsc-dataseed.binance.org/";
export const HINKAL_BSC_CORE = "0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4";

export const SUPPORTED_PAY_TOKENS = [
  {
    symbol: "FDUSD",
    name: "First Digital USD",
    address: "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409",
    decimals: 18,
    eip3009: true,
    isNative: false,
  },
  {
    symbol: "USDT",
    name: "Tether USD (BSC)",
    address: "0x55d398326f99059fF775485246999027B3197955",
    decimals: 18,
    eip3009: false,
    isNative: false,
  },
  {
    symbol: "USDC",
    name: "USD Coin (BSC)",
    address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
    decimals: 18,
    eip3009: false,
    isNative: false,
  },
  {
    symbol: "BNB",
    name: "BNB (Native Gas)",
    address: "0x0000000000000000000000000000000000000000",
    decimals: 18,
    eip3009: false,
    isNative: true,
  },
] as const;

export type PayTokenSymbol = (typeof SUPPORTED_PAY_TOKENS)[number]["symbol"];

export function getPayToken(symbol: string) {
  return (
    SUPPORTED_PAY_TOKENS.find((t) => t.symbol.toUpperCase() === symbol.toUpperCase()) ??
    SUPPORTED_PAY_TOKENS[0]
  );
}

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

export function getBrowserEthereum(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { ethereum?: Eip1193Provider };
  return w.ethereum ?? null;
}

export interface BrowserHinkalSession {
  sessionId: string;
  address: string;
  clientPrivateKey: string;
  clientPublicKey: string;
  expiresAt?: string;
}

const ERC20_ABI = [
  "function balanceOf(address owner) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 value) external returns (bool)",
];
const ERC20_IFACE = new Interface(ERC20_ABI);

export function signBrowserHinkalRequest(
  clientPrivateKey: string,
  method: "GET" | "POST",
  routePath: string,
  payload: string,
  unbound = false
): string {
  const msg = unbound ? payload : `${method} ${routePath}\n${payload}`;
  const sig = new SigningKey(clientPrivateKey).sign(sha256(toUtf8Bytes(msg)));
  return sig.r.slice(2) + sig.s.slice(2);
}

export async function ensureBscMainnetChain(eth: Eip1193Provider): Promise<void> {
  const currentHex = (await eth.request({ method: "eth_chainId" })) as string;
  if (Number.parseInt(currentHex, 16) === BSC_CHAIN_ID_DEC) return;
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_CHAIN_ID_HEX }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: BSC_CHAIN_ID_HEX,
            chainName: "BNB Smart Chain Mainnet",
            nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
            rpcUrls: [BSC_PUBLIC_RPC],
            blockExplorerUrls: ["https://bscscan.com"],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function fetchPublicBscBalances(address: string): Promise<Record<PayTokenSymbol, string>> {
  const rpc = new JsonRpcProvider(BSC_PUBLIC_RPC);
  const [bnbRaw, ...ercRaws] = await Promise.all([
    rpc.getBalance(address),
    ...SUPPORTED_PAY_TOKENS.filter((t) => !t.isNative).map((t) => {
      const c = new Contract(t.address, ERC20_IFACE, rpc);
      return c.getFunction("balanceOf")(address) as Promise<bigint>;
    }),
  ]);
  const out: Record<PayTokenSymbol, string> = {
    FDUSD: formatUnits(ercRaws[0] ?? 0n, 18),
    USDT: formatUnits(ercRaws[1] ?? 0n, 18),
    USDC: formatUnits(ercRaws[2] ?? 0n, 18),
    BNB: formatEther(bnbRaw),
  };
  return out;
}

export async function openBrowserHinkalSession(
  eth: Eip1193Provider,
  address: string
): Promise<BrowserHinkalSession> {
  await ensureBscMainnetChain(eth);
  const rand = crypto.getRandomValues(new Uint8Array(32));
  const clientPrivateKey = hexlify(rand);
  const clientPublicKey = new SigningKey(clientPrivateKey).compressedPublicKey.slice(2);
  const sessionId = crypto.randomUUID();
  const nonce = crypto.randomUUID();

  const message =
    `Authorize Hinkal session\nSession ID: ${sessionId}\nPublic Key: ${clientPublicKey}\n` +
    `This signature can also be used to submit transactions.`;

  const bp = new BrowserProvider(eth);
  const signer = await bp.getSigner(address);
  const walletSignature = await signer.signMessage(message);

  const body = {
    signature: walletSignature,
    address,
    sessionId,
    clientPublicKey,
    nonce,
    useEIP712: false,
  };
  const signature = signBrowserHinkalRequest(
    clientPrivateKey,
    "POST",
    "/create-session",
    JSON.stringify(body),
    true
  );

  const res = await fetch("/api/hinkal/relay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "POST", path: "/create-session", body, signature }),
  });
  const data = (await res.json()) as { expiresAt?: string; error?: string; success?: boolean };
  if (!res.ok) {
    throw new Error(data.error ?? `Hinkal /create-session failed (HTTP ${res.status})`);
  }

  return {
    sessionId,
    address,
    clientPrivateKey,
    clientPublicKey,
    expiresAt: data.expiresAt,
  };
}

export async function callBrowserHinkal<T = Record<string, unknown>>(
  session: BrowserHinkalSession,
  method: "GET" | "POST",
  routePath: string,
  params: Record<string, unknown>
): Promise<T> {
  const fullParams: Record<string, unknown> = {
    sessionId: session.sessionId,
    nonce: crypto.randomUUID(),
    ...params,
  };

  let signature: string;
  let relayPayload: Record<string, unknown>;

  if (method === "GET") {
    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(fullParams)) {
      if (v !== undefined && v !== null) query[k] = String(v);
    }
    const qs = new URLSearchParams(query).toString();
    signature = signBrowserHinkalRequest(session.clientPrivateKey, "GET", routePath, qs);
    relayPayload = { method: "GET", path: routePath, query, signature };
  } else {
    const raw = JSON.stringify(fullParams);
    signature = signBrowserHinkalRequest(session.clientPrivateKey, "POST", routePath, raw);
    relayPayload = { method: "POST", path: routePath, body: fullParams, signature };
  }

  const res = await fetch("/api/hinkal/relay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(relayPayload),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Hinkal ${method} ${routePath} failed (HTTP ${res.status})`);
  }
  return data;
}

export async function approveAndSendTxData(params: {
  eth: Eip1193Provider;
  ownerAddress: string;
  tokenAddress: string;
  isNative: boolean;
  spender?: string;
  amountAtomic: bigint;
  txData: Record<string, unknown>;
}): Promise<{ approveTxHash?: string; txHash: string }> {
  await ensureBscMainnetChain(params.eth);
  const bp = new BrowserProvider(params.eth);
  const signer = await bp.getSigner(params.ownerAddress);

  const txTo = String(params.txData.to ?? HINKAL_BSC_CORE);
  const txCalldata = String(params.txData.data ?? "0x");
  const txValue =
    params.txData.value !== undefined && params.txData.value !== null
      ? BigInt(String(params.txData.value))
      : 0n;

  let approveTxHash: string | undefined;
  if (!params.isNative) {
    const spender = params.spender ?? txTo ?? HINKAL_BSC_CORE;
    const token = new Contract(params.tokenAddress, ERC20_IFACE, signer);
    const current = (await token.getFunction("allowance")(params.ownerAddress, spender)) as bigint;
    if (current < params.amountAtomic) {
      const appTx = await token.getFunction("approve")(spender, params.amountAtomic);
      await appTx.wait();
      approveTxHash = appTx.hash;
    }
  }

  const sent = await signer.sendTransaction({
    to: txTo,
    data: txCalldata,
    ...(txValue > 0n ? { value: txValue } : {}),
  });
  await sent.wait();
  return { approveTxHash, txHash: sent.hash };
}

export function formatShortBal(raw: string | undefined): string {
  const n = Number(raw ?? "0");
  if (!Number.isFinite(n) || n === 0) return "0";
  return n < 0.001 ? n.toFixed(6) : n < 1 ? n.toFixed(4) : n.toFixed(2);
}

export function encodeBase64JsonBrowser(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function randomBytes32HexBrowser(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
