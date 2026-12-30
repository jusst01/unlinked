import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#071126",
          color: "#F4F7FB",
          padding: "72px",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: "-0.03em", color: "#FFFFFF" }}>
            Unlinked
          </div>
          <div
            style={{
              fontSize: 20,
              color: "#0D9488",
              border: "2px solid #0D9488",
              background: "rgba(13, 148, 136, 0.12)",
              padding: "6px 16px",
              borderRadius: 6,
            }}
          >
            BSC Mainnet · Chain 56
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.04em" }}>
            Bank-grade payment privacy
            <br />
            for BNB Chain.
          </div>
          <div style={{ fontSize: 26, color: "#94A3B8" }}>
            Stealth Links · 0% Blind Refunds · Selective Receipts · Agentic Wallet Rail
          </div>
        </div>
        <div style={{ display: "flex", gap: 40, fontSize: 22, color: "#CBD5E1" }}>
          <span style={{ color: "#60A5FA" }}>Hinkal Core 0x7cb6…Cfa4</span>
          <span style={{ color: "#0D9488" }}>0 bps deposit-for-other</span>
          <span>4/4 Hinkal Flow Patterns</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
