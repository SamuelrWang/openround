import type { MetadataRoute } from "next";
import { SITE_URL } from "@/config";
import { getCategories, getInvestorProfiles, getPeople, getStartups } from "@/data";

/**
 * Every public page: home, lists, categories, startups, investors, people. Google caps a sitemap at 50,000 URLs;
 * we are near 32,000, so one file for now (split with generateSitemaps when it grows).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, startups, investors, people] = await Promise.all([getCategories(), getStartups(), getInvestorProfiles(), getPeople()]);
  const u = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({ url: `${SITE_URL}${path}`, priority });
  return [
    u("/", 1),
    u("/investors", 0.8),
    u("/people", 0.6),
    u("/contribute", 0.4),
    u("/privacy", 0.1),
    u("/terms", 0.1),
    ...categories.map((c) => u(`/c/${c.slug}`, 0.8)),
    ...startups.map((s) => u(`/s/${s.slug}`, s.tier === "tracked" ? 0.7 : 0.5)),
    ...investors.map((i) => u(`/investors/${i.investor.slug}`, 0.5)),
    ...people.map((p) => u(`/people/${p.slug}`, 0.3)),
  ];
}
