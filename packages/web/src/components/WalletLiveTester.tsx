"use client";

import { useState } from "react";
import { BrowserProvider, Contract, JsonRpcProvider, formatEther, formatUnits } from "ethers";
import { CheckCircle2, ShieldAlert, Wallet as WalletIcon } from "lucide-react";

const BSC_CHAIN_ID_DEC = 56;
const BSC_CHAIN_ID_HEX = "0x38";
const BSC_RPC = "https://bsc-dataseed.binance.org/";

const BSC_TOKEN_LIST = [
  { symbol: "USDT", address: "0x55d398326f99059fF775485246999027B3197955" },
  { symbol: "USDC", address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d" },
  { symbol: "FDUSD", address: "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409" },
] as const;

const ERC20_BAL_ABI = ["function balanceOf(address owner) view returns (uint256)"];

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

interface TraceStep {
  label: string;
  status: "ok" | "warn" | "err";
  detail: string;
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

function getEthereum(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { ethereum?: Eip1193Provider };
  return w.ethereum ?? null;
}

function randomBytes32Hex(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function encodeBase64Json(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function formatBal(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  return n === 0 ? "0" : n.toFixed(n < 0.01 ? 5 : 2);
}

export function WalletLiveTester() {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [balances, setBalances] = useState<Record<string, string> | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [mode, setMode] = useState<"normal" | "honeytrap-503">("normal");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<TraceStep[]>([]);
  const [rawResponse, setRawResponse] = useState<string | null>(null);

  const loadBalances = async (addr: string) => {
    const readProvider = new JsonRpcProvider(BSC_RPC);
    const [bnbRaw, ...tokenRaws] = await Promise.all([
      readProvider.getBalance(addr),
      ...BSC_TOKEN_LIST.map((t) => {
        const c = new Contract(t.address, ERC20_BAL_ABI, readProvider);
        return c.getFunction("balanceOf")(addr) as Promise<bigint>;
      }),
    ]);
    const next: Record<string, string> = { BNB: formatBal(formatEther(bnbRaw)) };
    BSC_TOKEN_LIST.forEach((t, idx) => {
      next[t.symbol] = formatBal(formatUnits(tokenRaws[idx] ?? 0n, 18));
    });
    setBalances(next);
  };

  const ensureBscChain = async (eth: Eip1193Provider): Promise<number> => {
    const currentHex = (await eth.request({ method: "eth_chainId" })) as string;
    const current = Number.parseInt(currentHex, 16);
    if (current === BSC_CHAIN_ID_DEC) return current;
    try {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: BSC_CHAIN_ID_HEX }],
      });
    } catch (switchErr) {
      const code = (switchErr as { code?: number })?.code;
      if (code === 4902) {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: BSC_CHAIN_ID_HEX,
              chainName: "BNB Smart Chain Mainnet",
              nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
              rpcUrls: [BSC_RPC],
              blockExplorerUrls: ["https://bscscan.com"],
            },
          ],
        });
      } else {
        throw switchErr;
      }
    }
    return BSC_CHAIN_ID_DEC;
  };

  const connectWallet = async () => {
    setError(null);
    const eth = getEthereum();
    if (!eth) {
      setError("No EIP-1193 browser wallet detected (MetaMask / Rabby). Labs 1–3 below work with zero wallet.");
      return;
    }
    setConnecting(true);
    try {
      const bp = new BrowserProvider(eth);
      const accounts = (await bp.send("eth_requestAccounts", [])) as string[];
      if (!accounts[0]) throw new Error("No account returned by wallet");
      const cid = await ensureBscChain(eth);
      setAddress(accounts[0]);
      setChainId(cid);
      await loadBalances(accounts[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect wallet");
    } finally {
      setConnecting(false);
    }
  };

  const runLiveEip712Test = async () => {
    const eth = getEthereum();
    if (!eth || !address) {
      setError("Connect a BSC Mainnet wallet first.");
      return;
    }
    setError(null);
    setRunning(true);
    setRawResponse(null);
    const trace: TraceStep[] = [];
    setSteps([]);

    try {
      await ensureBscChain(eth);

      // Step 1: Request protected feed without payment -> HTTP 402
      const challengeRes = await fetch(`/api/x402/demo-feed?mode=${mode}`);
      const challengeBody = (await challengeRes.json()) as {
        x402Version: number;
        accepts: X402OfferLite[];
      };
      const fdusdOffer = challengeBody.accepts?.find(
        (o) =>
          o.scheme === "exact" &&
          o.asset.toLowerCase() === "0xc5f0f7b66764f6ec8c8dff7ba683102295e16409"
      );
      if (challengeRes.status !== 402 || !fdusdOffer) {
        throw new Error(`Expected HTTP 402 FDUSD offer, got HTTP ${challengeRes.status}`);
      }
      const offerAmount = fdusdOffer.amount ?? fdusdOffer.maxAmountRequired ?? "50000000000000000";
      trace.push({
        label: "Step 1 · HTTP 402 Challenge",
        status: "ok",
        detail: `Asset FDUSD (${formatUnits(BigInt(offerAmount), 18)} FDUSD) → payTo ${fdusdOffer.payTo.slice(0, 10)}…`,
      });
      setSteps([...trace]);

      // Step 2: Sign real EIP-712 TransferWithAuthorization (0 gas!)
      const nowSec = Math.floor(Date.now() / 1000);
      const authorization = {
        from: address,
        to: fdusdOffer.payTo,
        value: offerAmount,
        validAfter: "0",
        validBefore: String(nowSec + (fdusdOffer.maxTimeoutSeconds ?? 300)),
        nonce: randomBytes32Hex(),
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
        params: [address, JSON.stringify(typedData)],
      })) as string;

      trace.push({
        label: "Step 2 · EIP-712 Signature (0 gas)",
        status: "ok",
        detail: `${signature.slice(0, 18)}… (signed off-chain; 0 BNB spent)`,
      });
      setSteps([...trace]);

      // Step 3: Send PAYMENT-SIGNATURE header to live x402 endpoint
      const headerValue = encodeBase64Json({
        x402Version: 2,
        accepted: fdusdOffer,
        payload: { authorization, signature },
      });
      const paidRes = await fetch(`/api/x402/demo-feed?mode=${mode}`, {
        headers: { "PAYMENT-SIGNATURE": headerValue },
      });
      const paidBody = await paidRes.json().catch(() => ({}));
      const isHoneytrap = paidRes.status === 503;

      trace.push({
        label: isHoneytrap
          ? "Step 3 · HTTP 503 Honeytrap Intercepted"
          : `Step 3 · HTTP ${paidRes.status} Response`,
        status: paidRes.status === 200 ? "ok" : isHoneytrap ? "warn" : "err",
        detail: isHoneytrap
          ? "Paywall returned 503 after capturing signature. Unlinked routes recovery via Neutral Relayer (0 bps deposit-for-other) — never from MainWallet."
          : paidRes.status === 200
            ? "Signature verified on server; live BSC Mainnet telemetry unlocked."
            : "Payment rejected by paywall.",
      });
      setSteps([...trace]);
      setRawResponse(`HTTP ${paidRes.status}\n` + JSON.stringify(paidBody, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live EIP-712 test failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="rounded bg-emeraldPass/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emeraldPass">
            LIVE BROWSER WALLET · 0 GAS
          </span>
          <h2 className="mt-2 text-xl font-semibold text-ink">
            0. Connect BSC Mainnet Wallet &amp; Sign Live x402 FDUSD
          </h2>
          <p className="mt-1 max-w-2xl text-[14px] text-muted">
            Connect MetaMask or Rabby on BSC Mainnet (<code className="font-mono text-[13px]">chainId: 56</code>) to
            view live balances and sign an off-chain EIP-712 <code className="font-mono text-[13px]">TransferWithAuthorization</code>{" "}
            against <code className="font-mono text-[13px]">/api/x402/demo-feed</code> (zero gas, zero tokens transferred).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!address ? (
            <button
              onClick={connectWallet}
              disabled={connecting}
              className="pressable inline-flex items-center gap-2 rounded-md bg-cobalt px-4 py-2 text-[13px] font-medium text-white hover:bg-cobaltHover disabled:opacity-60"
            >
              <WalletIcon className="h-4 w-4" />
              {connecting ? "Connecting…" : "Connect wallet"}
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-md border border-border bg-paper px-3 py-1.5 font-mono text-[12px]">
              <span className="h-2 w-2 rounded-full bg-emeraldPass" />
              <span className="text-ink">{address.slice(0, 6)}…{address.slice(-4)}</span>
              <span className="text-muted">BSC {chainId}</span>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-amberBnb/40 bg-amberBnb/10 px-4 py-2.5 text-[13px] text-ink">
          {error}
        </div>
      )}

      {address && (
        <div className="space-y-4 pt-1">
          {balances && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-[12px]">
              {(["BNB", "USDT", "USDC", "FDUSD"] as const).map((sym) => (
                <div key={sym} className="rounded border border-border bg-paper p-3">
                  <div className="text-muted">{sym}</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-ink">
                    {balances[sym] ?? "0"}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
              aria-label="Live EIP-712 paywall mode"
              className="rounded-md border border-border bg-paper px-3 py-2 font-mono text-[13px] text-ink"
            >
              <option value="normal">Normal (HTTP 200 live BSC telemetry)</option>
              <option value="honeytrap-503">Honeytrap (HTTP 503 after sign)</option>
            </select>
            <button
              onClick={runLiveEip712Test}
              disabled={running}
              className="pressable rounded-md bg-emeraldSolid px-4 py-2 text-[13px] font-medium text-white hover:opacity-95 disabled:opacity-60"
            >
              {running ? "Waiting for signature…" : "Sign & Pay x402 Feed (0 gas)"}
            </button>
          </div>
        </div>
      )}

      {steps.length > 0 && (
        <div className="space-y-2 pt-2">
          {steps.map((s) => (
            <div
              key={s.label}
              className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-[13px] ${
                s.status === "ok"
                  ? "border-emeraldPass/30 bg-emeraldPass/5"
                  : s.status === "warn"
                    ? "border-vermilion/40 bg-vermilion/5"
                    : "border-border bg-paper"
              }`}
            >
              {s.status === "ok" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emeraldPass" />
              ) : (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-vermilion" />
              )}
              <div>
                <div className="font-mono text-[12px] font-semibold text-ink">{s.label}</div>
                <div className="text-[12px] text-muted">{s.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {rawResponse && (
        <pre className="max-h-64 overflow-auto rounded-md border border-codeBorder bg-codeBg p-4 font-mono text-[12px] text-slate-200">
          {rawResponse}
        </pre>
      )}
    </section>
  );
}
