import { redirect } from "next/navigation";

/** MCP access moved to /profile; old links and agent messages still land there. */
export default function ConnectPage() {
  redirect("/profile");
}
