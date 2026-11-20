import { CONTRIBUTE_GUIDE } from "@/mcp/contribute-guide";

/** The agent contribution guide as Markdown (src/mcp/contribute-guide.ts). No request data: prerendered at build. */
export async function GET() {
  return new Response(CONTRIBUTE_GUIDE, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
