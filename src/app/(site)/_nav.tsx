import { DATA_LICENSE_URL, LITE, PROFILE_LIVE, REPO_PUBLIC, REPO_URL, SITE_NAME } from "@/config";
import { dataDate } from "@/data";
import { lastDataChange } from "@/data/history";
import { day } from "@/design/dates";
import { SearchBox } from "@/design/search";
import { TabBar } from "@/design/tab-bar";
import { Footer, TopNav } from "@/design/ui-page";

/** The site's navigation (site layout and the 404 page): the top bar, and on phones the tab bar at the bottom. */
export function SiteNav() {
  return (
    <>
      <TopNav
        brand={SITE_NAME}
        links={[
          { label: "Categories", href: "/#categories" },
          { label: "Investors", href: "/investors" },
          { label: "People", href: "/people" },
          { label: "Contribute", href: "/contribute" },
          ...(PROFILE_LIVE ? [{ label: "Profile", href: "/profile" }] : []),
        ]}
        search={<SearchBox />}
      />
      <TabBar
        tabs={[
          // The categories are the home page's list, so their pages sit under Home.
          { label: "Home", href: "/", icon: "home", match: ["/c"] },
          { label: "Investors", href: "/investors", icon: "investors" },
          { label: "People", href: "/people", icon: "people" },
          ...(PROFILE_LIVE ? [{ label: "Profile", href: "/profile", icon: "profile" as const }] : []),
        ]}
      />
    </>
  );
}

/** The site's footer (site layout and the 404 page): where the data's licence, date and the legal pages live. */
export async function SiteFooter() {
  // The newest change to the data, the same date the History cards count from; without history, the newest verification.
  const updated = lastDataChange() || (await dataDate());
  return (
    <Footer
      brand={SITE_NAME}
      links={[
        { label: "Categories", href: "/#categories" },
        { label: "Investors", href: "/investors" },
        { label: "People", href: "/people" },
        { label: "Contribute", href: "/contribute" },
        ...(LITE ? [] : [{ label: "MCP server", href: "/profile" }]),
        ...(REPO_PUBLIC ? [{ label: "GitHub", href: REPO_URL, external: true }] : []),
      ]}
      legal={[
        { label: "Data CC BY 4.0", href: DATA_LICENSE_URL, external: true },
        { label: "Privacy", href: "/privacy" },
        { label: "Terms", href: "/terms" },
      ]}
      note={updated ? `Data updated ${day(updated)}` : undefined}
    />
  );
}
