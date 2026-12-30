import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "https://unlinked-eta.vercel.app";
  return ["", "/pay", "/verify", "/docs", "/lab", "/scanner"].map((route) => ({
    url: `${base}${route}`,
    lastModified: new Date(),
  }));
}
