import { Trash2 } from "lucide-react";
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
  return (
    <div className={selectToolbar()} data-select-toolbar="" data-glass="toolbar" role="toolbar" aria-label="Selection actions">
      <button type="button" className={selectToolbarButton()} disabled={count === 0 || deleting} onClick={onDelete}>
        <Trash2 size={20} aria-hidden="true" />
        Delete{count > 0 ? ` ${count}` : ""}
      </button>
    </div>
  );
}
