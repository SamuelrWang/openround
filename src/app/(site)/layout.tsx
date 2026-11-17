import { TopNav } from "@/design/ui-page";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <TopNav brand="Atlas" links={[{ label: "Categories", href: "/" }, { label: "Playground", href: "/playground" }]} />
      {children}
    </>
  );
}
