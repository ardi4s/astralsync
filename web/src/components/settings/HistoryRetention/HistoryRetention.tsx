import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, getSettings, setHistoryRetention } from "../../../lib/api";
import { errorMessage } from "../../../lib/format";
import { retentionLabel, retentionOptions } from "../../../lib/historyRetention";
import { cn } from "../../../lib/cn";
import { useToast } from "../../../lib/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { SegmentedControl } from "../../ui/SegmentedControl";

/**
 * How long history is kept. Visits older than the choice are deleted: at once when it is
 * shortened, after asking, and by the daily maintenance run. Bookmarks are never touched.
 */
export function HistoryRetention({ className }: { className?: string }) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const [asking, setAsking] = useState<{ days: number; message: string } | null>(null);
  const current = settings.data?.historyRetentionDays;

  const save = useMutation({
    mutationFn: ({ days, confirm }: { days: number; confirm: boolean }) => setHistoryRetention(days, confirm),
    onSuccess: async (result) => {
      setAsking(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["settings"] }),
        queryClient.invalidateQueries({ queryKey: ["history"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify(
        result.deleted > 0
          ? `History is kept for ${retentionLabel(result.historyRetentionDays)}. Deleted ${result.deleted} older ${result.deleted === 1 ? "visit" : "visits"}.`
          : `History is kept for ${retentionLabel(result.historyRetentionDays)}.`,
        "success",
      );
    },
    onError: (error, variables) => {
      if (error instanceof ApiError && error.code === "confirm_required") {
        setAsking({ days: variables.days, message: error.message });
        return;
      }
      notify(errorMessage(error), "danger");
    },
  });

  // Until the saved value arrives, show an empty track of the same size. A control with nothing
  // chosen would otherwise mark its first option ("1 day") for a moment.
  if (current === undefined && !settings.isError) {
    return <div className={cn("h-11 rounded-md bg-hover pwa:rounded-full", className)} aria-busy="true" aria-label="Loading history setting" />;
  }

  return (
    <>
      <SegmentedControl
        className={className}
        label="Keep history for"
        value={current === undefined ? "" : String(current)}
        onChange={(value) => save.mutate({ days: Number(value), confirm: false })}
        options={retentionOptions(current)}
      />
      <ConfirmDialog
        open={asking !== null}
        title="Delete older history?"
        confirmLabel="Delete and keep"
        pendingLabel="Deleting…"
        pending={save.isPending}
        onCancel={() => setAsking(null)}
        onConfirm={() => asking && save.mutate({ days: asking.days, confirm: true })}
      >
        <p>{asking?.message}</p>
        <p>This cannot be undone. Your bookmarks are not affected.</p>
      </ConfirmDialog>
    </>
  );
}
