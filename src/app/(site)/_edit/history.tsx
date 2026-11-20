import { historyOf } from "@/data/history";
import { ChangeLog } from "@/design/ui-blocks";

/** The History card for a data file (repo-relative path). Nothing when git has no changes for it. */
export function HistoryCard({ file }: { file: string }) {
  const h = historyOf(file);
  return h ? <ChangeLog changes={h.changes} total={h.total} fullUrl={h.fullUrl} /> : null;
}
