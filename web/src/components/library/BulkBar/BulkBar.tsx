import { Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { DURATIONS, EASE_NAV } from "../../../lib/motion";
import { Button } from "../../ui/Button";
import { bulkActions, bulkBar, bulkCount } from "./BulkBar.styles";

export function BulkBar({
  count,
  allSelected,
  deleting,
  onSelectAll,
  onClear,
  onDelete,
}: {
  count: number;
  allSelected: boolean;
  deleting: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onDelete: () => void;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      className={bulkBar()}
      role="status"
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATIONS.popover, ease: EASE_NAV }}
    >
      <span className={bulkCount()}>{count} selected</span>
      <div className={bulkActions()}>
        {!allSelected && (
          <Button variant="tertiary" onClick={onSelectAll}>
            Select all
          </Button>
        )}
        <Button variant="secondary" onClick={onClear}>
          Clear
        </Button>
        <Button variant="danger" onClick={onDelete} disabled={deleting}>
          <Trash2 size={14} aria-hidden="true" />
          Delete
        </Button>
      </div>
    </motion.div>
  );
}
