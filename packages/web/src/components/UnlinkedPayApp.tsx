"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BrowserProvider, formatUnits, isAddress, parseUnits } from "ethers";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Wallet as WalletIcon,
} from "lucide-react";
import {
  BSC_CHAIN_ID_DEC,
  HINKAL_BSC_CORE,
  SUPPORTED_PAY_TOKENS,
  approveAndSendTxData,
  callBrowserHinkal,
  encodeBase64JsonBrowser,
  ensureBscMainnetChain,
  fetchPublicBscBalances,
  formatShortBal,
  getBrowserEthereum,
  getPayToken,
  openBrowserHinkalSession,
  randomBytes32HexBrowser,
  type BrowserHinkalSession,
  type PayTokenSymbol,
} from "@/lib/browser-hinkal";

type TabKey = "send" | "x402" | "vault";

interface PrivateSendQuote {
  orderId?: string;
  approvalAddress?: string;
  amountIn?: string;
  amountOut?: string;
  fee?: string;
  txData?: Record<string, unknown>;
}

interface X402OfferLite {
  scheme: string;
  network: string;
  asset: string;
  payTo: string;
  amount?: string;
  maxAmountRequired?: string;
  maxTimeoutSeconds?: number;
  extra?: { name?: string; version?: string };
}

interface ReceiptSummary {
  orderId?: string;
  token: string;
  amount: string;
  recipient: string;
  txHash: string;
  approveTxHash?: string;
  chainId: number;
  privacyMode: string;
  timestamp: string;
}

