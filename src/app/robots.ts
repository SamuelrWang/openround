import type { MetadataRoute } from "next";
import { SITE_URL } from "@/config";

/** Crawlers: everything public; never accounts, billing, OAuth, the API or the design gallery. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/profile", "/billing", "/oauth/", "/playground", "/rows", "/connect", "/stats"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
