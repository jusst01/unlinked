import { NextResponse } from "next/server";
import { Wallet, parseUnits } from "ethers";
import {
  BSC_MAINNET_CHAIN_ID,
  BSC_TOKENS,
  buildTransferWithAuthorization,
  createBscProvider,
  resolveEip3009Domain,
  signTransferWithAuthorization,
  simulateTransferWithAuthorization,
} from "@unlinked/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const provider = createBscProvider(process.env.BSC_MAINNET_RPC_URL);
    const blockNumber = await provider.getBlockNumber();
    const randomWallet = Wallet.createRandom();
    const to = "0x000000000000000000000000000000000000dEaD";

    // 1. FDUSD live EIP-3009 simulation (name="First Digital USD", version="1")
    const fdusdDomain = await resolveEip3009Domain(provider, BSC_TOKENS.FDUSD, BSC_MAINNET_CHAIN_ID);
    const fdusdAuth0 = buildTransferWithAuthorization({
      from: randomWallet.address,
      to,
      valueAtomic: 0n,
    });
    const fdusdSigned0 = await signTransferWithAuthorization(randomWallet, fdusdDomain, fdusdAuth0);
    const fdusdSim0 = await simulateTransferWithAuthorization(
      provider,
      BSC_TOKENS.FDUSD,
      fdusdAuth0,
      fdusdSigned0.signature
    );

    const fdusdAuthNonZero = buildTransferWithAuthorization({
      from: randomWallet.address,
      to,
      valueAtomic: parseUnits("0.01", 18),
    });
    const fdusdSignedNZ = await signTransferWithAuthorization(randomWallet, fdusdDomain, fdusdAuthNonZero);
    const fdusdSimNZ = await simulateTransferWithAuthorization(
      provider,
      BSC_TOKENS.FDUSD,
      fdusdAuthNonZero,
      fdusdSignedNZ.signature
    );

    // 2. USDT and USDC live EIP-3009 simulation (expected REVERT — no EIP-3009 selector)
    const testDummy = async (symbol: string, address: string, name: string) => {
      const dummyDomain = { name, version: "1", chainId: BSC_MAINNET_CHAIN_ID, verifyingContract: address };
      const auth = buildTransferWithAuthorization({
        from: randomWallet.address,
        to,
        valueAtomic: parseUnits("0.01", 18),
      });
      const signed = await signTransferWithAuthorization(randomWallet, dummyDomain, auth);
      const sim = await simulateTransferWithAuthorization(provider, address, auth, signed.signature);
      return { symbol, address, ...sim };
    };

    const [usdt, usdc] = await Promise.all([
      testDummy("USDT", BSC_TOKENS.USDT, "Tether USD"),
      testDummy("USDC", BSC_TOKENS.USDC, "USD Coin"),
    ]);

    return NextResponse.json({
      chainId: BSC_MAINNET_CHAIN_ID,
      blockNumber,
      simulatedAt: new Date().toISOString(),
      ephemeralSigner: randomWallet.address,
      mode: "LIVE_BSC_MAINNET_ETH_CALL",
      results: [
        {
          symbol: "FDUSD",
          address: BSC_TOKENS.FDUSD,
          domainVersionResolved: fdusdDomain.version,
          value0StaticCall: fdusdSim0,
          value001StaticCall: fdusdSimNZ,
          eip3009Verified: fdusdSim0.passed,
        },
        {
          symbol: usdt.symbol,
          address: usdt.address,
          domainVersionResolved: null,
          value001StaticCall: { passed: usdt.passed, revertReason: usdt.revertReason },
          eip3009Verified: false,
        },
        {
          symbol: usdc.symbol,
          address: usdc.address,
          domainVersionResolved: null,
          value001StaticCall: { passed: usdc.passed, revertReason: usdc.revertReason },
          eip3009Verified: false,
        },
      ],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Live simulation failed" },
      { status: 502 }
    );
  }
}
