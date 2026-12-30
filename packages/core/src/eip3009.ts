import {
  Contract,
  JsonRpcProvider,
  Signature,
  TypedDataEncoder,
  getBytes,
  hexlify,
  randomBytes,
  verifyTypedData,
  type Signer,
} from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_MAINNET_RPCS,
  BSC_TOKENS,
  EIP1967_IMPL_SLOT,
  EIP3009_SELECTORS,
  HINKAL_API_BASE,
  LEGACY_PROXY_IMPL_SLOT,
} from "./constants.js";

export class UnsupportedEip3009TokenError extends Error {
  readonly code = "UNSUPPORTED_EIP3009_TOKEN";
  readonly chainId: number;
  readonly tokenAddress: string;
  readonly symbol?: string;

  constructor(chainId: number, tokenAddress: string, symbol?: string, reason?: string) {
    super(
      `Pre-Flight EIP-3009 Guard blocked unshield: token ${symbol ?? tokenAddress} on chainId ${chainId} does NOT implement EIP-3009 transferWithAuthorization${reason ? ` (${reason})` : ""}. Using @hinkal/mcp vanilla would strand funds on a 0-gas temp wallet.`
    );
    this.name = "UnsupportedEip3009TokenError";
    this.chainId = chainId;
    this.tokenAddress = tokenAddress;
    this.symbol = symbol;
  }
}

export class DomainSeparatorMismatchError extends Error {
  readonly code = "DOMAIN_SEPARATOR_MISMATCH";
  constructor(tokenAddress: string, onChain: string) {
    super(
      `Unable to match EIP-712 domain version against on-chain DOMAIN_SEPARATOR ${onChain} for token ${tokenAddress}`
    );
    this.name = "DomainSeparatorMismatchError";
  }
}

export const EIP3009_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
};

export const EIP3009_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function version() view returns (string)",
  "function DOMAIN_SEPARATOR() view returns (bytes32)",
  "function nonces(address owner) view returns (uint256)",
  "function authorizationState(address authorizer, bytes32 nonce) view returns (bool)",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature) external",
  "function balanceOf(address owner) view returns (uint256)",
];

export interface TokenEip3009ProbeResult {
  symbol: string;
  name?: string;
  address: string;
  decimals: number;
  chainId: number;
  isNative: boolean;
  implementation: string | null;
  hasAuthorizationState: boolean;
  hasBytecodeSelectors: boolean;
  supportsEip3009: boolean;
  supportsEip2612: boolean;
  hasDomainSeparator: boolean;
  domainSeparator: string | null;
  matchedVersion: string | null;
  versionMethodReverts: boolean;
  probeError: string | null;
  recommendedRoute: "eip3009-exact" | "in-pool-swap-to-fdusd-or-tab";
}

export interface TransferWithAuthorizationPayload {
  from: string;
  to: string;
  value: string;
  validAfter: string;
  validBefore: string;
  nonce: string;
}

export interface Eip3009Domain {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: string;
}

export function createBscProvider(rpcUrl?: string): JsonRpcProvider {
  return new JsonRpcProvider(rpcUrl ?? BSC_MAINNET_RPCS[0], BSC_MAINNET_CHAIN_ID, {
    staticNetwork: true,
  });
}

async function rawRpcCall(
  provider: JsonRpcProvider,
  method: string,
  params: unknown[]
): Promise<unknown> {
  return provider.send(method, params);
}

function isNonZeroSlot(hex: string | null | undefined): string | null {
  if (!hex || typeof hex !== "string" || !hex.startsWith("0x")) return null;
  if (hex.length < 42) return null;
  try {
    if (BigInt(hex) === 0n) return null;
  } catch {
    return null;
  }
  return "0x" + hex.slice(-40).toLowerCase();
}

function decodeAbiString(hex: string | null | undefined): string | null {
  if (!hex || hex === "0x" || hex.length < 130) return null;
  try {
    const bytes = getBytes(hex);
    if (bytes.length < 64) return null;
    const lenHex = hexlify(bytes.slice(32, 64));
    const len = Number(BigInt(lenHex));
    if (len < 0 || 64 + len > bytes.length) return null;
    return new TextDecoder().decode(bytes.slice(64, 64 + len));
  } catch {
    return null;
  }
}