export function UnlinkedPayApp() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabKey) || "send";
  const initialTo = searchParams.get("to") ?? "";
  const initialAmount = searchParams.get("amount") ?? "0.50";
  const initialToken = getPayToken(searchParams.get("token") ?? "FDUSD").symbol;
  const initialMemo = searchParams.get("memo") ?? "";

  const [activeTab, setActiveTab] = useState<TabKey>(
    initialTab === "x402" || initialTab === "vault" ? initialTab : "send"
  );

  // Wallet & Hinkal session
  const [walletAddr, setWalletAddr] = useState<string | null>(null);
  const [pubBals, setPubBals] = useState<Record<PayTokenSymbol, string> | null>(null);
  const [session, setSession] = useState<BrowserHinkalSession | null>(null);
  const [shieldedBals, setShieldedBals] = useState<Record<PayTokenSymbol, string> | null>(null);
  const [recipientInfo, setRecipientInfo] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Tab 1: Private Send
  const [sendToken, setSendToken] = useState<PayTokenSymbol>(initialToken);
  const [sendTo, setSendTo] = useState(initialTo);
  const [sendAmount, setSendAmount] = useState(initialAmount);
  const [sendMemo, setSendMemo] = useState(initialMemo);
  const [quote, setQuote] = useState<PrivateSendQuote | null>(null);
  const [receipt, setReceipt] = useState<ReceiptSummary | null>(null);

  // Tab 2: x402 Checkout
  const [x402Endpoint, setX402Endpoint] = useState("/api/x402/demo-feed");
  const [x402Mode, setX402Mode] = useState<"normal" | "honeytrap-503" | "broken-usdt-offer">("normal");
  const [probedOffers, setProbedOffers] = useState<{ status: number; accepts: X402OfferLite[] } | null>(null);
  const [x402Result, setX402Result] = useState<{ status: number; body: unknown; verdict: string } | null>(null);

  // Tab 3: Shielded Vault & Merchant Payment Link
  const [vaultToken, setVaultToken] = useState<PayTokenSymbol>("FDUSD");
  const [vaultAmount, setVaultAmount] = useState("1.00");
  const [vaultWithdrawTo, setVaultWithdrawTo] = useState("");
  const [vaultOtherRecipientInfo, setVaultOtherRecipientInfo] = useState("");
  const [vaultTxHash, setVaultTxHash] = useState<string | null>(null);

  const [linkTo, setLinkTo] = useState(initialTo || "0xB02Cf8e12cEbCDbE5741881057C577783389b904");
  const [linkAmount, setLinkAmount] = useState("0.50");
  const [linkToken, setLinkToken] = useState<PayTokenSymbol>("FDUSD");
  const [linkMemo, setLinkMemo] = useState("Private API invoice");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (walletAddr && !vaultWithdrawTo) setVaultWithdrawTo(walletAddr);
  }, [walletAddr, vaultWithdrawTo]);

  const copyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const refreshBalances = async (addr: string, activeSession?: BrowserHinkalSession | null) => {
    try {
      const pb = await fetchPublicBscBalances(addr);
      setPubBals(pb);
    } catch {
      // keep existing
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
        // keep existing
      }
    }
  };

  const handleConnect = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const eth = getBrowserEthereum();
    if (!eth) {
      setErrorMsg("No EIP-1193 wallet found. Install MetaMask or Rabby to make live BSC Mainnet payments.");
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
      setStatusMsg("Wallet connected on BSC Mainnet (56). Unlock Hinkal Enclave to send privately.");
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
    setStatusMsg("Waiting for 0-gas personal_sign to open Hinkal AMD SEV enclave session…");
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
      setStatusMsg("Hinkal Enclave unlocked (0 gas spent). Ready for private payments.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to open Hinkal session.");
      setStatusMsg(null);
    } finally {
      setBusy(false);
    }
  };

  const handleGetPrivateQuote = async () => {
    if (!session) {
      setErrorMsg("Unlock Hinkal Enclave first (0 gas).");
      return;
    }
    if (!isAddress(sendTo)) {
      setErrorMsg("Enter a valid BSC recipient address (0x...).");
      return;
    }
    const amtNum = Number(sendAmount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setErrorMsg("Enter a positive payment amount.");
      return;
    }
    setErrorMsg(null);
    setReceipt(null);
    setQuote(null);
    setBusy(true);
    try {
      const tok = getPayToken(sendToken);
      const amountAtomic = parseUnits(sendAmount.trim(), tok.decimals).toString();
      const res = await callBrowserHinkal<PrivateSendQuote>(session, "POST", "/private-send", {
        chainId: BSC_CHAIN_ID_DEC,
        tokenAddress: tok.address,
        recipients: [{ address: sendTo.trim(), amount: amountAtomic }],
        timestamp: Date.now(),
      });
      setQuote(res);
      setStatusMsg(`Private Send quote ready (Order ${res.orderId?.slice(0, 8) ?? "ok"}…).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to fetch private-send quote.");
    } finally {
      setBusy(false);
    }
  };

  const handleExecutePrivateSend = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr || !quote?.txData) {
      setErrorMsg("Generate a live quote first.");
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const tok = getPayToken(sendToken);
      const amountAtomic = quote.amountIn
        ? BigInt(quote.amountIn)
        : parseUnits(sendAmount.trim(), tok.decimals);
      setStatusMsg("Confirming ERC-20 allowance & Hinkal Core Private Send in MetaMask…");
      const sent = await approveAndSendTxData({
        eth,
        ownerAddress: walletAddr,
        tokenAddress: tok.address,
        isNative: tok.isNative,
        spender: quote.approvalAddress ?? String(quote.txData.to ?? HINKAL_BSC_CORE),
        amountAtomic,
        txData: quote.txData,
      });
      setReceipt({
        orderId: quote.orderId,
        token: tok.symbol,
        amount: sendAmount,
        recipient: sendTo.trim(),
        txHash: sent.txHash,
        approveTxHash: sent.approveTxHash,
        chainId: BSC_CHAIN_ID_DEC,
        privacyMode: "Hinkal Private Send (Enclave Unlinked)",
        timestamp: new Date().toISOString(),
      });
      setQuote(null);
      setStatusMsg("Private payment broadcast on BSC Mainnet!");
      await refreshBalances(walletAddr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Transaction cancelled or failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleProbeX402 = async () => {
    setErrorMsg(null);
    setX402Result(null);
    setProbedOffers(null);
    setBusy(true);
    try {
      const url = `${x402Endpoint}${x402Endpoint.includes("?") ? "&" : "?"}mode=${x402Mode}`;
      const r = await fetch(url);
      const data = (await r.json()) as { accepts?: X402OfferLite[] };
      setProbedOffers({ status: r.status, accepts: data.accepts ?? [] });
      setStatusMsg(`Probed ${url} → HTTP ${r.status}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to probe x402 endpoint.");
    } finally {
      setBusy(false);
    }
  };

  const handlePayX402 = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr) {
      setErrorMsg("Connect your BSC Mainnet wallet first.");
      return;
    }
    const fdusdOffer = probedOffers?.accepts.find(
      (o) =>
        o.scheme === "exact" &&
        o.asset.toLowerCase() === SUPPORTED_PAY_TOKENS[0].address.toLowerCase()
    );
    if (!fdusdOffer) {
      setErrorMsg(
        "Pre-Flight Guard BLOCKED: This API does not offer a safe EIP-3009 FDUSD exact payment. Zero wei signed or unshielded."
      );
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await ensureBscMainnetChain(eth);
      const amt = fdusdOffer.amount ?? fdusdOffer.maxAmountRequired ?? "50000000000000000";
      const nowSec = Math.floor(Date.now() / 1000);
      const authorization = {
        from: walletAddr,
        to: fdusdOffer.payTo,
        value: amt,
        validAfter: "0",
        validBefore: String(nowSec + (fdusdOffer.maxTimeoutSeconds ?? 300)),
        nonce: randomBytes32HexBrowser(),
      };
      const typedData = {
        types: {
          EIP712Domain: [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
          ],
          TransferWithAuthorization: [
            { name: "from", type: "address" },
            { name: "to", type: "address" },
            { name: "value", type: "uint256" },
            { name: "validAfter", type: "uint256" },
            { name: "validBefore", type: "uint256" },
            { name: "nonce", type: "bytes32" },
          ],
        },
        primaryType: "TransferWithAuthorization",
        domain: {
          name: fdusdOffer.extra?.name ?? "First Digital USD",
          version: fdusdOffer.extra?.version ?? "1",
          chainId: BSC_CHAIN_ID_DEC,
          verifyingContract: fdusdOffer.asset,
        },
        message: authorization,
      };
      const signature = (await eth.request({
        method: "eth_signTypedData_v4",
        params: [walletAddr, JSON.stringify(typedData)],
      })) as string;
      const header = encodeBase64JsonBrowser({
        x402Version: 2,
        accepted: fdusdOffer,
        payload: { authorization, signature },
      });
      const url = `${x402Endpoint}${x402Endpoint.includes("?") ? "&" : "?"}mode=${x402Mode}`;
      const res = await fetch(url, { headers: { "PAYMENT-SIGNATURE": header } });
      const body = await res.json().catch(() => ({}));
      setX402Result({
        status: res.status,
        body,
        verdict:
          res.status === 200
            ? "UNLOCKED_200"
            : res.status === 503
              ? "HONEYTRAP_503_INTERCEPTED"
              : `HTTP_${res.status}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "x402 signing failed.");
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
      setErrorMsg("Enter a valid withdraw destination address.");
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

  const handleDepositForOther = async () => {
    const eth = getBrowserEthereum();
    if (!eth || !walletAddr || !session) {
      setErrorMsg("Connect wallet and unlock Hinkal Enclave first.");
      return;
    }
    if (!vaultOtherRecipientInfo.trim()) {
      setErrorMsg("Paste the recipient's Hinkal recipientInfo handle.");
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
        "/deposit-for-other",
        {
          chainId: BSC_CHAIN_ID_DEC,
          tokenAddresses: [tok.address],
          amounts: [amountAtomic.toString()],
          recipientInfo: vaultOtherRecipientInfo.trim(),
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
      setStatusMsg(`Zero-doxx re-shielded ${vaultAmount} ${tok.symbol} via deposit-for-other (0 bps).`);
      await refreshBalances(walletAddr);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "deposit-for-other failed.");
    } finally {
      setBusy(false);
    }
  };

  const originUrl = typeof window !== "undefined" ? window.location.origin : "https://unlinked-eta.vercel.app";
  const generatedPayUrl = `${originUrl}/pay?to=${encodeURIComponent(linkTo)}&amount=${encodeURIComponent(linkAmount)}&token=${encodeURIComponent(linkToken)}${linkMemo ? `&memo=${encodeURIComponent(linkMemo)}` : ""}`;
  const activeSendTokenMeta = getPayToken(sendToken);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="font-mono text-[12px] text-emeraldPass">
            UNLINKED PAY · BSC MAINNET (CHAIN 56) · NON-CUSTODIAL
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
            Private Payments &amp; x402 Checkout
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-muted">
            Send real <code className="font-mono text-[13px] text-ink">FDUSD</code>,{" "}
            <code className="font-mono text-[13px] text-ink">USDT</code>,{" "}
            <code className="font-mono text-[13px] text-ink">USDC</code>, or{" "}
            <code className="font-mono text-[13px] text-ink">BNB</code> privately via Hinkal&apos;s
            AMD SEV enclave — zero keys ever leave your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!walletAddr ? (
            <button
              onClick={handleConnect}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-surface disabled:opacity-60"
            >
              <WalletIcon className="h-4 w-4" />
              Connect wallet
            </button>
          ) : (
            <>
              <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-[12px]">
                <span className="h-2 w-2 rounded-full bg-emeraldPass" />
                <span className="text-ink">{walletAddr.slice(0, 6)}…{walletAddr.slice(-4)}</span>
                <span className="text-muted">BSC 56</span>
              </div>
              {!session ? (
                <button
                  onClick={handleUnlockEnclave}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emeraldPass px-3.5 py-2 text-[13px] font-medium text-white disabled:opacity-60"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Unlock Enclave (0 gas)
                </button>
              ) : (
                <button
                  onClick={() => refreshBalances(walletAddr)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-[12px] text-emeraldPass hover:bg-subtle"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Enclave active
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Live Balances Strip */}
      {walletAddr && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center justify-between font-mono text-[11px] text-muted">
              <span>PUBLIC WALLET BALANCE (BSC 56)</span>
              <span>{walletAddr.slice(0, 8)}…</span>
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

          <div className="rounded-lg border border-emeraldPass/30 bg-emeraldPass/5 p-4">
            <div className="flex items-center justify-between font-mono text-[11px] text-emeraldPass">
              <span>HINKAL SHIELDED BALANCE</span>
              {recipientInfo ? (
                <button
                  onClick={() => copyText("recInfo", recipientInfo)}
                  className="inline-flex items-center gap-1 underline"
                >
                  <Copy className="h-3 w-3" />
                  {copiedKey === "recInfo" ? "Copied handle" : "Copy recipientInfo"}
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
                Click <strong>Unlock Enclave (0 gas)</strong> to view shielded balances &amp; your private receiving handle.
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-border pb-2">
        {(
          [
            { key: "send", label: "Private Send" },
            { key: "x402", label: "Pay x402 API" },
            { key: "vault", label: "Shielded Vault & Payment Link" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`rounded-md px-4 py-2 text-[13px] font-medium transition-colors ${
              activeTab === t.key ? "bg-ink text-surface" : "text-muted hover:bg-subtle hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PRIVATE SEND */}
      {activeTab === "send" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-lg border border-border bg-surface p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">Send privately to any BSC address</h2>
              <Link
                href="/scanner"
                className="font-mono text-[11px] text-muted underline decoration-border hover:text-ink"
              >
                50-token audit →
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-muted">Token</span>
                <select
                  value={sendToken}
                  onChange={(e) => {
                    setSendToken(e.target.value as PayTokenSymbol);
                    setQuote(null);
                  }}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                >
                  {SUPPORTED_PAY_TOKENS.map((t) => (
                    <option key={t.symbol} value={t.symbol}>
                      {t.symbol} — {t.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-muted">Amount ({sendToken})</span>
                <input
                  value={sendAmount}
                  onChange={(e) => {
                    setSendAmount(e.target.value);
                    setQuote(null);
                  }}
                  placeholder="0.50"
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {["0.25", "0.50", "1.00", "5.00"].map((preset) => (
                <button
                  key={preset}
                  onClick={() => {
                    setSendAmount(preset);
                    setQuote(null);
                  }}
                  className="rounded border border-border bg-paper px-2.5 py-1 font-mono text-[12px] text-muted hover:text-ink"
                >
                  {preset} {sendToken}
                </button>
              ))}
              <span
                className={`ml-auto rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                  activeSendTokenMeta.eip3009
                    ? "bg-emeraldPass/10 text-emeraldPass"
                    : "bg-amberBnb/15 text-amberBnb"
                }`}
              >
                {activeSendTokenMeta.eip3009
                  ? "FDUSD · EIP-3009 Native"
                  : `${activeSendTokenMeta.symbol} · Auto-routed via Hinkal Private Send`}
              </span>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-muted">Recipient address (0x...)</span>
              <input
                value={sendTo}
                onChange={(e) => {
                  setSendTo(e.target.value);
                  setQuote(null);
                }}
                placeholder="0x..."
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-muted">Private memo (stored in local receipt only)</span>
              <input
                value={sendMemo}
                onChange={(e) => setSendMemo(e.target.value)}
                placeholder="e.g. API invoice #42"
                className="w-full rounded-md border border-border bg-paper px-3 py-2 text-[13px] text-ink"
              />
            </label>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={handleGetPrivateQuote}
                disabled={busy || !session}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-paper px-4 py-2.5 text-[13px] font-medium text-ink hover:bg-subtle disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 text-emeraldPass" />
                Get live private quote
              </button>
              <button
                onClick={handleExecutePrivateSend}
                disabled={busy || !quote?.txData}
                className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2.5 text-[13px] font-medium text-surface disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                Approve &amp; Pay Privately
              </button>
            </div>
          </div>

          {/* Quote / Receipt Side Panel */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-lg border border-border bg-surface p-5">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wide text-muted">
                Live Route &amp; Privacy Proof
              </h3>
              {quote ? (
                <dl className="mt-4 space-y-2.5 font-mono text-[12px]">
                  <div className="flex justify-between">
                    <dt className="text-muted">Order ID</dt>
                    <dd className="text-ink">{quote.orderId?.slice(0, 14)}…</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Amount In</dt>
                    <dd className="text-ink">
                      {quote.amountIn ? formatUnits(BigInt(quote.amountIn), 18) : sendAmount} {sendToken}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Recipient Receives</dt>
                    <dd className="font-semibold text-emeraldPass">
                      {quote.amountOut ? formatUnits(BigInt(quote.amountOut), 18) : "—"} {sendToken}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Hinkal Enclave Fee</dt>
                    <dd className="text-ink">
                      {quote.fee ? formatUnits(BigInt(quote.fee), 18) : "—"} {sendToken}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2.5">
                    <dt className="text-muted">Sender → Recipient Link</dt>
                    <dd className="font-semibold text-emeraldPass">NONE (Unlinked)</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-[13px] leading-relaxed text-muted">
                  You deposit to Hinkal Core (<code className="font-mono text-[12px]">0x7cb6…Cfa4</code>).
                  The AMD SEV enclave then pays the recipient privately — BscScan shows no direct link between your wallet and the recipient.
                </p>
              )}
            </div>

            {receipt && (
              <div className="rounded-lg border border-emeraldPass/40 bg-emeraldPass/5 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-emeraldPass">Payment Sent Privately</span>
                  <button
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(blob);
                      a.download = `unlinked-receipt-${receipt.orderId ?? "tx"}.json`;
                      a.click();
                    }}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-ink underline"
                  >
                    <Download className="h-3 w-3" />
                    Receipt JSON
                  </button>
                </div>
                <a
                  href={`https://bscscan.com/tx/${receipt.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-mono text-[12px] text-ink underline"
                >
                  BscScan: {receipt.txHash.slice(0, 14)}…
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: X402 CHECKOUT */}
      {activeTab === "x402" && (
        <div className="space-y-5 rounded-lg border border-border bg-surface p-6">
          <div>
            <h2 className="text-lg font-semibold text-ink">Pay any x402 API (Pre-Flight EIP-3009 Guard)</h2>
            <p className="mt-1 text-[14px] text-muted">
              Probe an HTTP 402 paywall, automatically block unsafe non-EIP-3009 offers (like broken USDT), and sign off-chain FDUSD EIP-712 with 0 gas.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-[12px] font-medium text-muted">x402 Endpoint URL</span>
              <input
                value={x402Endpoint}
                onChange={(e) => setX402Endpoint(e.target.value)}
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-muted">Server Mode</span>
              <select
                value={x402Mode}
                onChange={(e) => setX402Mode(e.target.value as typeof x402Mode)}
                className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
              >
                <option value="normal">Normal (HTTP 200 live feed)</option>
                <option value="honeytrap-503">503 Honeytrap test</option>
                <option value="broken-usdt-offer">Broken USDT offer (Guard test)</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleProbeX402}
              disabled={busy}
              className="rounded-md border border-border bg-paper px-4 py-2 text-[13px] font-medium text-ink hover:bg-subtle"
            >
              1. Probe &amp; Pre-Flight Guard
            </button>
            <button
              onClick={handlePayX402}
              disabled={busy || !probedOffers}
              className="rounded-md bg-emeraldPass px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40"
            >
              2. Sign EIP-712 &amp; Unlock API (0 gas)
            </button>
          </div>

          {probedOffers && (
            <div className="space-y-2 rounded-md border border-border bg-paper p-4 font-mono text-[12px]">
              <div className="font-semibold text-ink">HTTP {probedOffers.status} Offers Found:</div>
              {probedOffers.accepts.map((o, idx) => {
                const isFdusd =
                  o.asset.toLowerCase() === SUPPORTED_PAY_TOKENS[0].address.toLowerCase();
                return (
                  <div key={idx} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                    <span className="text-ink">
                      {o.scheme} · {o.network} · {isFdusd ? "FDUSD" : o.asset.slice(0, 10) + "…"} ·{" "}
                      {formatUnits(BigInt(o.amount ?? o.maxAmountRequired ?? "0"), 18)}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        isFdusd || o.scheme === "unlinked-tab"
                          ? "bg-emeraldPass/10 text-emeraldPass"
                          : "bg-vermilion/10 text-vermilion"
                      }`}
                    >
                      {isFdusd
                        ? "SAFE EIP-3009"
                        : o.scheme === "unlinked-tab"
                          ? "SHIELDED TAB"
                          : "BLOCKED (NO EIP-3009)"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {x402Result && (
            <div className="space-y-2">
              <div
                className={`inline-block rounded px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  x402Result.status === 200
                    ? "bg-emeraldPass/10 text-emeraldPass"
                    : "bg-vermilion/10 text-vermilion"
                }`}
              >
                {x402Result.verdict}
              </div>
              <pre className="max-h-64 overflow-auto rounded-md border border-border bg-[#111214] p-4 font-mono text-[12px] text-[#E7E5DE]">
                {JSON.stringify(x402Result.body, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SHIELDED VAULT & PAYMENT LINK */}
      {activeTab === "vault" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-lg border border-border bg-surface p-6">
            <h2 className="text-lg font-semibold text-ink">Hinkal Shielded Vault (Direct Mainnet)</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Token</span>
                <select
                  value={vaultToken}
                  onChange={(e) => setVaultToken(e.target.value as PayTokenSymbol)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                >
                  {SUPPORTED_PAY_TOKENS.map((t) => (
                    <option key={t.symbol} value={t.symbol}>{t.symbol}</option>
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
              className="w-full rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-surface disabled:opacity-40"
            >
              Shield into Hinkal Pool (0 bps)
            </button>

            <div className="space-y-2 border-t border-border pt-4">
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Unshield / Withdraw to address</span>
                <input
                  value={vaultWithdrawTo}
                  onChange={(e) => setVaultWithdrawTo(e.target.value)}
                  placeholder="0x..."
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                />
              </label>
              <button
                onClick={handleVaultWithdraw}
                disabled={busy || !session}
                className="w-full rounded-md border border-border bg-paper px-4 py-2 text-[13px] font-medium text-ink hover:bg-subtle disabled:opacity-40"
              >
                Unshield / Withdraw Privately
              </button>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Zero-Doxx Re-Shield (recipientInfo handle)</span>
                <input
                  value={vaultOtherRecipientInfo}
                  onChange={(e) => setVaultOtherRecipientInfo(e.target.value)}
                  placeholder="0x... (Hinkal recipientInfo)"
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
                />
              </label>
              <button
                onClick={handleDepositForOther}
                disabled={busy || !session}
                className="w-full rounded-md bg-emeraldPass px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40"
              >
                Re-Shield via deposit-for-other (0 bps)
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

          <div className="space-y-4 rounded-lg border border-border bg-surface p-6">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-emeraldPass" />
              <h2 className="text-lg font-semibold text-ink">Shareable Private Payment Link</h2>
            </div>
            <p className="text-[13px] text-muted">
              Generate a pre-filled invoice link for any buyer or agent to settle privately through Unlinked Pay.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[12px] text-muted">Merchant payTo (0x...)</span>
                <input
                  value={linkTo}
                  onChange={(e) => setLinkTo(e.target.value)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[12px] text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Amount</span>
                <input
                  value={linkAmount}
                  onChange={(e) => setLinkAmount(e.target.value)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] text-muted">Token</span>
                <select
                  value={linkToken}
                  onChange={(e) => setLinkToken(e.target.value as PayTokenSymbol)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                >
                  {SUPPORTED_PAY_TOKENS.map((t) => (
                    <option key={t.symbol} value={t.symbol}>{t.symbol}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[12px] text-muted">Memo</span>
                <input
                  value={linkMemo}
                  onChange={(e) => setLinkMemo(e.target.value)}
                  className="w-full rounded-md border border-border bg-paper px-3 py-2 text-[13px] text-ink"
                />
              </label>
            </div>

            <div className="rounded-md border border-border bg-paper p-3 font-mono text-[11px] break-all text-ink">
              {generatedPayUrl}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => copyText("payLink", generatedPayUrl)}
                className="inline-flex items-center gap-1.5 rounded-md bg-ink px-4 py-2 text-[13px] font-medium text-surface"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedKey === "payLink" ? "Copied link" : "Copy payment link"}
              </button>
              <a
                href={generatedPayUrl}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-paper px-4 py-2 text-[13px] font-medium text-ink hover:bg-subtle"
              >
                Open checkout
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
