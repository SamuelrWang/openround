import { getInvestorProfiles, getStartups } from "@/data";
import { OG_SIZE, OG_TYPE, OgCard, ogImage } from "@/design/og";

export const alt = "Openround: every startup, round and open role, sourced";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

const n = (x: number) => x.toLocaleString("en-US");

/** The site's share image; every page without its own shows this one. Roles count tracked startups only: light entries show none on their page. */
export default async function Image() {
  const [startups, investors] = await Promise.all([getStartups(), getInvestorProfiles()]);
  return ogImage(
    <OgCard
      title="Every startup, round and open role, sourced."
      sub="Open data on venture-backed startups: funding rounds, investors, founders and open roles."
      figure={{ value: n(startups.filter((s) => s.status === "active").length), label: "Startups" }}
      foot={[
        { value: n(investors.length), label: "Investors" },
        { value: n(startups.reduce((a, s) => a + s.rounds.length, 0)), label: "Rounds" },
        { value: n(startups.filter((s) => s.tier === "tracked").reduce((a, s) => a + s.roles.length, 0)), label: "Open roles" },
      ]}
    />,
    { cache: false },
  );
}
