import type { ReactNode } from "react";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { steps } from "./ReviewDialog.styles";

/**
 * What "needs review" means and where to act. The review itself lives in the browser's extension
 * (a web page cannot reach into it), so this says exactly where to go.
 */
export function ReviewDialog({ open, deviceName, onClose }: { open: boolean; deviceName: string; onClose: () => void }): ReactNode {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sync needs review"
      description={`The last run in ${deviceName} would delete or add more than 20% of the items in its sync folder (at least 5), so it is waiting for you. Nothing has changed yet.`}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <ol className={steps()}>
        <li>Open the AstralSync extension in {deviceName}.</li>
        <li>On the Sync tab, read the review: what would be added and what would be deleted.</li>
        <li>Choose Apply once to let this run go through, or Cancel to skip it. You can also use Preview first.</li>
      </ol>
    </Modal>
  );
}
