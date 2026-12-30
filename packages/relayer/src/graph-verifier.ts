import { JsonRpcProvider, Interface } from "ethers";
import { HINKAL_BSC_CONTRACTS } from "@unlinked/core";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const TRANSFER_IFACE = new Interface([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
]);

export interface ObservedEdge {
  txHash: string;
  kind: "tx_from_to" | "erc20_transfer";
  from: string;
  to: string;
  value?: string;
  touchesMainWallet: boolean;
  touchesHinkalPool: boolean;
}

export interface ZeroLinkGraphReport {
  tempWallet: string;
  mainWallet: string;
  hinkalPool: string;
  txHashesChecked: string[];
  edges: ObservedEdge[];
  mainWalletAppearances: number;
  directTempToMainEdge: boolean;
  reenteredHinkalPool: boolean;
  isDoxxed: boolean;
  verdict: "DOXXED_LINK_FOUND" | "UNLINKED_VERIFIED";
}

export function analyzeEdgesForLeakage(params: {
  tempWallet: string;
  mainWallet: string;
  hinkalPool?: string;
  txHashesChecked: string[];
  edges: Array<{ txHash: string; kind: ObservedEdge["kind"]; from: string; to: string; value?: string }>;
}): ZeroLinkGraphReport {
  const temp = params.tempWallet.toLowerCase();
  const main = params.mainWallet.toLowerCase();
  const pool = (params.hinkalPool ?? HINKAL_BSC_CONTRACTS.hinkalCore).toLowerCase();

  let mainWalletAppearances = 0;
  let directTempToMainEdge = false;
  let reenteredHinkalPool = false;

  const annotated: ObservedEdge[] = params.edges.map((e) => {
    const f = e.from.toLowerCase();
    const t = e.to.toLowerCase();
    const touchesMainWallet = f === main || t === main;
    const touchesHinkalPool = f === pool || t === pool;
    if (touchesMainWallet) mainWalletAppearances += 1;
    if ((f === temp && t === main) || (f === main && t === temp)) {
      directTempToMainEdge = true;
    }
    if (t === pool) {
      reenteredHinkalPool = true;
    }
    return { ...e, touchesMainWallet, touchesHinkalPool };
  });

  const isDoxxed = directTempToMainEdge || mainWalletAppearances > 0;
  return {
    tempWallet: params.tempWallet,
    mainWallet: params.mainWallet,
    hinkalPool: params.hinkalPool ?? HINKAL_BSC_CONTRACTS.hinkalCore,
    txHashesChecked: params.txHashesChecked,
    edges: annotated,
    mainWalletAppearances,
    directTempToMainEdge,
    reenteredHinkalPool,
    isDoxxed,
    verdict: isDoxxed ? "DOXXED_LINK_FOUND" : "UNLINKED_VERIFIED",
  };
}

/**
 * Live BSC Mainnet RPC Zero-Link Graph Verifier.
 * Reads actual transaction headers and ERC-20 Transfer logs from chain to prove
 * whether TempWallet ever linked back to MainWallet.
 */
export async function verifyZeroLinkOnChain(params: {
  provider: JsonRpcProvider;
  tempWallet: string;
  mainWallet: string;
  txHashes: string[];
  hinkalPool?: string;
}): Promise<ZeroLinkGraphReport> {
  const edges: Array<{ txHash: string; kind: ObservedEdge["kind"]; from: string; to: string; value?: string }> = [];

  for (const txHash of params.txHashes) {
    const [tx, receipt] = await Promise.all([
      params.provider.getTransaction(txHash),
      params.provider.getTransactionReceipt(txHash),
    ]);
    if (tx && tx.from && tx.to) {
      edges.push({
        txHash,
        kind: "tx_from_to",
        from: tx.from,
        to: tx.to,
        value: tx.value.toString(),
      });
    }
    if (receipt) {
      for (const log of receipt.logs) {
        if (log.topics[0]?.toLowerCase() === TRANSFER_TOPIC && log.topics.length >= 3) {
          try {
            const parsed = TRANSFER_IFACE.parseLog({ topics: [...log.topics], data: log.data });
            if (parsed) {
              edges.push({
                txHash,
                kind: "erc20_transfer",
                from: String(parsed.args[0]),
                to: String(parsed.args[1]),
                value: String(parsed.args[2]),
              });
            }
          } catch {
            // Skip non-standard Transfer events
          }
        }
      }
    }
  }

  return analyzeEdgesForLeakage({
    tempWallet: params.tempWallet,
    mainWallet: params.mainWallet,
    hinkalPool: params.hinkalPool,
    txHashesChecked: params.txHashes,
    edges,
  });
}
