import { motion, useReducedMotion } from "motion/react";
import { Trash2 } from "lucide-react";
import { springOrInstant } from "../../../lib/motion";
import { selectToolbar, selectToolbarButton } from "./SelectToolbar.styles";

export function SelectToolbar({
  count,
  deleting,
  onDelete,
}: {
  count: number;
  deleting: boolean;
  onDelete: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={selectToolbar()}
      data-select-toolbar=""
      data-glass="toolbar"
      role="toolbar"
      aria-label="Selection actions"
      initial={{ opacity: 0, y: reduced ? 0 : 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springOrInstant("snappy", reduced)}
    >
      <button type="button" className={selectToolbarButton()} disabled={count === 0 || deleting} onClick={onDelete}>
        <Trash2 size={20} aria-hidden="true" />
        Delete{count > 0 ? ` ${count}` : ""}
      </button>
    </motion.div>
  );
}
