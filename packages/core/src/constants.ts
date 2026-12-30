export const BSC_MAINNET_CHAIN_ID = 56;
export const BASE_MAINNET_CHAIN_ID = 8453;

export const HINKAL_API_BASE = "https://api.hinkal.io";

export const HINKAL_BSC_CONTRACTS = {
  hinkalCore: "0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4",
  hinkalHelper: "0x22EC8949E47795E01A8e42D60f7681075071fD95",
} as const;

export const BSC_TOKENS = {
  BNB: "0x0000000000000000000000000000000000000000",
  WBNB: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
  FDUSD: "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409",
  USDT: "0x55d398326f99059fF775485246999027B3197955",
  USDC: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
  DAI: "0x1AF3F329e8BE154074D8769D1FFa4eE058B1DBc3",
  BUSD: "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56",
  axlUSDC: "0x4268B8F0B87b6Eae5d897996E6b845ddbD99Adf3",
  EURA: "0x12f31B73D812C6Bb0d735a218c086d44D5fe5f89",
} as const;

export const BASE_TOKENS = {
  USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
} as const;

export const FDUSD_EIP3009_VERIFIED = {
  address: BSC_TOKENS.FDUSD,
  implementation: "0x7378124a4977a16ecd0fba4631ad0feb7a1926b9",
  name: "First Digital USD",
  version: "1",
  chainId: BSC_MAINNET_CHAIN_ID,
  decimals: 18,
  domainSeparator:
    "0xac2ff863e00ee93e90d01514d46b9b8179ca650e856138a6d8aea00702ca62a0",
  versionMethodReverts: true,
} as const;

export const BSC_MAINNET_RPCS = [
  "https://bsc-dataseed.binance.org/",
  "https://bsc-dataseed1.defibit.io/",
  "https://bsc-dataseed1.ninicoin.io/",
  "https://bsc-rpc.publicnode.com",
] as const;

export const BASE_MAINNET_RPCS = [
  "https://mainnet.base.org",
  "https://base-rpc.publicnode.com",
] as const;

export const EIP3009_SELECTORS = {
  authorizationState: "0xe94a0102",
  transferWithAuthorizationVRS: "0xe3ee160e",
  transferWithAuthorizationBytes: "0xcf092995",
  receiveWithAuthorization: "0xef55bec6",
  domainSeparator: "0x3644e515",
  nonces: "0x7ecebe00",
} as const;

export const FIXED_BUCKET_USD_TIERS = ["0.50", "1.00", "2.00", "5.00"] as const;
export type FixedBucketTier = (typeof FIXED_BUCKET_USD_TIERS)[number];

export const HINKAL_FEES_BPS = {
  deposit: 0,
  depositForOther: 0,
  withdraw: 25,
  privateSwap: 25,
  privateSend: 25,
  privateSendBridge: 25,
} as const;

export const NEUTRAL_RELAYER_MICRO_GAS_DRIP_WEI = 150_000_000_000_000n; // 0.00015 BNB

export const EIP1967_IMPL_SLOT =
  "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
export const LEGACY_PROXY_IMPL_SLOT =
  "0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3";
