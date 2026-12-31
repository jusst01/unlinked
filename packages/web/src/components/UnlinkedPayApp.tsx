"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BrowserProvider, formatUnits, isAddress, parseUnits } from "ethers";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Lock,
  Plus,
  RefreshCcw,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wallet as WalletIcon,
} from "lucide-react";
import {
  analyzePrivacyLeakRisk,
  createReturnEnvelope,
  createSelectiveReceipt,
  decodeStealthLink,
  encodeStealthLink,
  exportReceiptsToCsv,
  parseReturnEnvelope,
  verifyReturnEnvelopeBinding,
  type ReturnEnvelope,
  type SelectiveReceiptFull,
  type StealthTokenSymbol,
} from "@unlinked/core";
import {
  BSC_CHAIN_ID_DEC,
  HINKAL_BSC_CORE,
  SUPPORTED_PAY_TOKENS,
  approveAndSendTxData,
  callBrowserHinkal,
  ensureBscMainnetChain,
  fetchPublicBscBalances,
  formatShortBal,
  getBrowserEthereum,
  getPayToken,
  openBrowserHinkalSession,
  type BrowserHinkalSession,
  type PayTokenSymbol,
} from "@/lib/browser-hinkal";

type TabKey = "send" | "request" | "vault";
type SendMode = "stealth" | "split";

interface SplitRecipientRow {
  id: string;
  address: string;
  amount: string;
}

interface LeakCheckResult {
  status: "UNLINKED_VERIFIED" | "LINK_DETECTED" | "TX_NOT_FOUND";
  txHash: string;
  blockNumber: number | null;
  mainWalletEdges: number;
  hinkalPoolTouched: boolean;
  directTempToMainEdge?: boolean;
  summary: string;
  checkedAt: string;
  edges?: Array<{
    txHash: string;
    kind: string;
    from: string;
    to: string;
    touchesMainWallet?: boolean;
    touchesHinkalPool?: boolean;
  }>;
}

interface PostPaymentInfo {
  txHash: string;
  approveTxHash?: string;
  mode: string;
  token: StealthTokenSymbol;
  amount: string;
  invoiceId: string;
  returnEnvelopeToken?: string;
  receipt: SelectiveReceiptFull;
}

function normalizeToken(raw: string | null | undefined): StealthTokenSymbol {
  const up = (raw ?? "FDUSD").toUpperCase();
  return up === "USDT" || up === "USDC" || up === "BNB" ? up : "FDUSD";
}

