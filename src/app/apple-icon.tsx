import { ImageResponse } from "next/og";
import { BRAND, brandSvgDataUri } from "@/lib/brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function Icon() {
  const icon = await brandSvgDataUri("Logo_icon.svg");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: BRAND.navy }}>
        <img src={icon} width={118} height={78} alt="" />
      </div>
    ),
    { ...size },
  );
}
