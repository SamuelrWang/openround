/**
 * data/archive/ moves (Samuel ruling 2026-11-18: unknown YC-only startups leave the site, kept for later).
 * A startup moves with everything that belongs to it: its YAML (plus archived_reason / archived_on), its
 * news / roles / leads files, its logo (public/logos/startups → public/logos/archive) and redirects that
 * point at it. People whose only startups were archived move to data/archive/people. unarchive reverses it.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { isMap, parseDocument, type YAMLMap } from "yaml";
import { dataPath } from "./yaml";

const opts = { lineWidth: 0, minContentWidth: 0 };
const SIDE = ["news", "roles", "leads"] as const;
const LIVE_LOGO = "logos/startups/";
const ARCHIVE_LOGO = "logos/archive/";

function move(from: string, to: string) {
  if (!existsSync(from)) return false;
  mkdirSync(join(to, ".."), { recursive: true });
  renameSync(from, to);
  return true;
}

function setSchema(text: string, depth: "live" | "archive", kind: "startup" | "person") {
  const live = `# yaml-language-server: $schema=../../schemas/${kind}.schema.json`;
  const arch = `# yaml-language-server: $schema=../../../schemas/archived-${kind}.schema.json`;
  return depth === "archive" ? text.replace(live, arch) : text.replace(arch, live);
}

/** Moves one startup into data/archive/. Returns the person ids it listed. */
export function archiveStartup(id: string, reason: string, on: string): string[] {
  const from = dataPath("startups", `${id}.yaml`);
  const d = parseDocument(setSchema(readFileSync(from, "utf8"), "archive", "startup"));
  const root = d.contents as YAMLMap;
  const logo = root.get("logo", true);
  if (isMap(logo)) {
    const file = String(logo.get("file") ?? "");
    if (file.startsWith(LIVE_LOGO) && move(join("public", file), join("public", ARCHIVE_LOGO, basename(file)))) logo.set("file", ARCHIVE_LOGO + basename(file));
  }
  root.set("archived_reason", reason);
  root.set("archived_on", on);
  const to = dataPath("archive", "startups", `${id}.yaml`);
  mkdirSync(join(to, ".."), { recursive: true });
  writeFileSync(to, d.toString(opts));
  unlinkSync(from);
  for (const s of SIDE) move(dataPath(s, `${id}.yaml`), dataPath("archive", s, `${id}.yaml`));
  const people = (root.toJSON() as { people?: { person: string }[] }).people ?? [];
  return people.map((p) => p.person);
}

/** Moves one startup back from data/archive/ (and the people archived with it). */
export function unarchiveStartup(id: string) {
  const from = dataPath("archive", "startups", `${id}.yaml`);
  if (!existsSync(from)) throw new Error(`data/archive/startups/${id}.yaml not found`);
  const to = dataPath("startups", `${id}.yaml`);
  if (existsSync(to)) throw new Error(`data/startups/${id}.yaml already exists`);
  const d = parseDocument(setSchema(readFileSync(from, "utf8"), "live", "startup"));
  const root = d.contents as YAMLMap;
  root.delete("archived_reason");
  root.delete("archived_on");
  const logo = root.get("logo", true);
  if (isMap(logo)) {
    const file = String(logo.get("file") ?? "");
    if (file.startsWith(ARCHIVE_LOGO) && move(join("public", file), join("public", LIVE_LOGO, basename(file)))) logo.set("file", LIVE_LOGO + basename(file));
  }
  writeFileSync(to, d.toString(opts));
  unlinkSync(from);
  for (const s of SIDE) move(dataPath("archive", s, `${id}.yaml`), dataPath(s, `${id}.yaml`));
  const restored: string[] = [];
  for (const p of (root.toJSON() as { people?: { person: string }[] }).people ?? []) if (unarchivePerson(p.person)) restored.push(p.person);
  return restored;
}

export function archivePerson(id: string, reason: string, on: string) {
  const from = dataPath("people", `${id}.yaml`);
  if (!existsSync(from)) return false;
  const d = parseDocument(setSchema(readFileSync(from, "utf8"), "archive", "person"));
  const root = d.contents as YAMLMap;
  root.set("archived_reason", reason);
  root.set("archived_on", on);
  const to = dataPath("archive", "people", `${id}.yaml`);
  mkdirSync(join(to, ".."), { recursive: true });
  writeFileSync(to, d.toString(opts));
  unlinkSync(from);
  return true;
}

export function unarchivePerson(id: string) {
  const from = dataPath("archive", "people", `${id}.yaml`);
  const to = dataPath("people", `${id}.yaml`);
  if (!existsSync(from) || existsSync(to)) return false;
  const d = parseDocument(setSchema(readFileSync(from, "utf8"), "live", "person"));
  const root = d.contents as YAMLMap;
  root.delete("archived_reason");
  root.delete("archived_on");
  writeFileSync(to, d.toString(opts));
  unlinkSync(from);
  return true;
}

/** Drops redirects that point at archived ids (old /s/<slug> then 404s like any unknown slug). */
export function dropRedirects(ids: Set<string>) {
  const path = dataPath("redirects.yaml");
  if (!existsSync(path)) return 0;
  const d = parseDocument(readFileSync(path, "utf8"));
  const root = d.contents as YAMLMap;
  const drop = root.items.filter((p) => ids.has(String((p.value as { value?: unknown })?.value ?? p.value))).map((p) => (p.key as { value?: unknown })?.value ?? p.key);
  for (const k of drop) root.delete(k);
  if (drop.length) writeFileSync(path, d.toString(opts));
  return drop.length;
}
