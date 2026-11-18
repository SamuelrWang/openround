/** Setup snippets for the MCP server, shown on the home page's connect card and in the README. */
import { MCP_NAME, MCP_URL } from "@/config";

export function mcpSnippets(url = MCP_URL, name = MCP_NAME) {
  return [
    { label: "URL", code: url },
    { label: "Claude Code", code: `claude mcp add --transport http ${name} ${url}` },
    { label: "Cursor", code: JSON.stringify({ mcpServers: { [name]: { url } } }, null, 2) },
    { label: "Claude Desktop", code: JSON.stringify({ mcpServers: { [name]: { command: "npx", args: ["-y", "mcp-remote", url] } } }, null, 2) },
  ];
}
