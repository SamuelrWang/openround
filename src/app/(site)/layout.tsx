import { SITE_NAME } from "@/config";
import { SearchBox } from "@/design/search";
import { TopNav } from "@/design/ui-page";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <TopNav
        brand={SITE_NAME}
        links={[
          { label: "Categories", href: "/#categories" },
          { label: "Investors", href: "/investors" },
          { label: "People", href: "/people" },
          { label: "Data", href: "/data" },
          { label: "Contribute", href: "/contribute" },
          { label: "Profile", href: "/profile" },
        ]}
        search={<SearchBox placeholder="Search startups, investors, people" />}
      />
      {children}
    </>
  );
}