export async function probeTokenEip3009(
  provider: JsonRpcProvider,
  tokenAddress: string,
  meta?: { symbol?: string; name?: string; decimals?: number; chainId?: number }
): Promise<TokenEip3009ProbeResult> {
  const chainId = meta?.chainId ?? BSC_MAINNET_CHAIN_ID;
  const symbol = meta?.symbol ?? tokenAddress.slice(0, 10);
  const decimals = meta?.decimals ?? 18;
  const isNative = tokenAddress.toLowerCase() === BSC_TOKENS.BNB.toLowerCase();

  if (isNative) {
    return {
      symbol,
      name: meta?.name ?? "BNB",
      address: tokenAddress,
      decimals,
      chainId,
      isNative: true,
      implementation: null,
      hasAuthorizationState: false,
      hasBytecodeSelectors: false,
      supportsEip3009: false,
      supportsEip2612: false,
      hasDomainSeparator: false,
      domainSeparator: null,
      matchedVersion: null,
      versionMethodReverts: false,
      probeError: null,
      recommendedRoute: "in-pool-swap-to-fdusd-or-tab",
    };
  }

  const zero32 = "0".repeat(64);
  let hasAuthorizationState = false;
  let hasBytecodeSelectors = false;
  let supportsEip2612 = false;
  let domainSeparator: string | null = null;
  let implementation: string | null = null;
  let tokenName: string | undefined = meta?.name;
  let matchedVersion: string | null = null;
  let versionMethodReverts = false;
  let probeError: string | null = null;

  try {
    const authRes = (await rawRpcCall(provider, "eth_call", [
      { to: tokenAddress, data: EIP3009_SELECTORS.authorizationState + zero32 + zero32 },
      "latest",
    ]).catch(() => null)) as string | null;
    // Strict 32-byte boolean check (prevents WBNB fallback returning "0x" from false positive)
    hasAuthorizationState = typeof authRes === "string" && authRes.length === 66;

    const domRes = (await rawRpcCall(provider, "eth_call", [
      { to: tokenAddress, data: EIP3009_SELECTORS.domainSeparator },
      "latest",
    ]).catch(() => null)) as string | null;
    domainSeparator = typeof domRes === "string" && domRes.length === 66 ? domRes : null;

    const nonceRes = (await rawRpcCall(provider, "eth_call", [
      { to: tokenAddress, data: EIP3009_SELECTORS.nonces + zero32 },
      "latest",
    ]).catch(() => null)) as string | null;
    supportsEip2612 = typeof nonceRes === "string" && nonceRes.length === 66;

    const slot1 = (await rawRpcCall(provider, "eth_getStorageAt", [
      tokenAddress,
      EIP1967_IMPL_SLOT,
      "latest",
    ]).catch(() => null)) as string | null;
    implementation = isNonZeroSlot(slot1);
    if (!implementation) {
      const slot2 = (await rawRpcCall(provider, "eth_getStorageAt", [
        tokenAddress,
        LEGACY_PROXY_IMPL_SLOT,
        "latest",
      ]).catch(() => null)) as string | null;
      implementation = isNonZeroSlot(slot2);
    }

    const codeTarget = implementation ?? tokenAddress;
    const code = ((await rawRpcCall(provider, "eth_getCode", [codeTarget, "latest"]).catch(
      () => "0x"
    )) as string).toLowerCase();

    hasBytecodeSelectors =
      code.includes(EIP3009_SELECTORS.transferWithAuthorizationVRS.slice(2)) ||
      code.includes(EIP3009_SELECTORS.transferWithAuthorizationBytes.slice(2)) ||
      code.includes(EIP3009_SELECTORS.receiveWithAuthorization.slice(2));

    if (domainSeparator) {
      const nameHex = (await rawRpcCall(provider, "eth_call", [
        { to: tokenAddress, data: "0x06fdde03" },
        "latest",
      ]).catch(() => null)) as string | null;
      const decodedName = decodeAbiString(nameHex);
      if (decodedName) tokenName = decodedName;

      const verHex = (await rawRpcCall(provider, "eth_call", [
        { to: tokenAddress, data: "0x54fd4d50" },
        "latest",
      ]).catch(() => null)) as string | null;
      const decodedVer = decodeAbiString(verHex);
      if (decodedVer === null) {
        versionMethodReverts = true;
      }

      if (tokenName) {
        const candidates = decodedVer !== null ? [decodedVer, "1", "2", "3", ""] : ["1", "2", "3", "1.0", ""];
        for (const candidate of candidates) {
          const computed = TypedDataEncoder.hashDomain({
            name: tokenName,
            version: candidate,
            chainId,
            verifyingContract: tokenAddress,
          });
          if (computed.toLowerCase() === domainSeparator.toLowerCase()) {
            matchedVersion = candidate;
            break;
          }
        }
      }
    }
  } catch (err) {
    probeError = err instanceof Error ? err.message : String(err);
  }

  const supportsEip3009 = hasAuthorizationState && hasBytecodeSelectors;
  return {
    symbol,
    name: tokenName,
    address: tokenAddress,
    decimals,
    chainId,
    isNative: false,
    implementation,
    hasAuthorizationState,
    hasBytecodeSelectors,
    supportsEip3009,
    supportsEip2612,
    hasDomainSeparator: domainSeparator !== null,
    domainSeparator,
    matchedVersion,
    versionMethodReverts,
    probeError,
    recommendedRoute: supportsEip3009 ? "eip3009-exact" : "in-pool-swap-to-fdusd-or-tab",
  };
}

