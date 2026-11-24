import { CheckCircle2, Download } from "lucide-react";
import { useInstallPrompt } from "../../../lib/useInstallPrompt";
import { Button } from "../../ui/Button";
import { installed as installedClass } from "./InstallControl.styles";

export function InstallControl() {
  const { canInstall, installed, install } = useInstallPrompt();

  if (installed) {
    return (
      <p className={installedClass()} role="status">
        <CheckCircle2 size={16} aria-hidden="true" />
        AstralSync is installed on this device.
      </p>
    );
  }

  if (canInstall) {
    return (
      <div>
        <Button variant="primary" onClick={() => void install()}>
          <Download size={16} aria-hidden="true" />
          Install app
        </Button>
      </div>
    );
  }

  return (
    <p className="as-settings__description">
      This browser has not offered installation. In Chrome for Android open the menu and choose
      Install app. In Safari on iOS use Share, then Add to Home Screen.
    </p>
  );
}
