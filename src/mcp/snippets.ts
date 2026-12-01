/** Setup snippets for the MCP server, shown on the home page's connect card, on /connect and in the README. */
import { MCP_NAME, MCP_URL } from "@/config";

/**
 * With `key`, each snippet carries the account key: as the Authorization header where the client takes headers
 * (Claude Code, Cursor), else in the URL (`?key=`, which the server also accepts).
 */
export function mcpSnippets(url = MCP_URL, name = MCP_NAME, key?: string) {
  const keyed = key ? `${url}?key=${key}` : url;
  const header = key ? `Bearer ${key}` : "";
  return [
    { label: "URL", code: keyed },
    { label: "Claude Code", code: `claude mcp add --transport http ${name} ${url}${key ? ` --header "Authorization: ${header}"` : ""}` },
    { label: "Cursor", code: JSON.stringify({ mcpServers: { [name]: key ? { url, headers: { Authorization: header } } : { url } } }, null, 2) },
    { label: "Claude Desktop", code: JSON.stringify({ mcpServers: { [name]: { command: "npx", args: ["-y", "mcp-remote", keyed] } } }, null, 2) },
  ];
}
