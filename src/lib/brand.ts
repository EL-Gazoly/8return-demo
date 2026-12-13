import { readFile } from "node:fs/promises";
import path from "node:path";

export const BRAND = {
  /** Dark navy used by the 8returns site (theme-color). The logo artwork is white and needs it behind it. */
  navy: "#051923",
  siteName: "Returns portal demo",
  title: "EU Withdrawal Button + Returns Portal",
  description:
    "Demo: the EU electronic withdrawal function (Art. 11a, Directive 2011/83/EU) and a returns portal for Shopify merchants, built for 8returns. Sample data only.",
} as const;

/** Absolute base URL for share images. Set NEXT_PUBLIC_SITE_URL to the deployed address. */
export function siteUrl(): URL {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(explicit ?? (vercel ? `https://${vercel}` : "http://localhost:3000"));
}

/** A file from public/brand as a data URI, for use inside generated images. */
export async function brandSvgDataUri(file: string): Promise<string> {
  const svg = await readFile(path.join(process.cwd(), "public", "brand", file));
  return `data:image/svg+xml;base64,${svg.toString("base64")}`;
}
