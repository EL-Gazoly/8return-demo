import { ImageResponse } from "next/og";
import { BRAND, brandSvgDataUri } from "@/lib/brand";

export const alt = "EU Withdrawal Button + Returns Portal: demo built for 8returns";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const logo = await brandSvgDataUri("8returns_Logo.svg");
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          color: "white",
          background: `linear-gradient(135deg, ${BRAND.navy} 0%, #0b2f43 100%)`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <img src={logo} width={284} height={48} alt="" />
          <div style={{ display: "flex", padding: "8px 20px", borderRadius: 999, background: "#cfff69", color: "#051923", fontSize: 24, fontWeight: 600 }}>
            Demo only
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
            Withdraw from contract here
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 34, color: "#b6c6d1", lineHeight: 1.3 }}>
            EU withdrawal button + returns portal for Shopify merchants
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#8aa3b3" }}>
          Art. 11a, Directive 2011/83/EU · applies from 19 June 2026
        </div>
      </div>
    ),
    { ...size },
  );
}