export async function scanAllHinkalBscTokens(
  provider: JsonRpcProvider,
  options?: { apiBase?: string; batchSize?: number }
): Promise<{
  chainId: number;
  blockNumber: number;
  auditedAt: string;
  totalTokens: number;
  eip3009Count: number;
  eip2612Count: number;
  domainSeparatorCount: number;
  tokens: TokenEip3009ProbeResult[];
}> {
  const apiBase = options?.apiBase ?? HINKAL_API_BASE;
  const batchSize = options?.batchSize ?? 6;
  const resp = await fetch(`${apiBase}/supported-tokens?chainId=${BSC_MAINNET_CHAIN_ID}`);
  if (!resp.ok) {
    throw new Error(`Hinkal supported-tokens failed: HTTP ${resp.status}`);
  }
  const json = (await resp.json()) as {
    success?: boolean;
    tokens?: Record<string, Array<{ erc20TokenAddress: string; symbol: string; name?: string; decimals: number }>>;
  };
  const list = json.tokens?.[String(BSC_MAINNET_CHAIN_ID)] ?? [];
  const blockNumber = await provider.getBlockNumber();

  const results: TokenEip3009ProbeResult[] = [];
  for (let i = 0; i < list.length; i += batchSize) {
    const chunk = list.slice(i, i + batchSize);
    const probed = await Promise.all(
      chunk.map((t) =>
        probeTokenEip3009(provider, t.erc20TokenAddress, {
          symbol: t.symbol,
          name: t.name,
          decimals: t.decimals,
          chainId: BSC_MAINNET_CHAIN_ID,
        })
      )
    );
    results.push(...probed);
  }

  return {
    chainId: BSC_MAINNET_CHAIN_ID,
    blockNumber,
    auditedAt: new Date().toISOString(),
    totalTokens: results.length,
    eip3009Count: results.filter((r) => r.supportsEip3009).length,
    eip2612Count: results.filter((r) => r.supportsEip2612).length,
    domainSeparatorCount: results.filter((r) => r.hasDomainSeparator).length,
    tokens: results,
  };
}

export async function resolveEip3009Domain(
  provider: JsonRpcProvider,
  tokenAddress: string,
  chainId = BSC_MAINNET_CHAIN_ID,
  extra?: { name?: string; version?: string }
): Promise<Eip3009Domain> {
  const contract = new Contract(tokenAddress, EIP3009_ABI, provider);
  const nameFn = contract.getFunction("name");
  const domFn = contract.getFunction("DOMAIN_SEPARATOR");
  const verFn = contract.getFunction("version");

  const name = typeof extra?.name === "string" ? extra.name : String(await nameFn());
  const onChainDomain = String(await domFn());

  const candidateVersions: string[] = [];
  if (typeof extra?.version === "string") candidateVersions.push(extra.version);
  try {
    const liveVer = String(await verFn());
    if (!candidateVersions.includes(liveVer)) candidateVersions.push(liveVer);
  } catch {
    // FDUSD on BSC Mainnet reverts on version() even though DOMAIN_SEPARATOR matches version="1".
  }
  for (const fallback of ["1", "2", "3", "1.0", ""]) {
    if (!candidateVersions.includes(fallback)) candidateVersions.push(fallback);
  }

  for (const version of candidateVersions) {
    const computed = TypedDataEncoder.hashDomain({
      name,
      version,
      chainId,
      verifyingContract: tokenAddress,
    });
    if (computed.toLowerCase() === onChainDomain.toLowerCase()) {
      return { name, version, chainId, verifyingContract: tokenAddress };
    }
  }

  throw new DomainSeparatorMismatchError(tokenAddress, onChainDomain);
}

