import { redirect } from "next/navigation";

/** The tracker itself is not built yet; the root opens the design playground. */
export default function Home() {
  redirect("/playground");
}
