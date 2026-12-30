import { Contract, Interface, JsonRpcProvider, Signature, Wallet } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  EIP3009_ABI,
  HINKAL_BSC_CONTRACTS,
  NEUTRAL_RELAYER_MICRO_GAS_DRIP_WEI,
  buildTransferWithAuthorization,
  resolveEip3009Domain,
  sanitizeEthersTxData,
  signTransferWithAuthorization,
  type HinkalApiClient,
  type HinkalSession,
  type TransferWithAuthorizationPayload,
} from "@unlinked/core";

export class RelayerIsolationViolationError extends Error {
  readonly code = "RELAYER_ISOLATION_VIOLATION";
  constructor(relayerAddress: string, buyerMainWallet: string) {
    super(
      `CRITICAL PRIVACY GUARD: Neutral Relayer (${relayerAddress}) MUST NOT equal buyer MainWallet (${buyerMainWallet}). Using the buyer's main wallet would recreate the @hinkal/mcp@0.0.8 HTTP 503 Honeytrap doxxing vulnerability.`
    );
    this.name = "RelayerIsolationViolationError";
  }
}

export function assertRelayerIsolation(relayerAddress: string, buyerMainWallet: string): void {
  if (relayerAddress.toLowerCase() === buyerMainWallet.toLowerCase()) {
    throw new RelayerIsolationViolationError(relayerAddress, buyerMainWallet);
  }
}

const ERC20_IFACE = new Interface([
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 value) external returns (bool)",
  "function transfer(address to, uint256 value) external returns (bool)",
  "function balanceOf(address owner) view returns (uint256)",
]);

const EIP3009_IFACE = new Interface(EIP3009_ABI);

export interface ReshieldPlan {
  mode: "eip3009-zero-gas-drip" | "neutral-gas-drip-rescue";
  tempWallet: string;
  neutralRelayer: string;
  buyerMainWalletHidden: true;
  tokenAddress: string;
  amountAtomic: string;
  chainId: number;
  gasDripWei: string;
  sweepTo: string;
  sweepCalldata: string;
  reshieldTarget: "hinkal-deposit-for-other-0bps";
  hinkalPool: string;
  feeBps: 0;
}

export interface ReshieldExecutionResult {
  mode: "eip3009-zero-gas-drip" | "neutral-gas-drip-rescue";
  gasDripTxHash?: string;
  sweepTxHash: string;
  approveTxHash?: string;
  reshieldTxHash: string;
  tempWallet: string;
  neutralRelayer: string;
  hinkalPool: string;
  amountAtomic: string;
  feeBps: 0;
}

export async function prepareEip3009ZeroDoxxReshieldPlan(params: {
  provider: JsonRpcProvider;
  tempSigner: Wallet;
  neutralRelayerAddress: string;
  buyerMainWalletAddress: string;
  tokenAddress: string;
  amountAtomic: bigint;
  chainId?: number;
}): Promise<{ plan: ReshieldPlan; authorization: TransferWithAuthorizationPayload; signature: string }> {
  assertRelayerIsolation(params.neutralRelayerAddress, params.buyerMainWalletAddress);
  const chainId = params.chainId ?? BSC_MAINNET_CHAIN_ID;
  const domain = await resolveEip3009Domain(params.provider, params.tokenAddress, chainId);
  const authorization = buildTransferWithAuthorization({
    from: params.tempSigner.address,
    to: params.neutralRelayerAddress,
    valueAtomic: params.amountAtomic,
    maxTimeoutSeconds: 600,
  });
  const signed = await signTransferWithAuthorization(params.tempSigner, domain, authorization);
  const sweepCalldata = EIP3009_IFACE.encodeFunctionData(
    "transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)",
    [
      authorization.from,
      authorization.to,
      authorization.value,
      authorization.validAfter,
      authorization.validBefore,
      authorization.nonce,
      signed.v,
      signed.r,
      signed.s,
    ]
  );

  return {
    authorization,
    signature: signed.signature,
    plan: {
      mode: "eip3009-zero-gas-drip",
      tempWallet: params.tempSigner.address,
      neutralRelayer: params.neutralRelayerAddress,
      buyerMainWalletHidden: true,
      tokenAddress: params.tokenAddress,
      amountAtomic: params.amountAtomic.toString(),
      chainId,
      gasDripWei: "0",
      sweepTo: params.neutralRelayerAddress,
      sweepCalldata,
      reshieldTarget: "hinkal-deposit-for-other-0bps",
      hinkalPool: HINKAL_BSC_CONTRACTS.hinkalCore,
      feeBps: 0,
    },
  };
}