export function buildTransferWithAuthorization(params: {
  from: string;
  to: string;
  valueAtomic: bigint;
  nowSeconds?: number;
  maxTimeoutSeconds?: number;
  nonce?: string;
}): TransferWithAuthorizationPayload {
  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const timeout = Math.min(Math.max(params.maxTimeoutSeconds ?? 600, 60), 3600);
  return {
    from: params.from,
    to: params.to,
    value: params.valueAtomic.toString(),
    validAfter: String(now - 60),
    validBefore: String(now + timeout),
    nonce: params.nonce ?? hexlify(randomBytes(32)),
  };
}

export async function signTransferWithAuthorization(
  signer: Signer,
  domain: Eip3009Domain,
  authorization: TransferWithAuthorizationPayload
): Promise<{ signature: string; v: number; r: string; s: string }> {
  const signature = await signer.signTypedData(domain, EIP3009_TYPES, authorization);
  const split = Signature.from(signature);
  return { signature, v: split.v, r: split.r, s: split.s };
}

export function verifyTransferWithAuthorizationSignature(
  domain: Eip3009Domain,
  authorization: TransferWithAuthorizationPayload,
  signature: string
): { valid: boolean; recoveredSigner: string } {
  try {
    const recoveredSigner = verifyTypedData(domain, EIP3009_TYPES, authorization, signature);
    return {
      valid: recoveredSigner.toLowerCase() === authorization.from.toLowerCase(),
      recoveredSigner,
    };
  } catch {
    return { valid: false, recoveredSigner: "" };
  }
}

export async function simulateTransferWithAuthorization(
  provider: JsonRpcProvider,
  tokenAddress: string,
  authorization: TransferWithAuthorizationPayload,
  signature: string
): Promise<{ passed: boolean; revertReason: string | null }> {
  const contract = new Contract(tokenAddress, EIP3009_ABI, provider);
  const split = Signature.from(signature);
  const fn = contract.getFunction(
    "transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)"
  );
  try {
    await fn.staticCall(
      authorization.from,
      authorization.to,
      authorization.value,
      authorization.validAfter,
      authorization.validBefore,
      authorization.nonce,
      split.v,
      split.r,
      split.s
    );
    return { passed: true, revertReason: null };
  } catch (err) {
    const e = err as { reason?: string; shortMessage?: string; message?: string };
    return {
      passed: false,
      revertReason: e.reason ?? e.shortMessage ?? e.message ?? "execution reverted",
    };
  }
}

/**
 * Pre-Flight EIP-3009 Trap Guard.
 * MUST be invoked before unshielding any funds from Hinkal for an x402 "exact" payment.
 * Prevents the @hinkal/mcp@0.0.8 Silent Unshield-and-Trap vulnerability on 49/50 BSC tokens.
 */
export async function assertEip3009SafeBeforeUnshield(
  provider: JsonRpcProvider,
  chainId: number,
  tokenAddress: string,
  symbol?: string
): Promise<TokenEip3009ProbeResult> {
  const probe = await probeTokenEip3009(provider, tokenAddress, { chainId, symbol });
  if (!probe.supportsEip3009) {
    throw new UnsupportedEip3009TokenError(
      chainId,
      tokenAddress,
      symbol ?? probe.symbol,
      probe.isNative
        ? "native gas token has no EIP-3009"
        : `authorizationState=${probe.hasAuthorizationState}, bytecode=${probe.hasBytecodeSelectors}`
    );
  }
  return probe;
}
