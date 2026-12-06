import { SiteFooter, SiteNav } from "./_nav";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteNav />
      {children}
      <SiteFooter />
    </>
  );
}
