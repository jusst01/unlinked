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
          background: "#FAF9F6",
          color: "#111214",
          padding: "72px",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-0.03em" }}>Unlinked</div>
          <div
            style={{
              fontSize: 20,
              color: "#0E7C5B",
              border: "2px solid #0E7C5B",
              padding: "6px 16px",
              borderRadius: 6,
            }}
          >
            BSC Mainnet · Chain 56
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 66, fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.04em" }}>
            Pay any x402 API on BNB Chain.
            <br />
            Stay Unlinked — even on 503.
          </div>
          <div style={{ fontSize: 26, color: "#575B66" }}>
            1/50 EIP-3009 BSC auto-swap · Sub-50ms shielded tabs · Zero-doxx Hinkal recovery
          </div>
        </div>
        <div style={{ display: "flex", gap: 40, fontSize: 22, color: "#575B66" }}>
          <span>Hinkal Core 0x7cb6…Cfa4</span>
          <span>FDUSD 1/50 EIP-3009</span>
          <span>0 bps deposit-for-other</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
