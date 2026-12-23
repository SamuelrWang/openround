import { REPO_PUBLIC } from "@/config";
import { historyOf } from "@/data/history";
import { ChangeLog } from "@/design/ui-blocks";

/** The History card for a data file (repo-relative path). Nothing when git has no changes for it, or while the repo is private: the card is its GitHub history link and credits. */
export function HistoryCard({ file }: { file: string }) {
  const h = REPO_PUBLIC ? historyOf(file) : null;
  return h ? <ChangeLog changes={h.changes} fullUrl={h.fullUrl} /> : null;
}
