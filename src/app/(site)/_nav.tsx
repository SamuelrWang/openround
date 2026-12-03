import { PROFILE_LIVE, SITE_NAME } from "@/config";
import { SearchBox } from "@/design/search";
import { TopNav } from "@/design/ui-page";

/** The site's top navigation (site layout and the 404 page). */
export function SiteNav() {
  return (
    <TopNav
      brand={SITE_NAME}
      links={[
        { label: "Categories", href: "/#categories" },
        { label: "Investors", href: "/investors" },
        { label: "People", href: "/people" },
        { label: "Contribute", href: "/contribute" },
        ...(PROFILE_LIVE ? [{ label: "Profile", href: "/profile" }] : []),
      ]}
      search={<SearchBox placeholder="Search startups, investors, people" />}
    />
  );
}