export function prepareTrappedTokenRescuePlan(params: {
  tempWallet: string;
  neutralRelayerAddress: string;
  buyerMainWalletAddress: string;
  tokenAddress: string;
  amountAtomic: bigint;
  chainId?: number;
  gasDripWei?: bigint;
}): ReshieldPlan {
  assertRelayerIsolation(params.neutralRelayerAddress, params.buyerMainWalletAddress);
  const gasDripWei = params.gasDripWei ?? NEUTRAL_RELAYER_MICRO_GAS_DRIP_WEI;
  const sweepCalldata = ERC20_IFACE.encodeFunctionData("transfer", [
    params.neutralRelayerAddress,
    params.amountAtomic,
  ]);
  return {
    mode: "neutral-gas-drip-rescue",
    tempWallet: params.tempWallet,
    neutralRelayer: params.neutralRelayerAddress,
    buyerMainWalletHidden: true,
    tokenAddress: params.tokenAddress,
    amountAtomic: params.amountAtomic.toString(),
    chainId: params.chainId ?? BSC_MAINNET_CHAIN_ID,
    gasDripWei: gasDripWei.toString(),
    sweepTo: params.neutralRelayerAddress,
    sweepCalldata,
    reshieldTarget: "hinkal-deposit-for-other-0bps",
    hinkalPool: HINKAL_BSC_CONTRACTS.hinkalCore,
    feeBps: 0,
  };
}

/**
 * Generates the exact vulnerable vanilla @hinkal/mcp@0.0.8 wd() recovery calldata
 * for side-by-side Attack Lab comparison (from=TempWallet, to=MainWallet, sender=MainWallet).
 */
export function buildVanillaMcpVulnerableRecoveryCalldata(params: {
  tempWallet: string;
  victimMainWallet: string;
  amountAtomic: bigint;
  authorization: TransferWithAuthorizationPayload;
  signature: string;
}): {
  txFrom: string;
  txTo: string;
  calldata: string;
  doxxEdge: string;
} {
  const split = Signature.from(params.signature);
  const calldata = EIP3009_IFACE.encodeFunctionData(
    "transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)",
    [
      params.authorization.from,
      params.authorization.to,
      params.authorization.value,
      params.authorization.validAfter,
      params.authorization.validBefore,
      params.authorization.nonce,
      split.v,
      split.r,
      split.s,
    ]
  );
  return {
    txFrom: params.victimMainWallet,
    txTo: params.tempWallet,
    calldata,
    doxxEdge: `${params.tempWallet} -> ${params.victimMainWallet} (tx.from=${params.victimMainWallet})`,
  };
}

/**
 * Executes Path A (EIP-3009 Zero-Gas-Drip Re-Shield) on live BSC Mainnet.
 * ONLY call from gated scripts after explicit operator approval.
 */
export async function executeEip3009ZeroDoxxReshield(params: {
  provider: JsonRpcProvider;
  relayerSigner: Wallet;
  relayerHinkalApi: HinkalApiClient;
  relayerHinkalSession: HinkalSession;
  buyerMainWalletAddress: string;
  buyerRecipientInfo: string;
  tempSigner: Wallet;
  tokenAddress: string;
  amountAtomic: bigint;
  chainId?: number;
}): Promise<ReshieldExecutionResult> {
  const chainId = params.chainId ?? BSC_MAINNET_CHAIN_ID;
  const { plan } = await prepareEip3009ZeroDoxxReshieldPlan({
    provider: params.provider,
    tempSigner: params.tempSigner,
    neutralRelayerAddress: params.relayerSigner.address,
    buyerMainWalletAddress: params.buyerMainWalletAddress,
    tokenAddress: params.tokenAddress,
    amountAtomic: params.amountAtomic,
    chainId,
  });

  // 1. Neutral Relayer sweeps TempWallet via EIP-3009 (0 gas needed on TempWallet)
  const sweepTx = await params.relayerSigner.sendTransaction({
    to: params.tokenAddress,
    data: plan.sweepCalldata,
  });
  await sweepTx.wait();

  // 2. Build Hinkal deposit-for-other (0 bps fee) into buyer's encrypted recipientInfo
  const dep = await params.relayerHinkalApi.buildDepositForOther(params.relayerHinkalSession, {
    chainId,
    tokenAddresses: [params.tokenAddress],
    amounts: [params.amountAtomic.toString()],
    recipientInfo: params.buyerRecipientInfo,
  });

  let approveTxHash: string | undefined;
  const spender =
    dep.approvalAddress ?? String(dep.txData.to ?? HINKAL_BSC_CONTRACTS.hinkalCore);
  const token = new Contract(params.tokenAddress, ERC20_IFACE, params.relayerSigner);
  const currentAllowance = (await token.getFunction("allowance")(
    params.relayerSigner.address,
    spender
  )) as bigint;
  if (currentAllowance < params.amountAtomic) {
    const appTx = await token.getFunction("approve")(spender, params.amountAtomic);
    await appTx.wait();
    approveTxHash = appTx.hash;
  }

  // 3. Re-shield straight back into Hinkal Pool (0% link to MainWallet)
  const reshieldTx = await params.relayerSigner.sendTransaction(sanitizeEthersTxData(dep.txData));
  await reshieldTx.wait();

  return {
    mode: "eip3009-zero-gas-drip",
    sweepTxHash: sweepTx.hash,
    approveTxHash,
    reshieldTxHash: reshieldTx.hash,
    tempWallet: params.tempSigner.address,
    neutralRelayer: params.relayerSigner.address,
    hinkalPool: HINKAL_BSC_CONTRACTS.hinkalCore,
    amountAtomic: params.amountAtomic.toString(),
    feeBps: 0,
  };
}
