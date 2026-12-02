import { basename, join } from "node:path";
import type { z } from "zod";
import { ArchivedInvestorFile, ArchivedPersonFile, ArchivedStartupFile } from "../../src/data/files";
import { DATA_DIR, files, read, type Issue } from "../../src/data/store";


/**
 * data/archive/ check (data:check runs it too): schema and sources only. Archived files are never loaded by
 * the site, so no cross-reference rules apply; every cited source key must exist in the file's sources.
 */
export function checkArchive(root = process.cwd()): { errors: Issue[]; counts: { startups: number; people: number; investors: number } } {
  const dir = join(root, DATA_DIR, "archive");
  const errors: Issue[] = [];
  const cited = (v: unknown, out: [string, string][], path = "") => {
    if (Array.isArray(v)) v.forEach((x, i) => cited(x, out, `${path}${i}.`));
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        if (k === "sources" && !path) continue;
        if ((k === "source" && typeof x === "string") || (path === "field_sources." && typeof x === "string")) out.push([`${path}${k}`, x]);
        else cited(x, out, `${path}${k}.`);
      }
  };
  const one = <T extends { id: string; sources: Record<string, unknown> }>(sub: string, schema: z.ZodType<T>) => {
    const list = files(join(dir, sub));
    for (const f of list) {
      const d = read(f, schema, errors);
      if (!d) continue;
      if (basename(f, ".yaml") !== d.id) errors.push({ file: f, path: "id", message: `must match the file name (${basename(f, ".yaml")})` });
      const keys: [string, string][] = [];
      cited(d, keys);
      for (const [path, k] of keys) if (!d.sources[k]) errors.push({ file: f, path, message: `source "${k}" is not a key in sources` });
    }
    return list.length;
  };
  return { errors, counts: { startups: one("startups", ArchivedStartupFile), people: one("people", ArchivedPersonFile), investors: one("investors", ArchivedInvestorFile) } };
}
