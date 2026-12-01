"use client";

/**
 * The MCP key panel on /connect: which key is active, a button that makes a new one (POST /api/account/key), and
 * once made, the key and the setup snippets that carry it. The plain key is shown this once; the server keeps
 * only its hash.
 */
import { KeyRound, RefreshCw } from "lucide-react";
import { useState } from "react";
import { mcpSnippets } from "@/mcp/snippets";
import { ConnectCard, CopyCode } from "./connect";
import { Card, CardHead } from "./ui-page";
import { Button, Pill, Stack, Text } from "./ui";

export function AccountKey({ prefix, lastUsed, demoKey }: { prefix: string | null; lastUsed: string | null; demoKey?: string }) {
  const [key, setKey] = useState<string | null>(demoKey ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function create() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/account/key", { method: "POST" });
      const j = (await r.json()) as { key?: string; error?: string };
      if (!r.ok || !j.key) throw new Error(j.error ?? "Could not make a key.");
      setKey(j.key);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make a key.");
    } finally {
      setBusy(false);
    }
  }
  const active = key ? key.slice(0, 10) : prefix;
  return (
    <Stack gap={3}>
      <Card>
        <CardHead
          title="MCP key"
          sub={active ? `${active}…${lastUsed && !key ? ` · last used ${lastUsed.slice(0, 10)}` : ""}` : "No key yet"}
          end={
            <Button variant={active ? "secondary" : "primary"} icon={active ? RefreshCw : KeyRound} onClick={busy ? undefined : create}>
              {busy ? "Making…" : active ? "New key" : "Create key"}
            </Button>
          }
        />
        {key && (
          <Stack gap={2}>
            <Pill tone="accent">Shown once · a new key replaces the old one</Pill>
            <CopyCode label="MCP key" code={key} />
          </Stack>
        )}
        {error && <Text size="small" tone="negative">{error}</Text>}
      </Card>
      {key && <ConnectCard title="Add it to your agent" snippets={mcpSnippets(undefined, undefined, key)} />}
    </Stack>
  );
}