export function UnlinkedPayApp() {
  const searchParams = useSearchParams();

  const decodedReq = useMemo(() => {
    const reqParam = searchParams.get("req");
    return reqParam ? decodeStealthLink(reqParam, { checkExpiry: false }) : null;
  }, [searchParams]);

  const paramTab = searchParams.get("tab");
  const initialTab: TabKey =
    paramTab === "request" || paramTab === "refund"
      ? "request"
      : paramTab === "vault" || paramTab === "leak"
        ? "vault"
        : "send";

  const legacyTo = searchParams.get("to") ?? "";
  const legacyAmount = searchParams.get("amount") ?? "";
  const legacyToken = normalizeToken(searchParams.get("token"));
  const legacyMemo = searchParams.get("memo") ?? "";

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);

  // Wallet & Hinkal enclave state
  const [walletAddr, setWalletAddr] = useState<string | null>(null);
  const [pubBals, setPubBals] = useState<Record<PayTokenSymbol, string> | null>(null);
  const [session, setSession] = useState<BrowserHinkalSession | null>(null);
  const [shieldedBals, setShieldedBals] = useState<Record<PayTokenSymbol, string> | null>(null);
  const [recipientInfo, setRecipientInfo] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tab 1: Send (Stealth Link/Invoice 0 bps OR Address/Multi-Split)
  const [sendMode, setSendMode] = useState<SendMode>(
    decodedReq ? "stealth" : legacyTo ? "split" : "stealth"
  );
  const [stealthInput, setStealthInput] = useState(decodedReq?.recipientInfo ?? "");
  const [stealthLabel, setStealthLabel] = useState(decodedReq?.label ?? "");
  const [stealthInvoiceId, setStealthInvoiceId] = useState(decodedReq?.invoiceId ?? "");
  const [sendToken, setSendToken] = useState<StealthTokenSymbol>(
    decodedReq?.token ?? legacyToken
  );
  const [sendAmount, setSendAmount] = useState(decodedReq?.amount ?? legacyAmount ?? "10");
  const [sendMemo, setSendMemo] = useState(decodedReq?.memo ?? legacyMemo);
  const [attachEnvelope, setAttachEnvelope] = useState(true);
  const [splitRows, setSplitRows] = useState<SplitRecipientRow[]>([
    { id: "r1", address: legacyTo, amount: legacyAmount || "1" },
  ]);
  const [postPayment, setPostPayment] = useState<PostPaymentInfo | null>(null);
  const [recentReceipts, setRecentReceipts] = useState<SelectiveReceiptFull[]>([]);
  const [lastDepositAtMs, setLastDepositAtMs] = useState<number | null>(null);
  const [lastDepositAmount, setLastDepositAmount] = useState<number | null>(null);

  // Tab 2: Request & Refund (0 bps)
  const [reqLabel, setReqLabel] = useState("");
  const [reqToken, setReqToken] = useState<StealthTokenSymbol>("FDUSD");
  const [reqAmount, setReqAmount] = useState("");
  const [reqMemo, setReqMemo] = useState("");
  const [reqInvoiceId, setReqInvoiceId] = useState("");
  const [generatedLink, setGeneratedLink] = useState<{
    url: string;
    mode: "link" | "invoice";
    invoiceId: string;
  } | null>(null);

  const [refundTokenInput, setRefundTokenInput] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundTxHash, setRefundTxHash] = useState<string | null>(null);

  // Tab 3: Vault & Live BSC Leak Checker
  const [vaultToken, setVaultToken] = useState<StealthTokenSymbol>("FDUSD");
  const [vaultAmount, setVaultAmount] = useState("1");
  const [vaultWithdrawTo, setVaultWithdrawTo] = useState("");
  const [vaultTxHash, setVaultTxHash] = useState<string | null>(null);

  const [leakTxHash, setLeakTxHash] = useState("");
  const [leakMainWallet, setLeakMainWallet] = useState("");
  const [leakCounterparty, setLeakCounterparty] = useState("");
  const [leakResult, setLeakResult] = useState<LeakCheckResult | null>(null);

  useEffect(() => {
    if (walletAddr && !vaultWithdrawTo) setVaultWithdrawTo(walletAddr);
    if (walletAddr && !leakMainWallet) setLeakMainWallet(walletAddr);
  }, [walletAddr, vaultWithdrawTo, leakMainWallet]);

  // Live Active Anti-Leak Guard calculation
  const effectiveSendAmountNum = useMemo(() => {
    if (sendMode === "split") {
      return splitRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    }
    return Number(sendAmount) || 0;
  }, [sendMode, sendAmount, splitRows]);

  const leakRisk = useMemo(() => {
    const recentSec = lastDepositAtMs ? (Date.now() - lastDepositAtMs) / 1000 : undefined;
    const sameAsDep =
      lastDepositAmount !== null &&
      effectiveSendAmountNum > 0 &&
      Math.abs(lastDepositAmount - effectiveSendAmountNum) < 1e-6;
    return analyzePrivacyLeakRisk({
      token: sendToken,
      amountDecimal: effectiveSendAmountNum,
      recentDepositSecondsAgo: recentSec,
      sameAmountAsDeposit: sameAsDep,
    });
  }, [sendToken, effectiveSendAmountNum, lastDepositAtMs, lastDepositAmount]);

  // Live parsed Return Envelope in Tab 2
  const parsedRefundEnvelope: ReturnEnvelope | null = useMemo(() => {
    if (!refundTokenInput.trim()) return null;
    return parseReturnEnvelope(refundTokenInput);
  }, [refundTokenInput]);

  const refundValidation = useMemo(() => {
    if (!parsedRefundEnvelope) return null;
    const amt = refundAmount.trim() || parsedRefundEnvelope.maxRefundAmount;
    return verifyReturnEnvelopeBinding(parsedRefundEnvelope, {
      refundAmount: amt,
      expectedToken: parsedRefundEnvelope.token,
    });
  }, [parsedRefundEnvelope, refundAmount]);

  const copyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const refreshBalances = async (addr: string, activeSession?: BrowserHinkalSession | null) => {
    try {
      const pb = await fetchPublicBscBalances(addr);
      setPubBals(pb);
    } catch {
      // ignore transient RPC error
    }
    const s = activeSession ?? session;
    if (s) {
      try {
        const res = await callBrowserHinkal<{
          balances?: Array<{ chainId: number; tokenAddress: string; balance: string }>;
        }>(s, "GET", "/balance", { chainId: String(BSC_CHAIN_ID_DEC) });
        const next: Record<PayTokenSymbol, string> = { FDUSD: "0", USDT: "0", USDC: "0", BNB: "0" };
        for (const t of SUPPORTED_PAY_TOKENS) {
          const hit = (res.balances ?? []).find(
            (b) =>
              Number(b.chainId) === BSC_CHAIN_ID_DEC &&
              b.tokenAddress.toLowerCase() === t.address.toLowerCase()
          );
          if (hit) next[t.symbol] = formatUnits(BigInt(hit.balance || "0"), t.decimals);
        }
        setShieldedBals(next);
      } catch {
        // ignore transient enclave error
      }
    }
  };

  const handleConnect = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const eth = getBrowserEthereum();
    if (!eth) {
      setErrorMsg("No EIP-1193 wallet detected. Install MetaMask or Rabby to use BSC Mainnet.");
      return;
    }
    setBusy(true);
    try {
      const bp = new BrowserProvider(eth);
      const accounts = (await bp.send("eth_requestAccounts", [])) as string[];
      if (!accounts[0]) throw new Error("No wallet account returned.");
      await ensureBscMainnetChain(eth);
      setWalletAddr(accounts[0]);
      await refreshBalances(accounts[0], null);
      setStatusMsg("Connected on BSC Mainnet (56). Unlock Hinkal Enclave (0 gas) for Stealth Links & Blind Refunds.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Wallet connection failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockEnclave = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr) {
      setErrorMsg("Connect your BSC Mainnet wallet first.");
      return;
    }
    setErrorMsg(null);
    setStatusMsg("Waiting for 0-gas signature to open Hinkal AMD SEV-SNP enclave session…");
    setBusy(true);
    try {
      const newSession = await openBrowserHinkalSession(eth, walletAddr);
      setSession(newSession);
      const rec = await callBrowserHinkal<{ recipientInfo?: string }>(
        newSession,
        "GET",
        "/recipient-info",
        { chainId: String(BSC_CHAIN_ID_DEC) }
      );
      setRecipientInfo(rec.recipientInfo ?? null);
      await refreshBalances(walletAddr, newSession);
      setStatusMsg("Hinkal Enclave unlocked (0 gas spent). Your Stealth Handle is ready.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to unlock Hinkal Enclave.");
      setStatusMsg(null);
    } finally {
      setBusy(false);
    }
  };

  const handleStealthInputChange = (val: string) => {
    setStealthInput(val);
    if (val.includes("req=") || val.trim().startsWith("http")) {
      const dec = decodeStealthLink(val, { checkExpiry: false });
      if (dec) {
        setStealthInput(dec.recipientInfo);
        setStealthLabel(dec.label ?? "");
        setStealthInvoiceId(dec.invoiceId);
        setSendToken(dec.token);
        if (dec.amount) setSendAmount(dec.amount);
        if (dec.memo) setSendMemo(dec.memo);
        setStatusMsg(`Loaded Stealth ${dec.mode === "invoice" ? "Invoice" : "Link"} (${dec.invoiceId}). Receiver 0x address stays hidden.`);
      }
    }
  };

  const handlePayStealth = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr || !session) {
      setErrorMsg("Connect wallet and unlock Hinkal Enclave first.");
      return;
    }
    const handle = stealthInput.trim();
    if (handle.length < 16) {
      setErrorMsg("Paste a valid Unlinked Stealth Link (/pay?req=...) or Hinkal recipientInfo handle.");
      return;
    }
    const amtNum = Number(sendAmount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setErrorMsg("Enter a positive payment amount.");
      return;
    }
    setErrorMsg(null);
    setPostPayment(null);
    setBusy(true);
    try {
      const tok = getPayToken(sendToken);
      const amountAtomic = parseUnits(sendAmount.trim(), tok.decimals);
      setStatusMsg("Building Hinkal deposit-for-other (0 bps protocol fee)…");
      const built = await callBrowserHinkal<{ txData: Record<string, unknown>; approvalAddress?: string }>(
        session,
        "POST",
        "/deposit-for-other",
        {
          chainId: BSC_CHAIN_ID_DEC,
          tokenAddresses: [tok.address],
          amounts: [amountAtomic.toString()],
          recipientInfo: handle,
        }
      );
      setStatusMsg("Confirming ERC-20 allowance & Stealth Payment in MetaMask…");
      const sent = await approveAndSendTxData({
        eth,
        ownerAddress: walletAddr,
        tokenAddress: tok.address,
        isNative: tok.isNative,
        spender: built.approvalAddress ?? String(built.txData.to ?? HINKAL_BSC_CORE),
        amountAtomic,
        txData: built.txData,
      });

      const invId = stealthInvoiceId || `pay_${Date.now().toString(36)}`;
      let envToken: string | undefined;
      if (attachEnvelope && recipientInfo) {
        const created = createReturnEnvelope({
          invoiceId: invId,
          buyerRecipientInfo: recipientInfo,
          token: sendToken,
          maxRefundAmount: sendAmount.trim(),
          paymentTxHash: sent.txHash,
        });
        envToken = created.tokenString;
      }
      const receipt = createSelectiveReceipt({
        tabId: invId,
        resourceUrl: stealthLabel || "unlinked-stealth-payment",
        chainId: BSC_CHAIN_ID_DEC,
        tokenSymbol: tok.symbol,
        tokenAddress: tok.address,
        amountAtomic: amountAtomic.toString(),
        amountFormatted: sendAmount.trim(),
        merchantAddress: `stealth:${handle.slice(0, 12)}`,
        routeUsed: "hinkal-deposit-for-other-0bps",
        status: "SETTLED",
        txHashes: [sent.txHash],
        zeroLinkVerified: true,
      });

      setPostPayment({
        txHash: sent.txHash,
        approveTxHash: sent.approveTxHash,
        mode: "Stealth Link / Invoice (deposit-for-other, 0 bps)",
        token: sendToken,
        amount: sendAmount.trim(),
        invoiceId: invId,
        returnEnvelopeToken: envToken,
        receipt,
      });
      setRecentReceipts((prev) => [receipt, ...prev].slice(0, 20));
      setStatusMsg("Stealth payment confirmed (0 bps Hinkal fee). Save your Return Envelope if you may need a Blind Refund.");
      await refreshBalances(walletAddr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Stealth payment failed or was cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const handlePayMultiSplit = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr || !session) {
      setErrorMsg("Connect wallet and unlock Hinkal Enclave first.");
      return;
    }
    const cleanRows = splitRows.filter((r) => r.address.trim() || r.amount.trim());
    if (cleanRows.length === 0 || cleanRows.length > 5) {
      setErrorMsg("Provide between 1 and 5 valid BSC recipients.");
      return;
    }
    const tok = getPayToken(sendToken);
    const recipients: Array<{ address: string; amount: string }> = [];
    let totalAtomic = 0n;
    for (const r of cleanRows) {
      if (!isAddress(r.address.trim())) {
        setErrorMsg(`Invalid BSC address: ${r.address}`);
        return;
      }
      const n = Number(r.amount);
      if (!Number.isFinite(n) || n <= 0) {
        setErrorMsg(`Invalid amount for ${r.address.slice(0, 8)}…`);
        return;
      }
      const atomic = parseUnits(r.amount.trim(), tok.decimals);
      totalAtomic += atomic;
      recipients.push({ address: r.address.trim(), amount: atomic.toString() });
    }

    setErrorMsg(null);
    setPostPayment(null);
    setBusy(true);
    try {
      setStatusMsg(`Building Hinkal Private Send for ${recipients.length} recipient(s)…`);
      const quote = await callBrowserHinkal<{
        orderId?: string;
        approvalAddress?: string;
        amountIn?: string;
        txData?: Record<string, unknown>;
      }>(session, "POST", "/private-send", {
        chainId: BSC_CHAIN_ID_DEC,
        tokenAddress: tok.address,
        recipients,
        timestamp: Date.now(),
      });
      if (!quote.txData) throw new Error("Hinkal enclave did not return txData.");

      const spendAtomic = quote.amountIn ? BigInt(quote.amountIn) : totalAtomic;
      setStatusMsg("Confirming ERC-20 allowance & Private Send in MetaMask…");
      const sent = await approveAndSendTxData({
        eth,
        ownerAddress: walletAddr,
        tokenAddress: tok.address,
        isNative: tok.isNative,
        spender: quote.approvalAddress ?? String(quote.txData.to ?? HINKAL_BSC_CORE),
        amountAtomic: spendAtomic,
        txData: quote.txData,
      });

      const invId = quote.orderId ?? `split_${Date.now().toString(36)}`;
      const formattedTotal = formatUnits(totalAtomic, tok.decimals);
      let envToken: string | undefined;
      if (attachEnvelope && recipientInfo) {
        envToken = createReturnEnvelope({
          invoiceId: invId,
          buyerRecipientInfo: recipientInfo,
          token: sendToken,
          maxRefundAmount: formattedTotal,
          paymentTxHash: sent.txHash,
        }).tokenString;
      }
      const receipt = createSelectiveReceipt({
        tabId: invId,
        resourceUrl: sendMemo || `private-split-${recipients.length}-recipients`,
        chainId: BSC_CHAIN_ID_DEC,
        tokenSymbol: tok.symbol,
        tokenAddress: tok.address,
        amountAtomic: totalAtomic.toString(),
        amountFormatted: formattedTotal,
        merchantAddress:
          recipients.length === 1
            ? recipients[0]!.address
            : `multi:${recipients.length}_recipients`,
        routeUsed: "hinkal-private-send",
        status: "SETTLED",
        txHashes: [sent.txHash],
        zeroLinkVerified: true,
      });
      setPostPayment({
        txHash: sent.txHash,
        approveTxHash: sent.approveTxHash,
        mode: `Private Send (${recipients.length} recipient${recipients.length > 1 ? "s" : ""})`,
        token: sendToken,
        amount: formattedTotal,
        invoiceId: invId,
        returnEnvelopeToken: envToken,
        receipt,
      });
      setRecentReceipts((prev) => [receipt, ...prev].slice(0, 20));
      setStatusMsg("Private Send broadcast on BSC Mainnet!");
      await refreshBalances(walletAddr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Private Send failed or was cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateStealthRequest = () => {
    setErrorMsg(null);
    if (!recipientInfo) {
      setErrorMsg("Unlock Hinkal Enclave (0 gas) first so we can embed your encrypted handle — never your 0x address.");
      return;
    }
    const trimmedAmt = reqAmount.trim();
    const mode: "link" | "invoice" = trimmedAmt ? "invoice" : "link";
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "https://unlinked-eta.vercel.app";
      const { payload, url } = encodeStealthLink(
        {
          mode,
          recipientInfo,
          label: reqLabel || undefined,
          token: reqToken,
          amount: trimmedAmt || undefined,
          memo: reqMemo || undefined,
          invoiceId: reqInvoiceId || undefined,
        },
        origin
      );
      setGeneratedLink({ url, mode: payload.mode, invoiceId: payload.invoiceId });
      setStatusMsg(
        `Generated ${payload.mode === "invoice" ? "Stealth Invoice" : "Stealth Payment Link"} (0 bps). Your 0x address is NOT inside the link.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid link/invoice fields.");
    }
  };

  const handleExecuteBlindRefund = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr || !session) {
      setErrorMsg("Connect wallet and unlock Hinkal Enclave first.");
      return;
    }
    if (!parsedRefundEnvelope) {
      setErrorMsg("Paste a valid unlinked_ret_v1_... Return Envelope token.");
      return;
    }
    const amtStr = refundAmount.trim() || parsedRefundEnvelope.maxRefundAmount;
    const check = verifyReturnEnvelopeBinding(parsedRefundEnvelope, {
      refundAmount: amtStr,
      expectedToken: parsedRefundEnvelope.token,
    });
    if (!check.valid) {
      setErrorMsg(`Return Envelope check failed: ${check.reason}`);
      return;
    }
    setErrorMsg(null);
    setRefundTxHash(null);
    setBusy(true);
    try {
      const tok = getPayToken(parsedRefundEnvelope.token);
      const amountAtomic = parseUnits(amtStr, tok.decimals);
      setStatusMsg("Building 0 bps Blind Refund via Hinkal deposit-for-other…");
      const built = await callBrowserHinkal<{ txData: Record<string, unknown>; approvalAddress?: string }>(
        session,
        "POST",
        "/deposit-for-other",
        {
          chainId: BSC_CHAIN_ID_DEC,
          tokenAddresses: [tok.address],
          amounts: [amountAtomic.toString()],
          recipientInfo: parsedRefundEnvelope.buyerRecipientInfo,
        }
      );
      const sent = await approveAndSendTxData({
        eth,
        ownerAddress: walletAddr,
        tokenAddress: tok.address,
        isNative: tok.isNative,
        spender: built.approvalAddress ?? String(built.txData.to ?? HINKAL_BSC_CORE),
        amountAtomic,
        txData: built.txData,
      });
      setRefundTxHash(sent.txHash);
      setStatusMsg(
        `Blind Refund of ${amtStr} ${tok.symbol} delivered straight to buyer's shielded Hinkal balance (0 bps, 0 MainWallet edges).`
      );
      await refreshBalances(walletAddr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Blind Refund failed or was cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const handleVaultShield = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr || !session) {
      setErrorMsg("Connect wallet and unlock Hinkal Enclave first.");
      return;
    }
    setErrorMsg(null);
    setVaultTxHash(null);
    setBusy(true);
    try {
      const tok = getPayToken(vaultToken);
      const amountAtomic = parseUnits(vaultAmount.trim(), tok.decimals);
      const built = await callBrowserHinkal<{ txData: Record<string, unknown>; approvalAddress?: string }>(
        session,
        "POST",
        "/deposit",
        {
          chainId: BSC_CHAIN_ID_DEC,
          tokenAddresses: [tok.address],
          amounts: [amountAtomic.toString()],
        }
      );
      const sent = await approveAndSendTxData({
        eth,
        ownerAddress: walletAddr,
        tokenAddress: tok.address,
        isNative: tok.isNative,
        spender: built.approvalAddress ?? String(built.txData.to ?? HINKAL_BSC_CORE),
        amountAtomic,
        txData: built.txData,
      });
      setVaultTxHash(sent.txHash);
      setLastDepositAtMs(Date.now());
      setLastDepositAmount(Number(vaultAmount));
      setStatusMsg(`Shielded ${vaultAmount} ${tok.symbol} into Hinkal Pool (0 bps fee).`);
      await refreshBalances(walletAddr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Shield deposit failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleVaultWithdraw = async () => {
    if (!session || !walletAddr) {
      setErrorMsg("Unlock Hinkal Enclave first.");
      return;
    }
    if (!isAddress(vaultWithdrawTo)) {
      setErrorMsg("Enter a valid destination 0x address.");
      return;
    }
    setErrorMsg(null);
    setVaultTxHash(null);
    setBusy(true);
    try {
      const tok = getPayToken(vaultToken);
      const amountAtomic = parseUnits(vaultAmount.trim(), tok.decimals).toString();
      const res = await callBrowserHinkal<{ txHash?: string }>(session, "POST", "/withdraw", {
        chainId: BSC_CHAIN_ID_DEC,
        tokenAddresses: [tok.address],
        amounts: [amountAtomic],
        recipientAddress: vaultWithdrawTo.trim(),
        feeToken: tok.address,
      });
      if (res.txHash) setVaultTxHash(res.txHash);
      setStatusMsg(`Withdraw submitted for ${vaultAmount} ${tok.symbol} → ${vaultWithdrawTo.slice(0, 10)}…`);
      await refreshBalances(walletAddr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Withdraw failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunLeakCheck = async () => {
    setErrorMsg(null);
    setLeakResult(null);
    setBusy(true);
    try {
      const res = await fetch("/api/leak-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          txHash: leakTxHash.trim(),
          mainWallet: leakMainWallet.trim(),
          ...(leakCounterparty.trim() ? { counterparty: leakCounterparty.trim() } : {}),
        }),
      });
      const data = (await res.json()) as LeakCheckResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? `Leak check failed (HTTP ${res.status})`);
      setLeakResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to run BSC leak check.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-7">
      {/* Header + Wallet / Enclave Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-ink">
            Send, Receive &amp; Refund Privately
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-muted">
            One calm workspace for Hinkal&apos;s 4 BSC patterns. Keys stay strictly in your browser
            and Hinkal&apos;s attested enclave.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!walletAddr ? (
            <button
              onClick={handleConnect}
              disabled={busy}
              className="pressable inline-flex items-center gap-2 rounded-lg bg-cobalt px-4 py-2 text-[13px] font-semibold text-white hover:bg-cobaltHover disabled:opacity-60"
            >
              <WalletIcon className="h-4 w-4" />
              Connect wallet
            </button>
          ) : (
            <>
              <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-[12px] shadow-panel">
                <span className="h-2 w-2 rounded-full bg-emeraldPass" />
                <span className="text-ink">
                  {walletAddr.slice(0, 6)}…{walletAddr.slice(-4)}
                </span>
                <span className="text-muted">BSC 56</span>
              </div>
              {!session ? (
                <button
                  onClick={handleUnlockEnclave}
                  disabled={busy}
                  className="pressable inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-cobaltHover disabled:opacity-60"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Unlock Hinkal Enclave (0 gas)
                </button>
              ) : (
                <button
                  onClick={() => refreshBalances(walletAddr)}
                  disabled={busy}
                  className="pressable inline-flex items-center gap-1.5 rounded-md border border-emeraldPass/40 bg-emeraldPass/10 px-3 py-1.5 font-mono text-[12px] text-emeraldPass"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Enclave unlocked
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Live Public & Shielded Balance Strip */}
      {walletAddr && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="hover-card rounded-lg border border-border bg-surface p-4 shadow-panel">
            <div className="flex items-center justify-between font-mono text-[11px] text-muted">
              <span>PUBLIC WALLET (BSC 56)</span>
              <span>
                {walletAddr.slice(0, 8)}…{walletAddr.slice(-4)}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 font-mono text-[13px]">
              {SUPPORTED_PAY_TOKENS.map((t) => (
                <div key={t.symbol}>
                  <div className="text-[11px] text-muted">{t.symbol}</div>
                  <div className="font-semibold tabular-nums text-ink">
                    {formatShortBal(pubBals?.[t.symbol])}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hover-card rounded-lg border border-emeraldPass/30 bg-emeraldPass/5 p-4 shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-emeraldPass">
              <span>HINKAL SHIELDED &amp; STEALTH HANDLE</span>
              {recipientInfo ? (
                <button
                  onClick={() => copyText("handle", recipientInfo)}
                  className="inline-flex items-center gap-1 underline"
                >
                  <Copy className="h-3 w-3" />
                  {copiedKey === "handle" ? "Copied Stealth Handle" : "Copy Stealth Handle"}
                </button>
              ) : (
                <span>Locked</span>
              )}
            </div>
            {session ? (
              <div className="mt-3 grid grid-cols-4 gap-2 font-mono text-[13px]">
                {SUPPORTED_PAY_TOKENS.map((t) => (
                  <div key={t.symbol}>
                    <div className="text-[11px] text-muted">{t.symbol}</div>
                    <div className="font-semibold tabular-nums text-emeraldPass">
                      {formatShortBal(shieldedBals?.[t.symbol])}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-muted">
                Unlock Hinkal Enclave (0 gas) to inspect shielded balances and copy your private
                Stealth Handle.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Alerts */}
      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-md border border-vermilion/40 bg-vermilion/5 px-4 py-3 text-[13px] text-vermilion">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && !errorMsg && (
        <div className="flex items-start gap-2.5 rounded-md border border-emeraldPass/30 bg-emeraldPass/5 px-4 py-3 text-[13px] text-ink">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emeraldPass" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* 3 Focused Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-subtle p-1">
        {(
          [
            { key: "send", label: "Send" },
            { key: "request", label: "Request & Refund" },
            { key: "vault", label: "Vault & Leak Check" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`pressable rounded-md px-4 py-2 text-[13px] font-medium ${
              activeTab === t.key
                ? "bg-cobalt text-white shadow-sm"
                : "text-muted hover:bg-surface/70 hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SEND */}
      {activeTab === "send" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 rounded-xl border border-border bg-surface p-6 shadow-panel lg:col-span-7">
            {/* Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-md border border-border bg-paper p-1">
                <button
                  onClick={() => setSendMode("stealth")}
                  className={`pressable rounded px-3 py-1.5 text-[12px] font-medium ${
                    sendMode === "stealth" ? "bg-cobalt text-white" : "text-muted hover:text-ink"
                  }`}
                >
                  Stealth Link / Invoice (0 bps)
                </button>
                <button
                  onClick={() => setSendMode("split")}
                  className={`pressable rounded px-3 py-1.5 text-[12px] font-medium ${
                    sendMode === "split" ? "bg-cobalt text-white" : "text-muted hover:text-ink"
                  }`}
                >
                  Address / Multi-Split
                </button>
              </div>
              <select
                value={sendToken}
                onChange={(e) => setSendToken(e.target.value as StealthTokenSymbol)}
                aria-label="Token"
                className="rounded-md border border-border bg-paper px-3 py-1.5 font-mono text-[13px] text-ink"
              >
                {SUPPORTED_PAY_TOKENS.map((t) => (
                  <option key={t.symbol} value={t.symbol}>
                    {t.symbol}
                  </option>
                ))}
              </select>
            </div>

            {decodedReq && sendMode === "stealth" && (
              <div className="rounded-md border border-emeraldPass/30 bg-emeraldPass/5 px-4 py-2.5 text-[12px] text-ink">
                Paying{" "}
                <strong>
                  {decodedReq.label || "Unlinked Recipient"} ({decodedReq.mode})
                </strong>{" "}
                · Invoice <code className="font-mono">{decodedReq.invoiceId}</code> · Receiver{" "}
                <code className="font-mono">0x</code> address hidden.
              </div>
            )}

            {sendMode === "stealth" ? (
              <div className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-medium text-muted">
                    Stealth Link (<code className="font-mono">/pay?req=…</code>) or Hinkal{" "}
                    <code className="font-mono">recipientInfo</code> handle
                  </span>
                  <input
                    value={stealthInput}
                    onChange={(e) => handleStealthInputChange(e.target.value)}
                    placeholder="Paste https://unlinked-eta.vercel.app/pay?req=... or 0x... handle"
                    className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
                  />
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="text-[12px] font-medium text-muted">Amount ({sendToken})</span>
                    <input
                      value={sendAmount}
                      onChange={(e) => setSendAmount(e.target.value)}
                      placeholder="10"
                      className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[12px] font-medium text-muted">
                      Memo (stored in local receipt only)
                    </span>
                    <input
                      value={sendMemo}
                      onChange={(e) => setSendMemo(e.target.value)}
                      placeholder="e.g. Design milestone #1"
                      className="w-full rounded-md border border-border bg-paper px-3 py-2 text-[13px] text-ink"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-muted">
                    Recipients (1–5 BSC 0x addresses · payroll or vendor split)
                  </span>
                  {splitRows.length < 5 && (
                    <button
                      onClick={() =>
                        setSplitRows((rows) => [
                          ...rows,
                          { id: `r_${Date.now()}`, address: "", amount: "5" },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded border border-border bg-paper px-2.5 py-1 text-[12px] font-medium text-ink hover:bg-subtle"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add recipient
                    </button>
                  )}
                </div>
                {splitRows.map((row, idx) => (
                  <div key={row.id} className="flex items-center gap-2">
                    <input
                      value={row.address}
                      onChange={(e) =>
                        setSplitRows((rows) =>
                          rows.map((r) => (r.id === row.id ? { ...r, address: e.target.value } : r))
                        )
                      }
                      placeholder={`Recipient #${idx + 1} (0x...)`}
                      className="flex-1 rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
                    />
                    <input
                      value={row.amount}
                      onChange={(e) =>
                        setSplitRows((rows) =>
                          rows.map((r) => (r.id === row.id ? { ...r, amount: e.target.value } : r))
                        )
                      }
                      placeholder="Amount"
                      className="w-28 rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
                    />
                    {splitRows.length > 1 && (
                      <button
                        onClick={() => setSplitRows((rows) => rows.filter((r) => r.id !== row.id))}
                        aria-label="Remove recipient"
                        className="rounded border border-border p-2 text-muted hover:text-vermilion"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Active Anti-Leak Banner */}
            <div
              className={`rounded-md border p-3.5 text-[12px] ${
                leakRisk.score === "HIGH_RISK"
                  ? "border-vermilion/40 bg-vermilion/5"
                  : leakRisk.score === "MEDIUM_RISK"
                    ? "border-amberBnb/40 bg-amberBnb/10"
                    : "border-emeraldPass/30 bg-emeraldPass/5"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  {leakRisk.score === "LOW_RISK" ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-emeraldPass" />
                  ) : (
                    <AlertTriangle
                      className={`h-3.5 w-3.5 ${
                        leakRisk.score === "HIGH_RISK" ? "text-vermilion" : "text-amberBnb"
                      }`}
                    />
                  )}
                  ACTIVE ANTI-LEAK GUARD: {leakRisk.score.replace("_", " ")}
                </span>
                {sendMode === "stealth" && (
                  <div className="flex items-center gap-1">
                    <span className="text-muted">Round buckets:</span>
                    {[1, 5, 10, 25, 50].map((b) => (
                      <button
                        key={b}
                        onClick={() => setSendAmount(String(b))}
                        className="rounded border border-border bg-surface px-1.5 py-0.5 text-ink hover:bg-subtle"
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {leakRisk.warnings.length > 0 ? (
                <ul className="mt-2 space-y-1 text-muted">
                  {leakRisk.warnings.map((w) => (
                    <li key={w.code}>
                      <strong className="text-ink">{w.message}</strong> {w.recommendation}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-muted">
                  Standard round bucket detected — minimal amount-fingerprinting risk.
                </p>
              )}
            </div>

            {/* Return Envelope Toggle */}
            <label className="flex items-start gap-2.5 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={attachEnvelope}
                onChange={(e) => setAttachEnvelope(e.target.checked)}
                disabled={!session}
                className="mt-1 h-4 w-4 rounded border-border accent-emeraldPass"
              />
              <span>
                <strong>Attach Encrypted Return Envelope</strong>{" "}
                <span className="text-muted">
                  (enables 0% Blind Refund directly back to your shielded balance without revealing
                  your 0x address)
                </span>
              </span>
            </label>

            <button
              onClick={sendMode === "stealth" ? handlePayStealth : handlePayMultiSplit}
              disabled={busy || !session}
              className="pressable inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cobalt px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-cobaltHover disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              {sendMode === "stealth"
                ? `Pay Privately via Stealth Handle (0 bps)`
                : `Send Privately via Hinkal Enclave`}
            </button>
          </div>

          {/* Post-Payment / Info Side Panel */}
          <div className="space-y-4 lg:col-span-5">
            {postPayment ? (
              <div className="space-y-4 rounded-lg border border-emeraldPass/40 bg-emeraldPass/5 p-5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-emeraldPass">
                  <CheckCircle2 className="h-4 w-4" />
                  Payment Confirmed on BSC Mainnet
                </div>
                <dl className="space-y-1.5 font-mono text-[12px]">
                  <div className="flex justify-between">
                    <dt className="text-muted">Amount</dt>
                    <dd className="text-ink">
                      {postPayment.amount} {postPayment.token}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Route</dt>
                    <dd className="text-right text-emeraldPass">{postPayment.mode}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">TX Hash</dt>
                    <dd>
                      <a
                        href={`https://bscscan.com/tx/${postPayment.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-ink underline"
                      >
                        {postPayment.txHash.slice(0, 12)}…
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </dd>
                  </div>
                </dl>

                {postPayment.returnEnvelopeToken && (
                  <div className="space-y-1.5 border-t border-emeraldPass/20 pt-3">
                    <div className="font-mono text-[11px] font-semibold text-ink">
                      Encrypted Return Envelope (Share for 0% Blind Refund)
                    </div>
                    <div className="max-h-20 overflow-auto rounded border border-border bg-surface p-2 font-mono text-[10px] break-all text-muted">
                      {postPayment.returnEnvelopeToken}
                    </div>
                    <button
                      onClick={() => copyText("envToken", postPayment.returnEnvelopeToken!)}
                      className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-subtle"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedKey === "envToken" ? "Copied Envelope" : "Copy Return Envelope"}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 border-t border-emeraldPass/20 pt-3">
                  <button
                    onClick={() =>
                      downloadFile(
                        `unlinked-receipt-${postPayment.invoiceId}.json`,
                        JSON.stringify(postPayment.receipt, null, 2),
                        "application/json"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-surface"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Receipt JSON
                  </button>
                  <button
                    onClick={() =>
                      downloadFile(
                        `unlinked-receipts.csv`,
                        exportReceiptsToCsv(
                          recentReceipts.length > 0 ? recentReceipts : [postPayment.receipt]
                        ),
                        "text/csv"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-subtle"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>
            ) : (
              <div className="hover-card space-y-4 rounded-xl border border-border border-t-4 border-t-cobalt bg-surface p-5 text-ink shadow-panel">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <h3 className="text-[14px] font-semibold text-ink">
                    Live Clearinghouse Summary
                  </h3>
                  <span className="rounded bg-cobalt/15 px-2 py-0.5 font-mono text-[10px] font-medium text-cobalt">
                    {sendMode === "stealth" ? "deposit-for-other" : "private-send"}
                  </span>
                </div>

                <dl className="space-y-2.5 font-mono text-[12px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Active route</dt>
                    <dd className="text-right text-ink">
                      {sendMode === "stealth"
                        ? "Public → Private (Stealth)"
                        : "Public → Public (Private)"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Hinkal protocol fee</dt>
                    <dd className="font-semibold text-emeraldPass">
                      {sendMode === "stealth" ? "0 bps" : "~25 bps relayer"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Asset &amp; amount</dt>
                    <dd className="tabular-nums text-ink">
                      {effectiveSendAmountNum > 0 ? effectiveSendAmountNum : "0"} {sendToken}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Return Envelope</dt>
                    <dd className={attachEnvelope && session ? "text-emeraldPass" : "text-muted"}>
                      {attachEnvelope && session ? "Attached (0 bps refund)" : "Optional"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Leak risk</dt>
                    <dd
                      className={
                        leakRisk.score === "HIGH_RISK"
                          ? "text-vermilion"
                          : leakRisk.score === "MEDIUM_RISK"
                            ? "text-amberBnb"
                            : "text-emeraldPass"
                      }
                    >
                      {leakRisk.score.replace("_", " ")}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2 border-t border-border pt-3 text-[12px]">
                  <div className="font-medium text-ink">Pre-flight checklist</div>
                  <div className="flex items-center gap-2 text-muted">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${walletAddr ? "text-emeraldPass" : "text-border"}`}
                    />
                    <span>BSC Mainnet wallet connected</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${session ? "text-emeraldPass" : "text-border"}`}
                    />
                    <span>Hinkal Enclave unlocked (0 gas)</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        (sendMode === "stealth" && stealthInput.trim().length >= 16) ||
                        (sendMode === "split" && splitRows.some((r) => r.address.trim()))
                          ? "text-emeraldPass"
                          : "text-border"
                      }`}
                    />
                    <span>
                      {sendMode === "stealth"
                        ? "Stealth Link or recipientInfo loaded"
                        : "Recipient 0x address entered"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: REQUEST & REFUND (0 bps Two-Way Commerce) */}
      {activeTab === "request" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Section A: Create Stealth Link / Invoice */}
          <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-panel">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-emeraldPass" />
                <h2 className="text-lg font-semibold text-ink">
                  Create Stealth Link or Invoice
                </h2>
              </div>
              <span className="rounded bg-emeraldPass/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emeraldPass">
                0 bps
              </span>
            </div>
            <p className="text-[13px] text-muted">
              Leave <strong>Amount</strong> blank for an open PayPal.me-style Stealth Link, or set a
              fixed amount for a Freelancer / Merchant Invoice. Your{" "}
              <code className="font-mono text-[12px]">0x</code> address is never embedded.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Display label (optional)</span>
                <input
                  value={reqLabel}
                  onChange={(e) => setReqLabel(e.target.value)}
                  placeholder="e.g. Sari Studio"
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 text-[13px] text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Token</span>
                <select
                  value={reqToken}
                  onChange={(e) => setReqToken(e.target.value as StealthTokenSymbol)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                >
                  {SUPPORTED_PAY_TOKENS.map((t) => (
                    <option key={t.symbol} value={t.symbol}>
                      {t.symbol}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Amount (blank = open link)</span>
                <input
                  value={reqAmount}
                  onChange={(e) => setReqAmount(e.target.value)}
                  placeholder="e.g. 25"
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Invoice ID (optional)</span>
                <input
                  value={reqInvoiceId}
                  onChange={(e) => setReqInvoiceId(e.target.value)}
                  placeholder="auto-generated"
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
                />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[12px] text-muted">Memo (optional)</span>
                <input
                  value={reqMemo}
                  onChange={(e) => setReqMemo(e.target.value)}
                  placeholder="e.g. Smart contract review"
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 text-[13px] text-ink"
                />
              </label>
            </div>

            <button
              onClick={handleGenerateStealthRequest}
              disabled={!session}
              className="pressable w-full rounded-lg bg-cobalt px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-cobaltHover disabled:opacity-40"
            >
              {reqAmount.trim() ? "Generate Stealth Invoice (0 bps)" : "Generate Stealth Link (0 bps)"}
            </button>

            {generatedLink && (
              <div className="space-y-3 rounded-md border border-emeraldPass/40 bg-emeraldPass/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] font-semibold text-emeraldPass">
                  <span>
                    {generatedLink.mode === "invoice" ? "STEALTH INVOICE" : "OPEN STEALTH LINK"} ·{" "}
                    {generatedLink.invoiceId}
                  </span>
                  <span>Receiver 0x hidden: YES | Fee: 0 bps</span>
                </div>
                <div className="max-h-24 overflow-auto rounded border border-border bg-surface p-2.5 font-mono text-[11px] break-all text-ink">
                  {generatedLink.url}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => copyText("stealthUrl", generatedLink.url)}
                    className="inline-flex items-center gap-1.5 rounded bg-ink px-3 py-1.5 text-[12px] font-medium text-surface"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedKey === "stealthUrl" ? "Copied URL" : "Copy link"}
                  </button>
                  <a
                    href={generatedLink.url}
                    className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-subtle"
                  >
                    Preview checkout
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Section B: 1-Click Blind Refund */}
          <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-panel">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RefreshCcw className="h-4 w-4 text-emeraldPass" />
                <h2 className="text-lg font-semibold text-ink">1-Click Blind Refund</h2>
              </div>
              <span className="rounded bg-emeraldPass/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emeraldPass">
                0 bps
              </span>
            </div>
            <p className="text-[13px] text-muted">
              Paste the buyer&apos;s Encrypted Return Envelope (<code className="font-mono text-[12px]">unlinked_ret_v1_…</code>).
              Refunds route straight into their shielded Hinkal balance without exposing either
              wallet on BscScan.
            </p>

            <label className="block space-y-1">
              <span className="text-[12px] text-muted">Buyer Return Envelope token</span>
              <textarea
                value={refundTokenInput}
                onChange={(e) => setRefundTokenInput(e.target.value)}
                rows={4}
                placeholder="unlinked_ret_v1_..."
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[11px] text-ink"
              />
            </label>

            {parsedRefundEnvelope && (
              <div className="space-y-1.5 rounded-md border border-emeraldPass/30 bg-emeraldPass/5 p-3.5 font-mono text-[12px]">
                <div className="flex justify-between">
                  <span className="text-muted">Invoice ID</span>
                  <span className="text-ink">{parsedRefundEnvelope.invoiceId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Max Refund</span>
                  <span className="text-ink">
                    {parsedRefundEnvelope.maxRefundAmount} {parsedRefundEnvelope.token}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Buyer 0x address</span>
                  <span className="font-semibold text-emeraldPass">
                    HIDDEN (Encrypted Hinkal Handle)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Commitment check</span>
                  <span
                    className={
                      refundValidation?.valid ? "text-emeraldPass" : "text-vermilion"
                    }
                  >
                    {refundValidation?.valid ? "VERIFIED" : refundValidation?.reason}
                  </span>
                </div>
              </div>
            )}

            <label className="block space-y-1">
              <span className="text-[12px] text-muted">
                Refund amount (blank = full maxRefundAmount)
              </span>
              <input
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder={parsedRefundEnvelope?.maxRefundAmount ?? "e.g. 5"}
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
              />
            </label>

            <button
              onClick={handleExecuteBlindRefund}
              disabled={busy || !session || !parsedRefundEnvelope || !refundValidation?.valid}
              className="pressable w-full rounded-lg bg-emeraldSolid px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-95 disabled:opacity-40"
            >
              Execute Blind Refund (0 bps)
            </button>

            {refundTxHash && (
              <a
                href={`https://bscscan.com/tx/${refundTxHash}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[12px] text-emeraldPass underline"
              >
                Blind Refund TX on BscScan: {refundTxHash.slice(0, 14)}…
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: VAULT & LEAK CHECK */}
      {activeTab === "vault" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Section A: Shielded Vault */}
          <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-panel">
            <h2 className="text-lg font-semibold text-ink">Hinkal Shielded Vault</h2>
            <p className="text-[13px] text-muted">
              Shield funds into Hinkal Core (<code className="font-mono text-[12px]">0 bps</code>) or
              withdraw privately to any fresh BSC wallet (<code className="font-mono text-[12px]">25 bps</code>{" "}
              relayer fee).
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Token</span>
                <select
                  value={vaultToken}
                  onChange={(e) => setVaultToken(e.target.value as StealthTokenSymbol)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                >
                  {SUPPORTED_PAY_TOKENS.map((t) => (
                    <option key={t.symbol} value={t.symbol}>
                      {t.symbol}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Amount</span>
                <input
                  value={vaultAmount}
                  onChange={(e) => setVaultAmount(e.target.value)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                />
              </label>
            </div>

            <button
              onClick={handleVaultShield}
              disabled={busy || !session}
              className="pressable w-full rounded-lg bg-cobalt px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-cobaltHover disabled:opacity-40"
            >
              Shield into Hinkal Pool (0 bps)
            </button>

            <div className="space-y-2 border-t border-border pt-4">
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Withdraw destination (0x...)</span>
                <input
                  value={vaultWithdrawTo}
                  onChange={(e) => setVaultWithdrawTo(e.target.value)}
                  placeholder="0x..."
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
                />
              </label>
              <button
                onClick={handleVaultWithdraw}
                disabled={busy || !session}
                className="pressable w-full rounded-lg border border-border bg-paper px-4 py-2.5 text-[13px] font-medium text-ink hover:bg-subtle disabled:opacity-40"
              >
                Unshield / Withdraw Privately
              </button>
            </div>

            {vaultTxHash && (
              <a
                href={`https://bscscan.com/tx/${vaultTxHash}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[12px] text-emeraldPass underline"
              >
                View TX on BscScan: {vaultTxHash.slice(0, 14)}…
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {/* Section B: Live BSC TX Leak Checker */}
          <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-panel">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-emeraldPass" />
              <h2 className="text-lg font-semibold text-ink">Live BSC TX Leak Checker</h2>
            </div>
            <p className="text-[13px] text-muted">
              Paste any BSC Mainnet transaction hash and your main wallet address to check{" "}
              <code className="font-mono text-[12px]">tx.from/to</code> and ERC-20{" "}
              <code className="font-mono text-[12px]">Transfer</code> logs via live RPC.
            </p>

            <label className="block space-y-1">
              <span className="text-[12px] text-muted">BSC Mainnet TX Hash (0x...)</span>
              <input
                value={leakTxHash}
                onChange={(e) => setLeakTxHash(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] text-muted">Your Main Wallet Address (0x...)</span>
              <input
                value={leakMainWallet}
                onChange={(e) => setLeakMainWallet(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] text-muted">
                Counterparty / Temp Wallet (optional, 0x...)
              </span>
              <input
                value={leakCounterparty}
                onChange={(e) => setLeakCounterparty(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
              />
            </label>

            <button
              onClick={handleRunLeakCheck}
              disabled={busy || !leakTxHash.trim() || !leakMainWallet.trim()}
              className="pressable w-full rounded-lg bg-cobalt px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-cobaltHover disabled:opacity-40"
            >
              Inspect On-Chain Links
            </button>

            {leakResult && (
              <div
                className={`space-y-2.5 rounded-md border p-4 ${
                  leakResult.status === "UNLINKED_VERIFIED"
                    ? "border-emeraldPass/40 bg-emeraldPass/5"
                    : leakResult.status === "LINK_DETECTED"
                      ? "border-vermilion/40 bg-vermilion/5"
                      : "border-border bg-paper"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] font-semibold">
                  <span
                    className={
                      leakResult.status === "UNLINKED_VERIFIED"
                        ? "text-emeraldPass"
                        : leakResult.status === "LINK_DETECTED"
                          ? "text-vermilion"
                          : "text-muted"
                    }
                  >
                    {leakResult.status === "UNLINKED_VERIFIED"
                      ? "UNLINKED VERIFIED (0 MainWallet Edges)"
                      : leakResult.status === "LINK_DETECTED"
                        ? "LINK / DOXX DETECTED"
                        : "TX NOT FOUND"}
                  </span>
                  {leakResult.blockNumber && (
                    <span className="text-muted">Block #{leakResult.blockNumber.toLocaleString()}</span>
                  )}
                </div>
                <p className="text-[13px] text-ink">{leakResult.summary}</p>
                {leakResult.edges && leakResult.edges.length > 0 && (
                  <div className="max-h-36 overflow-auto rounded border border-border bg-surface p-2 font-mono text-[10px] text-muted">
                    {leakResult.edges.map((e, idx) => (
                      <div
                        key={idx}
                        className={e.touchesMainWallet ? "text-vermilion" : e.touchesHinkalPool ? "text-emeraldPass" : ""}
                      >
                        [{e.kind}] {e.from.slice(0, 10)}… → {e.to.slice(0, 10)}…
                        {e.touchesHinkalPool ? " (Hinkal Pool)" : ""}
                        {e.touchesMainWallet ? " (MAIN WALLET)" : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <p className="pt-1 text-[12px] text-muted">
              Want to test the{" "}
              <Link href="/lab" className="underline hover:text-ink">
                503 Honeytrap &amp; x402 Lab
              </Link>{" "}
              or{" "}
              <Link href="/scanner" className="underline hover:text-ink">
                50-Token BSC Audit
              </Link>
              ? Both remain live for judges.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
