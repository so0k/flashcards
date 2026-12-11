import { Cloud, CloudOff, HardDrive, RefreshCw, TriangleAlert } from "lucide-react";
import { useSyncStatus } from "../lib/app.ts";
import { syncLabel } from "../lib/sync.ts";

export function SyncBadge() {
  const status = useSyncStatus();
  const Icon = {
    local: HardDrive,
    syncing: RefreshCw,
    offline: CloudOff,
    error: TriangleAlert,
    idle: Cloud,
  }[status.state];
  return (
    <span
      data-testid="sync-status"
      data-state={status.state}
      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
      role="status"
    >
      <Icon
        aria-hidden
        className={`size-3.5 ${status.state === "syncing" ? "motion-safe:animate-spin" : ""}`}
      />
      {syncLabel(status)}
    </span>
  );
}
